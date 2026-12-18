"""Starship's ship (the upper stage), built as solids with real wall thicknesses.

The flight catalog holds this ship as numbers (backend/flight/catalog.json, starship-block3-ship): 85 t of airframe
and engines, 1,600 t of propellant in two tanks, six engines. This file turns it into parts with walls: 21 stainless
rings, three domes, stringers, downcomers, the header tanks in the nose, six Raptors, about 18,000 heat-shield tiles
on felt, and four flaps. Each figure is read from a source, calculated from one, or marked as our choice; each part's
mass is its volume times its material's density unless a source gives the mass. `summary()` sets the solids against
the catalog.

Frame: the flight layer's body frame. Metres, +z from the aft end toward the nose, axis on x = y = 0, z = 0 at the
bottom edge of the aft skirt. The heat shield faces +y (windward); the aft flaps stand at +-x.

Evidence tags, one per figure (parts.TAGS):
  sourced       read in the named document (Wikipedia was read in full by a fetch agent on 2026-12-05)
  summary       taken from a search summary of the named document; the document itself was not opened
  derived       calculated here from the inputs named
  assumed       our choice; no source
  illustrative  a shape for display; not sized

  python -m shipyard.starship            # prints the summary (run from backend/)
"""

from __future__ import annotations

import math
from functools import lru_cache

import numpy as np

from . import solids as S
from .parts import MATERIALS, Part, placed

NAME = "Starship ship, Block 3"
SUBTITLE = "The flight catalog's starship-block3-ship, opened up: stainless rings, domes, header tanks, Raptors, tiles"

WIKI = "Wikipedia, 'SpaceX Starship (spacecraft)', read 2026-12-05"
CATALOG = "backend/flight/catalog.json, starship-block3-ship"
RAPTOR = "search summary of Wikipedia 'SpaceX Raptor' and SpaceX's May 2025 figures, 2026-12-05"
NOTE_RVAC = "an aggregator page lists 2.3 m and 4.6 m for a Raptor without saying which; unverified"

FIG: dict = {}


def fig(key: str, value: float, unit: str, tag: str, source: str) -> float:
    """Record one figure the model is built from, and hand its value back."""
    FIG[key] = dict(value=value, unit=unit, tag=tag, source=source)
    return value


# --- the hull ---
R_HULL = fig("hull radius", 4.5, "m", "sourced", f"{WIKI}: 9 m diameter")
LENGTH = fig("ship height", 52.1, "m", "sourced", f"{WIKI}: Block 2, 52.1 m; the catalog uses it for Block 3")
RING_H = fig("ring height", 1.83, "m", "sourced", f"{WIKI}: rings 1.83 m tall")
RING_T = fig("ring wall", 0.00397, "m", "sourced", f"{WIKI}: 3.97 mm (0.156 in) thick")
RING_KG = fig("ring mass, as published", 1600.0, "kg", "sourced", f"{WIKI}: about 1,600 kg each")
N_RINGS = int(fig("rings", 21, "rings", "sourced", f"{WIKI}: 21 rings in a Starship"))
NOSE_T = fig("nose cone wall", RING_T, "m", "assumed", "the rings' wall")
DOME_T = fig("dome wall", RING_T, "m", "assumed", "the rings' wall; dome thickness is not published")
DOME_DEPTH = fig("dome depth", 0.5 * R_HULL, "m", "assumed", f"{WIKI}: Block 2 domes are elliptical; depth not given")
N_STRINGERS = int(fig("stringers per tank", 24, "stringers", "sourced", f"{WIKI}: 24 in the oxygen tank (Block 1)"))
fig("methane tank stringers", 24, "stringers", "assumed", f"{WIKI}: Block 2 added stringers there; count not given")
STRINGER_DEPTH = fig("stringer depth", 0.08, "m", "assumed", "a flat blade")
STRINGER_T = fig("stringer thickness", 0.004, "m", "assumed", "the rings' sheet")

# --- propellant ---
LOX_KG = fig("oxygen load", 1252173.913, "kg", "derived", f"{CATALOG}: 1,600 t at oxygen-to-methane 3.6")
CH4_KG = fig("methane load", 347826.087, "kg", "derived", f"{CATALOG}: 1,600 t at oxygen-to-methane 3.6")
LOX_RHO = fig("liquid oxygen density", 1141.0, "kg/m3", "sourced", f"{CATALOG} note (Wikipedia, Liquid oxygen)")
CH4_RHO = fig("liquid methane density", 422.8, "kg/m3", "sourced", f"{CATALOG} note (Wikipedia, Methane)")
ULLAGE = fig("ullage", 0.03, "of tank volume", "assumed", "none")
AFT_APEX_Z = fig("aft dome apex", 4.0, "m", "assumed", f"{CATALOG}: the oxygen tank's aft end sits at 4.0 m")

# --- header tanks, in the nose ---
LOX_HEADER_FLOOR = fig("oxygen header floor", 48.0, "m", "assumed", f"{WIKI}: the oxygen header forms the nose's top")
CH4_HEADER_R = fig("methane header radius", 1.9, "m", "assumed", f"{WIKI}: directly below the oxygen header")
CH4_HEADER_Z = fig("methane header centre", 45.9, "m", "assumed", "fits under the oxygen header's floor")
HEADER_FLOOR_T = fig("oxygen header floor plate", 0.006, "m", "assumed", "none")

# --- engines ---
RSL_LEN = fig("Raptor 3 length", 3.1, "m", "summary", RAPTOR)
RSL_EXIT_R = fig("Raptor 3 nozzle exit radius", 0.65, "m", "summary", f"{RAPTOR}: 1.3 m diameter")
RSL_KG = fig("Raptor 3 mass", 1525.0, "kg", "summary", f"{RAPTOR}: 1,525 kg")
RVAC_LEN = fig("Raptor Vacuum length", 4.6, "m", "assumed", NOTE_RVAC)
RVAC_EXIT_R = fig("Raptor Vacuum nozzle exit radius", 1.15, "m", "assumed", NOTE_RVAC)
RVAC_KG = fig("Raptor Vacuum mass", 1700.0, "kg", "assumed", "Raptor 3's 1,525 kg plus a larger nozzle")
RSL_RING = fig("sea-level engine circle radius", 0.95, "m", "assumed", "leaves 0.35 m between 1.3 m engines")
RVAC_RING = fig("vacuum engine circle radius", 3.2, "m", "assumed", "keeps 2.3 m nozzles inside the skirt")
RSL_TOP = fig("sea-level engine mount height", 3.7, "m", "assumed", "under a 0.3 m thrust puck at the aft dome")
RVAC_TOP = fig("vacuum engine mount height", 4.6, "m", "assumed", "nozzle exits level with the skirt's edge")
NOZZLE_T = fig("nozzle wall", 0.01, "m", "assumed", "a cooled wall taken as one sheet")
PUCK_KG = fig("thrust puck mass", 1500.0, "kg", "assumed", "none; the shape is illustrative")

