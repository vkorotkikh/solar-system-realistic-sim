"""Tharsis, a fictional 480 m Martian battleship.

CO₂ fleet refit of the six-berth, three-wing prototype in commit 76c0b2e5.
Body coordinates are metres, +z toward the bow from the nozzle exit plane.
Run backend/shipyard/Martian/tharsis/build.py to export the ship.
"""

from __future__ import annotations

import math
from functools import lru_cache

import numpy as np

from . import sizing
from . import solids as S
from .Martian.arsia import _moments
from .parts import MATERIALS, Part, placed

NAME = "Tharsis class battleship"
SUBTITLE = "Martian Navy · 480 m · 800 crew · Four Budker-Tsander drives"

SPEC = "Tharsis prototype 76c0b2e5"
G0 = 9.80665
CREW, BERTHS_PER_DECK = 800, 80

FIG: dict = {}


def fig(key: str, value: float, unit: str, tag: str, source: str) -> float:
    """Record one figure the model is built from, and hand its value back."""
    FIG[key] = dict(value=value, unit=unit, tag=tag, source=source)
    return value


# --- mass, drive and reach ---
MASS_FULL = fig("mass, tanks full", 300.0e6, "kg", "assumed", f"{SPEC}: first estimate; summary() sets the solids against it")
PROPELLANT = fig("CO₂ propellant", 150.0e6, "kg", "assumed", f"{SPEC}: half the ship")
EXHAUST = fig("exhaust speed", 3.0e6, "m/s", "assumed", f"{SPEC}, assumption A2: 1% of light speed; no source")
SPRINT_G = fig("sprint acceleration", 3.0, "g", "assumed", f"{SPEC} design limit")
DRY_MASS = MASS_FULL - PROPELLANT - CREW * 100
THRUST = MASS_FULL * SPRINT_G * G0


# --- the solids ---
LENGTH = fig("length", 480.0, "m", "assumed", "the prototype overall length")
HULL_FLATS = fig("hull, across the flats", 60.0, "m", "assumed", f"{SPEC}: a six-sided hull")
DRUM_FLATS = fig("hangar drum, across the flats", 110.0, "m", "assumed", f"{SPEC}: the widest part")
PLATE_T = fig("hull skin", 0.03, "m", "assumed", "none; the armour plates stand on it")
ARMOUR_T = fig("armour plate", 0.12, "m", "assumed", "a ceramic plate; protection is not checked yet")
FRAME_FLATS = fig("thrust frame, across the flats", 84.0, "m", "assumed", "wide enough to carry the four drives")
SHROUD_FLATS = fig("drive shroud, aft edge across the flats", 92.0, "m", "illustrative", "a flared skirt round the drives")
Z_SHROUD = fig("drive shroud, aft edge", 25.0, "m", "illustrative", "the nozzles stand 25 m out of it")
Z_FAIRING = fig("stern fairing, forward edge", 82.0, "m", "illustrative", "where the stern meets the hull")
Z_TAPER = fig("bow taper, aft end", 440.0, "m", "illustrative", "the hull narrows from here to the bow cap")
TAPER_FLATS = fig("bow taper, forward end across the flats", 46.0, "m", "assumed", "clear of the citadel and its water jacket")
Z_CAP = fig("bow cap, top", 474.0, "m", "illustrative", "sensor masts stand on it to the full length")
Z_FRAME = fig("thrust frame, aft face", 60.0, "m", "assumed", "above the drives' chambers")
FRAME_T = fig("thrust frame depth", 2.0, "m", "assumed", "none")
Z_DRUM0 = fig("hangar drum, aft end", 320.0, "m", "assumed", f"{SPEC}: section lengths")
Z_DRUM1 = fig("hangar drum, forward end", 390.0, "m", "assumed", f"{SPEC}: section lengths")
Z_BOW = fig("bow cap, base", 467.0, "m", "assumed", "above the 2 m bow shield")
BOW_FLATS = fig("bow cap, top across the flats", 16.0, "m", "illustrative", "a blunt cap")
R_HULL = 81  # allow the cut slider to traverse the deployed radiator wings

KEEL_R = fig("keel radius", 6.0, "m", "assumed", "a tube on the axis from the thrust frame to the citadel")
KEEL_STRENGTH = fig("keel steel strength", 1.0e9, "Pa", "assumed", "a high-strength steel; no source")
KEEL_FACTOR = fig("keel safety factor", 1.5, "", "assumed", "none")
KEEL_T = fig(
    "keel wall",
    THRUST * KEEL_FACTOR / (2 * math.pi * KEEL_R * KEEL_STRENGTH),
    "m",
    "derived",
    "the sprint thrust of 8.83 GN over the tube's wall, held to strength / factor (sizing.axial_stress_pa)",
)

R_CIT = fig("citadel radius", 20.0, "m", "assumed", f"{SPEC}: 1,257 m2 a deck")
Z_CIT0 = fig("citadel, aft end", 391.5, "m", "assumed", "just forward of the drum")
Z_CIT1 = fig("citadel, forward end", 464.0, "m", "assumed", "under the bow shield")
CIT_STRENGTH = fig("pressure hull alloy strength", 3.0e8, "Pa", "assumed", "an aluminium alloy; no source")
CIT_T = fig(
    "citadel wall",
    sizing.hoop_wall_m(101_325.0, R_CIT, CIT_STRENGTH, 2.0),
    "m",
    "derived",
    "one atmosphere in a 20 m cylinder with a factor of 2 (sizing.hoop_wall_m)",
)
N_DECKS = int(fig("decks", 24, "decks", "derived", "3 m floors in the 72.5 m citadel; the spec's first guess was 25"))
DECK_PITCH = fig("deck height", 3.0, "m", "assumed", f"{SPEC}: floors across the thrust axis")
DECK_T = fig("deck plate", 0.02, "m", "assumed", "none")
SHAFT_R = fig("lift shaft radius", 2.5, "m", "assumed", "a lift and a ladder on the axis")
JACKET_T = fig("water jacket", 1.0, "m", "assumed", "1,000 kg/m2 of water round the crew; shielding not yet checked")
BOW_WATER = fig("bow shield water", 2.0, "m", "assumed", "none")

