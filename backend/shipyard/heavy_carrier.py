"""Permanent forward refit for the two-berth Drover Heavy.

Distances here are metres from a Starship skirt. New parts are shared between
barrels by rotation. The outer armor, both pressure shutters and both sets of
rails stay with the carrier during every departure. See docs/drover-heavy/carrier.md
for loading, interlocks and the limits of the clearance and strength checks.
"""

from __future__ import annotations

import itertools
import math
from dataclasses import replace
from functools import lru_cache

import manifold3d as md
import numpy as np

from . import drover as D
from . import solids as S
from . import starship as SS
from .parts import MATERIALS, Part, placed

GROUPS = [
    ("ca-room", "Command, hygiene and watch deck"),
    ("ca-racks", "Transfer and segregated racks"),
    ("ca-stores", "Soft goods aboard Drover"),
    ("ca-dock", "Pressure heads and capture"),
    ("ca-armor", "Forward and side protection"),
    ("ca-comms", "Shoulder instruments"),
]
SURFACES = {}
HOLES = {}  # inherited cut lists below become mesh bores, never shader masks
FIG = {
    k: v
    for k, v in D.FIG.items()
    if "nose cone" not in k and k not in ("antenna mast above each nose", "Starship: ship height")
}
MATERIALS.update(
    {
        "ca-clean": (40.0, "#5aa39a", "Soft stowage, density from the review brief"),
        "ca-waste": (
            90.0,
            "#a86441",
            "Compacted solids, density from the review brief",
        ),
        "ca-liner": (
            410.0,
            "#a36e51",
            "Assumed washable composite sandwich and restraints, effective density",
        ),
        "ca-frames": (
            2700.0,
            "#586979",
            "Aluminium boxwork, density as for the 6061 fittings",
        ),
        "ca-trim": (2700.0, "#ed9844", "Anodised aluminium, density as for 6061"),
        "ca-bumper": (2700.0, "#d9dedc", "Aluminium panel, density as for 6061"),
        "ca-glass": (2500.0, "#164362", "Assumed optical glass"),
        "ca-light": (1450.0, "#62eee4", "Assumed polymer and light strip"),
        "ca-core": (
            170.0,
            "#7d97a5",
            "Assumed aluminium honeycomb between load-bearing face sheets",
        ),
    }
)

# Keep the last whole 2.5 m spaces. Rebuild the crossing floor and bridge as
# one double-duty level. No dimensions depend on an absolute nozzle datum.
CUTOFF = SS.Z_NOSE
_FIRST = D.PAIR_AFT_APEX + SS.DOME_DEPTH + D.DECK_T
WATCH = _FIRST + math.floor((CUTOFF - _FIRST) / D.DECK_PITCH) * D.DECK_PITCH
STORE = WATCH + D.DECK_PITCH
STORAGE_LEN = 6.50
HEAD = STORE + STORAGE_LEN
PORT = HEAD + 4.00
BORE = 0.79
TRAVEL = 1.80
R_SKIN = 4.622
DOME_R0, DOME_R1, DOME_T = 4.48, 0.90, 0.007
RISE = 0.80 - DOME_T
CENTER = (DOME_R0**2 - DOME_R1**2 - RISE**2) / (2 * RISE)
STRUT_R, STRUT_T = 0.083, 0.004
STRUT_DZ, STRUT_DR = 3.40, 1.385

SKIN_JOINTS = (CUTOFF, STORE, STORE + STORAGE_LEN / 2, HEAD, HEAD + 3.78)
SECTORS = tuple(range(0, 360, 30))
DIRTY = (240, 270, 300)
CLEAN = tuple(a for a in SECTORS if a not in DIRTY)
ROWS = 8
PITCH = 0.8
PACK_D, PACK_H = 0.434, 0.698
RANKS = ((2, 0.40), (3, 0.34), (3, 0.42), (4, 0.37), (4, 0.43))
RACK_Y = math.tan(math.radians(14.5))
TIP_ITEMS = {
    "comm-masts",
    "comm-gimbals",
    "comm-dishes",
    "comm-feeds",
    "comm-lasers",
    "sensor-trackers",
}
# Plate material, start, thickness in metres. The bore shutter repeats this stack.
LAYERS = (
    ("backing", "aluminium 6061", 0.000, 0.004),
    ("poly", "polyethylene", 0.004, 0.014),
    ("cloth", "shield blanket", 0.070, 0.008),
    ("bumper", "ca-bumper", 0.156, 0.002),
)
GATE_Z = (HEAD + 0.86, HEAD + 3.248)
COVER_Z = HEAD + 3.40
Z_FACE = HEAD + 3.78 + LAYERS[-1][2] + LAYERS[-1][3]
AREA_KG_M2 = sum(t * MATERIALS[m][0] for _, m, _, t in LAYERS)
REVIEW = "Drover Heavy review brief"
FIG.update(
    {
        "Carrier cutoff": {
            "value": CUTOFF,
            "unit": "m",
            "tag": "derived",
            "source": "Starship ring height × ring count",
        },
        "Rack length": {
            "value": STORAGE_LEN,
            "unit": "m",
            "tag": "assumed",
            "source": REVIEW,
        },
        "Berth center bore": {
            "value": 2 * BORE,
            "unit": "m",
            "tag": "assumed",
            "source": REVIEW,
        },
        "Berth face shielding": {
            "value": AREA_KG_M2,
            "unit": "kg/m²",
            "tag": "derived",
            "source": "Four modeled solid layers",
        },
        "Clean pack density": {
            "value": MATERIALS["ca-clean"][0],
            "unit": "kg/m³",
            "tag": "assumed",
            "source": REVIEW,
        },
        "Compacted waste density": {
            "value": MATERIALS["ca-waste"][0],
            "unit": "kg/m³",
            "tag": "assumed",
            "source": REVIEW,
        },
    }
)
SURFACES.update(
    {
        "ca-side": {
            "kind": "panels",
            "axis_x": 0.0,
            "row": STORAGE_LEN / 2,
            "around": len(SECTORS),
            "z0": STORE,
        },
        **{"ca-" + k: {"kind": "frame"} for k in ("access", "adapter", "beams", "mast", "straps", "bands")},
        **{"ca-" + k: {"kind": "steel"} for k in ("ring", "shell", "boss", "gates", "seats", "bumper", "guides")},
    }
)


def _part(
    key,
    label,
    group,
    material,
    mesh,
    purpose,
    *,
    claims=(),
    mm=None,
    kg=None,
    side=None,
    tag="assumed",
):
    """Place in the two barrel frames. A single-side part names living or working."""
    locs = [(0, y, 0, turn) for kind, _, y, turn in D.PAIR if side in (None, kind)]
    if key in {"operator", "wash", "watch", "handholds"}:
        # Reuse the shapes of the original fixtures. Fuse corners, elbows
        # and welded joints which main draws as overlapping primitives.
        mesh = _mesh(md.Manifold.batch_boolean(_solid(mesh).decompose(), md.OpType.Add))
    return Part(
        "ca-" + key,
        label,
        "ca-" + group,
        material,
        mesh,
        tag,
        [("Design", purpose, tag, REVIEW), *claims],
        mm,
        locs,
        kg,
    )


