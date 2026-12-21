"""Drover's uncrewed freight lander. All coordinates are local and upright.

+x is the unloading direction, z=0 is terrain. The open-sided load path is
independent of the pressure vessels. Only the removable canisters are rated
for pressure. The carrier's own door stays shut at the dry service coupling.

See docs/drover-heavy/freight.md for the design checks and outstanding gates.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from functools import lru_cache
from itertools import pairwise, product
from math import atan2, ceil, degrees, hypot, pi, radians, tan

import numpy as np

from . import heavy_rigging, heavy_rover
from . import solids as S
from .heavy_rigging import FAIRLEAD_Z, LINE_R, WINCH_N
from .parts import MATERIALS, Part

GROUPS = [
    ("fr-frame", "Freight · load frame and shutters"),
    ("fr-pods", "Freight · methalox pods and engines"),
    ("fr-entry", "Freight · disposable entry shield"),
    ("fr-lift", "Freight · travelling lift"),
    ("fr-rover", "Freight · uncrewed rover"),
    ("fr-crates", "Freight · equipment sleds"),
    ("fr-bags", "Freight · sealed bag racks"),
]
MATERIALS.update(
    {
        "fr-alloy": (2700, "#b3c2cb", "Assumed aluminium alloy"),
        "fr-spar": (2700, "#415366", "Anodized aluminium, assumed"),
        "fr-sandwich": (160, "#d3d9db", "Skin and core average, assumed 16 kg/m² per 100 mm"),
        "fr-track": (500, "#526576", "Assumed open channel and distributed electric drive"),
        "fr-kapton": (55, "#bd803f", "Assumed insulated jacket and straps"),
        "fr-belt": (1200, "#285b67", "Assumed composite tank bands"),
        "fr-hot": (8300, "#65574f", "Assumed nickel alloy chamber and bell"),
        "fr-paint": (780, "#ffad38", "Assumed composite caution markings and locator strips"),
        "fr-lamp": (1200, "#b0fbff", "Assumed encapsulated status lights"),
        "fr-fluid": (1140, "#4eb2e5", "Liquid oxygen, assumed loading density"),
        "fr-fuel": (420, "#d69d67", "Liquid methane, assumed loading density"),
        "fr-bellows": (450, "#494b52", "Entry system allocation by area, packed volume shown"),
        "fr-ceramic": (200, "#352f30", "Flexible thermal protection, budgeted by area"),
        "fr-line": (4100, "#b6c9d5", "Braided steel, assumed effective density"),
        "fr-cask": (2700, "#97c1bc", "Assumed aluminium bag canisters"),
        "fr-crate": (260, "#be7138", "Assumed composite equipment cases"),
        "fr-stock": (900, "#f0dbac", "Water-rich sealed ration bags, mass specified by fill"),
        "fr-load": (1150, "#376b74", "Dense surface machinery, budgeted by manifest"),
        "fr-gas": (180, "#81bfd4", "Compressed nitrogen, inventory by bottle allowance"),
        "fr-pad": (240, "#263848", "Assumed cellular crush pads and sliding sole plates"),
    }
)

HEIGHT = 5.45
EDGE = 3.98
FLOOR = 1.30
LANE = 1.30  # clear half-width at the shutter
LIFT_HALF = 2.05
LIFT_T = 0.070
TOE = 0.40
PARK = 1.50
OUT = EDGE + LIFT_HALF
CLEAR = 1.30  # stroke of each hung leaf
G = 3.71  # assumed local acceleration, m/s²
SIDES = (-1, 1)
QUADS = tuple(product(SIDES, repeat=2))
FEET = [(sx * 3.68, sy * 2.90) for sx, sy in QUADS]
ENGINE_X = (-2.25, -0.95, 0.95, 2.25)
ENGINES = [(x, sy * 3.40, 1.08) for x, sy in product(ENGINE_X, SIDES)]
THRUST = 150_000
GIMBAL = 8.0
EXIT_R = 0.335
EXIT_Z = 0.35
PROPELLANT = 22_000
MIX = 3.5
RESERVE = 0.08
ENTRY_D = 22.0
ENTRY_SKIN = 12 * pi * (ENTRY_D / 2) ** 2
ENTRY_MOUNT = 250.0
TANK_R = 1.18
TANK_T = 0.004
HEAD = 0.60
BOTTOM, TOP = 1.93, 4.30  # cylindrical section
BAG_R = 0.28
BAG_T = 0.002
BAG_P = 100_000.0
BAG_KG = 50
RACKS = 10
CANS = 6
BAGS_PER_CAN = 2
BAGS = RACKS * CANS * BAGS_PER_CAN
CRATES = 2
MACHINE_KG = 4500
ROVER_KG = heavy_rover.MASS_KG
USEFUL = ROVER_KG + MACHINE_KG * CRATES + BAG_KG * BAGS
RACK_PITCH = 1.33
RACKS_PER_LIFT = int(2 * LIFT_HALF / RACK_PITCH)
BAG_TRIPS = ceil(BAGS / (RACKS_PER_LIFT * CANS * BAGS_PER_CAN))
BEAM_W, BEAM_H, BEAM_T = 0.18, 0.30, 0.012
FIG = {}


def _figure(name, value, unit, evidence, tag="assumed"):
    FIG["Freight · " + name] = {"value": value, "unit": unit, "tag": tag, "source": evidence}


_figure("useful load", USEFUL, "kg", "Rover + machinery in two sleds + sealed bag contents", "derived")
_figure("bag count", BAGS, "bags", "Ten racks × six canisters × two bags", "derived")
_figure("bag trips", BAG_TRIPS, "cycles", "Ceiling of bags divided by the bags on three racks", "derived")
_figure("canister pressure", BAG_P, "Pa", "Working differential, proof tests outstanding")
_figure("line rating", WINCH_N, "N", "Per braked hoist at rated line speed")
_figure("engine thrust", THRUST, "N", "Per gimballed engine at full throttle")
_figure("initial methalox", PROPELLANT, "kg", "Flight screening load, 3.5 oxygen to methane by mass")
_figure("shield diameter", ENTRY_D, "m", "Disposable inflatable decelerator, no qualification assumed")
_figure("thermal system", ENTRY_SKIN, "kg", "12 kg/m² of projected area, excluding release assembly", "derived")


def _part(key, name, group, mat, mesh, *, xyz=None, kg=None, mm=None, claims=()):
    """kg is a loading or equipment budget per occurrence. Otherwise integrate the solid."""
    records = list(claims)
    if kg is not None:
        records.append(("Allocated mass per copy", f"{kg:,.2f} kg", "assumed", "Freight design budget"))
    if mm is not None:
        records.append(("Wall or skin", f"{mm:g} mm", "assumed", "Preliminary sizing"))
    p = Part("fr-" + key, name, "fr-" + group, "fr-" + mat, mesh, "assumed", records, mm, mass_kg=kg)
    if xyz is not None:
        p.places = [(*q, 0.0) for q in xyz]
    return p


def _ring(r, z0, z1, bore=0.0, n=32):
    return S.revolve([(bore, z0), (r, z0), (r, z1), (bore, z1)], n)


def _box(x, y, w, d, lo, hi):
    return S.box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, lo, hi)


def _through_roof():
    """Transform only the outer loop of an annulus to the rectangular hull."""
    v, f = S.eccentric_ring(1.4, 0.80, (0, 0), 4.34, 4.48)
    for i in (0, 128):
        loop = v[i : i + 64, :2]
        loop *= np.array([EDGE, 2.02]) / np.abs(loop).max(axis=1)[:, None]
    return v, f


def _frame():
    bits = []

    def add(key, name, mat, mesh, **kw):
        bits.append(_part(key, name, "frame", mat, mesh, **kw))

    add("deck", "Cross-tied cargo floor", "sandwich", _box(0, 0, EDGE * 2, 4.04, 1.16, 1.28))
    add(
        "rails",
        "Flush induction rails and magnetic storm locks",
        "track",
        S.merge(_box(0, y * s, 2 * EDGE, 0.36, 1.28, FLOOR) for y, s in product((0.84, 1.59), SIDES)),
    )
    strips = [(-2.02, -1.77), (-1.41, -1.02), (-0.66, 0.66), (1.02, 1.41), (1.77, 2.02)]
    add(
        "aisle",
        "Transverse roller transfer surface",
        "sandwich",
        S.merge(S.box(-EDGE, EDGE, a, b, 1.28, FLOOR) for a, b in strips),
    )
    add(
        "walls",
        "Insulated service trunks and solid rear partition",
        "sandwich",
        S.merge(
            [
                *(_box(0, s * 2.0, EDGE * 2, 0.04, FLOOR, 4.34) for s in SIDES),
                S.box(-EDGE, -3.91, -1.98, 1.98, FLOOR, 4.34),
                *(_box(3.95, s * 1.64, 0.06, 0.68, FLOOR, 4.34) for s in SIDES),
            ]
        ),
    )
    add("roof", "Load-spreading ceiling around service bore", "sandwich", _through_roof())
    add(
        "coupling",
        "F2 · uncrewed dry coupling",
        "spar",
        S.revolve(
            [
                (0.80, 4.48),
                (1.30, 4.48),
                (1.30, 4.55),
                (0.838, 4.77),
                (0.838, 5.32),
                (1.05, 5.36),
                (1.05, HEIGHT),
                (0.80, HEIGHT),
            ],
            64,
        ),
        kg=575,
        claims=[("Clear bore", "1.56 m", "assumed", "Carrier gate locked during freight operations")],
    )
    add("seal", "Amber coupling identification band", "paint", _ring(0.86, 5.19, 5.28, 0.838, 64))
    add(
        "studs",
        "Roof coupling hold-downs",
        "alloy",
        S.merge(
            S.place(_ring(0.03, 4.48, 4.54, n=8), (1.347 * np.cos(a), 1.347 * np.sin(a), 0))
            for a in np.arange(16) * pi / 8
        ),
    )
    add(
        "ribs",
        "Portal frames aligned to stowage stations",
        "track",
        S.merge(_box(sx * x, 0, 0.10, 3.96, 4.48, 4.56) for sx, x in product(SIDES, (1.43, 2.86, 3.87))),
    )
    add(
        "roof-panels",
        "Segmented thermal blankets",
        "kapton",
        S.merge(_box(sx * x, 0, w, 3.86, 4.48, 4.51) for sx in SIDES for x, w in ((2.145, 1.30), (3.365, 0.88))),
    )
    add(
        "utility",
        "Battery, navigation, remote handling and radio packs",
        "belt",
        S.merge(_box(sx * 0.64, sy * 1.67, 1.16, 0.60, 4.48, 4.77) for sx, sy in QUADS),
        kg=920,
        claims=[("Power", "4 × 15 kWh", "assumed", "Battery and bus, no recharge assumed")],
    )
    add(
        "beacon",
        "Optical beacons and surface radio radomes",
        "lamp",
        S.merge(S.place(_ring(0.115, 4.77, 4.94, n=16), (sx * 0.88, sy * 1.67, 0)) for sx, sy in QUADS),
    )
    add(
        "sidebeam",
        "Outboard engine beds",
        "sandwich",
        S.merge(_box(0, s * 3.15, 5.82, 2.26, 1.13, FLOOR) for s in SIDES),
    )
    add(
        "strakes",
        "Outboard thrust frames and supply gallery",
        "track",
        S.merge(_box(0, s * 3.44, 5.82, 1.20, 1.08, 1.13) for s in SIDES),
    )
    # Four compression legs reach the corners without crossing the plume or utility lane.
    feet = [(x, y, 0) for x, y in FEET]
    add(
        "shoes",
        "Crushable pad and flared shoe",
        "pad",
        S.revolve(
            [
                (0, 0),
                (0.54, 0),
                (0.56, 0.055),
                (0.44, 0.13),
                (0.26, 0.15),
                (0, 0.15),
            ],
            20,
        ),
        xyz=feet,
    )
    add("pistons", "Four independent levelling pistons", "alloy", _ring(0.141, 0.15, 0.62, 0.122), xyz=feet)
    add("flange", "Piston heads and damper seats", "alloy", _ring(0.196, 0.60, 0.62, 0.141), xyz=feet)
    add("oleo", "Touchdown dampers", "spar", _ring(0.205, 0.62, 1.03, 0.183), xyz=feet)
    add("cuffs", "Landing gear witness bands", "paint", _ring(0.216, 0.74, 0.815, 0.205), xyz=feet)
    add(
        "outriggers",
        "Box-section landing outriggers",
        "track",
        S.merge(
            [
                *(_box(x, y, 0.54, 1.15, 1.03, 1.16) for x, y in FEET),
                *(_box(x, sy * 2.1725, 0.54, 0.305, 1.03, 1.16) for x, sy in product((-3.68, 3.68), SIDES)),
                *(_box(sx * 3.16, sy * 2.9, 0.5, 0.48, 1.08, 1.16) for sx, sy in QUADS),
            ]
        ),
    )
    add(
        "brackets",
        "Leg cheek plates",
        "spar",
        S.merge(
            _box(x + s * 0.20, sy * 2.455, 0.029, 0.87, 1.16, 2.03)
            for (x, y), s in product(FEET, SIDES)
            for sy in [np.sign(y)]
        ),
    )
    add(
        "pins",
        "Removable outrigger lock pins",
        "paint",
        S.merge(
            S.place(_ring(0.045, 0, 0.018, n=8), (x + np.sign(x) * 0.2145, np.sign(y) * b, z), axis=(np.sign(x), 0, 0))
            for x, y in FEET
            for b, z in ((2.17, 1.30), (2.75, 1.30), (2.17, 1.88), (2.75, 1.88))
        ),
    )
    add("lights", "Corner status lamps", "lamp", S.merge(_box(x, y, 0.36, 0.10, 1.16, 1.235) for x, y in FEET))
    add(
        "shutter-rail",
        "Twin shutter runners above the clear opening",
        "track",
        S.box(EDGE, 4.13, -2.61, 2.61, 4.34, 4.48),
    )
    return bits


def _profile(offset):
    r = TANK_R + offset
    return [*S.ellipse_dome(r, HEAD + offset, BOTTOM, False, n=8), *S.ellipse_dome(r, HEAD + offset, TOP, True, n=8)]


def _fill(volume):
    """Stop a settled fill at the exact liquid level in the faceted lower dome or barrel."""
    curve = _profile(-TANK_T)
    cut = [curve[0]]
    for (a, z), (b, end) in pairwise(curve):

        def swept_volume(u, a=a, b=b, end=end, z=z):
            r = a + (b - a) * u
            return pi / 3 * (a * a + a * r + r * r) * (end - z) * u

        if volume <= swept_volume(1):
            lo, hi = 0.0, 1.0
            for _ in range(48):
                u = (lo + hi) / 2
                if swept_volume(u) < volume:
                    lo = u
                else:
                    hi = u
            z += u * (end - z)
            return S.revolve(cut + [(a + u * (b - a), z), (0, z)], 32)
        volume -= swept_volume(1)
        cut.append((b, end))
    raise ValueError("Freight tank overfilled")


def rcs():
    """Opposed transverse nitrogen jets. Inhibited near the carrier and during unloading."""
    jets = []
    for sx, sy in QUADS:
        for z in (2.24, 3.98):
            for axis, point in (((sx, 0, 0), (sx * 3.65, sy * 2.32, z)), ((0, sy, 0), (sx * 3.40, sy * 2.52, z))):
                exit_xyz = tuple(p + 0.14 * a for p, a in zip(point, axis))
                jets.append({"origin": exit_xyz, "axis": axis, "length": 1.50, "exit_r": 0.044})
    return {"propellant_kg": 65.0, "isp_s": 65.0, "thrust_n": 120.0, "jets": jets}


def _attitude():
    data = rcs()
    tanks = [(sx * 3.4, sy * 2.23, 0) for sx, sy in QUADS]
    ends = [(x, np.sign(y) * 2.27, z) for x, y, _ in tanks for z in (2.24, 3.98)]
    # Equipment allocations include the isolation valves and insulated mounting saddles.
    cover = S.revolve(
        [(0, 2.36), (0.182, 2.36), (0.182, 3.86), (0, 3.86), (0, 3.82), (0.165, 3.82), (0.165, 2.40), (0, 2.40)], 24
    )
    nozzle = S.revolve(
        [(0.009, -0.14), (0.044, -0.14), (0.026, -0.075), (0.047, 0), (0.044, 0), (0.016, -0.076), (0.009, -0.09)], 16
    )
    return [
        _part("bottles", "Protected nitrogen bottles", "pods", "belt", cover, xyz=tanks, kg=14),
        _part(
            "bands-rcs",
            "Bottle inspection stripes",
            "pods",
            "paint",
            S.merge(_ring(0.184, z, z + 0.05, 0.182, 24) for z in (2.55, 3.56)),
            xyz=tanks,
        ),
        _part(
            "gas",
            "Terminal attitude reserve",
            "pods",
            "gas",
            _ring(0.165, 2.40, 3.82, n=24),
            xyz=tanks,
            kg=data["propellant_kg"] / len(tanks),
            claims=[
                ("Mission allowance", "Held through landing", "assumed", "Terminal trim only, no main burn credit")
            ],
        ),
        _part(
            "controls",
            "Twin valve and mount blocks",
            "pods",
            "spar",
            _box(0, 0, 0.50, 0.50, -0.12, 0.12),
            xyz=ends,
            kg=4,
        ),
        _part(
            "rcs",
            "Cold-gas roll, pitch and yaw control",
            "pods",
            "alloy",
            S.merge(S.place(nozzle, j["origin"], axis=j["axis"]) for j in data["jets"]),
            kg=7,
            claims=[
                (
                    "Thrust per valve",
                    f"{data['thrust_n']:g} N",
                    "assumed",
                    "Transverse attitude correction. Inhibited while docked.",
                )
            ],
        ),
    ]


def _pods(full):
    pods = []

    def add(key, name, mat, mesh, **kw):
        pods.append(_part(key, name, "pods", mat, mesh, **kw))

    tanks = [(sx * 1.405, sy * 3.335, 0.0) for sx, sy in QUADS]
    add(
        "tank",
        "Dished 4 mm methalox vessels",
        "alloy",
        S.revolve(_profile(0) + _profile(-TANK_T)[::-1], 32),
        xyz=tanks,
        mm=TANK_T * 1000,
    )
    add(
        "quilt",
        "Insulated propellant jackets",
        "kapton",
        S.revolve(_profile(0.025) + _profile(0)[::-1], 32),
        xyz=tanks,
        mm=25,
    )
    add("saddle", "Tank support skirts", "spar", _ring(1.223, FLOOR, BOTTOM + 0.06, 1.205), xyz=tanks)
    add(
        "bands",
        "Load-spreading tank hoops",
        "belt",
        S.merge(_ring(1.224, z, z + 0.082, 1.205) for z in (2.01, 3.075, 4.18)),
        xyz=tanks,
    )
    add("drivers", "Recessed isolation and feed blocks", "track", _ring(0.215, 4.925, 5.10), xyz=tanks, kg=48)
    add(
        "manifold",
        "Redundant feed and pressurization manifold",
        "spar",
        S.merge(_box(0, s * 3.335, 0.28, 0.48, FLOOR, 4.77) for s in SIDES),
        kg=475,
        claims=[("Routing", "Paired crossfeed", "illustrative", "Final pipe routing and valves pending")],
    )
    fluid_keys = []
    for tag, name, mat, fraction, side in (
        ("oxygen", "Oxygen", "fluid", MIX / (MIX + 1), 1),
        ("methane", "Methane", "fuel", 1 / (MIX + 1), -1),
    ):
        twin = [(x, y, z) for x, y, z in tanks if x * y * side > 0]
        key = tag if full else tag + "-reserve"
        fluid_keys.append("fr-" + key)
        kg = PROPELLANT * (1 if full else RESERVE) * fraction / len(twin)
        add(
            key,
            name + (" load" if full else " residual"),
            mat,
            _fill(kg / MATERIALS["fr-" + mat][0]),
            xyz=twin,
            claims=[("Fill", f"{kg:.1f} kg per vessel", "derived", "Settled surface at design density")],
        )
        add(tag + "-cap", name + " valve covers", "lamp" if side == 1 else "paint", _ring(0.183, 5.10, 5.15), xyz=twin)
    # Room above the chamber for the full ±8° gimbal sweep.
    add(
        "bell",
        "150 kN variable-thrust landing engines",
        "hot",
        S.revolve(
            [
                (0.322, EXIT_Z),
                (EXIT_R, EXIT_Z),
                (0.265, 0.54),
                (0.11, 0.79),
                (0.079, 0.83),
                (0.079, 0.86),
                (0.151, 0.94),
                (0.151, 1.035),
                (0.136, 1.035),
                (0.136, 0.95),
                (0.064, 0.86),
                (0.064, 0.83),
                (0.095, 0.78),
                (0.251, 0.534),
            ],
            28,
        ),
        xyz=[(x, y, 0) for x, y, _ in ENGINES],
        claims=[("Throat", "128 mm", "assumed", "150 kN at approximately 7 MPa and Cf 1.67")],
    )
    add(
        "pivot",
        "Gimbal bearings, injectors and pump packs",
        "spar",
        _ring(0.175, 1.062, 1.08),
        xyz=[(x, y, 0) for x, y, _ in ENGINES],
        kg=135,
        claims=[("Motion", f"±{GIMBAL:g}°", "assumed", "Flexible seals and actuators unresolved")],
    )
    return pods, fluid_keys


def _half_shield(part):
    """The split at x=0 passes through the central shoe as well as the envelope."""
    import manifold3d as md

    v, f = part.mesh
    solid = md.Manifold(md.Mesh64(v, f.astype(np.uint64)))
    half = solid.trim_by_plane((1, 0, 0), 0).to_mesh64()
    return replace(
        part,
        mesh=(np.array(half.vert_properties), np.array(half.tri_verts, dtype=int)),
        mass_kg=part.copy_kg / 2,
        places=[(0, 0, 0, 0), (0, 0, 0, 180)],
        claims=[
            (
                "Share of entry budget",
                f"{part.copy_kg / 2:,.1f} kg per half",
                "assumed",
                "Two breakaway sectors. Seam, ejection energy and clearance unverified.",
            )
        ],
    )


def _entry(deployed):
    # A stowed disk drops axially before inflation, out of reach of all eight wells.
    # Both shields spend the same allocation. Mass here is by projected area.
    if not deployed:
        return [
            _part(
                "pack",
                "Compressed 22 m inflatable shield",
                "entry",
                "bellows",
                _ring(2.50, 0.41, 1.02, n=64),
                kg=ENTRY_SKIN,
            ),
            _part(
                "latch",
                "Shield retention, inflation and release",
                "entry",
                "spar",
                _ring(0.54, 1.02, 1.16),
                kg=ENTRY_MOUNT,
            ),
        ]
    # The radial taper keeps the whole inflated structure below the pads through
    # r=5.3 m. The upper surface of the seam touches the torus tangent.
    curve = [(0.0, -2.28), (1.81, -2.28), (2.44, -2.17), (11.0, 0.66)]
    skin = S.revolve([*curve, *((r, z + 0.07) for r, z in curve[::-1])], 96)
    radii = np.linspace(2.88, 10.46, 10)
    slope = 2.83 / 8.56
    tube = (radii[1] - radii[0]) * hypot(1, slope) / 2
    angles = np.arange(16) * pi / 8 + atan2(slope, 1)

    def torus(r):
        z = -2.10 + (r - 2.44) * slope + tube * hypot(1, slope)
        return S.revolve([(r + tube * np.cos(a), z + tube * np.sin(a)) for a in angles], 96)

    return [
        _half_shield(p)
        for p in (
            _part(
                "membrane", "22 m flexible thermal protection", "entry", "ceramic", skin, kg=0.60 * ENTRY_SKIN, mm=70
            ),
            _part(
                "tori",
                "Ten inflated concentric support rings",
                "entry",
                "bellows",
                S.merge(torus(r) for r in radii),
                kg=0.40 * ENTRY_SKIN,
            ),
            _part(
                "boom",
                "Deployed entry spine and release plate",
                "entry",
                "spar",
                S.revolve([(0, -2.21), (1.79, -2.21), (1.79, -2.10), (0.54, -1.54), (0.54, 1.16), (0, 1.16)], 48),
                kg=ENTRY_MOUNT,
            ),
        )
    ]


def _wedge():
    v, _ = S.box(LIFT_HALF, LIFT_HALF + TOE, -1.14, 1.14, 0, LIFT_T)
    # A triangular prism with no coincident vertices along the run-out.
    v = v[[0, 1, 2, 3, 4, 7]]
    f = np.array([(0, 2, 1), (0, 3, 2), (0, 1, 4), (3, 5, 2), (1, 2, 5), (1, 5, 4), (0, 4, 5), (0, 5, 3)])
    return v, f


def _beam():
    # Hollow rectangular tube. Rollers reacting the cantilever attach to the
    # two overhead tracks. Use the true section for bending and mass.
    w = BEAM_W / 2
    t = BEAM_T
    z = 3.90
    top = z + BEAM_H

    def panel(a, b, c, d):
        return S.box(-4.45, 2.18, a, b, c, d)

    return S.merge(
        [
            panel(-w, w, z, z + t),
            panel(-w, w, top - t, top),
            panel(-w, -w + t, z + t, top - t),
            panel(w - t, w, z + t, top - t),
        ]
    )


def caster_profile(x, rack=True):
    """Levelled tray height and required rear/front droop on the 400 mm toe.

    A round contact patch pivots about the top edge before rolling down
    the slope. Offsets are measured from local terrain under the tray.
    """
    axle = 0.50 if rack else 0.51
    radius = 0.070
    slope = LIFT_T / TOE
    secant = hypot(1, slope)

    def support(u):
        if u <= 0:
            return LIFT_T
        if u < radius * slope / secant:
            return LIFT_T + (radius**2 - u**2) ** 0.5 - radius
        return max(0.0, LIFT_T - slope * u + radius * (secant - 1))

    contact = [support(x - OUT - LIFT_HALF + s * axle) for s in SIDES]
    return max(contact), tuple(max(contact) - z for z in contact)


def _casters(x, y):
    # Omnidirectional ball drives rotate in place for rack extraction.
    ball = S.revolve(
        [*S.ellipse_dome(0.070, 0.070, 0.070, up=False, n=3), *S.ellipse_dome(0.070, 0.070, 0.070, up=True, n=3)[1:]],
        12,
    )
    # Housing retains the drive ball. Active droop is provided inside the tray.
    housing = _ring(0.087, 0.075, 0.14, 0.073, n=12)
    return S.merge(S.place(solid, (sx * x, sy * y, 0)) for sx, sy in QUADS for solid in (ball, housing))


def _equipment(at):
    side = 0.018
    skins = S.merge(
        [
            _box(0, 0, 1.34, 1.72, 0.14, 0.22),
            *(_box(s * 0.661, 0, side, 1.72, 0.22, 2.12) for s in SIDES),
            *(_box(0, s * 0.851, 1.304, side, 0.22, 2.12) for s in SIDES),
        ]
    )
    return [
        _part("caster", "Powered omnidirectional sled bogies", "crates", "spar", _casters(0.51, 0.67), xyz=at, kg=140),
        _part("case", "Dust-tight equipment transit boxes", "crates", "crate", skins, xyz=at),
        _part(
            "crate-cover", "Removable equipment covers", "crates", "crate", _box(0, 0, 1.34, 1.72, 2.12, 2.15), xyz=at
        ),
        _part(
            "ties",
            "Sled restraints and lifting strips",
            "crates",
            "belt",
            S.merge(_box(s * 0.49, t * 0.867, 0.08, 0.014, 0.22, 2.12) for s, t in QUADS),
            xyz=at,
        ),
        _part(
            "machinery",
            "Dense equipment · 4,500 kg each",
            "crates",
            "load",
            _box(0, 0, 1.28, 1.66, 0.22, 2.095),
            xyz=at,
            kg=MACHINE_KG,
        ),
    ]


def _canister(offset):
    return [
        *S.ellipse_dome(BAG_R + offset, 0.135 + offset, -0.185, up=False, n=4),
        *S.ellipse_dome(BAG_R + offset, 0.135 + offset, 0.185, up=True, n=4),
    ]


def _consumables(at):
    wall = S.revolve(_canister(0) + _canister(-BAG_T)[::-1], 20)
    half = S.revolve([(0.0, 0.004), (0.261, 0.004), *S.ellipse_dome(0.261, 0.117, 0.185, up=True, n=4)], 16)
    door = _ring(0.088, 0.320, 0.340, n=16)
    centres = list(product((-0.313, 0.313), (0.50, 1.17, 1.84)))

    def cluster(model, ends):
        return S.merge(S.place(model, (x, 0, z), axis=(0, sign, 0)) for (x, z), sign in product(centres, ends))

    # S.revolve scales polygon circumradii to preserve area. Set all three
    # saddles at the actual low point of the outer surface.
    saddle = 0.50 - float(wall[0][:, 0].max())
    return [
        _part("bogie", "Rack drives and magnetic brakes", "bags", "spar", _casters(0.50, 0.235), xyz=at, kg=46),
        _part(
            "stillage",
            "Six-cell removable rack",
            "bags",
            "track",
            S.merge(
                [
                    _box(0, 0, 1.30, 0.69, 0.14, saddle),
                    *(_box(0, 0, 1.30, 0.69, h - 0.028, h) for h in (saddle + 0.67, saddle + 1.34, 2.156)),
                    *(
                        _box(sx * 0.623, sy * 0.31, 0.05, 0.06, lo, hi)
                        for sx, sy in QUADS
                        for lo, hi in (
                            (saddle, saddle + 0.642),
                            (saddle + 0.67, saddle + 1.312),
                            (saddle + 1.34, 2.128),
                        )
                    ),
                ]
            ),
            xyz=at,
        ),
        _part(
            "cans",
            "Six dished pressure vessels per rack",
            "bags",
            "cask",
            cluster(wall, (1,)),
            xyz=at,
            mm=1000 * BAG_T,
            claims=[
                ("Differential", f"{BAG_P / 1000:g} kPa", "assumed", "Removable sealed ends, proof test required"),
                ("Barrel hoop stress", f"{BAG_P * BAG_R / BAG_T / 1e6:.1f} MPa", "derived", "p r / t"),
            ],
        ),
        _part("plugs", "Pressure indicators and end fittings", "bags", "paint", cluster(door, SIDES), xyz=at),
        _part(
            "rations",
            "Sealed water-rich consumables",
            "bags",
            "stock",
            cluster(half, SIDES),
            xyz=at,
            kg=BAG_KG * CANS * BAGS_PER_CAN,
            claims=[("Bags per rack", str(CANS * BAGS_PER_CAN), "derived", "Two bagged fills per vessel")],
        ),
    ]


@dataclass(frozen=True)
class Position:
    """Rigid placements of the unloaded items and moving ship hardware in metres."""

    shutter: float = 0.0
    bridge: float = PARK
    lift: float = FLOOR  # underside of platform
    release: float = 0.0  # lateral movement of each wheel stop
    rover: tuple = (PARK, 0, FLOOR + LIFT_T)
    crates: tuple = ((-1.47, 0, FLOOR), (-3.04, 0, FLOOR))
    racks: tuple = tuple((x, s * 1.59, FLOOR) for x in (2.8, 1.4, 0.0, -1.4, -2.8) for s in SIDES)


def _move_item(pose, name, i, point):
    positions = list(getattr(pose, name))
    positions[i] = point
    return replace(pose, **{name: tuple(positions)})


def route():
    """Ordered waypoints. Drive and slide each axis separately, no teleport across equipment.

    The platform is the rover's restraint cradle. Later it shuttles vertically
    at the sill, matching the deck at the top and the ground at the bottom.
    Each trolley rolls clear before the next one advances. All loads descend
    upright on a powered drive or the suspended platform.
    """
    p = Position()
    yield "landed", p
    p = replace(p, shutter=CLEAR)
    yield "open", p
    for stage, x in (("unloading", EDGE), ("extended", OUT)):
        p = replace(p, bridge=x, rover=(x, 0, FLOOR + LIFT_T))
        yield stage, p
    p = replace(p, lift=0, rover=(OUT, 0, LIFT_T))
    yield "ground-contact", p
    p = replace(p, release=0.28)
    yield "lowered", p
    p = replace(p, rover=(16.90, 0, 0))
    yield "clear", p

    def cycle(name, start, stop):
        nonlocal p
        batch = range(start, stop)
        p = replace(p, lift=FLOOR - LIFT_T)
        yield f"{name}-{start}-up", p
        for j, i in enumerate(batch):
            if name == "racks":
                x = p.racks[i][0]
                p = _move_item(p, name, i, (x, 0, FLOOR))
                yield f"rack-{i}-extract", p
            centre = OUT + RACK_PITCH * ((len(batch) - 1) / 2 - j)
            p = _move_item(p, name, i, (centre, 0, FLOOR))
            stage = "bags" if name == "racks" and start == 0 and i == stop - 1 else f"{name}-{i}-aboard"
            yield stage, p
        p = replace(p, lift=0)
        for i in batch:
            x = getattr(p, name)[i][0]
            p = _move_item(p, name, i, (x, 0, LIFT_T))
        yield f"{name}-{start}-down", p
        for i in batch:
            if name == "racks":
                # Fill the outer pair first, leaving an unobstructed lateral
                # parking path and a full wheelbase clear of the run-out toe.
                x, y = (14.26, 2.44) if i < 2 else (14.26 - (i // 2 - 1) * 1.39, 1.54)
            else:
                x, y = 10.55, 3.10
            p = _move_item(p, name, i, (x, 0, 0))
            yield f"{name}-{i}-off", p
            p = _move_item(p, name, i, (x, SIDES[i % 2] * y, 0))
            yield f"{name}-{i}-park", p

    for i in range(CRATES):
        yield from cycle("crates", i, i + 1)
    for start in range(0, RACKS, RACKS_PER_LIFT):
        yield from cycle("racks", start, min(start + RACKS_PER_LIFT, RACKS))
    yield "unloaded", p


def _translate(parts, delta):
    return [
        replace(p, places=[(x + delta[0], y + delta[1], z + delta[2], a) for x, y, z, a in p.places]) for p in parts
    ]


def _handling(p):
    at = [(p.bridge, 0, p.lift)]
    lines = [(p.bridge + sx * 1.64, sy * 1.10, 0) for sx, sy in QUADS]
    return [
        _part(
            "shutter",
            "F20 · powered insulated shutter",
            "frame",
            "sandwich",
            S.box(4.02, 4.09, -LANE / 2, LANE / 2, FLOOR, 4.34),
            xyz=[(0, s * (p.shutter + LANE / 2), 0) for s in SIDES],
        ),
        *heavy_rigging.facade(),
        *heavy_rigging.shutters(p.shutter),
        *_translate(heavy_rigging.anchors(), (p.bridge, 0, p.lift)),
        _part(
            "guide",
            "Opposed carriage rollers and end locks",
            "lift",
            "track",
            S.box(-3.91, EDGE, -0.11, 0.11, 4.2, 4.34),
            xyz=[(0, s * 1.10, 0) for s in SIDES],
        ),
        _part(
            "beam",
            "Sliding twin box girders",
            "lift",
            "spar",
            _beam(),
            mm=BEAM_T * 1000,
            xyz=[(p.bridge, s * 1.10, 0) for s in SIDES],
        ),
        *_translate(heavy_rigging.parts(payout_m=FLOOR - p.lift), (p.bridge, 0, 0)),
        _part(
            "line",
            "Four independent 10 mm wire ropes",
            "lift",
            "line",
            _ring(LINE_R, p.lift + LIFT_T, FAIRLEAD_Z, n=10),
            xyz=lines,
        ),
        _part(
            "lift-floor",
            "Powered lift and disabled rover cradle",
            "lift",
            "spar",
            _box(0, 0, LIFT_HALF * 2, 2.28, 0, LIFT_T),
            xyz=at,
            kg=435,
            claims=[("Construction", "70 mm sandwich", "assumed", "Includes four pickup points and brakes")],
        ),
        _part("toe", "Ground transition wedge", "lift", "paint", _wedge(), xyz=at),
        _part(
            "stops",
            "Retractable wheel stops",
            "lift",
            "paint",
            _box(0, 0, 0.05, 0.12, 0, 0.08),
            xyz=[(p.bridge + sx * 1.815, sy * (0.78 + p.release), p.lift + LIFT_T) for sx, sy in QUADS],
        ),
    ]


@lru_cache(None)
def _fixed(full, entry):
    parts, keys = _pods(full)
    bits = _frame() + _attitude() + parts + (_entry(entry) if full else [])
    return bits, keys


def configuration(pose, full=False, entry=False):
    """Parts and stage data at any route waypoint, including individual bag trips."""
    fixed, fluids = _fixed(full, entry)
    return [
        *fixed,
        *_handling(pose),
        *_translate(heavy_rover.parts(), pose.rover),
        *_consumables(pose.racks),
        *_equipment(pose.crates),
    ], fluids


def manifest(parts, fluids):
    """Close the mass ledger against the exact placed items, including unloaded cargo."""

    def kg(*groups):
        return sum(p.total_kg for p in parts if p.group in groups)

    handling = kg("fr-lift")
    containers = kg("fr-crates", "fr-bags") - CRATES * MACHINE_KG - BAGS * BAG_KG
    propellant = sum(p.total_kg for p in parts if p.key in fluids)
    entry = kg("fr-entry")
    gross = USEFUL + handling + containers
    wet = sum(p.total_kg for p in parts)
    return {
        "height": HEIGHT,
        "feet": FEET,
        "rcs": rcs(),
        "wet_kg": wet,
        "propellant_kg": propellant,
        "dry_kg": wet - propellant - USEFUL,
        "payload_kg": USEFUL,
        "useful_kg": USEFUL,
        "gross_payload_kg": gross,
        "handling_kg": handling,
        "containers_kg": containers,
        "rover_kg": kg("fr-rover"),
        "machinery_kg": CRATES * MACHINE_KG,
        "consumables_kg": BAGS * BAG_KG,
        "bags": BAGS,
        "bag_trips": BAG_TRIPS,
        "bag_capacity": BAGS_PER_CAN * CANS * RACKS_PER_LIFT,
        "crate_gross_kg": kg("fr-crates") / CRATES,
        "rack_gross_kg": kg("fr-bags") / RACKS,
        "lift_kn": WINCH_N / 1000,
        "entry_diameter_m": ENTRY_D,
        "entry_kg": entry,
        "entry_keys": [p.key for p in parts if p.group == "fr-entry"],
        "descent": {
            "propellant_kg": propellant,
            "isp_s": 350.0,
            "thrust_n": THRUST,
            "engines": ENGINES,
            "min_throttle": 0.20,
            "gimbal_deg": GIMBAL,
            "propellant_keys": fluids,
            "throat_r": 0.064,
            "exit_r": EXIT_R,
            "exit_z": EXIT_Z,
        },
    }


@lru_cache(None)
def build(phase="docked"):
    states = dict(route())
    airborne = phase in ("docked", "entry")
    if not airborne and phase not in states:
        raise ValueError(f"Unknown freight phase {phase!r}")
    parts, fluids = configuration(states["landed"] if airborne else states[phase], airborne, phase == "entry")
    return parts, manifest(parts, fluids)


def views():
    _, d = build()

    def view(key, label, missions, eye, target, note, labels=(), cut=None):
        return {
            "key": "fr-" + key,
            "label": label,
            "missions": missions,
            "eye": eye,
            "target": target,
            "up": (0, 0, 1),
            "note": note,
            "cut": cut,
            "labels": [{"at": at, "text": text, "side": side} for at, text, side in labels],
        }

    return [
        view(
            "entry",
            "Freight entry shield",
            ["freight-entry"],
            (16.5, -17.5, 13),
            (0, 0, 0),
            f"Two {d['entry_kg'] / 2000:.2f} t sectors must separate before ignition. Inflation, recontact, "
            "thermal protection and release energy remain unproven.",
            [
                ((0, -7.87, 0.35), f"{ENTRY_D:g} m decelerator", "left"),
                ((0, 0, HEIGHT), "Dry service coupling", "right"),
            ],
        ),
        view(
            "loaded",
            "Loaded freight bay",
            ["deployed", "open"],
            (7.6, -5.6, 16),
            (0, 0, 1.77),
            f"{USEFUL / 1000:g} t useful design load in {d['gross_payload_kg'] / 1000:.2f} t including handling. "
            f"Two {MACHINE_KG / 1000:g} t machines, {ROVER_KG / 1000:g} t rover and {BAGS} sealed bags. "
            "Only the individual canisters hold pressure. No seats.",
            [
                ((-2.94, 0, 3.45), "Twin equipment sleds", "left"),
                ((1.52, -0.36, 2.30), "Uncrewed rover", "right"),
                ((0, -1.60, 3.44), "Pressure canisters", "left"),
            ],
            cut=("across", 3.55),
        ),
        view(
            "unloading",
            "Rover halfway out",
            ["unloading"],
            (12, -10, 5.1),
            (2.60, 0, 2.40),
            f"The {2 * LANE:.2f} m opening clears the moving platform. Four {WINCH_N / 1000:g} kN winches "
            "can lower a disabled rover with the wheel stops engaged. Load sharing is unverified.",
            [
                ((2.13, -2.44, 3.06), "Outboard tank pods", "left"),
                ((EDGE + 1.64, -1.1, 3.75), "Braked winch", "right"),
                ((EDGE + 2.05, -0.75, 1.36), "Lift and run-out toe", "right"),
            ],
        ),
        view(
            "route",
            "Unload step by step",
            ["deployed", "open", "unloading", "extended", "lowered", "clear", "bags", "unloaded"],
            (13.0, -20, 9.5),
            (7.0, 0, 2.0),
            f"Follow the rover from its restraint cradle to grade. The sleds follow individually, then "
            f"{BAG_TRIPS} bag trips, up to {RACKS_PER_LIFT} racks each. Prepared level ground assumed.",
        ),
        view(
            "rover-close",
            "Utility rover",
            ["clear"],
            (19.95, -4.25, 2.36),
            (16.9, 0, 0.76),
            f"{ROVER_KG / 1000:g} t autonomous utility rover. Steering begins clear of the lift. A "
            f"{heavy_rover.STROKE * 1000:g} mm suspension stroke bridges the {LIFT_T * 1000:g} mm toe. "
            "Traction and brake hold remain unproven.",
        ),
        view(
            "depot",
            "Cargo staging area",
            ["unloaded"],
            (26, -6, 4.4),
            (10.5, 0.6, 1.85),
            f"{CRATES} powered sleds and {RACKS} pressure racks leave the straight lane clear. "
            "No surface crane or passenger conversion. Nearby vehicles shown together for scale.",
        ),
        view(
            "unloaded",
            "Freight on the ground",
            ["unloaded"],
            (19, -17, 13),
            (7.0, 0, 1.7),
            f"{BAGS} × {BAG_KG} kg of supplies remain in their pressure cans. The rover parks clear "
            "of the straight transfer lane. Powered bogies turn sideways to park. Traction remains unverified.",
            [
                ((6.03, 0, LIFT_T), "Lift at grade", "left"),
                ((10.55, -3.10, 2.15), "Equipment sled", "left"),
                ((16.90, 0, 1.35), f"{ROVER_KG / 1000:g} t rover", "right"),
            ],
        ),
    ]


def _loads(name):
    """Balance the grounded vehicle only. Leave separately parked masses in the scene."""
    platform = {"fr-toe", "fr-stops", "fr-lift-floor", "fr-rig-sockets", "fr-rig-swages", "fr-rig-flags"}
    freight = {"fr-rover", "fr-bags", "fr-crates"}
    centres = []
    for part in build(name)[0]:
        centre = S.centroid(part.mesh)
        mass = part.copy_kg
        for x, y, z, a in part.places:
            if a != 0:
                raise ValueError("Balance assumes unrotated ground placements")
            if part.group in freight and z == 0:
                continue
            suspended = part.key in platform or part.group == "fr-rover" or (part.group in freight and x > EDGE)
            centres.append((mass, *(centre + (x, y, z)), suspended))
    return np.asarray(centres)


def balance(name):
    """Quasi-static reactions on four equal-rate legs and four equalized winches.

    Before take-up and after grounding, pessimistically keep the platform
    weight on the ropes. Even the ground-contact pose carries the rover until
    it drives clear. On the tilt case take the adverse grade on BOTH axes.
    """
    pose = dict(route())[name]
    loads = _loads(name)
    m = loads[:, 0]
    xyz = loads[:, 1:4]
    cg = np.average(xyz, weights=m, axis=0)
    a, b = np.max(FEET, axis=0)
    projected = np.abs(cg[:2]) + cg[2] * (tan(radians(5)) + 0.10)
    edge = float(min(np.array([a, b]) - projected))
    imbalance = float((projected / (a, b)).sum())
    nominal = float(m.sum() * G / 4)
    hook = loads[:, -1] > 0
    dx, dy, _ = np.average(xyz[hook], weights=m[hook], axis=0) - (pose.bridge, 0, 0)
    # 1.5 × dynamic load plus 10% unequal line sharing at the most loaded corner.
    line = 1.5 * 1.10 * m[hook].sum() * G / 4 * (1 + abs(dx) / 1.64 + abs(dy) / 1.10)
    return {
        "attached_kg": float(m.sum()),
        "cg_m": cg.tolist(),
        "moment_nm": np.cross(cg, (0, 0, -m.sum() * G)).tolist(),
        "overturn_deg": degrees(atan2(min(a - abs(cg[0]), b - abs(cg[1])), cg[2])),
        "adverse_tip_margin_m": edge,
        "low_leg_n": nominal * (1 - imbalance),
        "high_leg_n": nominal * (1 + imbalance),
        "pressure_pa": nominal * (1 + imbalance) / (pi * 0.54**2),
        "hanging_kg": float(m[hook].sum()),
        "line_n": float(line),
    }


def handling_report():
    """First-order dimensioning only. This is not a load certification."""
    _, d = build()
    ledger = {key: balance(key) for key, _ in route()}
    peak = max(ledger.values(), key=lambda row: row["line_n"])
    # Conservatively place all four lines at the outer pickups, and all
    # remaining handling hardware, even the fixed guides, at the bridge tip.
    external = [p for p in build("extended")[0] if p.group == "fr-lift" and p.key != "fr-guide"]
    tip = max(p.mesh[0][:, 0].max() + x for p in external for x, *_ in p.places) - EDGE
    cradle = ledger["clear"]["hanging_kg"]
    # During slow sled pickup both axles first bear on the lift at EDGE+.51.
    # Until that instant the flush sill lock must support the leading axle.
    slow_line = 1.10**2 * G / 4 * (cradle * 1.10 + d["crate_gross_kg"] * (1 + (LIFT_HALF - 0.51) / 1.64))
    sill = 1.10**2 * G * d["crate_gross_kg"] / 2
    moment = 1.5 * G * (peak["hanging_kg"] * (LIFT_HALF + 1.64) + (d["handling_kg"] - cradle) * tip)
    inertia = (BEAM_W * BEAM_H**3 - (BEAM_W - 2 * BEAM_T) * (BEAM_H - 2 * BEAM_T) ** 3) / 12
    capacity = 2 * 120e6 * inertia / (BEAM_H / 2)
    deflection = moment * tip**2 / (3 * 2 * 70e9 * inertia)
    # Finite spacing between fore and aft winches, plus 10 mm levelling error.
    slope = degrees(atan2(deflection + 0.010, 2 * 1.64))
    can_capacity = S.volume(S.revolve(_canister(-BAG_T), 20))
    tank_capacity = S.volume(S.revolve(_profile(-TANK_T), 32))
    volumes = {p.key: S.volume(p.mesh) for p in build()[0]}
    return {
        "allocated_kg": sum(p.total_kg for p in build()[0] if p.mass_kg is not None),
        "integrated_kg": sum(p.total_kg for p in build()[0] if p.mass_kg is None),
        "wet_kg": d["wet_kg"],
        "gross_payload_kg": d["gross_payload_kg"],
        "strict_cap_useful_kg": 20_000 - d["handling_kg"] - d["containers_kg"],
        "useful_kg": USEFUL,
        "rover_kg": ROVER_KG,
        "machinery_kg": d["machinery_kg"],
        "consumables_kg": d["consumables_kg"],
        "containers_kg": d["containers_kg"],
        "handling_kg": d["handling_kg"],
        "heaviest_crate_kg": d["crate_gross_kg"],
        "bags": BAGS,
        "bag_lift_trips": BAG_TRIPS,
        "total_trips": 1 + CRATES + BAG_TRIPS,
        "slow_pickup_line_n": slow_line,
        "minimum_sill_lock_n": sill,
        "peak_suspended_kg": peak["hanging_kg"],
        "peak_line_n": peak["line_n"],
        "rated_line_n": WINCH_N,
        "bound_moment_nm": float(moment),
        "allowable_moment_nm": capacity,
        "static_hold_down_n": float(moment / (EDGE - (OUT - 4.45))),
        "deflection_m": float(deflection),
        "platform_slope_deg": slope,
        "toe_deg": degrees(atan2(LIFT_T, TOE)),
        "minimum_droop_m": LIFT_T,
        "tank_capacity_m3": tank_capacity,
        "oxygen_m3": volumes["fr-oxygen"],
        "methane_m3": volumes["fr-methane"],
        "vessel_m3": can_capacity,
        "stock_m3_per_can": volumes["fr-rations"] / CANS,
        "can_hoop_pa": BAG_P * BAG_R / BAG_T,
        "tank_hoop_pa": 280e3 * TANK_R / TANK_T,
        "rover": heavy_rover.mobility(),
        "states": ledger,
    }


if __name__ == "__main__":
    import json

    print(json.dumps(handling_report(), indent=2))