CABIN_DECKS = (*range(3, 9), *range(17, 21))
N_ROWS, TANKS_PER_ROW = 6, 5
TANK_LEN = fig("tank length", 35.0, "m", "assumed", "five tanks a row, so no propellant column is taller under thrust")
TANK_R = fig(
    "tank radius", math.sqrt(PROPELLANT / 1000.0 / (N_ROWS * TANKS_PER_ROW) / (math.pi * TANK_LEN)), "m", "derived", "thirty tanks hold the 150,000 t of CO₂"
)
TANK_STRENGTH = fig("tank steel strength", 6.0e8, "Pa", "assumed", "none")
TANK_T = fig(
    "tank wall",
    sizing.hoop_wall_m(1000.0 * SPRINT_G * G0 * TANK_LEN, TANK_R, TANK_STRENGTH, 1.5),
    "m",
    "derived",
    "the head of 35 m of CO₂ at 3 g, 1.03 MPa, with a factor of 1.5 (sizing.hoop_wall_m)",
)
R_ROW = fig("tank rows, distance from the axis", 18.0, "m", "assumed", "clear of the keel and of each other")
Z_TANK0 = fig("first tank, aft end", 78.0, "m", "assumed", "none")
TANK_PITCH = fig("tank pitch along the row", 36.5, "m", "assumed", "none")

WING_Z0, WING_Z1 = 150.0, 300.0
WING_LEAF = fig("wing leaf width", 25.0, "m", "assumed", "two leaves a wing, so a folded wing fits a hull face of 34.6 m")
WING_T = fig("wing thickness", 0.2, "m", "assumed", "none")
DRIVE_RING = fig("drive distance from the axis", 30.0, "m", "assumed", "four large drives in a cross (prototype layout), clear of each other")
DRIVE_EXIT_R = fig("drive nozzle exit radius", 17.0, "m", "illustrative", "the drive is fiction; its shape is not sized")
DRIVE_KG = fig("drive mass, each", 3.0e6, "kg", "assumed", f"{SPEC}, assumption A3: no source")
REACTOR_KG = fig("reactor mass", 5.0e6, "kg", "assumed", "none")
RAIL_KG = fig("rail accelerator mass, each", 1.5e6, "kg", "assumed", f"{SPEC}, assumption A4: masses only")
POD_KG = fig("thruster pod mass, each", 30.0e3, "kg", "assumed", "none; the thrust they need is set by the 90 s half-turn")
BERTH = dict(r0=32.0, r1=52.0, half_width=10.0, z0=325.0, z1=385.0)  # 60 m x 20 m x 20 m: a Starship fits

DRIVE_AT = [45.0, 135.0, 225.0, 315.0]  # the four drives, degrees about +z
FACES = [30.0 + 60.0 * k for k in range(6)]  # the way each hull face looks, degrees about +z
CORNERS = [60.0 * k for k in range(6)]
WING_FACES = [90.0, 210.0, 330.0]
HEX_K = math.sqrt(math.sqrt(3) / (2 * math.pi))  # across flats -> radius of the circle with the hexagon's area

MATERIALS.update(
    {
        "hull plate": (7850.0, "#3d4148", "assumed: steel's density; drawn dark slate"),
        "armour plate": (2700.0, "#d9d5c8", "assumed: a ceramic composite; drawn pale, so the plates and the gaps between them read"),
        "keel steel": (7850.0, "#7a8088", "assumed: steel's density"),
        "frame lattice": (785.0, "#6d737c", "assumed: a truss of one part steel in ten"),
        "pressure hull alloy": (2700.0, "#cfd4da", "assumed: an aluminium alloy"),
        "deck plate": (2700.0, "#b9bec6", "assumed: an aluminium alloy"),
        "shield water": (1000.0, "#8fd0ff", "water; kept as shielding, not burned"),
        "liquid CO₂": (1000.0, "#3f8cff", "assumed bulk density for the CO₂ refit"),
        "tank steel": (7850.0, "#9aa0a8", "assumed: steel's density"),
        "radiator panel": (100.0, "#1b1c1f", "assumed: 20 kg/m2 spread over a 0.2 m panel"),
        "drive unit": (1000.0, "#2c2f35", "not used: each drive's mass is set from its figure"),
        "reactor unit": (1000.0, "#8a6a4a", "not used: the reactor's mass is set from its figure"),
        "rail accelerator": (1000.0, "#555a63", "not used: each gun's mass is set from its figure"),
        "fitting": (1000.0, "#8b9099", "not used: fittings drawn for display carry no mass"),
        "gunmetal": (7850.0, "#354358", "assumed steel"),
        "lamp": (1000.0, "#b8ebff", "illuminated lens"),
        "beacon": (1000.0, "#ff752b", "illuminated lens"),
        "ion": (1000.0, "#6bd9ff", "drive glow"),
        "carbon fins": (100.0, "#141c28", "radiator finish"),
        "copper jacket": (8960.0, "#bc6f3a", "assumed copper"),
        "band paint": (1000.0, "#2f5fb3", "not used: a painted band, blue"),
    }
)

GROUPS = [
    ("hull", "Hull skin, stern shroud and bow"),
    ("armour", "Armour plates"),
    ("keel", "Keel and thrust frame"),
    ("citadel", "Crew pressure hull, decks and lift shaft"),
    ("shield", "Shield water"),
    ("hangar", "Hangar drum and berths"),
    ("power", "Reactor and radiator wings"),
    ("tanks", "CO₂ tanks"),
    ("propellant", "CO₂ propellant"),
    ("drives", "Budker-Tsander drives, four in a cross"),
    ("thrusters", "Turning thrusters"),
    ("weapons", "Main battery, rail accelerators and point defence"),
    ("markings", "Identification bands"),
]


def _hex(flats_out: float, flats_in: float, z0: float, z1: float):
    """A six-sided prism or tube from z0 to z1, corners on the x axis, faces looking along FACES."""
    ro, ri = flats_out * HEX_K, flats_in * HEX_K
    return S.revolve([(ri, z0), (ro, z0), (ro, z1), (ri, z1)], 6)


def _hex_cone(flats0: float, flats1: float, z0: float, z1: float, t: float = PLATE_T):
    """A six-sided shell of skin t whose width goes from flats0 at z0 to flats1 at z1."""
    return S.revolve([((flats0 - 2 * t) * HEX_K, z0), (flats0 * HEX_K, z0), (flats1 * HEX_K, z1), ((flats1 - 2 * t) * HEX_K, z1)], 6)


def _plates(z0: float, z1: float, n_along: int, r: float = HULL_FLATS / 2, width: float = 10.4, gap: float = 0.8):
    """Armour on one face (looking along +x): three plates across, n_along down the face, gaps between them."""
    length = (z1 - z0 - (n_along - 1) * gap) / n_along
    return S.merge([
        S.box(r, r + ARMOUR_T, y - width / 2, y + width / 2, z0 + i * (length + gap), z0 + i * (length + gap) + length)
        for y in (-(width + gap), 0.0, width + gap) for i in range(n_along)
    ])