def _radial(mesh, angles=SECTORS):
    return S.merge(S.place(mesh, turn_deg=a) for a in angles)


def _ring(ri, ro, z0, z1, n=96):
    return D._disc(ro, z0, z1, n, ri)


def _solid(mesh):
    v, f = mesh
    obj = md.Manifold(
        md.Mesh64(
            np.ascontiguousarray(v, dtype=float),
            np.ascontiguousarray(f, dtype=np.uint64),
        )
    )
    if obj.status() != md.Error.NoError:
        raise ValueError(f"Invalid solid: {obj.status()}")
    return obj


def _mesh(obj):
    if obj.status() != md.Error.NoError or obj.is_empty():
        raise ValueError(f"Invalid cut: {obj.status()}")
    cut = obj.to_mesh64()
    return np.array(cut.vert_properties[:, :3]), np.array(cut.tri_verts, dtype=int)


def _machine(part, holes):
    """Machine main's original hatch and optical cut lists, once per distinct shell.

    The barrel has 21 separate steel rings. Keep one at each height in a
    common local frame and use the half-turn symmetry of the two ships.
    """
    p = part
    if p.key == "pair-ring":
        dx, y, z, turn = p.places[0]
        # Cut one continuous welded cylinder. The original ring pitch remains
        # visible in the skin shader. One joint face is no longer counted twice.
        p = replace(
            p,
            mesh=_ring(SS.RI, SS.R_HULL, 0, CUTOFF, S.N_AROUND),
            places=[(dx, y, z, turn), (0.0, -y, z, 180.0)],
        )
    shift = np.array(p.places[0][:3])
    cuts = []
    for hole in holes:
        a, b, r = hole[:3], hole[3:6], hole[-1]
        if len(p.places) == 1 or a[1] > 0:
            cuts.append(S.tube(a - shift, b - shift, r, n_around=48))
    mesh = _mesh(_solid(p.mesh) - _solid(S.merge(cuts)))
    return replace(
        p,
        mesh=mesh,
        claims=[
            *p.claims,
            (
                "Apertures",
                f"{len(cuts)} through-cuts per copy",
                "derived",
                "Original Drover hatch and sensor axes",
            ),
        ],
    )


@lru_cache(maxsize=1)
def _core():
    main, baseline = D.ship()
    barrels, crew = D.crew_section(barrel_only=True)
    z = baseline["z_crew"]
    retained = [
        p
        for p in main
        if p.group != "interior" and p.key not in TIP_ITEMS and p.key not in {"pair-nose", *(b.key for b in barrels)}
    ]
    retained += [replace(p, places=[(x, y, zz + z, a) for x, y, zz, a in p.places]) for p in barrels]
    parts = []
    for p in retained:
        if p.material == "person":
            # Dummies in the haven and nodes duplicate the cabins' occupants.
            p = replace(p, mass_kg=0.0, label=p.label + " (scale only)")
        if p.key in D.HOLES:
            p = _machine(p, D.HOLES[p.key])
        parts.append(p)
    SURFACES.update({k: v for k, v in D.SURFACES.items() if k != "pair-nose"})
    crew["floors"] += [WATCH, STORE]
    crew["rooms"]["living"] += [
        ("hygiene", WATCH),
        ("bridge", WATCH),
        ("storage", STORE),
    ]
    crew["rooms"]["working"] += [
        ("observation", WATCH),
        ("storage", WATCH),
        ("storage", STORE),
    ]
    crew["deck_area"] += math.pi * (4.34**2 + 4.495**2 - 1.1**2 - 1.5**2)
    crew.update(length=PORT, cabins=8 * sum(k == "sleep" for k, _ in crew["rooms"]["living"]))
    haven = dict(
        baseline["haven"],
        water_kg=next(p.total_kg for p in parts if p.key == "haven-water"),
    )
    dims = dict(
        baseline,
        crew=crew,
        haven=haven,
        holes=HOLES,
        length=z + PORT,
        port_z=z + PORT,
        cutoff_z=z + CUTOFF,
        stores_z=(z + STORE, z + HEAD),
        main_kg=sum(p.total_kg for p in main),
    )
    return parts, dims


def _watch_deck():
    # The last complete levels are below this new floor. The route from the
    # 2.2 m well to the storage trunk is clear of chairs and cubicle doors.
    # Set the floor edge back at the intership tunnel and support it on
    # tabs away from the tunnel. Match the original steel facets at the tabs.
    floor = _solid(_ring(1.10, 4.34, WATCH - D.DECK_T, WATCH))
    clips = _radial(S.box(4.30, 4.51, -0.15, 0.15, WATCH - D.DECK_T, WATCH), (45, 135, 225, 315))
    rim = _solid(_ring(0, SS.RI, WATCH - 0.10, WATCH + 0.1, S.N_AROUND))
    decks = S.merge(
        [
            _mesh(floor + (_solid(clips) ^ rim)),
            _ring(1.50, 4.495, STORE - D.DECK_T, STORE),
        ]
    )
    ladder = S.merge(
        [
            D._ladder(0, -0.99, WATCH - 1.41, WATCH + 0.92),
            S.box(-0.28, 0.28, -1.16, -0.94, WATCH - 0.07, WATCH - D.DECK_T),
        ]
    )
    yield _part(
        "decks",
        "Watch deck and magazine floor",
        "room",
        "sandwich panel",
        decks,
        "Clear 2.2 m and 3.0 m wells. A stretcher can come straight down to the watch deck.",
        mm=40,
    )
    yield _part(
        "handholds",
        "Step-off rails at the trunk",
        "room",
        "aluminium 6061",
        ladder,
        "Change from the old ladder to a rail at the edge of the wider well.",
    )
    # Keep six fixtures and five staffed consoles. Seat and handrail footprints
    # on the inboard half leave the passage to the opposite deck below clear.
    wash = D._around(6, 4.30, 1.3, 1.3, 2.2, WATCH, (180, 360), D._cubicle)

    def console(x0, x1, w, z, h, i):
        base = D._desk(x0, x1, w, z, h, i)
        return S.merge(
            [
                base,
                S.box(x1 - 0.13, x1 - 0.07, -0.36, 0.36, z + 0.74, z + 0.78),
                S.box(x1 - 0.11, x1 + 0.03, 0.13, 0.16, z + h, z + 1.38),
            ]
        )

    desk = D._around(5, 4.20, 0.65, 1.05, 1.20, WATCH, (15, 165), console)
    seats = D._around(5, 2.87, 0.50, 0.50, 0.50, WATCH, (15, 165), D._chair)
    yield _part(
        "wash",
        "Three showers and three toilets",
        "room",
        "outfitting: hygiene",
        S.merge(wash),
        "Six here and six on the original lower wash deck. Combined provision for 32.",
        kg=6 * 1.3**2 * 2.2 * D.OUTFIT["hygiene"][1],
        side="living",
    )
    yield _part(
        "helm",
        "Five protected command stations",
        "room",
        "outfitting: consoles",
        S.merge(desk + seats),
        "Independent A and B camera feeds at each console. No windows through the forward bulkhead.",
        kg=5 * (0.65 * 1.05 * 1.20 + 0.5**3) * D.OUTFIT["consoles"][1],
        side="living",
    )
    sofa = D._around(6, 4.30, 0.80, 1.65, 0.80, WATCH, (0, 180), D._sofa)
    racks = D._around(7, 4.33, 0.9, 1.1, 2, WATCH, (185, 355), D._rack)
    sofa += D._around(6, 4.22, 0.08, 0.04, 0.58, WATCH + 0.80, (0, 180))
    yield _part(
        "watch",
        "Instrument observation gallery",
        "room",
        "outfitting: lounge",
        S.merge(sofa),
        "Six outward monitor banks replace direct forward observation. Spare watch displays in the working hull.",
        kg=6 * 0.8 * 1.65 * 0.8 * D.OUTFIT["lounge"][1],
        side="working",
    )
    yield _part(
        "lockers",
        "Day stores and receiving lockers",
        "room",
        "outfitting: stores",
        S.merge(racks),
        "Seven service lockers replace the lowermost lost stores level. No soft-goods volume credited.",
        kg=7 * 0.9 * 1.1 * 2 * D.OUTFIT["stores"][1],
        side="working",
    )
    for side, count, arc in (("living", 5, (15, 165)), ("working", 6, (0, 180))):
        monitors = D._around(count, 4.28, 0.07, 1.36, 0.67, WATCH + 1.38, arc)
        yield _part(
            f"feed-{side}",
            "Cross-fed tactical displays",
            "room",
            "ca-glass",
            S.merge(monitors),
            "One shielded monitor per station with redundant paths to the shoulders and docking nodes.",
            side=side,
            kg=count * 22,
        )
    shoulders = S.box(-0.03, 0.03, -0.23, 0.23, 1.37, 1.415)
    yield _part(
        "operator",
        "Watch officer, 1.8 m",
        "room",
        "person",
        S.place(S.merge([D._person(), shoulders]), (1.78, 0.7, WATCH), turn_deg=70),
        "Scale only. Flight counts crew separately.",
        side="living",
        kg=0.0,
        tag="illustrative",
    )