# --- heat shield ---
N_TILES = fig("tile count, as published", 18000, "tiles", "sourced", f"{WIKI}: eighteen thousand hexagonal tiles")
TILE_T = fig("tile thickness", 0.03, "m", "assumed", "not published")
FELT_T = fig("felt under the tiles", 0.005, "m", "assumed", f"{WIKI}: a felt layer was added after flight 10")
TILE_GAP = fig("gap between tiles", 0.003, "m", "assumed", "none")
TILE_SPAN = fig("tiled arc", 180.0, "deg", "assumed", f"{WIKI}: the windward side is covered")

# --- flaps ---
AFT_FLAP = dict(z0=4.5, z1=14.5, span=4.2, t=0.35, sweep=3.0, tip=1.0, fairing=0.45)
FWD_FLAP = dict(z0=40.0, z1=46.0, span=3.0, t=0.3, sweep=2.5, tip=0.8, fairing=0.35)
fig("aft flap", 10.0, "m long", "assumed", f"{WIKI}: two aft flaps on the engine bay and oxygen tank; size not given")
fig("aft flap span", AFT_FLAP["span"], "m", "assumed", "none")
fig("forward flap", 6.0, "m long", "assumed", f"{WIKI}: Block 2 forward flaps sit leeward, 140 degrees apart")
FWD_FLAP_APART = fig("forward flaps apart", 140.0, "deg", "sourced", f"{WIKI}: about 140 degrees")
FLAP_RIBS = fig("flap ribs", 0.3, "of skin mass", "assumed", "none")
fig("flap planform", 1, "", "assumed", "a trapezoid whose top edge sweeps down to a shorter tip, as in photos")
FAIRING_T = fig("hinge fairing sheet", 0.003, "m", "assumed", "the half-round cover along each flap's hinge")
NOSE_TIP_R = fig("nose tip radius", 1.2, "m", "assumed", "photos show a rounded tip; its radius is not published")
TILE_WRAP = (
    fig(
        "tiles start widening",
        0.45,
        "of the nose length",
        "assumed",
        "photos: the tiled area grows leeward up the nose",
    ),
    fig("tiles cover the whole tip", 1.5, "m below the tip", "assumed", "photos: the tip is black all round"),
)
TILE_EDGE_SEED = 7  # the stepped tile edge: each row ends up to one tile short or long, drawn from this seed
# The skin the viewer draws on the steel and tiles (panel seams, rivets, flap ribs): a picture, not a measurement.
SKIN = dict(
    sheets=fig("steel sheets per ring", 8, "sheets", "illustrative", "seams drawn from the owner's reference renders"),
    gores=fig("nose panels round", 20, "panels", "illustrative", "from the owner's reference renders"),
    row=fig("nose panel height", 1.1, "m", "illustrative", "from the owner's reference renders"),
    rivet=fig("rivet pitch", 0.09, "m", "illustrative", "rows of fasteners along the nose seams, as in the renders"),
)

MATERIALS.update(
    {
        "stainless steel 301": (7900.0, "#c9ced6", f"handbook value, recalled; {WIKI} names 301 for the rings"),
        "ceramic tile": (250.0, "#1b1d21", "assumed: between Shuttle tiles of 144 and 352 kg/m3, recalled"),
        "tile felt": (100.0, "#3b3934", "assumed; drawn dark, as the gaps between tiles look from outside"),
        "liquid oxygen": (LOX_RHO, "#7fb2ff", "the catalog's figure; drawn blue, though the liquid is pale"),
        "liquid methane": (CH4_RHO, "#ffb35a", "the catalog's figure; drawn orange, though the liquid is clear"),
        "raptor engine": (3000.0, "#8b9099", "not used: each engine's mass is set from its figure"),
        "flap structure": (
            2 * RING_T * 7900.0 * (1 + FLAP_RIBS) / AFT_FLAP["t"],
            "#aab1ba",
            "two 3.97 mm stainless skins and 30% for ribs, spread over the flap's thickness",
        ),
        "thrust structure": (7900.0, "#6d737c", "not used: the puck's mass is set from its figure"),
    }
)

GROUPS = [
    ("hull", "Hull rings and nose"),
    ("tanks", "Domes, stringers, downcomers, header tanks"),
    ("propellant", "Liquid oxygen and methane"),
    ("engines", "Raptors and thrust puck"),
    ("heat shield", "Tiles and felt"),
    ("flaps", "Flaps"),
    ("thrusters", "Cold-gas thrusters"),
]

RI = R_HULL - RING_T  # inside face of the hull
Z_NOSE = N_RINGS * RING_H  # where the rings end and the nose cone starts
NOSE_LEN = LENGTH - Z_NOSE


def _blunt_ogive() -> tuple:
    """A tangent ogive from the last ring, ended by a sphere of NOSE_TIP_R tangent to it, solved so the tip is at
    LENGTH. Returns the ogive's arc radius, the sphere's centre height and the height where the two meet."""

    def centre(arc_len):
        rho = (R_HULL**2 + arc_len**2) / (2 * R_HULL)
        return rho, Z_NOSE + math.sqrt((rho - NOSE_TIP_R) ** 2 - (rho - R_HULL) ** 2)

    lo, hi = NOSE_LEN, 4 * NOSE_LEN
    for _ in range(80):
        mid = 0.5 * (lo + hi)
        lo, hi = (mid, hi) if centre(mid)[1] + NOSE_TIP_R < LENGTH else (lo, mid)
    rho, zc = centre(hi)
    return rho, zc, Z_NOSE + rho * (zc - Z_NOSE) / (rho - NOSE_TIP_R)


OGIVE, TIP_ZC, TIP_ZT = _blunt_ogive()


def nose_r(z: float) -> float:
    """Outside radius of the nose cone (a tangent ogive from the last ring, then the round tip) at height z."""
    if z <= Z_NOSE:
        return R_HULL
    if z <= TIP_ZT:
        return math.sqrt(OGIVE**2 - (z - Z_NOSE) ** 2) + R_HULL - OGIVE
    return math.sqrt(max(NOSE_TIP_R**2 - (z - TIP_ZC) ** 2, 0.0))


def nose_curve() -> list:
    """The nose's outside line from the last ring to the tip, as (r, z) points: even in z on the ogive, even in
    angle on the round tip so the tip keeps its shape."""
    pts = [(nose_r(z), z) for z in np.linspace(Z_NOSE, TIP_ZT, 40)]
    phi0 = math.acos((TIP_ZT - TIP_ZC) / NOSE_TIP_R)
    pts += [(NOSE_TIP_R * math.sin(a), TIP_ZC + NOSE_TIP_R * math.cos(a)) for a in np.linspace(phi0, 0.0, 17)[1:]]
    pts[-1] = (0.0, pts[-1][1])
    return pts