def _turrets(r: float, ys) -> tuple:
    """Point-defence turrets on a face (looking along +x) at distance r: a round base and two barrels each."""
    shapes = []
    for y in ys:
        shapes.append(S.place(S.revolve([(0, 0), (1.5, 0), (1.5, 1.0), (0, 1.0)], 16), (r, y, 0.0), (1, 0, 0)))
        shapes += [S.tube((r + 1.0, y, dz), (r + 4.5, y, dz), 0.18, None, 8) for dz in (-0.45, 0.45)]
    return S.merge(shapes)


def _tube(r_out: float, r_in: float, z0: float, z1: float, n: int = 48):
    return S.revolve([(r_in, z0), (r_out, z0), (r_out, z1), (r_in, z1)], n)


def _can(r_out: float, t: float, z0: float, z1: float, n: int = 48):
    """A closed hollow cylinder: wall and both flat ends of thickness t."""
    ri = r_out - t
    return S.revolve([(0, z0), (r_out, z0), (r_out, z1), (0, z1), (0, z1 - t), (ri, z1 - t), (ri, z0 + t), (0, z0 + t)], n)


def _on(face_deg: float, radial: float = 0.0, z: float = 0.0) -> tuple:
    """A copy turned to look along a face (or corner) and moved out along it."""
    a = math.radians(face_deg)
    return (radial * math.cos(a), radial * math.sin(a), z, face_deg)