def _pack_positions():
    """Local x/y footprint of each separate handling unit in one shelf."""
    for i, (count, width) in enumerate(RANKS):
        for j in range(count):
            yield 1.688 + i * 0.44, (j - (count - 1) / 2) * (width + 0.008), width


def _pack_row():
    return S.merge(S.box(x, x + PACK_D, y - w / 2, y + w / 2, -PACK_H / 2, PACK_H / 2) for x, y, w in _pack_positions())


def _shelf(x0, x1, z, t):
    return D._plate([(x, s * x * RACK_Y, z) for x, s in ((x0, -1), (x1, -1), (x1, 1), (x0, 1))], t)


def _stores():
    pitch = PITCH
    lo = STORE + 0.05
    shelves = S.merge(_shelf(1.50, 3.89, lo + i * pitch - 0.010, 0.020) for i in range(ROWS + 1))
    dividers = []
    for side in (-1, 1):
        a = side * 14.5
        x0 = 1.50 / math.cos(math.radians(a))
        x1 = 3.89 / math.cos(math.radians(a))
        dividers.append(
            S.place(
                S.box(
                    x0,
                    x1,
                    *sorted((0, side * 0.009)),
                    lo - 0.01,
                    lo + PITCH * ROWS + 0.01,
                ),
                turn_deg=a,
            )
        )
    back = S.box(3.89, 3.90, -3.89 * RACK_Y, 3.89 * RACK_Y, lo - 0.01, lo + ROWS * pitch + 0.01)
    body = S.merge([shelves, *dividers, back])
    yield _part(
        "bins",
        "Twelve radial banks, eight shelves each",
        "racks",
        "sandwich panel",
        _radial(body),
        "Five ranks of individual packs per shelf. Draw the inner rank first, then center the next pack for removal.",
    )
    shoes = S.merge(
        [
            S.box(1.52, 3.85, -0.025, 0.025, STORE, lo - 0.01),
            S.box(3.90, 4.06, -0.008, 0.008, lo, HEAD - 0.05),
        ]
    )
    yield _part(
        "shoes",
        "Rack tie-downs and uprights",
        "racks",
        "ca-frames",
        _radial(shoes),
        "Each bank is footed to the viewing deck and supported by its own back rail.",
    )
    panels, frames, straps, lights = [], [], [], []
    zs = [lo + (k + 0.5) * pitch for k in range(ROWS)]
    for z in zs:
        for sign in (-1, 1):
            frames.append(
                S.box(
                    1.46,
                    1.5,
                    *sorted((sign * 0.33, sign * 1.50 * RACK_Y)),
                    z - 0.39,
                    z + 0.39,
                )
            )
            straps.append(S.box(1.47, 1.5, -0.33, 0.33, *sorted((z + sign * 0.37, z + sign * 0.39))))
        panels.append(S.box(1.485, 1.50, -0.33, 0.33, z - 0.37, z + 0.37))
        lights.append(S.box(1.452, 1.46, -0.373, -0.334, z - 0.08, z + 0.08))
    yield _part(
        "access",
        "Individual 660 × 740 mm access frames",
        "racks",
        "ca-frames",
        _radial(S.merge(frames + straps)),
        "Clear passage to the 3 m trunk from each shelf. Clean cells are open.",
    )
    yield _part(
        "waste",
        "Sealed return bins, empty on departure",
        "racks",
        "ca-liner",
        _radial(S.merge(panels), DIRTY),
        "Three banks per barrel held below cabin pressure. Dock the closed red transfer case before opening a split lid.",
    )
    yield _part(
        "rack-lights",
        "Cell locator lights",
        "racks",
        "ca-light",
        _radial(S.merge(lights)),
        "One locator per shelf. Amber doors take double-bagged solids only.",
        tag="illustrative",
    )
    row = _pack_row()
    # Seat each pack on the physical shelf and lift to the hatch center for extraction.
    stack = S.merge(S.place(row, (0, 0, z - 0.39 + PACK_H / 2)) for z in zs)
    yield _part(
        "goods",
        "Soft supplies in individual packs",
        "stores",
        "ca-clean",
        _radial(stack, CLEAN),
        "Extra bedding, clothing, hygiene and filters. Kept separate from service, shelter and surface payloads.",
        claims=[
            (
                "Inventory",
                f"{len(CLEAN) * ROWS * sum(c for c, _ in RANKS)} packs per barrel",
                "derived",
                "Count of closed pack solids",
            )
        ],
    )
    # The isolated side of the rack has the same handling envelope as the clean side.
    # Its empty volume is counted in the ledger, not rendered as future stores.
    # Rails straddle the seams, leaving enough room for a full-width lid
    # to withdraw radially. Tie both guides to the magazine floor.
    tracks = S.merge(
        [
            S.box(1.473, 1.54, -0.04, 0.04, STORE - 0.06, STORE - D.DECK_T),
            *[S.box(1.428, 1.473, y - 0.015, y + 0.015, STORE - 1.75, HEAD) for y in (-0.018, 0.018)],
        ]
    )
    yield _part(
        "tracks",
        "Two axial guides, clean and isolated",
        "racks",
        "ca-frames",
        _radial(tracks, (15, 255)),
        "Run to the watch deck. The sealed case stays on its own guide.",
    )
    cart = S.merge(
        [
            S.box(0.871, 1.35, -0.247, 0.247, -0.37, -0.35),
            S.box(0.871, 1.35, -0.247, 0.247, 0.35, 0.37),
            S.box(0.85, 0.871, -0.247, 0.247, -0.37, 0.37),
        ]
    )
    for kind, angle, z, mat in (
        ("clean", 15, zs[4], "ca-frames"),
        ("return", 255, zs[1], "ca-liner"),
    ):
        case = cart
        if kind == "return":
            case = S.merge(
                [
                    case,
                    S.box(1.33, 1.35, -0.247, 0.247, -0.35, 0.35),
                    *[S.box(0.871, 1.33, y, y + 0.018, -0.35, 0.35) for y in (-0.247, 0.229)],
                ]
            )
        yield _part(
            "lift-" + kind,
            "Guided trolley · " + kind,
            "racks",
            mat,
            S.place(S.place(case, (0.078, 0, z)), turn_deg=angle),
            "Coast-only handoff. The sealed trolley case unclips, mates to the locker and returns closed.",
        )