# --- cross-sections in (r, z), counter-clockwise, and what lies below a level ---


def area_volume(poly) -> float:
    """Volume of the solid of revolution of a closed (r, z) polygon (Pappus)."""
    P = np.asarray(poly, float)
    r, z = P[:, 0], P[:, 1]
    r1, z1 = np.roll(r, -1), np.roll(z, -1)
    return float(math.pi / 3 * np.sum((r + r1) * (r * z1 - r1 * z)))


def below(poly, level: float) -> list:
    """The part of a closed (r, z) polygon at or below z = level (one Sutherland-Hodgman pass)."""
    out, P = [], list(map(tuple, poly))
    for i, a in enumerate(P):
        b = P[(i + 1) % len(P)]
        if a[1] <= level:
            out.append(a)
        if (a[1] <= level) != (b[1] <= level):
            f = (level - a[1]) / (b[1] - a[1])
            out.append((a[0] + f * (b[0] - a[0]), level))
    return out


def fill(poly, volume: float):
    """The liquid in a tank of this cross-section, settled aft: the level that holds `volume`, and its shape."""
    lo, hi = min(p[1] for p in poly), max(p[1] for p in poly)
    for _ in range(60):
        mid = 0.5 * (lo + hi)
        lo, hi = (mid, hi) if area_volume(below(poly, mid)) < volume else (lo, mid)
    return hi, below(poly, hi)


def dome(z_equator: float, up: bool, r: float = RI):
    """An elliptical dome's outside curve, listed upward."""
    return S.ellipse_dome(r, DOME_DEPTH, z_equator, up, n=32)


@lru_cache(maxsize=1)
def layout() -> dict:
    """Heights of the domes, tank barrels and header tanks, sized so the tanks hold the catalog's loads."""
    # header tanks first: their loads come out of the catalog's 1,600 t
    floor_top = LOX_HEADER_FLOOR + HEADER_FLOOR_T
    zs = np.linspace(floor_top, LENGTH - 0.3, 40)
    lox_header = [(0.0, floor_top)] + [(nose_r(z) - NOSE_T, z) for z in zs] + [(0.0, zs[-1])]
    a = np.linspace(-math.pi / 2, math.pi / 2, 33)
    ri = CH4_HEADER_R - DOME_T
    ch4_header = [(0.0, CH4_HEADER_Z - ri)] + [(ri * math.cos(t), CH4_HEADER_Z + ri * math.sin(t)) for t in a[1:-1]]
    ch4_header += [(0.0, CH4_HEADER_Z + ri)]
    lox_header_kg = area_volume(lox_header) * (1 - ULLAGE) * LOX_RHO
    ch4_header_kg = area_volume(ch4_header) * (1 - ULLAGE) * CH4_RHO

    def lox_tank(barrel):
        z_eq = AFT_APEX_Z + DOME_DEPTH
        aft = [(r, z + DOME_T) for r, z in dome(z_eq, up=False)]  # inside face, apex to equator
        top = z_eq + barrel
        common = dome(top, up=False)[::-1]  # the common dome bulges aft into the oxygen tank
        return aft + common

    def ch4_tank(z_common, barrel):
        common = [(r, z + DOME_T) for r, z in dome(z_common, up=False)]
        top = z_common + barrel
        forward = [(r, z - DOME_T) for r, z in dome(top, up=True)]
        return common + forward

    lox_main_kg, ch4_main_kg = LOX_KG - lox_header_kg, CH4_KG - ch4_header_kg
    v_lox, v_ch4 = lox_main_kg / LOX_RHO / (1 - ULLAGE), ch4_main_kg / CH4_RHO / (1 - ULLAGE)
    # volume is linear in barrel length: two evaluations give it
    v0, v1 = area_volume(lox_tank(0.0)), area_volume(lox_tank(1.0))
    lox_barrel = (v_lox - v0) / (v1 - v0)
    z_common = AFT_APEX_Z + DOME_DEPTH + lox_barrel
    w0, w1 = area_volume(ch4_tank(z_common, 0.0)), area_volume(ch4_tank(z_common, 1.0))
    ch4_barrel = (v_ch4 - w0) / (w1 - w0)
    z_forward = z_common + ch4_barrel
    return dict(
        z_aft_equator=AFT_APEX_Z + DOME_DEPTH,
        z_common=z_common,
        z_forward=z_forward,
        lox_barrel=lox_barrel,
        ch4_barrel=ch4_barrel,
        sections=dict(
            lox_main=lox_tank(lox_barrel),
            ch4_main=ch4_tank(z_common, ch4_barrel),
            lox_header=lox_header,
            ch4_header=ch4_header,
        ),
        loads=dict(lox_main=lox_main_kg, ch4_main=ch4_main_kg, lox_header=lox_header_kg, ch4_header=ch4_header_kg),
    )


# --- tiles: hexagonal prisms on the windward half, each set in its own tangent plane ---


def _surface(zs):
    """Outside radius and slope dr/dz of the hull (rings, then nose) at heights zs."""
    zs = np.asarray(zs, float)
    r = np.array([R_HULL if z <= Z_NOSE else nose_r(z) for z in zs])
    dz = 1e-3
    slope = np.array([0.0 if z <= Z_NOSE else (nose_r(z + dz) - nose_r(z - dz)) / (2 * dz) for z in zs])
    return r, slope


def tiled_arc(z: float) -> float:
    """The angle round the hull that tiles cover at height z: the windward half, widening up the nose to the
    whole tip."""
    a, b = Z_NOSE + TILE_WRAP[0] * NOSE_LEN, LENGTH - TILE_WRAP[1]
    t = min(max((z - a) / (b - a), 0.0), 1.0)
    return math.radians(TILE_SPAN) + (2 * math.pi - math.radians(TILE_SPAN)) * t * t * (3 - 2 * t)


def flap_width(f: dict, z: float) -> float:
    """How far a flap stands out from the hull at height z: its full span, then narrowing along the swept top."""
    top = f["z1"] - f["sweep"]
    return f["span"] if z <= top else f["tip"] + (f["span"] - f["tip"]) * (f["z1"] - z) / f["sweep"]


def flap_area(f: dict) -> float:
    return f["span"] * (f["z1"] - f["z0"] - f["sweep"]) + f["sweep"] * (f["span"] + f["tip"]) / 2