def _details(add):
    """Surface fittings shared by the flight mesh and cutaway.

    All details are closed solids so that the stencil fills their cut faces.
    Their mass is covered by the equipment allowance in flight_layout().
    """
    faces = [_on(a) for a in FACES]

    def fit(key, label, group, finish, shapes, places=faces):
        add(key, label, group, finish, S.merge(shapes), "illustrative",
            [("details", "visual model", "illustrative", "included in the equipment allowance")],
            places=places, mass_kg=0.0)

    # The shoulders, bow and stern all use tapered plates. Map each panel
    # from the local face coordinates (+x out) onto a sloping hexagonal flat.
    def panel(z0, z1, r0, r1, low, high, height):
        v, f = S.box(0, height, low, high, z0, z1)
        radius = r0 + (v[:, 2] - z0) * (r1 - r0) / (z1 - z0)
        v[:, 1] *= radius / math.sqrt(3)
        v[:, 0] += radius
        return v, f

    bays = [(25, 62, 46, 42), (62, 82, 42, 30), (306, 320, 30, 55),
            (390, 404, 55, 30), (440, 467, 30, 23), (467, 474, 23, 8)]
    for style, indices, finish in (("cheek", (0, 4), "armour plate"), ("flank", (1, 3), "gunmetal"),
                                   ("ridge", (2,), "band paint")):
        tiles = []
        for za, zb, ra, rb in bays:
            for t in (.02, .51):
                for i in indices:
                    u = -.96 + i * .39
                    tiles.append(panel(za + t*(zb-za), za + (t+.47)*(zb-za),
                                       ra + t*(rb-ra), ra + (t+.47)*(rb-ra), u, u+.36,
                                       .65 if i == 2 else .42))
        fit("plate-" + style, style.capitalize() + " panels", "armour", finish, tiles)

    # Separate heat pipes and removable cassettes on both radiator leaves.
    wings = [_on(a) for a in WING_FACES]
    root = HULL_FLATS / 2 + .2
    cells = []
    for i in range(12):
        for j in range(4):
            x = root + .75 + j*12.5
            z = WING_Z0 + 1 + i*12.5
            cells.append(S.box(x, x+11, -.17, .17, z, z+10.8))
    fit("radiators", "Radiator cassettes", "power", "carbon fins", cells, wings)
    fit("condenser", "Condenser loops", "power", "copper jacket", [
        S.box(root+.5, root+49.5, -.23, .23, z, z+.24)
        for z in np.arange(151.8, 299, 3.125)
    ], wings)
    fit("headers", "Coolant headers", "power", "gunmetal", [
        S.box(x-.47, x+.47, -.66, .66, WING_Z0, WING_Z1)
        for x in (31, 42.7, 55.2, 67.7, 79.7)
    ], wings)
    fit("hinges", "Wing latches", "power", "band paint", [
        S.box(x-1.4, x+1.4, -1, 1, z, z+2)
        for x in (31.6, 55.2, 78.8) for z in np.linspace(150, 298, 7)
    ], wings)
    fit("wing-lamps", "Wingtip markers", "markings", "beacon", [
        S.box(79.2, 80.2, -1.08, 1.08, z, z+1.5) for z in (150.3, 298.2)
    ], wings)

    # Recessed shutters sit below the guide rails. A blue recognition band
    # crosses both door halves. The access ladders flank the clear opening.
    shutters, slides, catches, lamps, vents = [], [], [], [], []
    for side in (-1, 1):
        y = side*5.5
        for k in range(6):
            z = 324.4 + k*10.3
            shutters.append(S.box(55.08, 55.33, y-5.14, y+5.14, z, z+9.65))
            slides.append(S.box(55.3, 55.66, y-4.5, y+4.5, z+.45, z+1.05))
            catches.append(S.box(55.3, 55.76, y-1.3, y+1.3, z+7.9, z+8.65))
        y = side*12
        slides.append(S.box(55.1, 56.55, y-.72, y+.72, 322, 388))
        for z in np.arange(324, 387, 7.5):
            lamps.append(S.box(56.55, 56.72, y-.38, y+.38, z, z+2.1))
        y = side*26
        for z in (323, 366):
            slides.append(S.box(55.1, 55.9, y-3, y+3, z, z+21))
            vents.append(S.box(55.9, 56, y-2.7, y+2.7, z+1, z+20))
            for t in range(2, 20, 2):
                slides.append(S.box(56, 56.5, y-2.35, y+2.35, z+t, z+t+.5))
        for z in (322, 381):
            catches.append(S.box(55, 56.5, side*18-3.5, side*18+3.5, z, z+7))
    fit("shutters", "Bay shutter segments", "hangar", "gunmetal", shutters)
    fit("guides", "Shutter tracks and louvers", "hangar", "fitting", slides)
    fit("clamps", "Door catches", "hangar", "armour plate", catches)
    fit("vents", "Air recovery vents", "hangar", "carbon fins", vents)
    fit("bay-lights", "Berthing lights", "hangar", "lamp", lamps)
    fit("door-stripe", "Shutter stripes", "markings", "band paint", [
        S.box(55.34, 55.7, y-5.14, y+5.14, 352, 358) for y in (-5.5, 5.5)
    ])
    fit("gallery", "Gantry tracks", "hangar", "gunmetal", [
        S.box(30, 31.8, y-1, y+1, 325, 385) for y in (-8, 8)
    ] + [S.box(30, 52, y-.5, y+.5, z, z+1.7) for y in (-12, 12) for z in (327, 354, 381)])

    # Intake grilles and external pipe runs along the long hull flats.
    fit("service", "Armour access hatches", "armour", "gunmetal", [
        S.box(30.12, 30.58, -3.1, 3.1, z, z+7.5)
        for z in (90, 111, 132, *range(155, 300, 22))
    ], [_on(a) for a in FACES if a not in WING_FACES])
    fit("slot", "Hatch fins", "armour", "fitting", [
        S.box(30.58, 30.93, -2.5, 2.5, z+i, z+i+.42)
        for z in (90, 111, 132, *range(155, 300, 22)) for i in range(1, 7)
    ], [_on(a) for a in FACES if a not in WING_FACES])
    fit("conduit", "Service trunks", "hull", "gunmetal", [
        S.box(30.05, 30.96, y-.7, y+.7, 84, 305) for y in (-15, 15)
    ])
    fit("tie", "Trunk couplings", "hull", "band paint", [
        S.box(30.17, 31.34, y-1.16, y+1.16, z, z+1.65)
        for y in (-15, 15) for z in range(85, 305, 15)
    ])

    # Flight's hullEffects.mjs drives these meshes from the live steering
    # torque. The forward bank points out and the aft pair fire tangentially.
    corner = HULL_FLATS / math.sqrt(3)
    fit("jet-bases", "Steering mounts", "thrusters", "gunmetal", [
        S.box(corner-1.35, corner+.25, -1.8, 1.8, -2.4, 2.4)
    ], [_on(c, z=z) for z in (90, 430) for c in CORNERS])
    fit("fork-jets-throats", "Forward steering jets", "thrusters", "carbon fins", [
        S.tube((corner+2.19, 0, z), (corner+2.8, 0, z), .46, None, 12)
        for z in (-1.2, 0, 1.2)
    ], [_on(c, z=430) for c in CORNERS])
    fit("jets-throats", "Aft steering jets", "thrusters", "carbon fins", [
        S.tube((corner+x, -1.95, 0), (corner+x, 1.95, 0), .28, None, 12)
        for x in (.55, 1.2, 1.85)
    ], [_on(c, z=90) for c in CORNERS])

    # Low armored cradles support the two long rails over the tapered bow.
    rail_sites = [_on(90), _on(270)]
    fit("rail-bed", "Rail cradles", "weapons", "gunmetal", [
        S.box(29.92, 30.6, -2.7, 2.7, 404, 441),
        S.box(30.4, 33.95, -2.35, 2.35, 460, 464),
    ] + [S.box(30-(z-440)*7/27-.7, 30.5, -1.9, 1.9, z, z+1.8)
         for z in (443, 449, 455, 461)], rail_sites)
    fit("rail-sleeves", "Rail sleeves", "weapons", "copper jacket", [
        S.box(30.16, 33.82, -1.85, 1.85, z, z+.7)
        for z in range(405, 460, 5)
    ], rail_sites)
    mounts = [_on(150), _on(330)]
    fit("turret-armour", "Turret casing", "weapons", "gunmetal", [
        S.box(36.6, 37.3, -4.4, 4.4, 417, 427),
        S.box(33, 36.3, -4.4, 4.4, 427, 429),
    ] + [S.place(_tube(1.15, .78, z, z+1.5, 16), (34.62, y, 0))
         for z in (429, 433, 437, 441, 445, 460) for y in (-2.2, 2.2)], mounts)
    fit("sight", "Turret optics", "weapons", "beacon", [
        S.box(37.3, 37.7, -1.5, 1.5, 424, 425),
    ], mounts)
    fit("face-plates", "Sensor collars", "hull", "gunmetal", [
        _tube(5.8, 4.2, 474, 474.8, 24), _tube(1.7, .27, 474, 476, 16)
    ], [(0, 0, 0, 0)])
    fit("scan", "Sensor optics", "hull", "lamp", [
        S.box(5.8, 6.7, -1.05, 1.05, 474, 474.3)
    ])
    fit("azimuth", "Bay steering collar", "hangar", "gunmetal", [
        _hex(111.2, 109.8, z, z+1.6) for z in (320, 388.4)
    ], [(0, 0, 0, 0)])

    drives = [_on(a, DRIVE_RING)[:3] + (0.0,) for a in DRIVE_AT]
    def bell(z):
        return DRIVE_EXIT_R - z*(DRIVE_EXIT_R-2.15)/50

    fit("clamps-bell", "Nozzle reinforcement", "drives", "gunmetal", [
        _tube(bell(z)+1.05, bell(z+1.2)-.05, z, z+1.2, 32) for z in (0, 5, 10, 16, 22, 30, 38)
    ], drives)
    fit("coils", "Magnetic coils", "drives", "copper jacket", [
        _tube(bell(z)+.6, bell(z+.52)-.05, z, z+.52, 32) for z in (2, 3.5, 7, 8.5, 12, 13.5, 18, 19.5)
    ], drives)
    fit("straps", "Bell ribs", "drives", "fitting", [
        S.place(S.place(S.box(0, .65, -.44, .44, 0, 24), (16.78, 0, .5), (-.297, 0, 1)), turn_deg=a)
        for a in range(0, 360, 30)
    ], drives)
    fit("throats", "Drive throats", "drives", "ion", [_tube(2.04, 0, 49.7, 49.9, 24)], drives)

    # The section shows the personnel ring, divided cabins and central lift.
    decks = [(0, 0, Z_CIT0 + CIT_T + i * DECK_PITCH, 0) for i in range(N_DECKS)]
    fit("bulkheads", "Pressure bulkheads", "citadel", "gunmetal", [
        S.place(S.box(7.8, 19.95, -.07, .07, .02, 3), turn_deg=a)
        for a in range(15, 360, 30)
    ] + [_tube(7.8, 7.66, .02, 2.99, 24)], decks)
    fit("path", "Lift thresholds", "citadel", "band paint", [
        _tube(4.1, SHAFT_R, .02, .22, 24)
    ], decks)
    # Ten cabins per deck with eight bunks each. Leave two sectors open
    # for shared services. The beds rest on frames fixed to the deck.
    cabins = [a for a in range(0, 360, 30) if a not in (0, 180)]
    cabin_floors = [decks[i] for i in CABIN_DECKS]
    fit("racks", "Bunk frames", "citadel", "deck plate", [
        S.place(S.box(x, x+.1, -2.9, 2.9, .02, 2.66), turn_deg=a)
        for a in cabins for x in (13, 15.35)
    ], cabin_floors)
    fit("bunks", "Crew bunks", "citadel", "copper jacket", [
        S.place(S.box(13.1, 15.35, y-.49, y+.49, z, z+.25), turn_deg=a)
        for a in cabins for z in (.32, 1.53) for y in (-2.2, -.8, .8, 2.2)
    ], cabin_floors)
    fit("consoles", "Operations and services", "citadel", "fitting", [
        S.place(S.box(11, 12.3, -2.1, 2.1, .02, 1.05), turn_deg=a)
        for a in range(0, 360, 30)
    ] + [S.place(S.box(17.8, 19.35, -2.7, 2.7, .02, 2.66), turn_deg=a)
         for a in range(0, 360, 30)], [p for i, p in enumerate(decks) if i not in CABIN_DECKS])
    fit("passage", "Cabin entrance surrounds", "citadel", "fitting", [
        S.place(S.box(7.52, 7.83, -.68, .68, .02, 2.26), turn_deg=a)
        for a in range(0, 360, 30)
    ], decks)
    fit("ladder", "Lift access ladder", "citadel", "gunmetal", [
        S.box(2.04, 2.29, -.54, .54, z, z+.09) for z in np.arange(.32, 3, .32)
    ] + [S.box(2.02, 2.46, y-.045, y+.045, 0, 3) for y in (-.54, .54)], decks)
    tanks = [_on(a, R_ROW, Z_TANK0 + k*TANK_PITCH) for a in FACES for k in range(TANKS_PER_ROW)]
    hoops = (1, 17, 33)
    fit("jackets", "Tank restraint hoops", "tanks", "band paint", [
        _tube(TANK_R+.24, TANK_R, z, z+.52, 24) for z in hoops
    ], tanks)
    # Tie each hoop to the keel and flank, clear of the propellant cylinder.
    fit("saddles", "Tank cradles", "tanks", "gunmetal", [
        S.box(lo, hi, -.94, .94, z+.04, z+.48)
        for lo, hi in ((KEEL_R-R_ROW-.1, -TANK_R-.06), (TANK_R+.06, HULL_FLATS/2-R_ROW))
        for z in hoops
    ], tanks)
    fit("feed", "CO₂ manifolds", "tanks", "copper jacket", [
        S.tube((9, y, 64), (9, y, 261), .45, None, 12) for y in (-2, 2)
    ] + [S.tube((9, y, z), (R_ROW-5, y, z), .37, None, 10)
         for y in (-2, 2) for z in Z_TANK0 + np.arange(TANKS_PER_ROW)*TANK_PITCH - .6])
    fit("risers", "Tank connections", "tanks", "copper jacket", [
        S.tube((-5, y, -.6), (-5, y, 0), .37, None, 10) for y in (-2, 2)
    ], tanks)