def _adapter():
    # A spherical cap with an axial aperture. In section the inner and outer
    # curves are 7 mm apart along z. Use the thinnest normal section for stress.
    shell_t, head_t = 0.005, DOME_T
    yield _part(
        "shell",
        "Cabin extension and storage pressure shell",
        "dock",
        "aluminium-lithium 2195",
        _ring(4.5 - shell_t, 4.5, CUTOFF, HEAD),
        "Steel transition at the last original ring. Bond and thermal mismatch await qualification.",
        mm=5,
    )
    # Flat weld lands on the shell and on the first seat.
    profile = [(4.5, HEAD)]
    profile += [
        (r, HEAD + math.sqrt(CENTER**2 + DOME_R0**2 - r * r) - CENTER) for r in np.linspace(DOME_R0, DOME_R1, 15)
    ]
    profile.append((BORE, HEAD + RISE))
    dome = S.revolve([(r, z + head_t) for r, z in profile] + profile[::-1], 96)
    yield _part(
        "head",
        "Dished pressure bulkhead",
        "dock",
        "aluminium-lithium 2195",
        dome,
        "Annular spherical cap terminates at a closable 1.58 m throat. Knuckle, welds and fatigue unverified.",
        mm=1000 * head_t,
    )
    # A thin load cylinder, outside the cap from crown to room rim. At the
    # shoulder the cap and adapter share end and radial faces, never volumes.
    frame = _ring(4.50, 4.504, HEAD, HEAD + 3.78)
    yield _part(
        "adapter",
        "Outer load skirt",
        "dock",
        "ca-frames",
        frame,
        "Barrel carries axial load and the shoulder frame carries docking moments.",
        mm=4,
    )
    shoes = S.merge(
        [
            _ring(4.28, 4.50, HEAD + 0.175, HEAD + 0.20),
            _ring(2.89, 3.11, HEAD + 3.60, HEAD + 3.63),
        ]
    )
    yield _part(
        "shoes-dock",
        "Docking thrust rings",
        "dock",
        "ca-frames",
        shoes,
        "Diagonal braces deliver the radial beam reactions to the pressure head perimeter.",
    )
    # Shearing the section keeps the tube ends flush to both horizontal rings.
    v, f = _ring(STRUT_R - STRUT_T, STRUT_R, 0, STRUT_DZ, 24)
    v[:, 0] += 3 + STRUT_DR * (1 - v[:, 2] / STRUT_DZ)
    v[:, 2] += HEAD + 0.20
    yield _part(
        "diagonals",
        "Twelve diagonal load struts",
        "dock",
        "ca-frames",
        _radial((v, f)),
        "166 mm tubes, cut flush at both ends. Euler screen only. Joint fixity and shell buckling unqualified.",
        mm=STRUT_T * 1000,
    )


def _eccentric(z0, z1):
    # The offset case leaves a parking bay for all three sliding leaves.
    return S.place(S.eccentric_ring(1.90, BORE, (-TRAVEL / 2, 0), z0, z1, 96), (TRAVEL / 2, 0, 0))


def _with_guides(radius, z, thickness):
    leaf = _solid(_ring(0, radius, z, z + thickness))
    shoes = _solid(S.box(-0.12, 0.12, -0.929, 0.929, z, z + thickness))
    return _mesh(leaf + shoes)