def tile_size() -> float:
    """Corner radius of one tile, from the published count over the area it must cover (hull, nose and flaps)."""
    zs = np.linspace(0.3, LENGTH - 0.05, 4000)
    r, slope = _surface(zs)
    arcs = np.array([tiled_arc(z) for z in zs])
    hull = np.trapezoid(arcs * r * np.sqrt(1 + slope**2), zs)  # integral of (angle x r) ds
    flaps = 2 * flap_area(AFT_FLAP) + 2 * flap_area(FWD_FLAP)
    each = (hull + flaps) / N_TILES
    return math.sqrt(2 * each / (3 * math.sqrt(3)))  # a regular hexagon's area is 3 sqrt(3) / 2 x corner radius^2


@lru_cache(maxsize=1)
def tiles() -> dict:
    """The tile and felt meshes and their counts."""
    s = tile_size()
    flats = math.sqrt(3) * s - TILE_GAP
    tile0 = S.hex_prisms([(0.0, 0.0)], flats, FELT_T, FELT_T + TILE_T)
    felt0 = S.hex_prisms([(0.0, 0.0)], math.sqrt(3) * s, 0.0, FELT_T)
    # rows up the meridian, 1.5 corner radii apart; across, one tile per sqrt(3) corner radii of arc
    zs = np.linspace(0.3, LENGTH - 1.0, 4000)
    r, _ = _surface(zs)
    arc = np.concatenate([[0.0], np.cumsum(np.hypot(np.diff(zs), np.diff(r)))])
    centres, rng = [], np.random.default_rng(TILE_EDGE_SEED)
    for k, sk in enumerate(np.arange(s, arc[-1], 1.5 * s)):
        z = float(np.interp(sk, arc, zs))
        rr, sl = _surface([z])
        if rr[0] < 0.6:
            break
        step = math.sqrt(3) * s / rr[0]  # one tile's angle at this height
        whole = int(2 * math.pi / step)
        half = tiled_arc(z) / 2 / step
        left, right = (round(half) + int(rng.integers(-1, 2)) for _ in range(2))  # the stepped edge
        if left + right >= whole - 1:  # all the way round: tiles spread evenly
            offsets, step = np.arange(whole) + 0.5 * (k % 2), 2 * math.pi / whole
        else:
            offsets = np.arange(-left, right) + 0.5 + 0.5 * (k % 2)
        centres += [(math.pi / 2 + o * step, z, rr[0], sl[0]) for o in offsets]
    C = np.array(centres)
    th, zc, rc, sl = C.T
    w = np.stack([np.cos(th), np.sin(th), -sl], 1) / np.sqrt(1 + sl**2)[:, None]  # outward normal
    u = np.stack([-np.sin(th), np.cos(th), np.zeros_like(th)], 1)  # round the hull
    v = np.cross(w, u)  # up the meridian; (u, v, w) is right-handed, so the winding stays outward
    base = np.stack([rc * np.cos(th), rc * np.sin(th), zc], 1)

    def lay(mesh):
        V0, F0 = mesh
        V = base[:, None, :] + V0[None, :, 0:1] * u[:, None, :] + V0[None, :, 1:2] * v[:, None, :]
        V = V + V0[None, :, 2:3] * w[:, None, :]
        F = F0[None] + (len(V0) * np.arange(len(C)))[:, None, None]
        return V.reshape(-1, 3), F.reshape(-1, 3)

    return dict(tile=lay(tile0), felt=lay(felt0), count=len(C), corner_r=s, flats=flats)


# --- the engines ---


def _engine(length: float, exit_r: float) -> tuple:
    """One Raptor in its own frame (z = 0 at the nozzle exit): a nozzle wall round its gas-side contour, and the
    powerhead (pumps and chamber top) as one solid."""
    head_h, throat_r, chamber_r = 0.9, 0.17, 0.3
    z_head = length - head_h
    z_throat = z_head - 0.65
    zs = np.linspace(0.0, z_throat, 24)
    bell = [(throat_r + (exit_r - throat_r) * ((z_throat - z) / z_throat) ** 1.7, z) for z in zs]
    contour = bell + [(chamber_r, z_throat + 0.2), (chamber_r, z_head)]
    nozzle = S.revolve(S.wall(contour, NOZZLE_T, inside=False), 96)
    head = S.revolve([(0.0, z_head), (0.55, z_head), (0.55, length), (0.0, length)], 48)
    return S.merge([nozzle, head])


def loft(rings) -> tuple:
    """A closed solid through convex rings of (x, y, z) points stacked up z, each counter-clockwise seen from +z,
    all with the same number of points; the first and last rings are capped."""
    R = np.asarray(rings, float)
    k, n = R.shape[:2]
    i, j = np.arange(n), (np.arange(n) + 1) % n
    side = np.concatenate([np.stack([i, j, n + j], 1), np.stack([i, n + j, n + i], 1)])
    F = [side + n * m for m in range(k - 1)]
    fan = np.arange(1, n - 1)
    F.append(np.stack([np.zeros(n - 2, int), fan + 1, fan], 1))  # bottom cap, facing -z
    F.append(n * (k - 1) + np.stack([np.zeros(n - 2, int), fan, fan + 1], 1))  # top cap, facing +z
    return R.reshape(-1, 3), np.vstack(F)


def _flap(f: dict, turn: float) -> tuple:
    """A flap at angle `turn`: a trapezoid slab whose root follows the hull, the tile layer on its windward face,
    and the half-round fairing over its hinge, which tapers to a cap above the flap."""
    th = f["t"] / 2
    zs = np.linspace(f["z0"], f["z1"], 25)
    root = _surface(zs)[0] - 0.002  # inside the hull's 3.97 mm wall

    def slab(y0, y1):
        rings = [
            [(r, y0, z), (r + flap_width(f, z), y0, z), (r + flap_width(f, z), y1, z), (r, y1, z)]
            for r, z in zip(root, zs)
        ]
        return S.place(loft(rings), turn_deg=turn)

    zf = np.linspace(f["z0"] - 0.3, f["z1"] + 1.2, 31)
    rings = []
    for z in zf:
        rho = f["fairing"] * (1.0 if z <= f["z1"] else max(0.06, 1 - (z - f["z1"]) / 1.2) ** 0.6)
        c = _surface([z])[0][0] - 0.002
        rings.append(
            [(c + rho * math.cos(a), rho * math.sin(a), z) for a in np.linspace(-math.pi / 2, math.pi / 2, 13)]
        )
    fairing = S.place(loft(rings), turn_deg=turn)
    y0, y1 = (th, th + TILE_T) if math.cos(math.radians(turn)) >= 0 else (-th - TILE_T, -th)  # the face toward +y
    return slab(-th, th), slab(y0, y1), fairing