@lru_cache(maxsize=1)
def ship() -> tuple:
    """The parts in the body frame, and the dimensions other code reads."""
    parts: list = []
    inner = HULL_FLATS - 2 * PLATE_T

    def add(key, label, group, material, mesh, tag, claims, **more):
        parts.append(Part(key, label, group, material, mesh, tag, claims, **more))

    # hull: a prism, a taper to the bow cap, a fairing and a flared shroud round the drives
    skin = [("skin", f"{1000 * PLATE_T:.0f} mm; the armour plates stand on it", "assumed", "none")]
    add(
        "hull", "Hull skin", "hull", "hull plate", _hex(HULL_FLATS, inner, Z_FRAME + FRAME_T, Z_TAPER), "assumed",
        [("shape", f"six sides, {HULL_FLATS:.0f} m across the flats", "assumed", SPEC)] + skin, thickness_mm=1000 * PLATE_T,
    )
    add(
        "bow-taper", "Bow taper", "hull", "hull plate", _hex_cone(HULL_FLATS, TAPER_FLATS, Z_TAPER, Z_BOW), "illustrative",
        [("shape", f"narrows to {TAPER_FLATS:.0f} m across the flats over the last decks", "illustrative", "none")] + skin,
        thickness_mm=1000 * PLATE_T,
    )
    add(
        "bow-cap", "Bow cap", "hull", "hull plate",
        S.revolve(
            [((TAPER_FLATS - 2 * PLATE_T) * HEX_K, Z_BOW), (TAPER_FLATS * HEX_K, Z_BOW), (BOW_FLATS * HEX_K, Z_CAP), (0, Z_CAP),
             (0, Z_CAP - PLATE_T), ((BOW_FLATS - 2 * PLATE_T) * HEX_K, Z_CAP - PLATE_T)], 6),
        "illustrative", [("shape", "a blunt six-sided cap over the bow shield", "illustrative", "none")] + skin,
        thickness_mm=1000 * PLATE_T,
    )
    add(
        "mast", "Sensor masts", "hull", "fitting",
        S.merge([S.tube((0, 0, Z_CAP), (0, 0, LENGTH), 0.3, None, 8)]
                + [S.tube((x, y, Z_CAP), (x, y, Z_CAP + h), 0.2, None, 8) for x, y, h in ((3, 0, 4.5), (-3, 0, 4.5), (0, 3, 3.0), (0, -3, 3.0))]),
        "illustrative", [("job", "sensors and aerials; not sized", "illustrative", "none")], mass_kg=0.0,
    )
    add(
        "stern-fairing", "Stern fairing", "hull", "hull plate", _hex_cone(FRAME_FLATS, HULL_FLATS, Z_FRAME + FRAME_T, Z_FAIRING), "illustrative",
        [("shape", "joins the wide thrust frame to the hull", "illustrative", "none")] + skin, thickness_mm=1000 * PLATE_T,
    )
    add(
        "stern-shroud", "Drive shroud", "hull", "hull plate", _hex_cone(SHROUD_FLATS, FRAME_FLATS, Z_SHROUD, Z_FRAME + FRAME_T), "illustrative",
        [("shape", f"a skirt flaring to {SHROUD_FLATS:.0f} m across the flats round the four drives", "illustrative", "none")] + skin,
        thickness_mm=1000 * PLATE_T,
    )

    # armour: raised plates with gaps, none where the wings fold
    armour = [("plate", f"{1000 * ARMOUR_T:.0f} mm ceramic on the skin, three across each face with 0.8 m gaps", "assumed", "protection is not checked yet")]
    plain = [f for f in FACES if f not in WING_FACES]
    add("armour-aft", "Armour, aft hull", "armour", "armour plate", _plates(84.0, 146.0, 3), "assumed", armour,
        thickness_mm=1000 * ARMOUR_T, places=[_on(f) for f in FACES])
    add("armour-mid", "Armour, beside the wings", "armour", "armour plate", _plates(150.0, 304.0, 7), "assumed", armour,
        thickness_mm=1000 * ARMOUR_T, places=[_on(f) for f in plain])
    add("armour-fwd", "Armour, forward hull", "armour", "armour plate", _plates(406.0, 438.0, 2), "assumed", armour,
        thickness_mm=1000 * ARMOUR_T, places=[_on(f) for f in FACES])

    # keel and thrust frame
    add(
        "thrust-frame", "Thrust frame", "keel", "frame lattice", _hex(FRAME_FLATS, 0.0, Z_FRAME, Z_FRAME + FRAME_T), "assumed",
        [("job", "takes the four drives' thrust into the keel", "assumed", "none"),
         ("mass", "a lattice of one part steel in ten", "assumed", "none")],
    )
    add(
        "keel", "Keel", "keel", "keel steel", _tube(KEEL_R, KEEL_R - KEEL_T, Z_FRAME + FRAME_T, Z_DRUM1), "derived",
        [("wall", f"{1000 * KEEL_T:.0f} mm, for the sprint thrust of {THRUST / 1e9:.2f} GN", "derived", FIG["keel wall"]["source"]),
         ("limit", "one wall for the whole length, sized for the aft end; a tapered keel would weigh less", "assumed", "none")],
        thickness_mm=1000 * KEEL_T,
    )

    # citadel
    add(
        "citadel", "Crew pressure hull", "citadel", "pressure hull alloy", _can(R_CIT, CIT_T, Z_CIT0, Z_CIT1), "derived",
        [("wall", f"{1000 * CIT_T:.1f} mm for one atmosphere", "derived", FIG["citadel wall"]["source"]),
         ("decks", f"{N_DECKS} decks of {DECK_PITCH:.0f} m; down is toward the drives", "assumed", SPEC)],
        thickness_mm=1000 * CIT_T,
    )
    floor0 = Z_CIT0 + CIT_T
    add(
        "deck", "Deck", "citadel", "deck plate", _tube(R_CIT - CIT_T, SHAFT_R, 0.0, DECK_T), "assumed",
        [("plate", f"{1000 * DECK_T:.0f} mm; the lowest deck is the pressure hull's own floor", "assumed", "none")],
        thickness_mm=1000 * DECK_T, places=[(0.0, 0.0, floor0 + k * DECK_PITCH, 0.0) for k in range(1, N_DECKS)],
    )
    add(
        "lift-shaft", "Lift shaft", "citadel", "deck plate", _tube(SHAFT_R, SHAFT_R - DECK_T, floor0, Z_CIT1 - CIT_T, 24), "assumed",
        [("use", "a lift shaft under thrust, a corridor when weightless", "assumed", SPEC)],
        thickness_mm=1000 * DECK_T,
    )

    # shield water
    add(
        "water-jacket", "Water jacket", "shield", "shield water", _tube(R_CIT + 0.3 + JACKET_T, R_CIT + 0.3, Z_CIT0, Z_CIT1), "assumed",
        [("thickness", f"{JACKET_T:.0f} m of water round the crew", "assumed", "shielding not yet checked")], opacity=0.45,
    )
    add(
        "bow-shield", "Bow shield", "shield", "shield water", _hex(TAPER_FLATS - 0.5, 0.0, Z_BOW - BOW_WATER, Z_BOW), "assumed",
        [("thickness", f"{BOW_WATER:.0f} m of water across the bow", "assumed", "none")], opacity=0.45,
    )

    # hangar drum
    drum_in = DRUM_FLATS - 2 * PLATE_T
    add(
        "drum", "Hangar drum", "hangar", "hull plate", _hex(DRUM_FLATS, drum_in, Z_DRUM0, Z_DRUM1), "assumed",
        [("shape", f"six sides, {DRUM_FLATS:.0f} m across the flats, {Z_DRUM1 - Z_DRUM0:.0f} m long", "assumed", SPEC)],
        thickness_mm=1000 * PLATE_T,
    )
    add(
        "drum-end", "Drum end plate", "hangar", "hull plate", _hex(drum_in, HULL_FLATS, 0.0, PLATE_T), "assumed",
        [("job", "closes the drum round the hull", "assumed", "none")],
        thickness_mm=1000 * PLATE_T, places=[(0.0, 0.0, Z_DRUM0, 0.0), (0.0, 0.0, Z_DRUM1 - PLATE_T, 0.0)],
    )
    add(
        "berth-wall", "Wall between berths", "hangar", "hull plate",
        S.box(HULL_FLATS / math.sqrt(3) + 0.1, DRUM_FLATS / math.sqrt(3) - 0.1, -PLATE_T / 2, PLATE_T / 2, Z_DRUM0 + PLATE_T, Z_DRUM1 - PLATE_T),
        "assumed", [("job", "one wall from each hull corner to the drum's corner; six berths between them", "assumed", SPEC)],
        thickness_mm=1000 * PLATE_T, places=[_on(c) for c in CORNERS],
    )
    ramp = [("shape", "a ramp between the hull and the drum; not sized", "illustrative", "none")]
    add("drum-ramp-aft", "Drum ramp, aft", "hangar", "hull plate", _hex_cone(HULL_FLATS, DRUM_FLATS, Z_DRUM0 - 14.0, Z_DRUM0), "illustrative", ramp,
        thickness_mm=1000 * PLATE_T)
    add("drum-ramp-fwd", "Drum ramp, forward", "hangar", "hull plate", _hex_cone(DRUM_FLATS, HULL_FLATS, Z_DRUM1, Z_DRUM1 + 14.0), "illustrative", ramp,
        thickness_mm=1000 * PLATE_T)
    x0, x1 = DRUM_FLATS / 2, DRUM_FLATS / 2 + 0.3
    door = S.merge([
        S.box(x0, x1, -12.0, 12.0, 386.0, 387.0), S.box(x0, x1, -12.0, 12.0, 323.0, 324.0),
        S.box(x0, x1, -12.0, -11.0, 324.0, 386.0), S.box(x0, x1, 11.0, 12.0, 324.0, 386.0),
    ])
    add(
        "berth-door", "Berth door frame", "hangar", "fitting", door, "illustrative",
        [("door", "62 m x 22 m clear opening, one in each face of the drum", "illustrative", "fixed closed for flight")],
        places=[_on(f) for f in FACES], mass_kg=0.0,
    )

    # reactor and wings
    add(
        "reactor", "Reactor", "power", "reactor unit", _tube(12.0, KEEL_R + 0.2, 275.0, 305.0), "assumed",
        [("mass", f"{REACTOR_KG / 1e3:,.0f} t", "assumed", "none"), ("shape", "a ring round the keel", "illustrative", "none")],
        mass_kg=REACTOR_KG,
    )
    r_face = HULL_FLATS / 2 + 0.2
    leaf = [("panel", f"{WING_Z1 - WING_Z0:.0f} m x {WING_LEAF:.0f} m, radiates from both faces", "assumed", SPEC),
            ("mass", "20 kg/m2", "assumed", "none")]
    add(
        "wing-leaf", "Radiator wing leaf, spread", "power", "radiator panel",
        S.box(r_face, r_face + WING_LEAF, -WING_T / 2, WING_T / 2, WING_Z0, WING_Z1), "assumed", leaf,
        thickness_mm=1000 * WING_T, places=[_on(f, out) for f in WING_FACES for out in (0.0, WING_LEAF)],
    )
    add(
        "wing-frame", "Wing hinge boom and ribs", "power", "fitting",
        S.merge([S.tube((r_face - 0.1, 0, WING_Z0), (r_face - 0.1, 0, WING_Z1), 0.6, None, 12)]
                + [S.box(r_face, r_face + 2 * WING_LEAF, -0.35, 0.35, z, z + 0.6) for z in np.linspace(WING_Z0, WING_Z1 - 0.6, 7)]),
        "illustrative", [("job", "the hinge along the hull and seven ribs across each wing; not sized", "illustrative", "none")],
        places=[_on(f) for f in WING_FACES], mass_kg=0.0,
    )

    # tanks and propellant
    rows = [_on(f, R_ROW, Z_TANK0 + j * TANK_PITCH)[:3] + (0.0,) for f in FACES for j in range(TANKS_PER_ROW)]
    add(
        "tank", "CO₂ tank", "tanks", "tank steel", _can(TANK_R + TANK_T, TANK_T, 0.0, TANK_LEN + 2 * TANK_T), "derived",
        [("wall", f"{1000 * TANK_T:.1f} mm for 35 m of CO₂ at 3 g", "derived", FIG["tank wall"]["source"]),
         ("ends", "flat ends, domed ends omitted from this model", "illustrative", "none")],
        thickness_mm=1000 * TANK_T, places=rows,
    )
    add(
        "co2", "CO₂ propellant", "propellant", "liquid CO₂", _tube(TANK_R, 0.0, TANK_T, TANK_LEN + TANK_T), "derived",
        [("load", f"{PROPELLANT / len(rows) / 1e3:,.0f} t a tank, {PROPELLANT / 1e6:,.0f} thousand t in all", "derived", SPEC)],
        places=rows, opacity=0.55,
    )

    # drives
    drive = S.merge([
        S.revolve([(DRIVE_EXIT_R - 0.15, 0.0), (DRIVE_EXIT_R, 0.0), (2.15, 50.0), (2.0, 50.0)], 48),
        _tube(6.0, 0.0, 50.0, Z_FRAME),
    ])
    add(
        "drive", "Budker-Tsander drive", "drives", "drive unit", drive, "illustrative",
        [("mass", f"{DRIVE_KG / 1e3:,.0f} t each", "assumed", FIG["drive mass, each"]["source"]),
         ("exhaust", f"{EXHAUST / 1e3:,.0f} km/s", "assumed", FIG["exhaust speed"]["source"]),
         ("shape", "a chamber over a nozzle; the drive is fiction and its shape is not sized", "illustrative", "none")],
        places=[_on(a, DRIVE_RING)[:3] + (0.0,) for a in DRIVE_AT], mass_kg=DRIVE_KG,
    )

    # thrusters, guns, turrets, bands
    corner = HULL_FLATS / math.sqrt(3)
    add(
        "thruster-pod", "Turning thruster pod", "thrusters", "fitting", S.box(corner + 0.2, corner + 2.2, -1.5, 1.5, -2.0, 2.0), "illustrative",
        [("mass", f"{POD_KG / 1e3:.0f} t each", "assumed", "none"),
         ("thrust", "set by the half-turn in 90 s: about 20 MN at each end (first estimate)", "derived", SPEC)],
        places=[_on(c, 0.0, z) for z in (90.0, 430.0) for c in CORNERS], mass_kg=POD_KG,
    )
    top = HULL_FLATS / 2 + ARMOUR_T  # the outer face of the armour
    add(
        "rail", "Rail accelerator", "weapons", "rail accelerator", S.box(top + 0.3, top + 3.3, -1.5, 1.5, 404.0, 466.0), "illustrative",
        [("mass", f"{RAIL_KG / 1e3:,.0f} t each", "assumed", FIG["rail accelerator mass, each"]["source"]),
         ("limit", "nothing is fired in the simulator", "assumed", SPEC)],
        places=[_on(90.0), _on(270.0)], mass_kg=RAIL_KG,
    )
    add(
        "turret-main", "Main battery turret", "weapons", "fitting",
        S.merge([
            S.place(S.revolve([(0, 0), (6.0, 0), (6.0, 2.5), (0, 2.5)], 32), (top, 0.0, 422.0), (1, 0, 0)),
            S.box(top + 2.5, top + 6.5, -4.5, 4.5, 416.0, 428.0),
            S.tube((top + 4.5, -2.2, 428.0), (top + 4.5, -2.2, 462.0), 0.8, None, 12),
            S.tube((top + 4.5, 2.2, 428.0), (top + 4.5, 2.2, 462.0), 0.8, None, 12),
        ]),
        "illustrative", [("guns", "two barrels of 34 m a turret; drawn for display, no mass counted", "illustrative", SPEC)],
        places=[_on(150.0), _on(330.0)], mass_kg=0.0,
    )
    note = [("count", "placed for display; positions are illustrative", "illustrative", SPEC)]
    add("turret-hull", "Point-defence turrets, hull", "weapons", "fitting", _turrets(top, (-11.2, 11.2)), "illustrative", note,
        places=[_on(f, 0.0, z) for z in (100.0, 130.0, 420.0) for f in FACES], mass_kg=0.0)
    add("turret-drum", "Point-defence turrets, drum", "weapons", "fitting", _turrets(DRUM_FLATS / 2, (-20.0, 20.0)), "illustrative", note,
        places=[_on(f, 0.0, z) for z in (335.0, 375.0) for f in FACES], mass_kg=0.0)
    band = [("colour", "blue on a dark hull", "illustrative", SPEC)]
    add("band", "Identification band, hull", "markings", "band paint", _hex(HULL_FLATS + 0.14, HULL_FLATS + 0.04, 147.0, 149.4), "illustrative", band,
        mass_kg=0.0)
    add("band-drum", "Identification band, drum", "markings", "band paint", _hex(DRUM_FLATS + 0.14, DRUM_FLATS + 0.04, 352.0, 358.0), "illustrative", band,
        mass_kg=0.0)

    _details(add)
    d = dict(
        length=LENGTH,
        tanks=len(rows),
        berths=[dict(face_deg=f, **BERTH) for f in FACES],
        wing_area_m2=len(WING_FACES) * 2 * WING_LEAF * (WING_Z1 - WING_Z0),
        decks=[floor0 + k * DECK_PITCH for k in range(N_DECKS)],
    )
    return parts, d