def _vestibule():
    # All shutters retract WITHIN the pressure boundary. The bridge from the
    # outer seat to the mating flange is itself a closed sleeve through the armor.
    sheets, core = [], []
    for a, b in ((0.80, 0.86), (3.28, 3.36), (3.58, 3.63)):
        sheets += [
            _eccentric(HEAD + a, HEAD + a + 0.006),
            _eccentric(HEAD + b - 0.006, HEAD + b),
        ]
        core += [_eccentric(HEAD + a + 0.006, HEAD + b - 0.006)]
    yield _part(
        "seats",
        "Three pressure seats, double face sheets",
        "dock",
        "aluminium-lithium 2195",
        S.merge(sheets),
        "Offset cases leave a sealed parking pocket. Equalize on both sides before travel.",
        mm=6,
    )
    yield _part(
        "cores",
        "Pressure seat sandwich cores",
        "dock",
        "ca-core",
        S.merge(core),
        "Bonded 38 to 68 mm core. Edge closure, adhesive and bearing strength require testing.",
    )
    sleeve = S.place(_ring(1.90, 1.905, HEAD + 0.80, HEAD + 3.63), (TRAVEL / 2, 0, 0))
    yield _part(
        "vestibule",
        "Isolatable transfer vestibule",
        "dock",
        "aluminium 2219",
        sleeve,
        f"{GATE_Z[1] - GATE_Z[0] - 0.032:.2f} m between pressure leaves. Hold either one closed for leak checks.",
        mm=5,
    )
    # Aperture doors slide across their seats under zero pressure difference.
    # At the final stop compression dogs load the gasket (seal detail budgeted).
    leaves = S.merge(_with_guides(0.87, z, 0.032) for z in GATE_Z)
    yield _part(
        "gates",
        "Independent pressure leaves",
        "dock",
        "aluminium-lithium 2195",
        leaves,
        "Both closed on a vacant or dry berth. Do not release without two confirmed seals and an evacuated lock.",
        mm=32,
    )
    rails = []
    for y in (-0.947, 0.947):
        for a, b in ((0.86, 0.91), (3.23, 3.28), (3.36, 3.54)):
            rails.append(S.box(-0.48, 2.28, y - 0.018, y + 0.018, HEAD + a, HEAD + b))
    yield _part(
        "rails",
        "Three captive door tracks",
        "dock",
        "ca-frames",
        S.merge(rails),
        "1.80 m travel for each independent leaf. Failed drives hold the vehicle attached.",
    )
    actuators = [S.box(0.1, 1.7, 1.02, 1.24, HEAD + z, HEAD + z + 0.15) for z in (0.86, 3.13, 3.36)]
    yield _part(
        "drives",
        "Door drives and equalization block",
        "dock",
        "machinery",
        S.merge(actuators),
        "Per berth, 75 kg for independent drives, 55 kg for equalization valves, seals, dogs and manual bypass.",
        kg=130,
    )
    # Docking loads pass around the pressure shell through deep radial webs.
    web = S.merge(
        [
            S.box(0.95, 4.54, -0.005, 0.005, HEAD + 3.655, HEAD + 3.755),
            S.box(0.95, 4.54, -0.125, 0.125, HEAD + 3.63, HEAD + 3.655),
            S.box(0.95, 4.54, -0.125, 0.125, HEAD + 3.755, HEAD + 3.78),
        ]
    )
    # Trim the flange ends to the actual polygonal root and load skirt.
    web = _mesh(_solid(web) ^ _solid(_ring(0.999, 4.5, HEAD + 3.60, HEAD + 3.80)))
    yield _part(
        "beams",
        "Twelve radial I-beams",
        "dock",
        "ca-frames",
        _radial(web),
        "Two 250 × 25 mm flanges and a 10 mm web per spoke. Root bending and section capacity are screened.",
    )
    neck = S.revolve(
        [
            (BORE, HEAD + 3.63),
            (0.999, HEAD + 3.63),
            (0.999, HEAD + 3.78),
            (0.80, HEAD + 3.78),
            (0.80, Z_FACE),
            (BORE, Z_FACE),
        ],
        96,
    )
    yield _part(
        "boss",
        "Sealed throat and load boss",
        "dock",
        "aluminium 7075",
        neck,
        "A continuous neck seals the pressure passage through the armor stack.",
    )
    # Flush ring and outer clamp pockets. None project into the transfer envelope.
    land = _ring(0.80, 1.05, Z_FACE, PORT)
    # Latches have real shanks through the locating ring. Their heads and
    # two independent service paths terminate on the common mating land.
    pins = _radial(S.place(_ring(0, 0.024, Z_FACE, PORT, 16), (0.925, 0, 0)))
    sockets = _radial(S.box(0.945, 1.015, -0.07, 0.07, Z_FACE, PORT), (15, 105, 195, 285))
    ring = _mesh(_solid(land) - _solid(S.merge([pins, sockets])))
    yield _part(
        "ring",
        "Load and seal ring · 1.6 m opening",
        "dock",
        "aluminium 7075",
        ring,
        "Flush mating land from 0.80 to 1.05 m. Recesses carry twelve hardpoints and four connectors.",
    )
    yield _part(
        "latches",
        "Twelve capture hardpoints",
        "dock",
        "stainless steel 301",
        pins,
        "48 mm shanks. Positive hard capture assumed only after soft capture and seal verification.",
    )
    yield _part(
        "sockets",
        "Flush power and data pads",
        "dock",
        "ca-trim",
        sockets,
        "Four independent paths. Vehicle interface pinouts and wet-mate qualification remain open.",
    )
    ramps = D._plate(
        [
            (1.06, -0.12, Z_FACE),
            (1.41, -0.12, Z_FACE),
            (1.41, -0.12, PORT - 0.007),
            (1.20, -0.12, PORT - 0.007),
        ],
        0.24,
        (0, 1, 0),
    )
    yield _part(
        "guides",
        "Twelve recessed capture guides",
        "dock",
        "ca-trim",
        _radial(ramps),
        "Flush funnel blocks around the ring. Assumed active capture after station keeping, no passive misalignment credit.",
    )
    util = S.merge(
        [
            S.box(1.08, 1.39, -0.09, 0.09, Z_FACE, PORT - 0.016),
            S.box(1.115, 1.355, -0.045, 0.045, PORT - 0.016, PORT - 0.006),
        ]
    )
    yield _part(
        "utilities",
        "Power, data and dry-break couplers",
        "dock",
        "machinery",
        _radial(util, (15, 105, 195, 285)),
        "Four isolated service blocks linked through contact pads. Bleed dry breaks and isolate power before unlock.",
        kg=64,
    )
    lamps = S.box(1.17, 1.49, -0.044, 0.044, Z_FACE, PORT - 0.044)
    yield _part(
        "lights",
        "Acquisition and access lights",
        "dock",
        "ca-light",
        _radial(lamps, (45, 75, 135, 165, 225, 255, 315, 345)),
        "Paired bars flank the service sectors.",
        tag="illustrative",
    )


def _armor():
    # The entire nominal forward area except the r=.8 throat gets fixed
    # protection. The 0.92 m shutter overlaps the annulus by 120 mm in projection.
    for key, mat, off, t in LAYERS:
        role = {
            "backing": "Aluminium rear wall",
            "poly": "Polyethylene liner",
            "cloth": "Ceramic and aramid blanket",
            "bumper": "Outer bumper",
        }[key]
        for moving in (False, True):
            inner, outer = (0, 0.92) if moving else (0.8, R_SKIN)
            z = COVER_Z + off if moving else HEAD + 3.78 + off
            mesh = _with_guides(outer, z, t) if moving and key == "backing" else _ring(inner, outer, z, z + t)
            yield _part(
                ("cover-" if moving else "") + key,
                ("Bore shutter · " if moving else "Fixed face · ") + role,
                "armor",
                mat,
                mesh,
                "No dose or impact resistance credited. The shutter repeats all four layers inside a sealed slide case.",
                mm=1000 * t,
                claims=[
                    (
                        "Areal mass",
                        f"{MATERIALS[mat][0] * t:.2f} kg/m²",
                        "derived",
                        "Normal incidence through the nominal solid thickness",
                    )
                ],
            )
    for moving, r, z in ((True, 0.864, COVER_Z), (False, 4.54, HEAD + 3.78)):
        tubes = S.merge(
            [S.place(_ring(0.012, 0.016, z + a, z + b, 12), (r, 0, 0)) for a, b in ((0.018, 0.070), (0.078, 0.156))]
        )
        yield _part(
            ("cover-" if moving else "") + "posts",
            "Blanket standoff tubes",
            "armor",
            "aluminium 6061",
            _radial(tubes),
            "Twelve spacer pairs hold the bumper clear of the backing.",
            mm=4,
        )
    center = S.merge(
        [
            _ring(0.62, 0.69, COVER_Z + 0.158, COVER_Z + 0.164),
            S.box(-0.47, 0.47, -0.064, 0.064, COVER_Z + 0.158, COVER_Z + 0.164),
        ]
    )
    yield _part(
        "cover-target",
        "Shutter alignment target",
        "armor",
        "ca-trim",
        center,
        "A visible bar and annulus when the armored cover is centered.",
    )
    # Protective panels extend around the head and both working decks.
    yield _part(
        "side",
        "Cylindrical standoff panels",
        "armor",
        "ca-bumper",
        _ring(R_SKIN - 0.002, R_SKIN, CUTOFF, SKIN_JOINTS[-1]),
        "Aluminium, 116 mm clear of the skirt. Axial panel breaks coincide with the frame bands.",
        mm=2,
    )
    bands = S.merge(
        _ring(4.504 if z >= HEAD else 4.50, 4.620, z, z + 0.012) for z in (*SKIN_JOINTS[:-1], SKIN_JOINTS[-1] - 0.012)
    )
    yield _part(
        "bands",
        "Stand-off ring frames",
        "armor",
        "ca-frames",
        bands,
        "Frame at the cutoff, each panel joint and the forward shoulder.",
        mm=12,
    )
    felt = S.merge(_ring(4.553, 4.561, a + 0.012, b - 0.012) for a, b in itertools.pairwise(SKIN_JOINTS))
    yield _part(
        "felt",
        "Side blanket",
        "armor",
        "shield blanket",
        felt,
        "Suspended behind the panel. No credit for side protection from the stowed supplies.",
        mm=8,
    )
    # Physical joint straps and fastener heads double as a target for alignment.
    strips = S.merge(
        [
            S.box(1.63, 4.43, -0.012, 0.012, Z_FACE, Z_FACE + 0.008),
            *[
                S.place(_ring(0, 0.029, Z_FACE + 0.008, Z_FACE + 0.018, 12), (x, 0, 0))
                for x in np.arange(1.73, 4.40, 0.43)
            ],
        ]
    )
    yield _part(
        "straps",
        "Panel joints over load ribs",
        "armor",
        "ca-frames",
        _radial(strips),
        "Radial cover seams over each I-beam. Fasteners are indicative.",
        tag="illustrative",
    )
    for side, color, positions in (
        ("living", "ca-light", (-15, 15)),
        ("working", "ca-trim", (-15, 15, 45)),
    ):
        stripe = S.box(3.68, 4.28, -0.095, 0.095, Z_FACE, Z_FACE + 0.01)
        yield _part(
            "index-" + side,
            "Approach code · " + side,
            "armor",
            color,
            _radial(stripe, positions),
            "Two aqua stripes on the crew berth, three amber on freight.",
            side=side,
            tag="illustrative",
        )