def ship() -> tuple:
    """Every part in the body frame, and the key dimensions (tanks, engines, thrusters) for the flight layer."""
    L = layout()
    sec, loads = L["sections"], L["loads"]
    z_aft_eq, z_common, z_forward = L["z_aft_equator"], L["z_common"], L["z_forward"]
    parts = []

    # hull: one ring, placed 21 times, and the nose cone
    ring = S.revolve(S.wall([(R_HULL, 0.0), (R_HULL, RING_H)], RING_T))
    ring_kg = S.volume(ring) * MATERIALS["stainless steel 301"][0]
    parts.append(
        Part(
            "ring",
            "Hull ring",
            "hull",
            "stainless steel 301",
            ring,
            "sourced",
            [
                ("size", f"9 m across, {RING_H} m tall, {1000 * RING_T:.2f} mm wall", "sourced", WIKI),
                ("mass", f"{ring_kg:.0f} kg from its volume; {RING_KG:.0f} kg published", "derived", WIKI),
            ],
            thickness_mm=1000 * RING_T,
            places=[(0.0, 0.0, i * RING_H, 0.0) for i in range(N_RINGS)],
        )
    )
    nose = S.revolve(S.wall(nose_curve(), NOSE_T))
    parts.append(
        Part(
            "nose",
            "Nose cone",
            "hull",
            "stainless steel 301",
            nose,
            "assumed",
            [
                (
                    "shape",
                    f"a tangent ogive from the last ring, ended by a {NOSE_TIP_R} m round tip",
                    "assumed",
                    "photos",
                ),
                ("wall", f"{1000 * NOSE_T:.2f} mm, the rings' wall", "assumed", "none"),
                ("oxygen header", "its top is the oxygen header tank's wall", "sourced", WIKI),
            ],
            thickness_mm=1000 * NOSE_T,
        )
    )

    # domes, stringers, downcomers, header tanks
    dome_parts = [
        ("aft-dome", "Aft dome (oxygen tank floor)", dome(z_aft_eq, up=False)),
        ("common-dome", "Common dome (bulges into the oxygen tank)", dome(z_common, up=False)),
        ("forward-dome", "Forward dome (methane tank top)", dome(z_forward, up=True)),
    ]
    for key, label, curve in dome_parts:
        parts.append(
            Part(
                key,
                label,
                "tanks",
                "stainless steel 301",
                S.revolve(S.wall(curve, DOME_T)),
                "assumed",
                [
                    ("shape", f"elliptical, {DOME_DEPTH:.2f} m deep", "assumed", f"{WIKI}: elliptical in Block 2"),
                    ("wall", f"{1000 * DOME_T:.2f} mm", "assumed", "dome thickness is not published"),
                ],
                thickness_mm=1000 * DOME_T,
            )
        )
    blade = S.box(RI - STRINGER_DEPTH, RI, -STRINGER_T / 2, STRINGER_T / 2, 0.0, 1.0)
    for key, label, z0, z1, tag in (
        ("stringers-lox", "Stringers, oxygen tank", z_aft_eq, z_common, "sourced"),
        ("stringers-ch4", "Stringers, methane tank", z_common, z_forward, "assumed"),
    ):
        mesh = (blade[0] * [1.0, 1.0, z1 - z0], blade[1])
        parts.append(
            Part(
                key,
                label,
                "tanks",
                "stainless steel 301",
                mesh,
                tag,
                [
                    ("count", f"{N_STRINGERS}", tag, WIKI),
                    ("section", f"{1000 * STRINGER_DEPTH:.0f} x {1000 * STRINGER_T:.0f} mm blade", "assumed", "none"),
                ],
                thickness_mm=1000 * STRINGER_T,
                places=[(0.0, 0.0, z0, 360.0 * k / N_STRINGERS) for k in range(N_STRINGERS)],
            )
        )
    z_sump = z_common - DOME_DEPTH
    parts.append(
        Part(
            "downcomer",
            "Central downcomer (methane to the inner three engines)",
            "tanks",
            "stainless steel 301",
            S.tube((0, 0, AFT_APEX_Z + DOME_T), (0, 0, z_sump), 0.25, 0.004, 48),
            "assumed",
            [
                ("route", "from the methane sump at the common dome down through the oxygen tank", "sourced", WIKI),
                ("size", "0.5 m across, 4 mm wall", "assumed", "none"),
            ],
            thickness_mm=4.0,
        )
    )
    r_dc = 3.0
    h_dc = DOME_DEPTH * math.sqrt(1 - (r_dc / RI) ** 2)  # how far a dome sits from its equator at r_dc
    side_dc = S.tube((r_dc, 0, z_aft_eq - h_dc + 0.05), (r_dc, 0, z_common - h_dc - 0.05), 0.125, 0.003, 24)
    parts.append(
        Part(
            "downcomer-rvac",
            "Small downcomer (methane to a vacuum engine)",
            "tanks",
            "stainless steel 301",
            side_dc,
            "assumed",
            [
                ("count", "three, one per vacuum engine", "sourced", WIKI),
                ("size and route", "0.25 m across, straight down at 3 m from the axis", "assumed", "none"),
            ],
            thickness_mm=3.0,
            places=[(0.0, 0.0, 0.0, a) for a in (60.0, 180.0, 300.0)],
        )
    )
    floor_r = nose_r(LOX_HEADER_FLOOR) - NOSE_T
    parts.append(
        Part(
            "lox-header-floor",
            "Oxygen header tank floor",
            "tanks",
            "stainless steel 301",
            S.revolve(
                [
                    (0, LOX_HEADER_FLOOR),
                    (floor_r, LOX_HEADER_FLOOR),
                    (floor_r, LOX_HEADER_FLOOR + HEADER_FLOOR_T),
                    (0, LOX_HEADER_FLOOR + HEADER_FLOOR_T),
                ]
            ),
            "assumed",
            [("place", "the oxygen header is the top of the nose cone, closed by this plate", "sourced", WIKI)],
            thickness_mm=1000 * HEADER_FLOOR_T,
        )
    )
    a = np.linspace(-math.pi / 2, math.pi / 2, 33)
    sphere = (
        [(0.0, CH4_HEADER_Z - CH4_HEADER_R)]
        + [(CH4_HEADER_R * math.cos(t), CH4_HEADER_Z + CH4_HEADER_R * math.sin(t)) for t in a[1:-1]]
        + [(0.0, CH4_HEADER_Z + CH4_HEADER_R)]
    )
    parts.append(
        Part(
            "ch4-header",
            "Methane header tank",
            "tanks",
            "stainless steel 301",
            S.revolve(S.wall(sphere, DOME_T), 96),
            "assumed",
            [
                ("place", "directly below the oxygen header", "sourced", WIKI),
                ("size", f"a sphere {2 * CH4_HEADER_R:.1f} m across", "assumed", "none"),
            ],
            thickness_mm=1000 * DOME_T,
        )
    )
    for key, label, z0, z1, ang in (
        ("header-line-lox", "Oxygen header downcomer", LOX_HEADER_FLOOR, z_aft_eq - 0.5, 30.0),
        ("header-line-ch4", "Methane header downcomer", CH4_HEADER_Z, z_aft_eq - 0.5, 330.0),
    ):
        parts.append(
            Part(
                key,
                label,
                "tanks",
                "stainless steel 301",
                S.tube((2.2, 0, z1), (2.2, 0, z0), 0.06, 0.003, 16),  # clear of the methane header sphere
                "illustrative",
                [
                    (
                        "route",
                        "two downcomers carry the header tanks' propellant; their path is not given",
                        "sourced",
                        WIKI,
                    )
                ],
                thickness_mm=3.0,
                places=[(0.0, 0.0, 0.0, ang)],
            )
        )

    # propellant, settled aft at the catalog's full load
    liquids = {}
    for key, label, material, rho in (
        ("lox_main", "Liquid oxygen, main tank", "liquid oxygen", LOX_RHO),
        ("ch4_main", "Liquid methane, main tank", "liquid methane", CH4_RHO),
        ("lox_header", "Liquid oxygen, header tank", "liquid oxygen", LOX_RHO),
        ("ch4_header", "Liquid methane, header tank", "liquid methane", CH4_RHO),
    ):
        level, shape = fill(sec[key], loads[key] / rho)
        liquids[key] = dict(level=level, section=sec[key])
        parts.append(
            Part(
                key.replace("_", "-"),
                label,
                "propellant",
                material,
                S.revolve(shape),
                "derived",
                [
                    ("load", f"{loads[key] / 1e3:,.1f} t", "derived", f"{CATALOG}, less what the header tanks hold"),
                    (
                        "level",
                        f"{level:.2f} m, settled toward the engines",
                        "derived",
                        "the load over the tank's shape",
                    ),
                ],
                opacity=0.35,
            )
        )

    # engines and the thrust puck
    rsl, rvac = _engine(RSL_LEN, RSL_EXIT_R), _engine(RVAC_LEN, RVAC_EXIT_R)
    rsl_angles, rvac_angles = (0.0, 120.0, 240.0), (60.0, 180.0, 300.0)
    rsl_places = [
        (RSL_RING * math.cos(math.radians(a)), RSL_RING * math.sin(math.radians(a)), RSL_TOP - RSL_LEN, a)
        for a in rsl_angles
    ]
    rvac_places = [
        (RVAC_RING * math.cos(math.radians(a)), RVAC_RING * math.sin(math.radians(a)), RVAC_TOP - RVAC_LEN, a)
        for a in rvac_angles
    ]
    parts.append(
        Part(
            "raptor-3",
            "Raptor 3, sea level",
            "engines",
            "raptor engine",
            rsl,
            "summary",
            [
                ("size", f"{RSL_LEN} m long, {2 * RSL_EXIT_R} m across", "summary", RAPTOR),
                ("mass", f"{RSL_KG:,.0f} kg", "summary", RAPTOR),
                ("place", f"three on a {RSL_RING} m circle", "assumed", "none"),
            ],
            thickness_mm=1000 * NOZZLE_T,
            places=rsl_places,
            mass_kg=RSL_KG,
        )
    )
    parts.append(
        Part(
            "raptor-vacuum",
            "Raptor Vacuum",
            "engines",
            "raptor engine",
            rvac,
            "assumed",
            [
                ("size", f"{RVAC_LEN} m long, {2 * RVAC_EXIT_R} m across", "assumed", NOTE_RVAC),
                ("mass", f"{RVAC_KG:,.0f} kg", "assumed", "Raptor 3's mass plus a larger nozzle"),
                ("place", f"three on a {RVAC_RING} m circle, between the sea-level engines", "assumed", "none"),
            ],
            thickness_mm=1000 * NOZZLE_T,
            places=rvac_places,
            mass_kg=RVAC_KG,
        )
    )
    parts.append(
        Part(
            "thrust-puck",
            "Thrust puck",
            "engines",
            "thrust structure",
            S.revolve([(0, RSL_TOP), (1.1, RSL_TOP), (1.1, AFT_APEX_Z), (0, AFT_APEX_Z)], 64),
            "illustrative",
            [("mass", f"{PUCK_KG:,.0f} kg", "assumed", "none")],
            mass_kg=PUCK_KG,
        )
    )

    # heat shield
    T = tiles()
    parts.append(
        Part(
            "tiles",
            f"Heat-shield tiles ({T['count']:,} here)",
            "heat shield",
            "ceramic tile",
            T["tile"],
            "derived",
            [
                (
                    "count",
                    f"{N_TILES:,.0f} published; {T['count']:,} on hull and nose here, the rest on the flaps",
                    "sourced",
                    WIKI,
                ),
                (
                    "size",
                    f"{1000 * T['flats']:.0f} mm across flats",
                    "derived",
                    "the published count over the tiled area",
                ),
                ("thickness", f"{1000 * TILE_T:.0f} mm", "assumed", "not published"),
                ("attachment", "pinned to the hull over felt", "sourced", WIKI),
            ],
            thickness_mm=1000 * TILE_T,
        )
    )
    parts.append(
        Part(
            "felt",
            "Felt under the tiles",
            "heat shield",
            "tile felt",
            T["felt"],
            "assumed",
            [("layer", f"{1000 * FELT_T:.0f} mm", "assumed", f"{WIKI}: added after flight 10")],
            thickness_mm=1000 * FELT_T,
        )
    )
    cap = [(r, z) for r, z in nose_curve() if r < 0.65 or z > TIP_ZC + 0.9]  # where the tile rows stop
    parts.append(
        Part(
            "tile-cap",
            "Tiles on the nose tip",
            "heat shield",
            "ceramic tile",
            S.revolve(S.wall(cap, FELT_T + TILE_T, inside=False), 96),
            "assumed",
            [("layer", f"{1000 * (FELT_T + TILE_T):.0f} mm of felt and tile, drawn as one shell", "assumed", "photos")],
            thickness_mm=1000 * (FELT_T + TILE_T),
        )
    )

    # flaps: aft at +-x, forward 140 degrees apart about the leeward side (-y)
    flap_specs = [("aft", AFT_FLAP, a) for a in (0.0, 180.0)]
    flap_specs += [("forward", FWD_FLAP, 270.0 + s * FWD_FLAP_APART / 2) for s in (-1, 1)]
    for i, (kind, f, turn) in enumerate(flap_specs):
        slab, face, fairing = _flap(f, turn)
        parts.append(
            Part(
                f"flap-{kind}-{i % 2 + 1}",
                f"{kind.capitalize()} flap",
                "flaps",
                "flap structure",
                slab,
                "assumed",
                [
                    ("place", "two aft on the engine bay and oxygen tank, two forward on the nose", "sourced", WIKI),
                    (
                        "size",
                        f"{f['z1'] - f['z0']:.0f} m at the root, {f['tip']} m at the tip, {f['span']} m span, "
                        f"{f['t']} m thick",
                        "assumed",
                        "none",
                    ),
                ],
                thickness_mm=1000 * f["t"],
            )
        )
        parts.append(
            Part(
                f"flap-tiles-{kind}-{i % 2 + 1}",
                f"Tiles on the {kind} flap",
                "heat shield",
                "ceramic tile",
                face,
                "assumed",
                [("layer", f"{1000 * TILE_T:.0f} mm, drawn as one slab", "assumed", "none")],
                thickness_mm=1000 * TILE_T,
            )
        )
        cover = math.pi * f["fairing"] * (f["z1"] - f["z0"] + 0.9) * FAIRING_T * MATERIALS["stainless steel 301"][0]
        parts.append(
            Part(
                f"flap-fairing-{kind}-{i % 2 + 1}",
                f"Hinge fairing, {kind} flap",
                "flaps",
                "stainless steel 301",
                fairing,
                "illustrative",
                [
                    (
                        "shape",
                        f"half-round, {2 * f['fairing']} m across, tapering to a cap above the flap",
                        "assumed",
                        "photos",
                    ),
                    ("mass", f"{cover:,.0f} kg: a {1000 * FAIRING_T:.0f} mm sheet; drawn solid", "derived", "none"),
                ],
                thickness_mm=1000 * FAIRING_T,
                mass_kg=cover,
            )
        )

    # cold-gas thrusters
    thrusters = [(a, Z_NOSE - 2.0) for a in (45.0, 135.0, 225.0, 315.0)] + [(0.0, 20.0), (180.0, 20.0)]
    pod = S.box(R_HULL, R_HULL + 0.25, -0.15, 0.15, -0.2, 0.2)
    parts.append(
        Part(
            "thrusters",
            "Cold-gas thruster",
            "thrusters",
            "stainless steel 301",
            pod,
            "illustrative",
            [
                ("count", "four just below the payload bay, two on the oxygen tank", "sourced", WIKI),
                ("thrust and specific impulse", "not published", "illustrative", "none"),
            ],
            places=[(0.0, 0.0, z, a) for a, z in thrusters],
            mass_kg=20.0,
        )
    )

    tanks = []
    for key, name, rho in (
        ("lox_main", "oxygen main", LOX_RHO),
        ("ch4_main", "methane main", CH4_RHO),
        ("lox_header", "oxygen header", LOX_RHO),
        ("ch4_header", "methane header", CH4_RHO),
    ):
        z = [p[1] for p in sec[key]]
        tanks.append(
            dict(
                key=key,
                name=name,
                capacity_kg=loads[key],
                volume_m3=area_volume(sec[key]),
                aft_end_z=min(z),
                length=max(z) - min(z),
                radius=max(p[0] for p in sec[key]),
                fill_level_z=liquids[key]["level"],
            )
        )
    engines = [
        dict(key=f"raptor-3-{i + 1}", kind="sea level", mount=(x, y, RSL_TOP), axis=(0.0, 0.0, 1.0))
        for i, (x, y, _, _) in enumerate(rsl_places)
    ] + [
        dict(key=f"raptor-vacuum-{i + 1}", kind="vacuum", mount=(x, y, RVAC_TOP), axis=(0.0, 0.0, 1.0))
        for i, (x, y, _, _) in enumerate(rvac_places)
    ]
    dry = sum(p.total_kg for p in parts if p.group != "propellant")
    dims = dict(
        length=LENGTH,
        length_m=LENGTH,
        radius_m=R_HULL,
        dry_kg=dry,
        z_aft_equator=z_aft_eq,
        z_common=z_common,
        z_forward=z_forward,
        z_nose=Z_NOSE,
        tanks=tanks,
        engines=engines,
        thrusters=[
            dict(
                position=(R_HULL * math.cos(math.radians(a)), R_HULL * math.sin(math.radians(a)), z),
                note="direction, thrust and specific impulse not published",
            )
            for a, z in thrusters
        ],
        tiles=dict(count=T["count"], flats_m=T["flats"]),
        lox_barrel=L["lox_barrel"],
        ch4_barrel=L["ch4_barrel"],
    )
    return parts, dims