def flight_layout():
    """Use the dry solids for the mass distribution, including fixed-mass engines and weapons.

    Distribute the remaining dry mass (wiring, stores and other equipment) in
    proportion to the solids. Propellant and personnel are added during flight.
    """
    parts, dims = ship()
    prop = next(p for p in parts if p.group == "propellant")
    dry = [p for p in parts if p.group != "propellant" and p.copy_kg]
    allowance = DRY_MASS / sum(p.total_kg for p in dry)
    centres = []
    tensor = np.zeros((3, 3))
    for p in dry:
        mass = p.copy_kg * allowance
        centre, moment = _moments(p.mesh, mass / S.volume(p.mesh))
        for x, y, z, angle in p.places:
            c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
            rot = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
            tensor += rot @ moment @ rot.T
            centres.append((mass, rot @ centre + [x, y, z]))
    com = sum(m * point for m, point in centres) / DRY_MASS
    for mass, point in centres:
        r = point - com
        tensor += mass * ((r @ r) * np.eye(3) - np.outer(r, r))

    # Round numerical noise on the symmetry axes before writing the table.
    return dict(
        lengthM=LENGTH, dryMassKg=DRY_MASS,
        dryComM=np.round(com, 8).tolist(),
        dryInertiaKgM2=np.rint((tensor + tensor.T) / 2).astype(int).tolist(),
        nozzles=[list(_on(angle, DRIVE_RING)[:2]) for angle in DRIVE_AT],
        nozzleRadiusM=DRIVE_EXIT_R - 0.15,
        berthsPerDeck=BERTHS_PER_DECK,
        quartersM=[dims["decks"][i] for i in CABIN_DECKS],
        radiatorAreaM2=2 * dims["wing_area_m2"],
        tanks=[dict(capacityKg=PROPELLANT / len(prop.places), lengthM=TANK_LEN, radiusM=TANK_R,
                    aftEndM=[x, y, z + TANK_T]) for x, y, z, _ in prop.places],
    )