def _shift(places, z_ref, x_moves=(0.0, 0.0)):
    return [(x + math.cos(math.radians(a)) * x_moves[y < 0], y, z + z_ref, a) for x, y, z, a in places]


@lru_cache(maxsize=1)
def _permanent():
    core, base = _core()
    items = [
        *_watch_deck(),
        *_stores(),
        *_adapter(),
        *_vestibule(),
        *_armor(),
        *_shoulder(),
    ]
    parts = core + [replace(p, places=_shift(p.places, base["z_crew"])) for p in items]
    goods = next(p for p in items if p.key == "ca-goods")
    goods_m3 = S.volume(goods.mesh) * len(goods.places)
    waste_m3 = len(D.PAIR) * len(DIRTY) * ROWS * S.volume(_pack_row())
    mass = sum(p.total_kg for p in parts)
    comms = {
        "top": max(p.mesh[0][:, 2].max() for p in items if p.group == "ca-comms") + base["z_crew"],
        "n_rdv": base["comms"]["n_rdv"] + 4,
    }
    dims = dict(
        base,
        comms=comms,
        goods_m3=goods_m3,
        goods_kg=goods.total_kg,
        waste_m3=waste_m3,
        waste_capacity_kg=waste_m3 * MATERIALS["ca-waste"][0],
        carrier_kg=mass,
        growth_kg=mass - base["main_kg"],
        removed_kg=base["main_kg"] - sum(p.total_kg for p in core),
        added_kg=sum(p.total_kg for p in items),
    )
    return parts, dims


@lru_cache(maxsize=8)
def build(crew_open=True, freight_open=True):
    """Both covers follow their own vehicle. Only the upper dock passes crew."""
    parts, dims = _permanent()
    result = []
    for p in parts:
        if p.key.startswith("ca-cover-") or p.key == "ca-gates":
            moves = (TRAVEL * crew_open, TRAVEL * freight_open * (p.key != "ca-gates"))
            p = replace(p, places=_shift(p.places, 0.0, moves))
        result.append(p)
    return result, dict(dims, crew_open=crew_open, freight_open=freight_open)


def _shoulder():
    """Body-fixed pointing case. Outboard dishes see opposite sky hemispheres."""
    dish, _, focal = D._dish(D.HGA_D, D.HGA_FD, 0.020)
    hub = np.array([0.0, 5.65, HEAD + 1.0])
    aim = (0.0, 1.0, 0.0)
    # Trim shoulder pads against the side panel before fitting the masts.
    cylinder = _solid(_ring(0, R_SKIN, HEAD - 1.0, HEAD + 3.9))

    def pad(mesh):
        return _mesh(_solid(mesh) - cylinder)

    mast = pad(S.tube((0, 4.5, hub[2]), (0, 5.29, hub[2]), 0.13, 0.006, 32))
    yield _part(
        "mast",
        "Outboard communication mast",
        "comms",
        "aluminium 7075",
        mast,
        "One rigid 260 mm mast on each outward shoulder, clear of the axial approaches.",
        mm=6,
    )
    bearing = S.place(_ring(0, 0.26, -0.36, -0.02), hub, axis=aim)
    yield _part(
        "gimbal",
        "Antenna gimbal",
        "comms",
        "machinery",
        bearing,
        "60 kg each from the original communication budget. Articulated sky coverage remains unverified.",
        kg=60,
    )
    yield _part(
        "dish",
        "3 m deep-space antenna",
        "comms",
        "dish composite",
        S.place(dish, hub, axis=aim),
        "One outward pointing case per side. Focal ratio 0.4. Link margin and closed-loop tracking unverified.",
        mm=20,
        claims=[
            (
                "Diameter",
                f"{D.HGA_D:.1f} m",
                "summary",
                D.FIG["high-gain dish diameter"]["source"],
            )
        ],
    )
    root = _solid(_ring(0.032, 0.036, -0.010, focal - 0.10, 24)) - _solid(dish)
    feed = S.merge([_mesh(root), _ring(0, 0.105, focal - 0.10, focal + 0.1, 32)])
    yield _part(
        "feed",
        "Feed and waveguide",
        "comms",
        "aluminium 6061",
        S.place(feed, hub, axis=aim),
        "The central waveguide reaches the nominal focus. Its feed shadows the boresight.",
    )
    # Laser and trackers get their own clear axes. None look through the HGA.
    optical = pad(S.place(_ring(0, 0.17, 3.8, 5.1, 32), (-2.03, 0, HEAD + 1.0), axis=aim))
    yield _part(
        "laser",
        "Optical terminal",
        "comms",
        "aluminium 7075",
        optical,
        "22 cm laser aperture on a separate outboard axis. 30 kg from the original terminal allocation.",
        kg=30,
    )
    rail = S.merge([pad(S.box(x - 0.12, x + 0.12, 4.1, 5.93, HEAD + 3.07, HEAD + 3.19)) for x in (-1.15, 1.15)])
    cross = S.box(-1.95, 1.95, 5.55, 5.81, HEAD + 2.91, HEAD + 3.07)
    yield _part(
        "boom",
        "Protected sensor rails",
        "comms",
        "ca-frames",
        S.merge([rail, cross]),
        "Two machine-vision channels and three trackers carried on hollow section crossbars.",
        kg=82,
    )
    trackers = []
    for i in (-1, 0, 1):
        hood = S.place(
            _ring(0.068, 0.091, -0.08, 0.31, 24),
            (1.66 * i, 5.81, HEAD + 2.99),
            axis=(i * 0.55, 1, 0),
        )
        trackers.append(_mesh(_solid(hood).trim_by_plane((0, 1, 0), 5.81)))
    yield _part(
        "trackers",
        "Three baffled star trackers",
        "comms",
        "machinery",
        S.merge(trackers),
        "Three divergent outward axes per shoulder. Lost-in-space and Sun exclusion unverified.",
        kg=15,
    )
    hoods, cameras, optics = [], [], []
    for x in (-1.15, 1.15):
        p = (x, 5.73, HEAD)
        hoods.append(S.place(_ring(0.136, 0.16, 3.19, 3.73, 32), p))
        cameras.append(S.place(_ring(0, 0.123, 3.19, 3.63, 32), p))
        optics.append(S.place(_ring(0, 0.103, 3.63, 3.65, 32), p))
    yield _part(
        "hoods",
        "Armored camera recesses",
        "comms",
        "ca-frames",
        S.merge(hoods),
        "An 80 mm recess leaves the +z boresight open. The optics themselves are exposed.",
        mm=24,
    )
    yield _part(
        "rdv",
        "Independent A/B cameras and lidar",
        "comms",
        "machinery",
        S.merge(cameras),
        "Two forward channels at every new port, plus the eight original side-port sensors.",
        kg=20,
    )
    optics.append(S.place(_ring(0, D.LASER_D / 2, 5.1, 5.13, 32), (-2.03, 0, HEAD + 1.0), axis=aim))
    yield _part(
        "apertures",
        "Gimballed terminal and camera optics",
        "comms",
        "ca-glass",
        S.merge(optics),
        "Axial sight lines remain clear even for a full-radius docked vehicle.",
        tag="illustrative",
    )