def views() -> list:
    """Places worth looking at: where to look from and to, and where to cut the ship open (see drover.views)."""
    _, d = ship()
    zc, zf, zn = d["z_common"], d["z_forward"], d["z_nose"]
    return [
        dict(
            key="ship",
            label="Whole ship",
            target=(0, 0, LENGTH / 2),
            eye=(-80, 25, LENGTH / 2 - 15),
            cut=None,
            note=f"{LENGTH} m tall and 9 m across: 21 stainless rings under a nose cone, tiles on the windward side, "
            "two flaps aft and two forward.",
        ),
        dict(
            key="nose-outside",
            label="Nose and forward flaps",
            target=(0, -1.0, 44.5),
            eye=(-13, -15, 41.0),
            cut=None,
            note="The leeward side of the nose: stainless panels with rows of fasteners at their seams, the forward "
            "flaps on their hinge fairings, and the tiles' stepped edge running up to the black tip.",
        ),
        dict(
            key="panels",
            label="Nose panels, close up",
            target=(-1.6, -3.4, 44.0),
            eye=(-3.4, -6.4, 43.2),
            cut=None,
            note="Close to the leeward nose: each panel's seams, a row of fasteners either side of every horizontal "
            "seam, and the brushed, slightly mismatched sheets. The pattern is drawn, not measured.",
        ),
        dict(
            key="aft-flap",
            label="Aft flap",
            target=(-6.0, 0.5, 10.0),
            eye=(-16, -9, 3.5),
            cut=None,
            note="An aft flap: ribs and cross braces on its steel face, the tiles on its windward face, the hinge "
            "fairing along the hull; behind it the rings' weld seams and the faint lines of the stringers inside.",
        ),
        dict(
            key="tanks",
            label="Tanks, cut open",
            target=(0, 0, 20.0),
            eye=(-62, 14, 14.0),
            cut=("lengthwise", 0.0),
            note=f"The oxygen tank below, its floor the aft dome; the common dome at {zc:.1f} m bulges down into it, "
            "so "
            f"methane gathers at its centre and falls through the central downcomer. The methane tank's top is the "
            f"forward dome at {zf:.1f} m.",
        ),
        dict(
            key="engines",
            label="Engine bay",
            target=(0, 0, 2.5),
            eye=(-9, 4, -4),
            cut=("lengthwise", 0.0),
            note="Three sea-level Raptors at the centre under the thrust puck, three Raptor Vacuums round them with "
            "their nozzle exits level with the skirt's edge.",
        ),
        dict(
            key="wall",
            label="Hull wall, close up",
            target=(0, R_HULL + 0.01, 15.0),
            eye=(0.25, R_HULL + 0.12, 15.6),
            cut=("across", 15.0),
            note=f"From the outside in on the windward side: a {1000 * TILE_T:.0f} mm tile, {1000 * FELT_T:.0f} mm of "
            f"felt and the {1000 * RING_T:.2f} mm stainless wall, with a stringer behind it and liquid oxygen inside.",
        ),
        dict(
            key="nose",
            label="Nose and header tanks",
            target=(0, 0, 46.0),
            eye=(-17, 5, 44.0),
            cut=("lengthwise", 0.0),
            note=f"The oxygen header fills the top of the nose cone above its floor at {LOX_HEADER_FLOOR:.0f} m; the "
            f"methane header hangs below it. The payload bay runs from the forward dome up to them; the rings end "
            f"at {zn:.2f} m.",
        ),
    ]