def summary():
    """Compare the modeled solids with the fully equipped flight mass."""
    parts, _ = ship()
    data = flight_layout()
    dry = sum(p.total_kg for p in parts if p.group != "propellant")
    moment = sum(p.copy_kg * S.centroid(mesh)[2] for p in parts if p.copy_kg for mesh in placed(p))
    prop = next(p for p in parts if p.group == "propellant")
    mass = dry + prop.total_kg
    loaded = data["dryComM"][2] * DRY_MASS + sum(
        t["capacityKg"] * (t["aftEndM"][2] + t["lengthM"] / 2) for t in data["tanks"]
    ) + sum(h + DECK_T + 0.9 for h in data["quartersM"]) * BERTHS_PER_DECK * 100
    return dict(
        rows=[
            dict(label="Dry", solids_kg=dry, budget_kg=DRY_MASS),
            dict(label="CO₂", solids_kg=prop.total_kg, budget_kg=PROPELLANT),
            dict(label="Crew", solids_kg=0, budget_kg=CREW * 100),
        ],
        length_m=LENGTH, fleet_length_m=LENGTH, com_m=moment / mass,
        fleet_com_m=round(loaded / MASS_FULL, 1), total_solids_kg=mass, total_budget_kg=MASS_FULL,
        budget_label="Flight model", layout_label="flight",
        findings=[
            f"The flight model distributes {(DRY_MASS - dry) / 1000:,.0f} t of fittings, stores and equipment "
            "in proportion to the dry parts. The six berths are empty.",
            "The 800 crew occupy ten decks of the citadel. Water in the bow and crew jacket stays on board as shielding.",
            f"Thirty cylinders of radius {TANK_R:.2f} m carry 5,000 t of CO₂ each at an assumed density of 1,000 kg/m³.",
            f"The four fictional drives supply {THRUST / 1e9:.2f} GN together, enough for 3 g on full tanks.",
        ],
    )