def views():
    """Body-frame inspection views. Mission state is controlled by the inspector."""
    _, d = build()
    y, z, port = D.Y_PAIR, d["z_crew"], d["port_z"]
    mid = sum(d["stores_z"]) / 2
    wa = z + WATCH
    cut = ("lengthwise", 0.0)
    exposed = ["empty", "freight"]

    def label(x, y, z, text, side="right"):
        return {"at": (x, y, z), "text": text, "side": side}

    result = [
        {
            "key": "berths",
            "label": "Protected berths",
            "missions": ["empty"],
            "target": (0, 0, port - 1.2),
            "eye": (-18, 2, port + 34),
            "cut": None,
            "up": (0, 1, 0),
            "labels": [
                label(0, y, port - 0.44, "Crew · sealed", "left"),
                label(0, -y, port - 0.44, "Freight · sealed"),
            ],
            "note": f"Both landers away. Each closed bore has its own sliding four-layer shield and two pressure gates. "
            f"The fixed face stack provides {AREA_KG_M2:.1f} kg/m² even with stores depleted. "
            "Impact resistance and dose reduction remain unverified.",
        },
        {
            "key": "carrier-cutaway",
            "label": "Living and working ships",
            "target": (0, 0, z + 26),
            "eye": (-53, 0, z + 26),
            "cut": cut,
            "labels": [
                label(0, y + 2.4, z + 16, "32 cabins", "left"),
                label(0, -y - 2.0, mid, "Working ship stores"),
            ],
            "note": "The living ship is above the working ship. Both original docking nodes, cross passages and storm shelter remain. "
            "The last full rooms lead to protected watch decks and 6.5 m magazines.",
        },
        {
            "key": "transfer",
            "label": "Transfer vestibule",
            "target": (0, y, port - 2.2),
            "eye": (-8.5, y + 0.7, port - 1.0),
            "cut": cut,
            "labels": [
                label(0.65, y + 0.4, port - 0.53, "Armor shutter"),
                label(0.24, y + 0.7, port - 3.13, "Inner pressure gate", "left"),
            ],
            "note": "Only a verified crew hard mate allows the pressure gates to open. "
            "A dry cargo connection keeps both closed. Equalize, seal and leak-test before release. "
            "The 1.80 m slides and lock are proposals awaiting qualification.",
        },
        {
            "key": "command",
            "label": "Protected command deck",
            "target": (0, y, wa + 1),
            "eye": (-2, y + 0.2, wa + 17.3),
            "up": (0, 1, 0),
            "cut": ("across", wa + 2.36),
            "labels": [
                label(0, y + 3.75, wa + 1.1, "Command · dual feeds"),
                label(-2.51, y - 2.52, wa + 1.9, "Washrooms", "left"),
            ],
            "note": "Five stations with redundant camera paths share the last occupied level with six washrooms. "
            "The working ship has the observation gallery and receiving lockers at this level.",
        },
        {
            "key": "shoulders",
            "label": "Protected shoulder",
            "missions": exposed,
            "target": (0, y + 5.2, port - 2.5),
            "eye": (-6.2, y + 14.1, port + 2.45),
            "cut": None,
            "up": (0, 0, 1),
            "labels": [
                label(-1.15, y + 5.73, port - 0.35, "Camera and lidar", "left"),
                label(0.73, y + 5.80, port - 3.4, "3 m dish"),
            ],
            "note": "Two forward camera paths per berth remain clear of the 5.45 m approach cylinder. "
            "Each outward mast carries a dish, laser and three trackers. Pointing range and link margins are unverified.",
        },
    ]
    for sign, key, title in ((1, "upper", "Living"), (-1, "lower", "Working")):
        result.append(
            {
                "key": "stores-" + key,
                "label": title + " ship stores",
                "target": (0, sign * y, mid),
                "eye": (-15.5, sign * (y + 0.6), mid + 2.0),
                "cut": cut,
                "labels": [
                    label(0.2, sign * (y + 2.42), mid + 0.51, "Clean packs", "left"),
                    label(0.25, sign * (y - 1.49), mid - 0.33, "Sealed waste cells"),
                    label(0.1, sign * y, mid - 1.0, "3 m transfer well"),
                ],
                "note": f"Per section, {d['goods_m3'] / 2:.2f} m³ of soft goods in nine banks "
                f"and {d['waste_m3'] / 2:.2f} m³ of empty waste cells in three isolated banks. "
                "Hand-guided trolleys run on separate rails. Service and shelter stores are additional.",
            }
        )
    return result