def summary() -> dict:
    """The solids set against the flight catalog's figures."""
    parts, d = ship()
    groups = {
        "dry": ("Airframe and engines", 85e3, lambda p: p.group != "propellant"),
        "lox": ("Liquid oxygen", LOX_KG, lambda p: p.material == "liquid oxygen"),
        "ch4": ("Liquid methane", CH4_KG, lambda p: p.material == "liquid methane"),
    }
    rows, mass, moment = [], 0.0, 0.0
    for label, budget, pick in groups.values():
        chosen = [p for p in parts if pick(p)]
        kg = sum(p.total_kg for p in chosen)
        rows.append(dict(label=label, solids_kg=kg, budget_kg=budget))
        for p in chosen:
            for mesh in placed(p):
                mass += p.copy_kg
                moment += p.copy_kg * S.centroid(mesh)[2]
    ring = next(p for p in parts if p.key == "ring")
    dry = rows[0]["solids_kg"]
    findings = [
        f"Rings. A 9 m ring {RING_H} m tall with a {1000 * RING_T:.2f} mm wall weighs {ring.copy_kg:,.0f} kg as a "
        "solid; "
        f"the published figure is about {RING_KG:,.0f} kg. The 21 rings weigh {ring.total_kg / 1e3:.1f} t.",
        f"Tanks. Sized for the catalog's 1,600 t with {100 * ULLAGE:.0f}% ullage and elliptical domes, the oxygen "
        f"barrel is {d['lox_barrel']:.2f} m long and the methane barrel {d['ch4_barrel']:.2f} m. The forward "
        "dome's top "
        f"is at {d['z_forward'] + DOME_DEPTH:.1f} m, below the last ring at {Z_NOSE:.2f} m.",
        f"Tiles. {N_TILES:,.0f} tiles over the windward half of the hull, the whole nose tip and the flaps "
        f"come to {1000 * d['tiles']['flats_m']:.0f} mm across flats; {d['tiles']['count']:,} sit on the hull and "
        "nose here.",
        f"Dry mass. The parts modelled weigh {dry / 1e3:.1f} t against the catalog's 85 t (an estimate, 75 to 100 t). "
        f"Not modelled: pressure tanks, avionics, wiring, plumbing, flap actuators, the engine bay's shielding, welds, "
        f"insulation and the payload door.",
        f"Centre of mass. Full, the solids put it {moment / mass:.1f} m from the aft end; the catalog's uniform-hull "
        f"model gives 16.4 m.",
    ]
    return dict(
        rows=rows,
        length_m=LENGTH,
        fleet_length_m=LENGTH,
        com_m=moment / mass,
        fleet_com_m=16.42,
        total_solids_kg=sum(r["solids_kg"] for r in rows),
        total_budget_kg=sum(r["budget_kg"] for r in rows),
        findings=findings,
        budget_label="Flight catalog",
        layout_label="catalog notes",
    )