def views() -> list:
    """Places worth looking at: where to look from and to, and where to cut the ship open."""
    return [
        dict(key="ship", label="Whole ship", target=(0, 0, 240), eye=(-622, 369, -175), cut=None,
             note=f"{LENGTH:.0f} m from nozzle exits to bow: four drives, thirty CO₂ tanks, three radiator wings, "
             "the hangar drum, the crew's citadel, the main battery and the bow shield."),
        dict(key="citadel", label="Citadel and decks", target=(0, 0, 428), eye=(-144, 31, 446), cut=("lengthwise", 0.0),
             note=f"{N_DECKS} decks of {DECK_PITCH:.0f} m across the thrust axis, a lift shaft on the axis, "
             f"{JACKET_T:.0f} m of water round the pressure hull and {BOW_WATER:.0f} m across the bow."),
        dict(key="quarters", label="Crew quarters", target=(0, 0, 408), eye=(-12, 0, 493), cut=("across", 408.9),
             note="Ten cabins share the deck. Each has eight bunks. The central shaft carries a lift and ladder."),
        dict(key="tanks", label="CO₂ tanks", target=(0, 0, 168), eye=(-42, 0, 314), cut=("across", 168),
             note="Six rows of tanks surround the keel. Move the cut along the hull to follow the five tanks in each row."),
        dict(key="hangar", label="Hangar drum", target=(0, 0, 350), eye=(-120, 95, 500), cut=("across", 355.0),
             note="Six berths round the keel, one behind each face, each clear for a 60 m x 20 m x 20 m ship."),
        dict(key="wings", label="Radiator wings", target=(0, 0, 240), eye=(-60, 230, 120), cut=None,
             note="Six leaves cover 22,500 m². Each leaf radiates heat from both faces."),
        dict(key="bow", label="Bow and main battery", target=(0, 0, 435), eye=(-120, 75, 545), cut=None,
             note="The forward armour, two main turrets on opposite faces, two rail accelerators, the taper and the sensor masts."),
        dict(key="drives", label="Drives", target=(0, 0, 35), eye=(-125, 80, -150), cut=None,
             note="Four Budker-Tsander drives in a cross under the thrust frame, inside a flared shroud; the keel carries their thrust forward."),
    ]


# The viewer's drawn finishes (see viewer_template.html, 'surface skin'): brushed steel for fittings, anodised frame.
SURFACES = {k: {"kind": "steel"} for k in ("drive", "turret-main", "turret-hull", "turret-drum", "rail", "wing-frame", "mast", "keel")}
SURFACES["thrust-frame"] = {"kind": "frame"}
for key in ("plate-cheek", "plate-flank", "armour-mid", "armour-fwd", "armour-aft", "tank", "drum"):
    SURFACES[key] = {"kind": "panels", "axis_x": 0, "row": 3, "around": 48, "z0": 0}