def stores_at(day, *, crew=D.CREW, soft_yield=0.50, service_yield=0.09):
    """Mass-conserving material flows. Rates are sensitivity assumptions.

    A full manifest supplies 32 over 365 days. Retain all noncompacted mass
    (wash, recycling and respiratory streams) in the vehicle budget. No
    unearned performance credit from consumables, evaporation or venting.
    """
    if not 0 <= crew <= D.CREW or not 0 <= day or not all(0 <= v <= 1 for v in (soft_yield, service_yield)):
        raise ValueError("Invalid time, occupancy or solids fraction")
    _, d = _permanent()
    fraction = day * crew / (365 * D.CREW)
    drawn = min(1.0, fraction)
    soft, service = d["goods_kg"], d["svc"]["supplies_kg"]
    waste = drawn * (soft * soft_yield + service * service_yield)
    volume = waste / MATERIALS["ca-waste"][0]
    return {
        "day": day,
        "occupants": crew,
        "soft_kg": (1 - drawn) * soft,
        "service_kg": (1 - drawn) * service,
        "reserve_kg": d["haven"]["supplies_kg"],
        "waste_kg": waste,
        "waste_m3": volume,
        "spare_m3": d["waste_m3"] - volume,
        "other_retained_kg": drawn * (soft + service) - waste,
        "shortage_kg": max(fraction - 1.0, 0.0) * (soft + service),
        "covered": fraction <= 1.0 and volume <= d["waste_m3"],
    }


def load_screen(mass_kg=150_000.0, axial=0.5, lateral=0.025):
    """Conservative per-berth case. Combine unlike peak loads in absolute value.

    A 0.10 m/s final approach and an 80 mm stopping stroke give the peak
    triangular arrest load, mv²/s. For an evenly spaced bolt group under
    moment M the leading fastener adds 2M/(N r). Treat each radial member
    as a cantilever to its diagonal brace. No finite-element or joint credit.
    """
    if min(mass_kg, axial, lateral) < 0:
        raise ValueError("Use nonnegative mass and acceleration magnitudes")
    pressure = D.CABIN_PA
    preload = math.pi * 0.80**2 * pressure
    arrest = mass_kg * 0.10**2 / 0.08
    normal = preload + arrest + mass_kg * axial
    moment = mass_kg * (0.35 * axial + 8 * lateral)
    maximum = 1.50 * (normal + 2 * moment / 0.925) / len(SECTORS)
    section = (0.250 * 0.15**3 - 0.240 * 0.10**3) / 12
    bending = maximum * (3 - 0.999) * 0.075 / section
    length = math.hypot(STRUT_DR, STRUT_DZ)
    cosine = STRUT_DZ / length
    # The tube's elliptical cut normal to its axis shrinks the lesser
    # second moment by cos³. Halve pin-ended Euler for a screening allowance.
    inertia = math.pi / 4 * (STRUT_R**4 - (STRUT_R - STRUT_T) ** 4) * cosine**3
    euler = 0.5 * math.pi**2 * 69e9 * inertia / length**2
    thrust = maximum / cosine
    radius = math.hypot(CENTER, DOME_R0)
    cap = pressure * radius / (2 * DOME_T * CENTER / radius)
    hoop = pressure * 4.5 / 0.005
    gate = 0.75 * pressure * BORE**2 / 0.032**2
    seat = pressure * 1.9**2 / (8 * 0.006 * (0.05 - 0.006))
    pin = maximum / (math.pi * 0.024**2)
    return {
        "mass_kg": mass_kg,
        "axial_ms2": axial,
        "lateral_ms2": lateral,
        "pressure_n": preload,
        "capture_n": arrest,
        "total_n": normal,
        "eccentric_nm": moment,
        "peak_hardpoint_n": maximum,
        "pin_shear_mpa": pin / 1e6,
        "beam_mpa": bending / 1e6,
        "brace_n": thrust,
        "brace_euler_n": euler,
        "hoop_mpa": hoop / 1e6,
        "dome_mpa": cap / 1e6,
        "shutter_mpa": gate / 1e6,
        "seat_mpa": seat / 1e6,
        "screening_margin": min(euler / thrust, 200e6 / max(bending, hoop, cap, gate, seat), 100e6 / pin) - 1,
        "qualified": False,
    }


def _shadows(parts, d):
    # Continuous rim version of D.shadow_clearance_m. The projected core is
    # a disk; add its projected radius to the projected center separation.
    sh, z_core = d["shield"], sum(d["z_core"]) / 2
    vertices = np.vstack([v for p in parts for v, _ in placed(p)])
    k = ((sh["z"] - z_core) / (vertices[:, 2] - z_core))[:, None]
    clearance = np.inf
    for x, y, *_ in d["mounts"]:
        projected = (1 - k) * [x, y] + k * vertices[:, :2]
        center = (1 - sh["shift"] / D.ENGINE_CIRCLE) * np.array([x, y])
        rim = np.linalg.norm(projected - center, axis=1) + (1 - k.ravel()) * d["core_r"]
        clearance = min(clearance, sh["r"] - rim.max())
    return float(clearance)


def report():
    """JSON-safe ledger for the local review generator."""
    parts, d = build(False, False)
    add = [p for p in parts if p.key.startswith("ca-")]
    face_mass = sum(p.total_kg for p in add if p.key in {"ca-" + name for name, *_ in LAYERS})
    shutter_mass = sum(p.total_kg for p in add if p.key.startswith("ca-cover-"))
    years = [stores_at(day) for day in (0, 90, 180, 270, 365, 540)]
    node_margin = min(
        math.hypot(hole[0], hole[1] - y) - hole[-1] - 5.45
        for hole in D.HOLES["node-armor"]
        for y in (D.Y_PAIR, -D.Y_PAIR)
    )
    return {
        "mass_kg": {
            "main": d["main_kg"],
            "removed": d["removed_kg"],
            "added": d["added_kg"],
            "departure": d["carrier_kg"],
            "additions": {group: sum(p.total_kg for p in add if p.group == group) for group, _ in GROUPS},
        },
        "stores": {
            "goods_m3": d["goods_m3"],
            "waste_m3": d["waste_m3"],
            "rated_waste_kg": d["waste_capacity_kg"],
            "utilization": (d["goods_m3"] + d["waste_m3"]) / (2 * STORAGE_LEN * math.pi * (4.05**2 - 1.35**2)),
            "compacted_fractions": {"soft": 0.5, "service": 0.09},
            "timeline": years,
            "overfill_case": stores_at(365, soft_yield=0.60),
        },
        "protection": {
            "fixed_face_kg": face_mass,
            "armored_slides_kg": shutter_mass,
            "loaded_kg_m2": AREA_KG_M2,
            "depleted_kg_m2": AREA_KG_M2,
            "face_area_m2": 2 * math.pi * R_SKIN**2,
            "bare_throat_fraction": (0.8 / R_SKIN) ** 2,
            "closed_fraction": 1.0,
            "verified_impact": False,
            "verified_dose": False,
        },
        "sightlines": {
            "min_shadow_margin_m": _shadows(add, d),
            "node_to_approach_m": node_margin,
            "camera_to_approach_m": math.hypot(1.15, 5.73) - 0.103 - 5.45,
            "inherited_mesh_apertures": sum(map(len, D.HOLES.values())),
        },
        "loads": {
            "loaded": load_screen(),
            "empty": load_screen(0),
            "overload": load_screen(300_000.0),
        },
    }