def surfaces() -> dict:
    """The skin the viewer paints on parts, by part key (see viewer_template.html, 'surface skin'). Each value is
    {"kind": ..., numbers}; all lengths in metres, in the part's own frame. Kinds:
      hull        panel seams, fastener rows, brushed and patchy steel. ring_h: the ring part's height (seams at
                  its ends); z_nose: where the nose part's panels start; sheets: seams round a ring; gores: panels
                  round the nose; row: nose panel height; rivet: fastener pitch; stringers, str_z0, str_z1: faint
                  welds over that many stringers between those heights (part z plus the copy's z)
      flap        ribs and X braces. z0, z1: the flap's extent; root: its root's distance from the axis; span;
                  cell_z: rib pitch along z; cells_s: panels across the span
      tile-panel  a hexagon pattern on a flat slab of tiles. flats: one tile across flats
      tiles       mottled ceramic, for the tile prisms
      steel       brushed steel, for fittings
    """
    L = layout()
    hull = dict(
        kind="hull",
        ring_h=RING_H,
        z_nose=Z_NOSE,
        sheets=SKIN["sheets"],
        gores=SKIN["gores"],
        row=SKIN["row"],
        rivet=SKIN["rivet"],
        stringers=N_STRINGERS,
        str_z0=L["z_aft_equator"],
        str_z1=L["z_forward"],
    )
    out = {
        "ring": hull,
        "nose": hull,
        "tiles": dict(kind="tiles"),
        "tile-cap": dict(kind="tiles"),
        "thrusters": dict(kind="steel"),
    }
    for kind, f in (("aft", AFT_FLAP), ("forward", FWD_FLAP)):
        root = R_HULL if kind == "aft" else nose_r(0.5 * (f["z0"] + f["z1"]))
        for n in (1, 2):
            out[f"flap-{kind}-{n}"] = dict(
                kind="flap", z0=f["z0"], z1=f["z1"], root=root, span=f["span"], cell_z=1.0, cells_s=4
            )
            out[f"flap-tiles-{kind}-{n}"] = dict(kind="tile-panel", flats=tiles()["flats"] + TILE_GAP)
            out[f"flap-fairing-{kind}-{n}"] = dict(kind="steel")
    return out


SURFACES = surfaces()


if __name__ == "__main__":
    s = summary()
    print(f"{NAME}: {s['length_m']} m; centre of mass {s['com_m']:.1f} m full (catalog {s['fleet_com_m']} m)")
    for r in s["rows"]:
        print(f"  {r['label']:24s} solids {r['solids_kg'] / 1e3:8.1f} t   catalog {r['budget_kg'] / 1e3:8.1f} t")
    for f in s["findings"]:
        print(" -", f)
