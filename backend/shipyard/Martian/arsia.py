"""Hyperion, a Martian battlecruiser. Fictional concept in the shipyard's +z-forward frame.

Metres from the nozzle plane. The silhouette follows the supplied elevations. The internal
arrangement is a proposal. Machinery and armour envelopes use *bulk* densities including
voids. Masses are illustrative, not a structural analysis. All dimensions are in SI.
"""

from __future__ import annotations

import math
from functools import lru_cache

import numpy as np
from flight.vehicle import G0, Engine, MassModel, Structure, Tank, build_vehicle

from .. import solids as S
from ..parts import MATERIALS, Part
from . import arsia_brakes, arsia_mantle, arsia_stern

NAME = "Hyperion class · Martian battlecruiser"
LENGTH, R_HULL = 563, 108
DRY_MASS_KG = 270_000_000
# The plating templates use stations from the original 475.5 m elevation.
# Station 20 anchors the aft end of the radiator banks. The 15 m extension
# is entirely behind it, keeping the guns, bay, ribs and bow aligned. The
# forebody retains the extra ten metres ahead of the lower recovery lip.
BEAM_SCALE = 1.125
PROFILE = (0, 20, 60.3, 61.3, 62.15, 134.15, 135, 136, 242, 354, 425, 445, 475.5)
STATIONS = (0, 15 + 20 * 68 / 60.3, 83, 84, 85, 167, 168, 169, 289, 415,
            415 + (425 - 354) * 138 / 121.5, LENGTH - (475.5 - 445) * 138 / 121.5, LENGTH)


def _station(z):
    return np.interp(z, PROFILE, STATIONS)


def _template(metres):
    return np.interp(metres, STATIONS, PROFILE)


SUBTITLE = f"{LENGTH} m • {DRY_MASS_KG / 1000:,.0f} t dry • Four Budker–Tsander fusion drives"
PITCH, FLOOR_T = 3.5, 0.16
DECK_APOTHEM, DECK_CUT = 28, 9
OUTER_HATCH = 15.175
LIFT_DEPTH, LIFT_WIDTH = 3.2, 3.1
LIFT_X = DECK_APOTHEM - .3 - LIFT_DEPTH / 2
LIFT_DOOR_X = LIFT_X - LIFT_DEPTH / 2
COMMAND_OFFSET = -16.85
ROOM_FRONT, ROOM_REAR = 11.9, 21.8
ROOM_LENGTH = ROOM_REAR - ROOM_FRONT
ROOM_HALF_WIDTH, ROOM_SKIN = 4.6, .035
POD_OFFSET = 5.95
GUNNERY_FRONT, GNC_FRONT = 20.30, 17.90
VESTIBULE_FRONT, LANDING_START, RETURN_START = 9.5, 7.1, 36.65
BRIDGE_START, BRIDGE_LANDING_HALF_WIDTH = -1.2, 3
HALL_HALF_LENGTH, HALL_HALF_WIDTH = 22.2, 15
HALL_WALL = .2
SKIN_OUTER = DECK_APOTHEM + .03
BELT_PLATE, BELT_OUTER = DECK_APOTHEM + 1.10, DECK_APOTHEM + 1.16
HAB_TOP = 408
ZONES = (
    (3, "Sensors & navigation", "ops"),
    (7, "Flight operations", "ops"),
    (11, "Crew quarters", "cabins"),
    (13, "Galley & mess", "mess"),
    (14, "Intelligence", "ops"),
    (15, "Gunnery & GNC", "ops"),
    (16, "Combat information center", "ops"),
    (17, "Medical & triage", "medical"),
    (23, "Crew quarters", "cabins"),
    (26, "Life support", "plant"),
    (29, "Fabrication & repair", "plant"),
    (32, "Hangar support", "stores"),
)
N_DECKS = ZONES[-1][0]
HAB_BASE = HAB_TOP - N_DECKS * PITCH
RACKS_PER_DECK, BERTHS_PER_RACK = 68, 3
CREW_DECKS = sum(end - start for start, (end, _, kind) in zip([0] + [z[0] for z in ZONES], ZONES) if kind == "cabins")
CREW = CREW_DECKS * RACKS_PER_DECK * BERTHS_PER_RACK
POD_SITES = [(44, 44, 0, 0), (-44, 44, 0, 90), (-44, -44, 0, 180), (44, -44, 0, 270)]
POD_RADIUS = math.hypot(*POD_SITES[0][:2])
# Set the lip in physical metres. The collar recedes 75 mm per metre inboard.
POD_LIP, LIP_RAKE = _template([17.8, 0.075 * BEAM_SCALE])
POD_KNEE, POD_SOCKET = 122, 144
# Register the 45 m stern setback in the template used by the shell and pod armour.
STERN = _template(45)
# Flat radii in the plating template. Deeper corner cuts leave the four
# diagonal thrust frames clear.
TRUNK_R, TRUNK_BEVEL = 30, 18.5
TRUNK_STEP_R, TRUNK_STEP_BEVEL = 35, 17.5
TRUNK_STEP_END, TRUNK_FLAT = 164, 167
BAY_FLAT = 24  # Half of a 54 m wide flat after the transverse scale is applied.
# Ventral aperture, in metres along the thrust axis. Both vessels travel bow up.
DRIVES = [(x * BEAM_SCALE, y * BEAM_SCALE, z, a) for x, y, z, a in POD_SITES]
# The profile marks the outer frame, not the clear opening. Leave room inside
# for a bow-first turn about the berth centre before crossing the threshold.
BAY_CENTRE = 147.5
BAY_FLOOR, BAY_CEILING = BAY_CENTRE - 36, BAY_CENTRE + 36
FRAME_AFT, FRAME_FORE = _template([BAY_CENTRE - 33.5, BAY_CENTRE + 33.5])
BAY_SILL, BAY_LINTEL = _template([BAY_CENTRE - 31.5, BAY_CENTRE + 31.5])
DOOR_COURSES = 6
DOOR_BARS = np.linspace(BAY_SILL + 0.4, BAY_LINTEL - 0.4, DOOR_COURSES + 1)
GALLERY_COUNT = 12
GALLERY_PITCH = (BAY_CEILING - BAY_FLOOR) / GALLERY_COUNT
HANGAR = {
    "centreZM": BAY_CENTRE,
    "openingHeightM": _station(BAY_LINTEL) - _station(BAY_SILL),
    "openingWidthM": 34 * BEAM_SCALE,
    "heightM": BAY_CEILING - BAY_FLOOR,
    "widthM": 36 * BEAM_SCALE,
    "depthM": (37.7 + 39.1) * BEAM_SCALE,
    "levels": GALLERY_COUNT,
    "levelPitchM": GALLERY_PITCH,
    "boardingLevel": 8,
}
HANGAR_DOOR_PARTS = ("hangar-doors", "door-insets", "door-braces", "door-numbers", "door-lights", "door-lamp-seats")
# Shared by the exported solids and the close-up animation. Head coordinates
# use +Z along the barrel axis, with a pivot measured from the mounting plane.
PDC = {
    "pivotM": 2.20,
    "elevationDeg": 12,
    "muzzleM": 2.04,
    "faceM": 0.68,
    "caliberMm": 40,
    "barrels": 6,
    "pitchRadiusM": 0.119,
    "barrelRadiusM": 0.045,
    "collarRadiusM": 0.183,
    "ventRadiusM": 0.32,
    "ventZM": -0.83,
    "sensorXM": 0.425,
    "sensorZM": 0.70,
    "sensorRadiusM": 0.222,
    "podHeightM": 1.12,
    "podWidthM": 0.40,
    "podLengthM": 1.50,
    "podRiseM": 0.30,
    "podOffsetM": 0.726,
    "podCantDeg": 36,
    "baseRadiusM": 0.83,
    "baseTopM": 1.30,
    "bracketOffsetM": 0.31,
}
TANK_R, TANK_AFT, TANK_LEN = 14.2, 69, 64
# Average loading of chilled Martian CO₂ including tank headspace, in kg/m³.
PROPELLANT_LOADING = 1000
EXHAUST_SPEED = 32_000_000  # m/s for jet power and heat
# Fictional consumption bonus. Keep this separate from physical exhaust speed.
PROPELLANT_EFFICIENCY = 10
IMPULSE_PER_KG = EXHAUST_SPEED * PROPELLANT_EFFICIENCY
DESIGN_G = 15
DRIVE_THRUST_N = 16e9
REACTOR_POWER_W = 1.1e18
JET_EFFICIENCY = 0.95
# Two double-sided blades and two single-sided arrays per nacelle.
RADIATOR_BANKS = ((22, 39), (43, 70), (74, 95), (97, 119))
BANK_WIDTH = 9
# Count only the active 1,000 m² on each blade face. Banks follow the plating.
RADIATOR_AREA = len(DRIVES) * (
    4 * 1000 + 2 * BANK_WIDTH * BEAM_SCALE * sum(_station(b) - _station(a) for a, b in RADIATOR_BANKS)
)

FIG = {
    "Overall length": {
        "value": LENGTH,
        "unit": "m",
        "tag": "assumed",
        "source": "Includes the extended forecastle and the four projecting drives",
    },
    "Dry mass": {
        "value": DRY_MASS_KG / 1000,
        "unit": "t",
        "tag": "sourced",
        "source": "Design brief, excluding reaction mass, stores, munitions, crew and carried craft",
    },
    "Hangar height": {
        "value": HANGAR["heightM"],
        "unit": "m",
        "tag": "assumed",
        "source": "Twelve perimeter service levels at 6 m pitch around one open berth",
    },
    "Crew berths": {
        "value": CREW,
        "unit": "people",
        "tag": "derived",
        "source": "Ten quarters decks with 68 triple racks each, including Marines and reconnaissance teams",
    },
    "Effective radiator area": {
        "value": RADIATOR_AREA,
        "unit": "m²",
        "tag": "derived",
        "source": "Two blades per pod at 1,000 m² per face plus two banks of hull panels per pod",
    },
    "Deck pitch": {"value": PITCH, "unit": "m", "tag": "assumed", "source": "Floor to floor, along the thrust axis"},
    "Deck stack": {"value": HAB_TOP - HAB_BASE, "unit": "m", "tag": "derived", "source": "32 levels × 3.5 m"},
    "CO₂ tank volume per pod": {
        "value": math.pi * TANK_R**2 * TANK_LEN,
        "unit": "m³",
        "tag": "derived",
        "source": f"{TANK_R} m radius by {TANK_LEN} m long cylinder",
    },
    "Effective exhaust speed": {
        "value": EXHAUST_SPEED,
        "unit": "m/s",
        "tag": "assumed",
        "source": "Fictional Budker–Tsander jet speed for power and cooling",
    },
    "Propellant efficiency": {
        "value": PROPELLANT_EFFICIENCY,
        "unit": "×",
        "tag": "assumed",
        "source": "Gameplay multiplier for impulse per kilogram of CO₂, including steering and braking",
    },
    "Rated acceleration, full": {
        "value": DESIGN_G,
        "unit": "g",
        "tag": "assumed",
        "source": "Throttle decreases with mass to hold the same deck gravity",
    },
}
GROUPS = [
    ("bow", "Split bow & sensors"),
    ("battery", "Broadside mounts"),
    ("defence", "Point defence"),
    ("hull", "Armoured tower"),
    ("habitat", "Pressure hull & lifts"),
    ("decks", "Deck stack"),
    ("rooms", "Compartment fittings"),
    ("keel", "Reactor & keel"),
    ("bay", "Aft hangar"),
    ("arms", "Armoured drive shoulders"),
    ("pods", "Drive nacelles"),
    ("tanks", "CO₂ tanks"),
    ("engines", "Budker–Tsander drives"),
]

# Uniquely named finishes keep the shared shipyard material table independent of import order.
FINISHES = {
    # Heavier recovery machinery in the shorter jaw trims the centre of mass onto the drive axis.
    "recovery": (178.51, "#38393e"),
    "basalt": (48, "#3d3e44"),
    "iron": (64, "#585c62"),
    "carbon": (32, "#24262b"),
    "shadow": (28, "#101115"),
    "oxide": (115, "#934421"),
    "brass": (240, "#956545"),
    "titanium": (430, "#818487"),
    "bone": (120, "#a9a597"),
    "copper": (320, "#9b5436"),
    "coil": (450, "#53647a"),
    "gunmetal": (96, "#414753"),
    "lamp": (140, "#daf6ff"),
    "beacon": (140, "#ff3617"),
    "signal": (140, "#ff0018"),
    "anodized": (320, "#633522"),
    "plasma": (1, "#a6eaff"),
    "brake": (1, "#151927"),
    "steel": (7800, "#798697"),
    "propellant": (PROPELLANT_LOADING, "#3279a1"),
    "deck": (540, "#8c9ca7"),
    "partition": (420, "#becbd1"),
    "ops": (300, "#5f9faf"),
    "cabins": (215, "#83aa98"),
    "plant": (375, "#dd9952"),
    "medical": (210, "#b497ba"),
    "stores": (360, "#b58161"),
    "mess": (180, "#daba78"),
}
MATERIALS.update(
    {
        "Hyperion " + k: (rho, colour, "assumed density" if k in ("steel", "propellant") else "bulk estimate including voids")
        for k, (rho, colour) in FINISHES.items()
    }
)
SURFACES = {k: {"kind": "frame"} for k in ("rams", "feed", "bell", "trunnion", "pipes")}
SURFACES["reactor"] = {"kind": "panels", "row": 3.3, "around": 20, "z0": 81}


def deck_schedule():
    return [
        {"number": n, "floor_m": HAB_TOP - n * PITCH, "use": use, "kind": kind}
        for n in range(1, N_DECKS + 1)
        for _, use, kind in [next(zone for zone in ZONES if n <= zone[0])]
    ]


def _oct(x, y, w, h, c):
    """Chamfered rectangle, half extents w and h, counterclockwise as seen from the bow."""
    return np.array(
        [
            (x + a, y + b)
            for a, b in (
                (w, h - c),
                (w - c, h),
                (c - w, h),
                (-w, h - c),
                (-w, c - h),
                (c - w, -h),
                (w - c, -h),
                (w, c - h),
            )
        ]
    )


def _loft(stations, wall=0):
    """Join matching convex rings. A nonzero wall leaves a through passage at both ends."""
    rings = [np.column_stack((xy, np.full(len(xy), z, dtype=float))) for z, xy in stations]
    n = len(rings[0])
    vertices = np.vstack(rings)
    faces = []
    for level in range(len(rings) - 1):
        for i in range(n):
            a, b = level * n + i, level * n + (i + 1) % n
            faces.extend([(a, b, b + n), (a, b + n, a + n)])
    end = len(vertices) - n
    if wall:
        off = len(vertices)
        inner = vertices.copy()
        for i, ring in enumerate(rings):
            centre = ring[:, :2].mean(0)
            d = ring[:, :2] - centre
            inner[i * n : (i + 1) * n, :2] -= wall * d / np.linalg.norm(d, axis=1)[:, None]
        vertices = np.vstack([vertices, inner])
        faces += [(a + off, c + off, b + off) for a, b, c in faces]
        for i in range(n):
            j = (i + 1) % n
            faces.extend(
                [
                    (i, j + off, j),
                    (i, i + off, j + off),
                    (end + i, end + j, end + j + off),
                    (end + i, end + j + off, end + i + off),
                ]
            )
    else:
        for i in range(1, n - 1):
            faces.extend([(0, i + 1, i), (end, end + i, end + i + 1)])
    return vertices, np.array(faces)


def _case(*sections, wall=0):
    return _loft([(z, _oct(*xy)) for z, *xy in sections], wall)


def _plate(x0, x1, y, hw, z0, z1, c=0.8):
    """A chamfered panel normal to +x, from z0 to z1."""
    h = (z1 - z0) / 2
    outline = _oct(0, y, h, hw, min(c, 0.7 * h, 0.7 * hw))
    return S.place(_loft([(x0, outline), (x1, outline)]), (0, 0, z0 + h), (1, 0, 0))


def _ring(r, t, z0, z1, n=40):
    return S.revolve([(r - t, z0), (r, z0), (r, z1), (r - t, z1)], n)


def _around(count=4, start=0):
    return [(0, 0, 0, start + 360 * i / count) for i in range(count)]


def _radial(mesh, n=4, angle=0):
    return S.merge(S.place(mesh, turn_deg=a) for *_, a in _around(n, angle))


def pressure_outline(apothem):
    """Offset all eight flats by the same distance normal to each face."""
    # Moving each principal flat by d increases the corner's x + y by
    # 2d. The diagonal wall advances by only sqrt(2)d in that coordinate.
    cut = DECK_CUT + (2 - math.sqrt(2)) * (apothem - DECK_APOTHEM)
    return _oct(0, 0, apothem, apothem, cut)


def _pressure_slab(tiles, z0, z1):
    """Extrude adjoining convex tiles as one skin, with walls only on exposed edges."""
    index, boundary, top = {}, set(), []
    for tile in tiles:
        ids = [index.setdefault(tuple(point), len(index)) for point in tile]
        top.extend((ids[0], ids[i], ids[i + 1]) for i in range(1, len(ids) - 1))
        for a, b in zip(ids, ids[1:] + ids[:1]):
            if (b, a) in boundary:
                boundary.remove((b, a))
            else:
                boundary.add((a, b))
    vertices = np.array([(*xy, z) for z in (z0, z1) for xy in index])
    n = len(index)
    faces = [(c, b, a) for a, b, c in top]
    faces.extend((a + n, b + n, c + n) for a, b, c in top)
    for a, b in sorted(boundary):
        faces.extend([(a, b, b + n), (a, b + n, a + n)])
    return vertices, np.array(faces)


def _pressure_band(outer, inner, z0, z1):
    rim = pressure_outline(outer)
    if not inner:
        return _loft([(z0, rim), (z1, rim)])
    bore = pressure_outline(inner)
    tiles = [(rim[i - 1], rim[i], bore[i], bore[i - 1]) for i in range(len(rim))]
    return _pressure_slab(tiles, z0, z1)


def _pressure_floor(*, apron=False):
    """Octagonal slab with two through wells. Command decks get only the outer apron."""
    rim = pressure_outline(DECK_APOTHEM)
    door, back, half = LIFT_DOOR_X, LIFT_DOOR_X + LIFT_DEPTH, LIFT_WIDTH / 2

    # Join the shaft corners directly to the pressure flats. A half turn
    # repeats the narrow strip behind the car and the cap above the hall.
    tiles = [[rim[-1], rim[0], (back, half), (back, -half)]]
    if apron:
        cut = HALL_HALF_WIDTH
        tiles.append([*rim[:4], (-door, cut), (door, cut)])
        flank = [(door, half), (back, half), rim[0], (door, cut)]
        tiles.extend([flank, [(x, -y) for x, y in reversed(flank)]])
    else:
        tiles.append([*rim[:4], (-back, half), (-door, half), (door, half), (back, half)])
    tiles += [[(-x, -y) for x, y in tile] for tile in tiles]
    if not apron:
        tiles.append([(-door, -half), (door, -half), (door, half), (-door, half)])
    return _pressure_slab(tiles, 0, FLOOR_T)


def _outer_aisle(outer, z0, z1):
    """Stop the perimeter markings on either side of each lift casing."""
    def edge(radius):
        return [(radius, LIFT_WIDTH / 2), *pressure_outline(radius)[:4], (-radius, LIFT_WIDTH / 2)]

    a, b = edge(outer), edge(DECK_APOTHEM - 1.6)
    tiles = [(a[i - 1], a[i], b[i], b[i - 1]) for i in range(1, len(a))]
    return _radial(_pressure_slab(tiles, z0, z1), 2)


def _lifts(add, decks):
    """Opposite railgun-side wells with continuous guides and inward-facing doors."""
    levels = [(0, 0, d["floor_m"], 0) for d in decks]
    front, back = LIFT_DOOR_X, LIFT_DOOR_X + LIFT_DEPTH
    half, skin = LIFT_WIDTH / 2, .12
    head = FLOOR_T + 2.386
    well = [
        S.box(back - skin, back, -half, half, 0, PITCH),
        S.box(front, front + skin, -1, 1, 0, FLOOR_T),
        S.box(front, front + skin, -1, 1, head, PITCH),
    ]
    guides = []
    for side in (-1, 1):
        a, b = sorted((side * (half - skin), side * half))
        well.append(S.box(front + skin, back - skin, a, b, 0, PITCH))
        a, b = sorted((side, side * half))
        well.append(S.box(front, front + skin, a, b, 0, PITCH))
        a, b = sorted((side * (half - skin - .12), side * (half - skin)))
        guides.append(S.box(LIFT_X - .11, LIFT_X + .11, a, b, HAB_BASE, HAB_TOP))
    add("lift-wells", "Outboard lift wells", "decks", "titanium", _radial(S.merge(well), 2), levels)
    add("lift-doors", "Lift doors", "decks", "oxide",
        _radial(S.box(front, front + skin, -1, 1, FLOOR_T, head), 2), levels)
    add("guides", "Lift guides", "habitat", "oxide", _radial(S.merge(guides), 2))
    cars = []
    for side, number in ((1, 12), (-1, 23)):
        z = HAB_TOP - number * PITCH
        outline = _oct(side * LIFT_X, 0, 1.43, 1.28, .2)
        cars.append(_loft([(z, outline), (z + 2.9, outline)]))
    add("lifts", "Paired lifts", "habitat", "iron", S.merge(cars))


def _citadel(add, command):
    """Continuous backing under three courses of individually replaceable armour."""
    bottom, top = command[16], command[14] + PITCH
    liner, backing = DECK_APOTHEM + .35, DECK_APOTHEM + .88
    add("citadel-liner", "Command isolation liner", "habitat", "carbon",
        _pressure_band(liner, DECK_APOTHEM + .04, bottom, top))
    add("citadel-belt", "Command armour backing", "habitat", "basalt",
        _pressure_band(backing, liner, bottom, top))
    add("citadel-ends", "Command belt end frames", "habitat", "oxide", S.merge([
        _pressure_band(BELT_OUTER, backing, z, z + .36) for z in (bottom, top - .36)
    ]))
    # Each quarter turn repeats one long flat and its neighbouring chamfer.
    # Project the backing corner into each face's normal and tangent frame.
    x, y = pressure_outline(backing)[0]
    diagonal = (x + y) / math.sqrt(2)
    short = (x - y) / math.sqrt(2)
    plates = []
    for angle, radius, span, count in ((0, x, y, 8), (45, diagonal, short, 2)):
        width = 2 * span / count
        outer = radius + (BELT_PLATE - backing)
        panels = []
        for z in command.values():
            lo, hi = max(bottom + .36, z), min(top - .36, z + PITCH)
            for i in range(count):
                centre = (i + .5) * width - span
                panels.append(_plate(radius, outer, centre, width / 2 - .035, lo + .035, hi - .035, .30))
        plates.append(S.place(S.merge(panels), turn_deg=angle))
    add("citadel-plates", "Command armour panels", "habitat", "titanium", S.merge(plates), _around())


def _command_frames(add, command):
    """Transfer loads from the command chamber to the four long pressure flats."""
    levels = [(0, 0, z, 0) for z in command.values()]
    ribs = []
    for u in (-14, -8, -2, 2, 8, 14):
        ribs.append(S.box(u - .11, u + .11, HALL_HALF_WIDTH + HALL_WALL, DECK_APOTHEM, FLOOR_T, PITCH))
        ribs.append(S.box(LIFT_DOOR_X + HALL_WALL, DECK_APOTHEM, u - .11, u + .11, FLOOR_T, PITCH))
    add("command-aprons", "Isolated service decks", "decks", "carbon", _pressure_floor(apron=True), levels)
    add("command-frames", "Command transverse webs", "decks", "iron", _radial(S.merge(ribs), 2), levels)


# D17 uses ship X. The room and its sight well share the front edge of the CIC.
RECEIVING_FRONT, RECEIVING_REAR = COMMAND_OFFSET + ROOM_FRONT, COMMAND_OFFSET + ROOM_REAR
RECEIVING_HALF_WIDTH, RECEIVING_SKIN = 2.5, .10
RECEIVING_DOOR_Y, RECEIVING_DOOR_WIDTH, RECEIVING_DOOR_HEIGHT = 1.42, 1.60, 2.18
WELL_START, SUMP_DEPTH = -12.6, .5


def _receiving_room(add, level):
    """One D17 room with two open hatches onto the aisle from lift B."""
    front, rear = RECEIVING_FRONT, RECEIVING_REAR
    half, t = RECEIVING_HALF_WIDTH, RECEIVING_SKIN
    centre, width = RECEIVING_DOOR_Y, RECEIVING_DOOR_WIDTH
    inside, outside = centre - width / 2, centre + width / 2
    head, top = FLOOR_T + RECEIVING_DOOR_HEIGHT, PITCH - SUMP_DEPTH
    walls = [
        S.box(rear - t, rear, -half, half, FLOOR_T, top),
        S.box(front + .04, front + t, -inside, inside, FLOOR_T, top),
    ]
    leaves, braces, lights = [], [], []
    lintels, crosses, indicators = [], [], []

    def cross(x, y, z, run, rise, turn=0, strap=.077):
        # Two flat diagonal straps laid one over the other, inside the door recess.
        length = math.hypot(run, rise)
        for sign, depth in ((-1, 0), (1, .01)):
            v, f = S.box(depth, depth + .01, -length / 2, length / 2, -strap / 2, strap / 2)
            v[:, 1:] = v[:, 1:] @ np.array([[run, sign * rise], [-sign * rise, run]]) / length
            yield S.place((v, f), (x, y, FLOOR_T + z), turn_deg=turn)

    for side in (-1, 1):
        a, b = sorted((side * (half - t), side * half))
        walls.append(S.box(front, rear - t, a, b, FLOOR_T, top))
        a, b = sorted((side * outside, side * (half - t)))
        walls.append(S.box(front + .02, front + t, a, b, FLOOR_T, top))
        y = side * (outside + half) / 2
        lights.append(S.box(front, front + .02, y - .04, y + .04, FLOOR_T + 1.385, FLOOR_T + 1.755))

        # The folded pair rests against the centre pier. The wider panels
        # park along the inner side walls, clear of both 1.60 m passages.
        y, z = side * .275, RECEIVING_DOOR_HEIGHT / 2
        leaves.append(S.box(front + .02, front + .04, y - .25, y + .25, FLOOR_T + .07, head - .07))
        braces.extend(cross(front, y, z, .38, 1.84, strap=.058))
        a, b = sorted((side * (half - t - .08), side * (half - t)))
        x = front + t
        leaves.append(S.box(x, x + width, a, b, FLOOR_T + .07, head - .07))
        braces.extend(cross(x + width / 2, side * (half - t - .10), z, width - .2, 1.84, side * 90))

        # Overhead parts stay out of the projected deck plan.
        a, b = sorted((side * inside, side * outside))
        y = side * centre
        lintels.append(S.box(front + .02, front + t, a, b, head, top))
        crosses.extend(cross(front, y, 2.54, width - .24, .26))
        indicators.append(S.box(front, front + .02, y - .60, y + .60, head + .0425, head + .0975))

    add("receiving", "Medical receiving room", "decks", "partition", S.merge(walls), level, thickness=t)
    add("receiving-doors", "Retracted receiving doors", "rooms", "carbon", S.merge(leaves), level)
    add("receiving-braces", "Receiving door braces", "rooms", "partition", S.merge(braces), level)
    add("receiving-lights", "Receiving jamb indicators", "rooms", "beacon", S.merge(lights), level)
    add("receiving-lintels", "Receiving hatch lintels", "habitat", "carbon", S.merge(lintels), level)
    add("receiving-lintel-braces", "Receiving lintel braces", "habitat", "partition", S.merge(crosses), level)
    add("receiving-lintel-lights", "Receiving hatch lights", "habitat", "beacon", S.merge(indicators), level)


def _habitat(add, decks):
    _lifts(add, decks)
    command = {d["number"]: d["floor_m"] for d in decks if 14 <= d["number"] <= 16}
    decks = [d for d in decks if d["number"] not in command]
    floors = [(0, 0, d["floor_m"], 0) for d in decks]
    add(
        "floors",
        "Transverse floors",
        "decks",
        "deck",
        _pressure_floor(),
        floors,
        "Top face is the walking surface. Under thrust down is toward the nozzle plane.",
        FLOOR_T,
    )
    add("shell", "Octagonal pressure vessel", "habitat", "steel",
        _pressure_band(SKIN_OUTER, DECK_APOTHEM, HAB_BASE, HAB_TOP), thickness=.03)
    _citadel(add, command)
    _command_frames(add, command)
    add(
        "ends",
        "Pressure bulkheads",
        "habitat",
        "steel",
        _pressure_band(SKIN_OUTER, 0, 0, .04),
        [(0, 0, z, 0) for z in (HAB_BASE - 0.04, HAB_TOP)],
        thickness=0.04,
    )
    # Two straight rows replace the radial lobby walls. Short returns tie
    # the six enlarged rooms into the existing dividers at their inner ends.
    angle = math.pi / 8
    tip = 6.7
    reach, bend = tip * math.cos(angle), tip * math.sin(angle)
    end = (DECK_APOTHEM - 1.8) / math.cos(angle)
    divider = S.place(S.box(tip, end, -.08, .08, FLOOR_T, PITCH), turn_deg=22.5)
    # Mitre each jamb against the inner face of the angled divider.
    x0, x1 = OUTER_HATCH - .075, OUTER_HATCH + .075
    jamb = [(x0, 1), (x1, 1)] + [(x, x * math.tan(angle) - .08 / math.cos(angle)) for x in (x1, x0)]
    outer = [_loft([(FLOOR_T, xy), (PITCH, xy)]) for xy in (jamb, [(x, -y) for x, y in reversed(jamb)])]
    row = 4.2
    inner = []
    for side in (-1, 1):
        for start, stop in ((1, row - 1), (row + 1, reach + .08)):
            a, b = sorted((side * start, side * stop))
            inner.append(S.box(a, b, row - .09, row + .09, FLOOR_T, PITCH))
        for x, y0, y1 in ((reach, bend, row - .09), (bend, row + .09, reach)):
            inner.append(S.box(side * x - .08, side * x + .08, y0, y1, FLOOR_T, PITCH))
    walls = S.merge([_radial(S.merge([divider, *outer]), 8), _radial(S.merge(inner), 2)])
    # Medical sits just under the service deck of the command well.
    regular = [p for p, d in zip(floors, decks) if d["number"] != 17]
    add("walls", "Radial bulkheads & doors", "decks", "partition", walls, regular)
    medical = [(0, 0, command[16] - PITCH, 0)]
    v, f = walls
    add("medical-walls", "Triage bulkheads below the sump", "decks", "partition",
        (np.minimum(v, [np.inf, np.inf, PITCH - SUMP_DEPTH]), f), medical)
    _receiving_room(add, medical)
    sills = [S.box(x - 1, x + 1, row - .3, row + .3, FLOOR_T, .195) for x in (-row, 0, row)]
    rails = S.merge([
        _radial(S.merge(sills), 2),
        _radial(S.box(OUTER_HATCH - .275, OUTER_HATCH + .275, -1, 1, FLOOR_T, .195), 8),
    ])
    add("rails", "Sector hatch sills", "decks", "oxide", rails, floors)
    add("walkway", "Outer circulation aisle", "decks", "carbon",
        _outer_aisle(DECK_APOTHEM - .22, FLOOR_T, FLOOR_T + .015), floors)
    add("lane", "Aisle edge markings", "decks", "brass",
        _outer_aisle(DECK_APOTHEM - 1.47, FLOOR_T + .015, FLOOR_T + .02), floors)

    # Use the same stations and clearances as fittings.ts. Dimensions are local
    # to each module, with its back against +Y and its base on the walking face.
    def module(width, depth, height):
        return S.box(-width / 2, width / 2, -depth / 2, depth / 2, FLOOR_T, FLOOR_T + height)

    def against_wall(mesh, side, along, depth):
        origin = (along, -side * (.32 + depth / 2), 0)
        return S.place(S.place(mesh, origin, turn_deg=0 if side > 0 else 180), turn_deg=side * 22.5)

    def furnish(mesh, width, depth, *, near=False, bunks=False):
        # Only shallow units fit near the returns. Keep the island aisles open
        # toward the lift landings, with a ninth rack only in A, C, E and G.
        wall, islands = [], []
        for side in (-1, 1):
            if near:
                wall.append(against_wall(mesh, side, 8.65, depth))
            centre = (OUTER_HATCH - .565 - depth / 2, side * (1.36 + width / 2), 0)
            wall.append(S.place(mesh, centre, turn_deg=-90))
            for along in (18.8, 22.48):
                wall.append(against_wall(mesh, side, along, depth))
            if not bunks or side > 0:
                centre = (20.45, side * (1.33 + depth / 2), 0)
                islands.append(S.place(mesh, centre, turn_deg=0 if side > 0 else 180))
        return S.merge([_radial(S.merge(wall), 8), _radial(S.merge(islands), 4 if bunks else 8)])

    # The shorter corner flats leave extra floor beyond the diagonal sectors.
    lockers = S.merge(against_wall(module(2.24, .82, 2.62), side, 25.8, .82) for side in (-1, 1))
    benches = S.merge(S.place(module(1.88, .92, 1.17), (27, y, 0)) for y in (-3.5, 3.5))
    add("utility", "Service lockers & corner worktops", "rooms", "iron",
        S.merge([_radial(lockers, 8), _radial(benches, 4, 45)]), floors)

    def watch(mesh):
        return furnish(mesh, 2.18, 1.91)

    def room(width, depth, height, **options):
        return furnish(module(width, depth, height), width, depth, **options)

    ops = [p for p, d in zip(floors, decks) if d["kind"] == "ops"]
    add("screens", "Console fascias", "rooms", "carbon",
        watch(S.box(-1, 1, .05, .94, 1.32, 1.45)), ops)
    add("seats", "Watch seats", "rooms", "iron",
        watch(S.box(-.34, .34, -.92, -.32, FLOOR_T, .86)), ops)
    # Keep the plant's paired tanks in a single service enclosure.
    fits = {
        "ops": ("Watch consoles", watch(S.box(-1.09, 1.09, 0, .955, FLOOR_T, 1.32))),
        "medical": ("Treatment bays", room(2.28, 1.07, .8, near=True)),
        "mess": ("Mess tables", room(2.19, 1.56, .8)),
        "plant": ("Service machinery", room(2.17, 1.04, 2.64)),
        "stores": ("Supply racks", room(2.21, 1.17, 2.59)),
        "cabins": ("Triple berth modules", room(2.28, 1.08, 3.12, near=True, bunks=True)),
    }
    for kind, (label, furniture) in fits.items():
        levels = [p for p, d in zip(floors, decks) if d["kind"] == kind]
        add(kind, label, "rooms", kind, furniture, levels)
    _command_hall(add, command)


def _grating_ties(lo, hi):
    """Register the bearing ties and the pedestals beneath them."""
    return np.linspace(lo + .05, hi - .05, math.ceil(hi - lo) + 1)


def _command_walks(n, hall, end, entry, outer):
    """Open gratings and guard rails in the same coordinates as cicWalks.ts."""
    bridges, guards = [], []
    posts = set()
    trim, width, limit = .06, 1.9, HALL_HALF_WIDTH - .25
    # The D15 handrails pass 50 mm from the pod faces. A thinner section
    # clears the raised lights and braces on both hatch approaches.
    radius = .026 if n == 15 else .04

    def bridge(x0, x1, y0, y1, *, along_x=False, roof=None):
        # Bearing bars and cross ties. Open slots preserve the view down
        # through both crossings without adding an opaque intermediate floor.
        lo, hi, a, b = (x0, x1, y0, y1) if along_x else (y0, y1, x0, x1)

        def bar(u, v, p, q, z0, z1):
            return S.box(u, v, p, q, z0, z1) if along_x else S.box(p, q, u, v, z0, z1)

        # An odd number puts a bearing bar on the centreline. Aim for 35 mm
        # bars on 48 mm slots so the room below the approach stays visible.
        count = 2 * math.floor((b - a) / (2 * .083)) + 1
        pitch = (b - a) / count
        underside = FLOOR_T - (.016 if n == 16 and x0 < VESTIBULE_FRONT else .032)
        for p in np.linspace(a, b, count + 1)[:-1]:
            bridges.append(bar(lo, hi, p + .024, p + pitch - .024, underside, FLOOR_T))
        for u in _grating_ties(lo, hi):
            bridges.append(bar(u - .05, u + .05, a, b, 0, underside))

        if n == 16:
            return  # Borne by the sump pedestals, leaving the sight well open.
        # Transverse beams reach the hall walls. Only 40 mm is available
        # under the grating over the CIC and Gunnery crowns.
        if not along_x:
            lo = -HALL_HALF_WIDTH
            if hi == limit:
                hi = HALL_HALF_WIDTH
        deep = .5 - FLOOR_T
        spans = [(lo, hi, deep)]
        if roof:
            start, stop = roof
            spans = [(lo, min(hi, start), deep), (max(lo, start), min(hi, stop), .035),
                     (max(lo, stop), hi, deep)]
        for u, v, depth in spans:
            if u < v:
                for p in (a, b - .16):
                    bridges.append(bar(u, v, p, p + .16, -depth, 0))

    def guard(x0, y0, x1, y1):
        low, high = sorted((y0, y1))
        guards.append(S.box(x0 - radius, x1 + radius, low - radius, high + radius, 1.14, 1.21))
        length = math.hypot(x1 - x0, y1 - y0)
        bays = max(1, round(length / .7))
        points = np.linspace((x0, y0), (x1, y1), bays + 1)
        posts.update(map(tuple, points))
        # Pairs of pale shields alternate with three open bays. Keep the
        # short rails at the ends of the crossings open for sight lines.
        if bays >= 4:
            panel = _plate(-.026, .026, 0, length / (2 * bays) - radius, FLOOR_T + .16, FLOOR_T + .78, .065)
            for i in range(0, bays - 1, 5):
                for j in (i, i + 1):
                    x, y = (points[j] + points[j + 1]) / 2
                    guards.append(S.place(panel, (x, y, 0), turn_deg=90 if y0 == y1 else 0))

    def approach(start, stop, roof=None):
        bridge(start, stop, entry - 1.05, entry + 1.05, along_x=True, roof=roof)
        for side in (-1, 1):
            guard(max(hall + .05, start - .05), entry + side, min(end - .05, stop + .05), entry + side)

    def crossing(left, right, stop, left_gaps, right_gaps, *, spur=False):
        margin = ROOM_HALF_WIDTH + trim
        roof = (-margin, margin) if n == 15 and left < ROOM_REAR else None
        bridge(left, right, -limit, stop, roof=roof)
        guard(left + .05, .05 - limit, right - .05, .05 - limit)
        tip = stop + .05 if spur else stop - .05
        if not spur:
            guard(left + .05, tip, right - .05, tip)
        for x, gaps in ((left + .05, left_gaps), (right - .05, right_gaps)):
            start = .05 - limit
            for y in gaps:
                # Stop the end posts just outside the 110 mm jamb trim.
                clear = 1.11 + radius if abs(y) == POD_OFFSET else 1
                guard(x, start, x, y - clear)
                start = y + clear
            guard(x, start, x, tip)

    if n == 16:
        # Only the side walks reach the return landing. The vestibule has
        # its own square grating between the near landing and the CIC.
        bridge(BRIDGE_START, LANDING_START, -1.1, 1.1, along_x=True)
        bridge(LANDING_START, VESTIBULE_FRONT, -outer, outer)
        bridge(RETURN_START, end, -outer, outer)
        near, far = LANDING_START + .05, RETURN_START + .05
        throat = BRIDGE_START - .05
        recess = VESTIBULE_FRONT - .05
        inner = ROOM_HALF_WIDTH + .05
        guard(far, -inner, far, inner)
        for side in (-1, 1):
            bridge(VESTIBULE_FRONT, RETURN_START, *sorted((side * ROOM_HALF_WIDTH, side * outer)), along_x=True)
            edge = side * (outer - .05)
            # Return each guard across the shoulder of the wider lift B
            # landing, leaving the hatch and the bridge throat open.
            shoulder = side * (BRIDGE_LANDING_HALF_WIDTH - .05)
            guard(hall + radius, shoulder, throat, shoulder)
            guard(throat, shoulder, throat, side * 1.05)
            guard(throat, side * 1.05, near, side * 1.05)
            # Start the shields at the outer ends to keep both hatches visible.
            guard(near, edge, near, side * 1.05)
            guard(near, edge, end - .15, edge)
            guard(recess, side * inner, recess, side * 1.1)
            guard(recess, side * inner, ROOM_FRONT - .04, side * inner)
            guard(ROOM_REAR + .04, side * inner, far, side * inner)
    elif n == 15:
        # The near crossing serves GNC. A spur off the centre bridge
        # serves the deeper Gunnery hatch on the opposite side.
        near, spur = GNC_FRONT - width, GUNNERY_FRONT - width
        rear = GUNNERY_FRONT + ROOM_LENGTH
        approach(hall, near)
        crossing(near, GNC_FRONT, limit, [entry], [0, POD_OFFSET])
        crossing(spur, GUNNERY_FRONT, -1.05, [], [-POD_OFFSET], spur=True)
        bridge(GNC_FRONT, rear, -1.05, 1.05, along_x=True, roof=(ROOM_FRONT, ROOM_REAR + trim))
        guard(GNC_FRONT - .05, 1, rear + .05, 1)
        guard(GNC_FRONT - .05, -1, spur + .05, -1)
        guard(GUNNERY_FRONT - .05, -1, rear + .05, -1)
        crossing(rear, rear + width, limit, [0], [entry])
        approach(rear + width, end)
    else:
        balcony = 8.9
        approach(hall, balcony - 1.1)
        crossing(balcony - 1.1, balcony + 1.1, -3, [entry], [entry])
        approach(balcony + 1.1, end, (GUNNERY_FRONT - trim, GUNNERY_FRONT + ROOM_LENGTH + trim))

    guards.extend(S.box(x - radius, x + radius, y - radius, y + radius, FLOOR_T, 1.14) for x, y in sorted(posts))
    return bridges, guards


def _command_hall(add, levels):
    """D14–16 share a single well. Local X follows the approach in the walkable model."""
    # Use deck-relative geometry so the offline plan viewer can isolate each level.
    offset = COMMAND_OFFSET
    hall, end = -offset - HALL_HALF_LENGTH, -offset + HALL_HALF_LENGTH
    half, skin = HALL_HALF_WIDTH, HALL_WALL
    sides = (-1, 1)

    def fit(key, label, finish, pieces, decks=levels, group="decks", *, thickness=None):
        mesh = S.place(S.merge(pieces), (offset, 0, 0))
        add(key, label, group, finish, mesh, [(0, 0, levels[n], 0) for n in decks], thickness=thickness)

    def span(a, b, sign):
        return (a, b) if sign > 0 else (-b, -a)

    def plate(x0, x1, y0, y1):
        return S.box(x0, x1, y0, y1, 0, FLOOR_T)

    def wall(x0, x1, y0, y1):
        return S.box(x0, x1, y0, y1, FLOOR_T, PITCH)

    # All three levels open to the same lift wells as the regular decks.
    # On D16 only, the lift B landing extends into the hall.
    floors, armour = [], []
    for side in sides:
        x0, x1 = span(HALL_HALF_LENGTH, LIFT_DOOR_X, side)
        floors.append(plate(x0 - offset, x1 - offset, -half, half))
        x0, x1 = span(LIFT_DOOR_X, LIFT_DOOR_X + skin, side)
        for sign in sides:
            armour.append(wall(x0 - offset, x1 - offset, *span(LIFT_WIDTH / 2, half, sign)))
        outer = LIFT_DOOR_X + skin
        armour.append(wall(-outer - offset, outer - offset, *span(half, half + skin, side)))
    fit("command-floors", "Command lift landings", "deck", floors)
    landing = plate(hall, BRIDGE_START, -BRIDGE_LANDING_HALF_WIDTH, BRIDGE_LANDING_HALF_WIDTH)
    fit("command-landing-16", "Deck 16 lift B landing", "deck", [landing], [16])
    fit("command-armour", "Armoured hall and landings", "titanium", armour)

    # Caps and lintels stay in the stack, leaving the hatches legible
    # in isolated plans. The continuous D13 floor closes the hall above.
    roofs = []
    # This slab doubles as the D17 ceiling. Leave an unobstructed sight
    # well from the approach grating to the face of the receiving hatches.
    start, stop = WELL_START - offset, RECEIVING_FRONT - offset
    base, deck = -SUMP_DEPTH, FLOOR_T - SUMP_DEPTH
    sump = [
        S.box(hall, start, -half, half, base, deck),
        S.box(stop, end, -half, half, base, deck),
    ]

    def pedestal(x, y):
        sump.append(S.box(x - .10, x + .10, y - .10, y + .10, deck, 0))

    def bearings(ties):
        # Support both ends and at least every third tie on long runs.
        last = len(ties) - 1
        bays = math.ceil(last / 3)
        # Match Math.round in cicHall.ts when the middle falls between ties.
        return ties[np.floor(np.linspace(0, last, bays + 1) + .5).astype(int)]

    # The hall rim and a transverse web carry the solid B landing.
    # A narrower saddle on that web supports the first bridge tie.
    rim = BRIDGE_LANDING_HALF_WIDTH - .1
    sump.append(S.box(BRIDGE_START - .2, BRIDGE_START, -rim, rim, deck, 0))
    sump.append(S.box(BRIDGE_START, BRIDGE_START + .1, -.9, .9, deck, 0))
    # Keep every pedestal foot on a solid bank of the receiving well.
    walk_edge = 6.9
    approach_ties = _grating_ties(BRIDGE_START, LANDING_START)
    crossing_ties = _grating_ties(-walk_edge, walk_edge)
    approach = bearings(approach_ties[approach_ties <= start - .10])[1:]
    crossings = bearings(crossing_ties[crossing_ties >= RECEIVING_HALF_WIDTH + .10])
    loop = bearings(_grating_ties(VESTIBULE_FRONT, RETURN_START))
    pedestal(RETURN_START + .2, 0)
    for side in sides:
        sump.append(S.box(start, stop, *span(RECEIVING_HALF_WIDTH, half, side), base, deck))
        a, b = span(HALL_HALF_LENGTH - .16, HALL_HALF_LENGTH, side)
        sump.append(S.box(a - offset, b - offset, -half, half, deck, 0))
        sump.append(S.box(hall + .16, end - .16, *span(half - .16, half, side), deck, 0))
        for x in approach:
            pedestal(x, side)
        for x in (LANDING_START + .2, VESTIBULE_FRONT - .2, RETURN_START + .2):
            for y in crossings:
                pedestal(x, side * y)
        for x in loop:
            for y in (ROOM_HALF_WIDTH + .1, walk_edge - .1):
                pedestal(x, side * y)
    # Full-depth webs carry the heavier CIC floor right to its front sill.
    for x in np.linspace(ROOM_FRONT + .13, ROOM_REAR - .13, 4):
        sump.append(S.box(x - .13, x + .13, -ROOM_HALF_WIDTH, ROOM_HALF_WIDTH, deck, 0))
    fit("command-sump", "CIC service deck", "carbon", sump, [16], "habitat")

    for n, entry in ((14, -8.4), (15, 8.4), (16, 0)):
        frame, sills = [], []
        z = (16 - n) * PITCH
        for side in sides:
            a, b = span(HALL_HALF_LENGTH, HALL_HALF_LENGTH + skin, side)
            frame.append(wall(a - offset, b - offset, -half, entry - 1))
            frame.append(wall(a - offset, b - offset, entry + 1, half))
            roofs.append(S.box(a, b, entry - 1, entry + 1, z + FLOOR_T + 2.386, z + PITCH))
            x = side * HALL_HALF_LENGTH - offset
            sills.append(S.box(x - .3, x + .3, entry - 1, entry + 1, FLOOR_T, FLOOR_T + .025))
        bridges, guards = _command_walks(n, hall, end, entry, walk_edge)
        fit(f"command-bridges-{n}", f"Deck {n} grating", "deck", bridges, [n])
        fit(f"command-guards-{n}", f"Deck {n} handrails", "partition", guards, [n])
        fit(f"command-entry-{n}", f"Deck {n} hall bulkheads", "titanium", frame, [n])
        fit(f"command-sill-{n}", f"Deck {n} hall thresholds", "oxide", sills, [n])

    half, t = ROOM_HALF_WIDTH, ROOM_SKIN
    upper = (
        ("gunnery", "Gunnery", 15, GUNNERY_FRONT, -POD_OFFSET),
        ("gnc", "Guidance, navigation and control", 15, GNC_FRONT, POD_OFFSET),
    )
    # Each pair of brackets moves with its room. The inboard beams fit
    # inside the 40 mm gap between the upper slab and the CIC roof.
    supports = []
    for _, _, _, x0, y in upper:
        side = 1 if y > 0 else -1
        x1 = x0 + ROOM_LENGTH
        for beam in (POD_OFFSET - half + .2, POD_OFFSET + half - .2):
            depth = .035 if beam < half else .095
            supports.append(S.box(x0, x1, *span(beam - .08, beam + .08, side), -depth, 0))
        a, b = span(POD_OFFSET + half, HALL_HALF_WIDTH, side)
        for x in (x0 + ROOM_LENGTH / 6, x1 - ROOM_LENGTH / 6):
            supports.append(S.box(x - .16, x + .16, a, b, 0, .22))
            supports.append(S.box(x - .16, x + .16, a, b, 2.34, 2.56))
            # The longer stays seat on 220 mm of beam to retain about
            # 100 mm of steel normal to the shallower diagonal.
            seat = .22
            for sign in sides:
                u = x + sign * .07
                v, f = S.box(u - .05, u + .05, a, a + seat, .22, 2.34)
                v[v[:, 2] == (2.34 if sign > 0 else .22), 1] += b - a - seat
                supports.append((v, f))
    fit("command-supports", "Upper room beams and brackets", "iron", supports, [15], "habitat")

    # All three rooms open only at the end facing lift B. Locate the floors,
    # hatches and furniture from the front of each individual enclosure.
    vents, insets = [], []
    _cic_vestibule(fit, roofs, vents)
    for key, label, n, x0, y in (("cic", "Combat information center", 16, ROOM_FRONT, 0), *upper):
        x1 = x0 + ROOM_LENGTH
        centre = (x0 + x1) / 2
        low, high = y - half, y + half
        cabin, consoles, chairs, marks, lamps = [], [], [], [], []
        trim, panels = [], []
        z = (16 - n) * PITCH
        crown = FLOOR_T + 3.30
        roofs.append(_command_roof(centre + offset, y, z + crown))
        insets.append(S.box(x0 + .45, x1 - .45, y - 2.8, y + 2.8, z + crown - .05, z + crown - .04))
        roofs.append(S.box(offset + x0, offset + x0 + t, y - 1, y + 1, z + FLOOR_T + 2.34, z + crown))
        cabin.append(S.box(x1 - t, x1, low, high, FLOOR_T, crown))
        vents.append(_command_vent(x0, y, z + FLOOR_T + 3.063, 15))
        if key == "cic":
            _cic_fittings(fit, roofs, trim, panels, marks)
        else:
            consoles.append(_plate(x1 - .36, x1 - t, y, 1.21, .60, 2.60, .10))
        for side in sides:
            a, b = span(1, half, side)
            cabin.append(S.box(x0, x0 + t, y + a, y + b, FLOOR_T, crown))
            a, b = span(half - t, half, side)
            cabin.append(S.box(x0 + t, x1 - t, y + a, y + b, FLOOR_T, crown))
            _command_cheek(x0, y, side, trim, panels)
            vents.append(_command_vent(x0, y + side * 2.218, z + FLOOR_T + 2.595, 8))
            vents.append(_command_vent(x0 + 1.16, y + side * half, z + FLOOR_T + 3.059, 10, -side * 90))
            for d in ((1.75,) if key == "cic" else (1.055, 1.75)):
                jamb = y + side * d
                lamps.append(S.box(x0 - .009, x0, jamb - .03, jamb + .03, FLOOR_T + .44, FLOOR_T + 2.22))
            a, b = span(1.38, 1.54, side)
            marks.append(S.box(x0 - .018, x0, y + a, y + b, 1.55, 1.62))
            if key == "cic":
                # A pair of raked plotting tables and four crash couches,
                # with repeaters opposite the entry-side equipment lockers.
                x, yc = 17 - side * .34, side * 1.444
                chairs.append(S.box(x - .54, x + .54, yc - .27, yc + .27, FLOOR_T, 1.18))
                for w, h, a, b, group in ((.96, .44, 1.17, 1.33, chairs), (.80, .405, 1.33, 1.36, consoles)):
                    v, f = S.box(x - w, x + w, yc - h, yc + h, a, b)
                    v[:, 2] += side * (yc - v[:, 1]) * .42
                    group.append((v, f))
                for cx in (15.78, 18.22):
                    _cic_watch(cx, side, chairs, consoles, trim)
                chairs.extend([
                    _plate(x0 + .38, x0 + .94, side * 2.97, 1.19, FLOOR_T, 2.44, .1),
                    _plate(x1 - .70, x1 - .38, side * 2.97, 1.19, FLOOR_T, 2.44, .1),
                ])
                consoles.append(_plate(x1 - .74, x1 - .70, side * 2.97, 1.03, 1.08, 2.28, .10))
                for i in range(6):
                    h = .39 + .32 * i
                    marks.append(S.box(x0 + .94, x0 + .96, *span(2.08, 2.27, side), h, h + .055))
                continue
            for x in (centre - 2.55, centre, centre + 2.55):
                yc = y + side * 2.08
                consoles.append(S.box(x - .97, x + .97, yc - .39, yc + .39, FLOOR_T, 1.10))
                a, b = span(2.22, 2.47, side)
                consoles.append(S.box(x - .97, x + .97, y + a, y + b, 1.10, 2.28))
                a, b = span(4.0, 4.55, side)
                chairs.append(S.box(x - .96, x + .96, y + a, y + b, FLOOR_T, 2.40))
                yc = y + side * 1.35
                chairs.append(S.box(x - .37, x + .37, yc - .29, yc + .29, FLOOR_T, .64))
                a, b = span(1, 1.15, side)
                chairs.append(S.box(x - .33, x + .33, y + a, y + b, .64, 1.55))
        fit(key + "-floor", label + " deck", "deck", [plate(x0, x1, low, high)], [n])
        fit(key, label + " enclosure", "partition", cabin, [n], thickness=t)
        fit(key + "-panels", label + " inset panels", "carbon", panels, [n])
        fit(key + "-trim", label + " trim", "partition", trim, [n])
        fit(key + "-markers", label + " indicators", "signal", marks, [n])
        fit(key + "-lights", label + " jamb lights", "lamp", lamps, [n])
        fit(key + "-consoles", label + " consoles", "ops", consoles, [n], "rooms")
        fit(key + "-seats", label + " seats and lockers", "shadow" if key == "cic" else "iron", chairs, [n], "rooms")
    fit("command-vents", "Command hatch grilles", "signal", vents, [16], "habitat")
    fit("command-insets", "Recessed command roof panels", "carbon", insets, [16], "habitat")
    add(
        "command-roofs", "Room roofs and hatch lintels", "habitat", "titanium",
        S.merge(roofs), [(0, 0, levels[16], 0)],
    )


def _command_roof(x, y, crown):
    """Fold the 35 mm sheet down inside a raised perimeter."""
    t = ROOM_SKIN

    def ring(a, b):
        return np.array([(x - a, y - b), (x + a, y - b), (x + a, y + b), (x - a, y + b)])

    edge = ring(ROOM_LENGTH / 2 - t, ROOM_HALF_WIDTH - t)
    lip = ring(ROOM_LENGTH / 2 - .36, 2.89)
    inset = ring(ROOM_LENGTH / 2 - .45, 2.8)
    return _loft([
        (crown - .05 - t, inset), (crown - t, lip), (crown - t, edge),
        (crown, edge), (crown, lip), (crown - .05, inset),
    ])


def _command_vent(x, y, z, count, turn=0):
    """Two staggered rows of hexagonal cells over the entrance and on the flanks."""
    cells = [(h, (i - (n - 1) / 2) * .124) for h, n in ((-.054, count), (.054, count - 1)) for i in range(n)]
    grille = S.place(S.hex_prisms(cells, .105, -.022, 0), axis=(1, 0, 0))
    return S.place(grille, (x, y, z), turn_deg=turn)


def _command_cheek(x, y, side, trim, panels):
    """Dark triangular panels with a pale diagonal brace and sloping shoulder."""
    def face(profile, start, stop):
        section = np.array([(-h, d * side) for d, h in profile[::side]])
        return S.place(_loft([(-stop, section), (-start, section)]), (x, y, FLOOR_T), (1, 0, 0))

    # Stay inside the 10 mm setback of the lower guard posts.
    panels.append(_plate(x - .005, x, y + side * 3.57, .68, FLOOR_T + .26, FLOOR_T + 2.12, .075))
    trim.append(face([(3, 1.9), (4.14, .35), (4.14, .49), (3, 2.04)], .005, .009))
    panels.append(face([(3.11, 3.25), (4.49, 2.24), (4.49, 3.25)], 0, .01))
    trim.append(face([(3.11, 2.94), (4.49, 2.09), (4.49, 2.4), (3.11, 3.25)], .01, .044))
    trim.append(face([(1.12, 2.94), (3.11, 2.94), (3.11, 3.25), (1.12, 3.25)], 0, .035))


def _cic_vestibule(fit, roofs, vents):
    """Three padded bays carried by the sill beams across the open well."""
    x0, x1 = VESTIBULE_FRONT, ROOM_FRONT
    edges = np.linspace(x0, x1, 4)
    walls, lights, grate = [], [], []
    # The bearing bars cross the sight well on edge. Square apertures
    # continue through the bright cross ties to the receiving deck below.
    for x in np.linspace(x0 + .03, x1 - .03, 40):
        grate.append(S.box(x - .007, x + .007, -1, 1, .144, FLOOR_T))
    for y in np.linspace(-.99, .99, 34):
        grate.append(S.box(x0, x1, y - .007, y + .007, .128, .144))
    for x in edges[:-1]:
        grate.append(S.box(x, x + .08, -1, 1, .048, .128))
    for side in (-1, 1):
        def strip(a, b, u, v, low, high):
            return S.box(a, b, *sorted((u * side, v * side)), low, high)

        grate.append(strip(x0, x1, 1, 1.1, 0, FLOOR_T))
        walls.append(strip(x0, x1, 1.065, 1.1, FLOOR_T, FLOOR_T + 2.9))
        for a, b in zip(edges, edges[1:]):
            walls.append(strip(a + .06, b - .06, 1, 1.065, FLOOR_T + .18, FLOOR_T + 2.29))
            lights.append(strip(a + .06, b - .06, 1, 1.065, FLOOR_T + .08, FLOOR_T + .14))
        for x in edges:
            a, b = max(x0, x - .045), min(x1, x + .045)
            walls.append(strip(a, b, 1.015, 1.065, FLOOR_T, FLOOR_T + 2.5))
            lights.append(strip(a, b, 1, 1.015, FLOOR_T + .20, FLOOR_T + 2.3))
        # Clip the corners above the 2.34 m clear opening.
        v, f = strip(x0 + .1, x1, .79, 1.065, FLOOR_T + 2.34, FLOOR_T + 2.59)
        v[(np.abs(v[:, 1]) < 1) & (v[:, 2] < FLOOR_T + 2.5), 2] += .16
        roofs.append(S.place((v, f), (COMMAND_OFFSET, 0, 0)))
        y = side * .68
        roofs.append(S.tube((x0 + .1 + COMMAND_OFFSET, y, FLOOR_T + 2.54),
                            (x1 + COMMAND_OFFSET, y, FLOOR_T + 2.54), .055, n_around=10))
    a, b = x0 + COMMAND_OFFSET, x1 + COMMAND_OFFSET
    roofs.append(S.box(a + .1, b, -1.065, 1.065, FLOOR_T + 2.59, FLOOR_T + 2.9))
    roofs.append(S.box(a, a + .1, -1.065, 1.065, FLOOR_T + 2.34, FLOOR_T + 3.23))
    vents.append(_command_vent(x0, 0, FLOOR_T + 3.063, 15))
    for x in np.linspace(a + .15, b - .05, 23):
        roofs.append(S.box(x - .024, x + .024, -.55, .55, FLOOR_T + 2.5, FLOOR_T + 2.59))
    fit("cic-grate", "Vestibule grating", "lamp", grate, [16])
    fit("cic-vestibule", "CIC entrance vestibule", "iron", walls, [16])
    fit("cic-vestibule-lights", "Vestibule jamb and sill lights", "lamp", lights, [16])


def _cic_fittings(fit, roofs, trim, panels, marks):
    """The rear recesses sit against the continuous skin, below red strips."""
    overhead = []
    end = ROOM_REAR
    panels.append(_plate(end - .08, end - ROOM_SKIN, 0, 1.4, FLOOR_T, FLOOR_T + 2.58, .08))
    panels.append(_plate(end - .18, end - .08, 0, 1.39, FLOOR_T, FLOOR_T + .56, .04))
    for y in (-1.35, 0, 1.35):
        panels.append(S.box(end - .18, end - .08, y - .04, y + .04, FLOOR_T + .56, FLOOR_T + 2.58))
    for side in (-1, 1):
        y = side * .69
        trim.append(_plate(end - .09, end - .08, y, .565, FLOOR_T + .65, FLOOR_T + 2.15, .10))
        for z in (.56, 2.2, 2.4):
            panels.append(_plate(end - .17, end - .08, y, .62, FLOOR_T + z, FLOOR_T + z + .06, .02))
        marks.append(S.box(end - .18, end - .17, y - .635, y + .635, FLOOR_T + 2.412, FLOOR_T + 2.448))
        y = side * 4.50
        overhead.append(S.box(ROOM_FRONT + .5, end - .5, y - .065, y + .065, FLOOR_T + 2.68, FLOOR_T + 2.76))
        for sign in (-1, 1):
            x, y, z = (ROOM_FRONT + end) / 2 + sign * 2.15, side * 1.8, FLOOR_T + 3.04
            roofs.append(S.place(_ring(.50, .07, z, z + .175, 24), (x + COMMAND_OFFSET, y, 0)))
            overhead.append(S.tube((x, y, z), (x, y, z + .025), .43, n_around=24))
    fit("cic-overhead", "CIC ceiling disks and high side lights", "lamp", overhead, [16], "habitat")


def _cic_watch(x, side, chairs, consoles, trim):
    """Outboard-facing crash couch on runners with a twin-arm display."""
    def box(width, a, b, low, high):
        return S.box(x - width / 2, x + width / 2, *sorted((a * side, b * side)), FLOOR_T + low, FLOOR_T + high)

    chairs.append(box(.74, 2.63, 3.28, .068, .45))
    v, f = box(.68, 2.68, 2.88, .45, 1.31)
    v[v[:, 2] > FLOOR_T + 1, 1] -= side * .19
    chairs.append((v, f))
    chairs.append(box(.42, 2.49, 2.74, 1.31, 1.45))
    chairs.append(box(1.34, 3.71, 4.35, .72, .85))
    chairs.append(box(1.77, 4.08, 4.29, 1.44, 2.40))
    consoles.append(box(1.55, 4.05, 4.08, 1.51, 2.32))
    for sign in (-1, 1):
        u = x + sign * .30
        trim.append(S.box(u - .05, u + .05, *sorted((2.49 * side, 4.28 * side)), FLOOR_T, FLOOR_T + .068))
        u = x + sign * .63
        for low, high in ((0, .72), (.85, 1.44)):
            trim.append(S.box(u - .04, u + .04, *sorted((4.12 * side, 4.21 * side)), FLOOR_T + low, FLOOR_T + high))


# The two cheek mounts use the same taper and floor as the upper jaw.
BOW_HALF_WIDTH, BOW_TAPER, BOW_FLOOR = 22.2, .25, 7.4


def _bow(add):
    """Raked split bow, in the same elevation coordinates as the armoured tower."""
    def pair(mesh):
        v, f = mesh
        return S.merge([mesh, (v * [-1, 1, 1], f[:, ::-1])])

    def jaw(inner, outer, width, taper, bevel=1.45):
        # Each jaw narrows away from the central slot in the head-on view.
        ring = _oct(0, (inner + outer) / 2, width, abs(outer - inner) / 2, bevel)
        ring[:, 0] -= np.sign(ring[:, 0]) * (np.abs(ring[:, 1]) - abs(inner)) * taper
        return ring

    def rake(mesh, slope, datum=0, *, end_only=False):
        # Shear the face and its fittings together. For the long hull lofts
        # only the last station changes, leaving the aft shoulder upright.
        v, f = mesh
        face = v[:, 2] == v[:, 2].max() if end_only else slice(None)
        v[face, 2] -= slope * (v[face, 1] - datum)
        return v, f

    def hull(stations, slope, datum):
        # Mirror even the diagonals of the transition triangles.
        def right(xy):
            return np.vstack(((0, xy[6, 1]), xy[[6, 7, 0, 1]], (0, xy[1, 1])))
        half = _loft([(z, right(xy)) for z, xy in stations])
        return pair(rake(half, slope, datum, end_only=True))

    def skin(outline, width, slope, inner, depth, thickness):
        # A plate traced counterclockwise on the side elevation (z, y).
        # Exchange longitudinal and transverse axes to extrude across the beam.
        edge = np.asarray(outline)
        v, f = _loft([(depth, edge), (depth + thickness, edge)])
        v[:, 2] += width - slope * (np.abs(v[:, 1]) - abs(inner))
        return pair((v[:, [2, 1, 0]], f[:, ::-1]))

    # The dorsal roof crest and the heel below the projecting recovery lip
    # share a station in the side elevation.
    crest = 418
    hinge = 392
    roof, belly = 39, -26.4
    top, bottom = BOW_FLOOR, -6.5
    upper_tip, lower_tip = 461.2, 424.9
    upper_rake = .28
    lower_rake = (lower_tip - crest) / (bottom - belly)
    # Keep the entire inclined bulkhead forward of the change in station
    # scale at 445 so the carrier seats flush all the way up to the roof.
    upper_face, lower_face = upper_tip - 7.25, lower_tip - 4.4
    upper_flank = (BOW_HALF_WIDTH, BOW_TAPER, top)
    lower_flank = (17.7, .25, bottom)
    neck_flank = (17.45, .08, 5.8)

    def upper(mesh):
        return rake(mesh, upper_rake, top)

    def lower(mesh):
        return rake(mesh, -lower_rake, bottom)

    def ribbon(a, b, lo, hi, slope=0):
        return [(a, lo), (b, lo), (b + slope * (hi - lo), hi), (a, hi)]

    add("roots", "Fork root & shoulder", "bow", "carbon",
        _case((354.1, 0, 0, 24, 24, 8), (360, 0, 0, 23, 23, 7), (368, 0, 0, 17, 20, 5)))
    neck = jaw(5.8, 22.25, 17.45, .08)
    crown = jaw(5.8, roof + .25, BOW_HALF_WIDTH + .4, BOW_TAPER)
    dorsal = jaw(top, roof, BOW_HALF_WIDTH, BOW_TAPER)
    chin = jaw(bottom, -22, 16.5, .15)
    ventral = jaw(bottom, belly, 17.7, .25)
    add("upper", "Dorsal forecastle", "bow", "basalt",
        hull([(365, neck), (405.8, neck), (crest, crown), (422, dorsal),
              (upper_face, dorsal)], upper_rake, top))
    add("lower", "Ventral boat bay", "bow", "recovery",
        hull([(365, chin), (377, chin), (hinge, jaw(bottom, -29.9, 17.7, .25)),
              (lower_face, ventral)], -lower_rake, bottom),
        note="Recovery machinery sits behind the inclined capture frame. Its lower heel aligns with the forecastle collar.")

    # The two orange courses step at the load frame. They follow the flanks
    # through the neck transition and stop at the rake of each outer lip.
    def transition(mesh):
        v, f = mesh
        t = (v[:, 2] - 405.8) / (crest - 405.8)
        # Follow the two triangular facets either side of the loft diagonal.
        diagonal = neck[7] + t[:, None] * (crown[0] - neck[7])
        height = v[:, 1] - diagonal[:, 1]
        v[:, 0] += diagonal[:, 0] - height * np.where(height > 0, neck_flank[1], upper_flank[1])
        return pair((v, f))

    aft_band = jaw(5.65, roof + .48, BOW_HALF_WIDTH + .95, BOW_TAPER)
    fore_band = jaw(7.25, roof + .42, BOW_HALF_WIDTH + .7, BOW_TAPER)
    add("fore-rim", "Forecastle skirts and recovery frame", "bow", "oxide", S.merge([
        skin(ribbon(363, 405.8, 5.65, 13), *neck_flank, -.55, 1.03),
        transition(S.box(-.65, .48, 5.65, 13, 405.8, crest)),
        _loft([(crest - .25, aft_band), (crest + .95, aft_band)], wall=1.8),
        _loft([(421, fore_band), (422.65, fore_band)], wall=1.8),
        skin(ribbon(422.65, upper_tip - .45, top, 15.35, -upper_rake), *upper_flank, -.65, 1.24),
        skin(ribbon(hinge, lower_tip - .4 - 7.5 * lower_rake, -14, bottom, lower_rake),
             *lower_flank, -.68, 1.22),
        _loft([(hinge - .24, jaw(-6.4, -30.05, 18.15, .25)),
               (hinge + 1.9, jaw(-6.4, -29.82, 18.15, .25))], wall=1.7),
    ]))
    add("cheeks", "Forecastle cheek armour", "bow", "iron", S.merge([
        skin(ribbon(366, 405.6, 13.1, 20.95), *neck_flank, -.2, .47),
        skin(ribbon(422.85, 458.3, 15.46, roof - 1.4, -upper_rake), *upper_flank, -.28, .66),
    ]))
    add("recovery-skins", "Recovery winch access panels", "bow", "carbon", S.merge([
        skin([(394.1, -28.4), (409.3, -26.44), (409.3, -14.25), (394.1, -14.25)], *lower_flank, -.28, .68),
        skin([(409.52, -26.41), (417.4, -25.4), (421.05, -14.25), (409.52, -14.25)], *lower_flank, -.28, .68),
    ]))
    # Transverse cooling stacks have a separate inlet and outlet above each
    # orange course. The forward stack terminates against the sloping bow.
    def duct_start(y):
        return np.interp(y, (neck[0, 1], crown[0, 1]), (405.8, crest))

    add("fore-ducts", "Bow cooling ducts", "bow", "carbon", S.merge([
        skin(ribbon(367, 405.15, 18.3, 22.05), *neck_flank, -.4, .92),
        transition(S.merge(S.box(-.28, .34, y, y + .58, duct_start(y + .58) + .3, 417.6)
                           for y in np.arange(13.3, roof - 3, .6))),
        skin(ribbon(423.3, 456.5, 16.15, roof - 2.1, -upper_rake), *upper_flank, .33, .35),
        pair(S.merge(S.box(x, x + 1.6, 22.1, 22.65, 367, 405.8) for x in (6, 8.5, 11))),
    ]))
    add("flutes", "Heat exchanger vanes", "bow", "iron", S.merge([
        transition(S.merge(S.box(.26, .64, y, y + .22, duct_start(y + .38) + .6, 417.45)
                           for y in np.arange(13.5, roof - 3, .6))),
        *[skin(ribbon(a, b, y, y + .22), *upper_flank, .65, .36)
          for y in np.arange(16.5, roof - 2.6, .55)
          for a, b in ((423.7, 434.5), (435.6, 446.2), (447.25, 456.04 - (y - 16) * upper_rake))],
        *[skin(ribbon(z, z + .45, 13.4, 18.1), *neck_flank, .23, .34)
          for z in (370, 375, 379, 390, 398, 402)],
    ]))
    add("neck-grilles", "Intake guard slats", "bow", "oxide", S.merge([
        skin(ribbon(a, b, y, y + .24), *neck_flank, .49, .26)
        for a, b in ((366.2, 376), (377.4, 382), (400, 405.1))
        for y in np.arange(18.6, 22, .6)
    ]))

    # A low stepped ridge runs forward from the collar over the flat roof.
    add("bow-crown", "Forecastle dorsal ridge", "bow", "carbon",
        _case((422.7, 0, roof, 4.1, .24, .16), (425, 0, roof + .44, 4.7, .55, .44),
              (444, 0, roof + .44, 4.7, .55, .44), (450, 0, roof, 3.8, .24, .16)))
    add("crown-rails", "Dorsal ridge runners", "bow", "iron", S.merge(
        _case((425.1, x, roof + .94, w, .14, .08), (427.3, x, roof + 1.16, w, .24, .14),
              (442, x, roof + 1.16, w, .24, .14), (443.9, x, roof + .94, w, .14, .08))
        for x, w in ((-3.25, .34), (0, 1.45), (3.25, .34))
    ))
    brow = jaw(7.28, roof + .12, BOW_HALF_WIDTH + .14, BOW_TAPER)
    add("brow", "Forecastle perimeter wall", "bow", "carbon",
        upper(_loft([(upper_face - .2, brow), (upper_tip - .86, brow),
                     (upper_tip, jaw(7.86, roof - .46, BOW_HALF_WIDTH - .44, BOW_TAPER))], wall=1.88)))
    add("lip", "Muzzle face bevel", "bow", "iron",
        upper(_loft([(458, jaw(8.91, roof - 1.51, BOW_HALF_WIDTH - 1.4, BOW_TAPER)),
                     (460, jaw(9.4, roof - 2, BOW_HALF_WIDTH - 1.85, BOW_TAPER))], wall=1.1)))
    add("cell-web", "Launch recess bulkhead", "bow", "shadow",
        upper(_loft([(upper_face, dorsal), (upper_face + .18, dorsal)])))
    add("cell-header", "Recessed overhead slats", "bow", "carbon", upper(S.merge(
        S.box(-11.8, 11.8, y, y + .33, upper_face + .18, upper_face + reach)
        for y, reach in ((34.95, 1.5), (35.6, 2.2))
    )))

    # The carrier has its own tapered outline, with a gap up to the roof
    # and on either side. Crossbars and uprights leave six through sockets.
    rows, pitch = (17.2, 27.2), 8
    hw, hh = 3.55, 3.8
    foot, head = 10.4, 33.2
    back, front = upper_face + .18, upper_face + 5.1

    def carrier_bar(lo, hi, start):
        edge = [(start, lo), (16.8 - .24 * (lo - foot), lo),
                (16.8 - .24 * (hi - foot), hi), (start, hi)]
        return _loft([(back, edge), (front, edge)])

    add("cell-carrier", "Six-cell launch carrier", "bow", "iron", upper(pair(S.merge([
        carrier_bar(foot, rows[0] - hh, 0),
        carrier_bar(rows[0] + hh, rows[1] - hh, 0),
        carrier_bar(rows[1] + hh, head, 0),
        *[carrier_bar(y - hh, y + hh, pitch + hw) for y in rows],
        *[S.box(hw, pitch - hw, y - hh, y + hh, back, front) for y in rows],
    ]))))

    # Cut the mouths on the rake while keeping the bores parallel to the
    # axis. Each row therefore seats at a different longitudinal station.
    cell, faces = S.eccentric_ring(5, 3.2, (0, 0), .18, 5.4, 40)
    outer = np.linalg.norm(cell[:, :2], axis=1) > 4
    rim = cell[outer, :2]
    cell[outer, :2] = rim * [hw, hh] / np.max(abs(rim), axis=1)[:, None]
    tubes = [(x, y, upper_face - upper_rake * (y - top), 0)
             for y in rows for x in (-pitch, 0, pitch)]
    add("cell-block", "Recessed launch cell plates", "bow", "basalt", rake((cell, faces), upper_rake), tubes)
    add("ports", "Forward launch cell caps", "bow", "shadow", rake(_ring(3.2, 3.2, .18, .38), upper_rake), tubes)
    add("collars", "Launch cell collars", "bow", "carbon",
        rake(S.revolve([(2.75, .38), (3.2, .38), (3.2, 5.54), (2.95, 5.54), (2.75, 5.04)], 40), upper_rake), tubes)
    add("cell-liners", "Launch cell liners", "bow", "iron", rake(_ring(3.32, .12, 5.4, 5.56), upper_rake), tubes)

    recess = jaw(-7, -26, 17.25, .25)
    sill = jaw(-6.38, -26.52, 17.84, .25)
    add("slot", "Boat bay recess", "bow", "shadow",
        lower(_loft([(lower_face, recess), (lower_face + .4, recess)])))
    add("sill", "Boat bay sill", "bow", "carbon",
        lower(_loft([(lower_face - .3, sill), (lower_tip - .9, sill),
                     (lower_tip, jaw(-7, -26, 17.25, .25))], wall=1.75)))
    add("rails-fore", "Capture rails", "bow", "carbon", S.merge([
        lower(_loft([(422.25, jaw(-7.6, -25.25, 16.57, .25)),
                     (424, jaw(-7.85, -25, 16.34, .25))], wall=.68)),
        pair(S.merge([
            *[lower(S.box(x, x + .26, -22, -14, 421.6, 422.06)) for x in range(2, 10)],
        ])),
    ]))
    shutter = np.array([(.16, -23.65), (10.1, -23.65), (13.65, -9), (.16, -9)])
    add("jaw", "Ventral cargo shutters", "bow", "basalt",
        pair(lower(_loft([(420.85, shutter), (421.8, shutter)]))))
    # The dark inset is enclosed all the way to the forecastle shoulder.
    # Only the area ahead of this bulkhead and below the soffit is open.
    add("fore-hull", "Forward equipment compartment", "bow", "basalt",
        _case((365, 0, -.35, 15, 6.8, 1.25), (389, 0, -.35, 15, 6.8, 1.25),
              (392, 0, -.35, 15.7, 6.8, 1), (415.8, 0, -.35, 15.7, 6.8, 1),
              (417.5, 0, -.35, 14.5, 6.8, 1)))
    add("fore-covers", "Avionics access plates", "bow", "basalt", pair(S.merge(
        _plate(15.55, 16.1, -.35, 5.65, a, b, .55)
        for a, b in ((392, 399), (399.15, 407.3), (407.45, 415.7))
    )))
    # The sensor rack is one assembly inside the orange guards. The bottom
    # of its forward crosshead sits just above the lower edge of the guard.
    sill_y = 3.24
    rack_y = sill_y + .76 + .32

    def mount(key, label, group, finish, mesh):
        add(key, label, group, finish, mesh, [(0, rack_y, 0, 0)])

    # Seat the trunk against the forecastle floor without intruding into
    # the launch cell block directly above the antenna sockets.
    mount("sensor-trunk", "Enclosed forecastle sensor trunk", "bow", "carbon",
          _case((416, 0, 3.42, 16, .4, .27), (452, 0, 3.42, 16, .4, .27),
                (454, 0, 1.83, 15.8, 1.99, .8), (457, 0, 1.83, 15.8, 1.99, .8)))
    _bow_services(add, pair, mount, sill_y)
    add("guide", "Approach lights", "bow", "lamp", S.merge([
        *[skin(ribbon(z, z + .4, 8.1, 9.42), *upper_flank, .55, .18) for z in (424, 426, 428, 456, 458)],
        pair(lower(S.merge(S.box(11.7, 12.4, y, y + .6, 421.8, 422.25) for y in range(-17, -9, 3)))),
    ]))
    _bow_instruments(mount, rack_y)


def _bow_pair(add, mount):
    """Seat a matched pair on the raked cheeks, above the instrument recess."""
    # The orange skirt follows the upper flank in _bow. Keep both saddles
    # normal to its 1:4 taper, one template metre outside the skin.
    y, z = 13, 454.4
    tilt = math.degrees(math.atan(BOW_TAPER))
    x = BOW_HALF_WIDTH + .59 - BOW_TAPER * (y - BOW_FLOOR) + math.hypot(1, BOW_TAPER)
    sites = [(x, y, z, tilt), (-x, y, z, 180 - tilt)]
    saddle = _case(
        (-1.08, 0, 0, 2.85, 1.62, .44),
        (-.52, 0, 0, 2.78, 1.55, .42),
        (.30, 0, 0, 2.32, 1.14, .32),
    )
    add("pdc-support-bow", "Forecastle mounting saddles", "bow", "iron",
        S.place(saddle, axis=(1, 0, 0)), sites)
    add("pdc-support-bow-vents", "Cheek pedestal collars and cooling slats", "bow", "carbon",
        S.merge([
            _plate(.30, .48, 0, .96, -1.18, 1.18, .35),
            *[S.box(.30, .40, -.77, .77, a, a + .11) for a in (-2.12, -1.89, -1.66, -1.43)],
        ]), sites)
    add("pdc-support-bow-lamps", "Cheek position lights", "bow", "lamp",
        S.merge(S.box(.30, .36, a, a + .16, 1.5, 1.93) for a in (-.69, .53)), sites)
    add("pdc-bow", "Bow mounts", "defence", "gunmetal", mount, sites,
        "One on each cheek, outboard of the six launch cells and clear of the sensor spars.")


def _bow_instruments(add, rack_y):
    """Stagger the antenna outriggers on either side of the longer central array."""
    # (transverse offset, height, socket, end of sleeve, tip, obstruction light).
    # The last two probes project from the internal bulkhead under the overhang.
    masts = [
        (-12.55, 1.78, 456, 462, 464.7, True),
        (-12, 1.78, 456, 461, 464.35, False),
        (-7.35, 1.78, 456, 463, 469.5, True),
        (-1.45, 2.8, 456, 471, PROFILE[-1], True),
        (1.4, 1.54, 456, 464.25, 474.1, True),
        (7.48, 2.58, 456, 460, 468.6, False),
        (11.82, 1.2, 456, 462.5, 465, False),
        (14.18, 1.2, 456, 462, 467.2, True),
        # These two probes are fixed to the aft bulkhead in hull coordinates.
        (-9.6, -.9 - rack_y, 417, 430, 441.6, False),
        (4.42, -2.24 - rack_y, 417, 425, 438, True),
    ]
    add("mast-bases", "Instrument spars and standoffs", "bow", "basalt", S.merge([
        S.box(-11.76, -11.05, 1.31, 2.26, 456, 463.5),
        S.box(-11.45, -7.05, 1.43, 2.14, 461.8, 462.56),
        S.box(-12.97, -11.23, 1.34, 2.23, 460.7, 461.06),
        S.box(-.57, .54, 1.42, 3.26, 456, 472.65),
        S.box(-1.94, .12, 2.28, 3.27, 470.52, 471.42),
        S.box(.12, 1.95, 1.12, 2.23, 463.36, 463.95),
        S.box(11.37, 13.33, .78, 1.62, 456.2, 465.1),
        S.box(11.1, 13.02, .55, 1.79, 462.3, 463.42),
        S.box(12.84, 14.82, .76, 1.66, 461.11, 461.81),
        *[S.tube((x, y, a), (x, y, a + 1.92), .54, n_around=10) for x, y, a, *_ in masts],
    ]))
    add("aerials", "Range & telemetry masts", "bow", "titanium", S.merge([
        S.tube((.48, 1.49, 456), (.48, 1.49, 472.68), .15, n_around=8),
        S.tube((13.11, .81, 456), (13.11, .81, 465.07), .13, n_around=8),
        *[S.tube((x, y, lo), (x, y, hi), r, n_around=10)
          for x, y, a, b, end, lit in masts
          for lo, hi, r in ((a + 1.6, b, .25), (b - .25, b + .15, .33),
                             (b, end - (.35 if lit else 0), .146))],
    ]))
    lens = S.revolve([(0, -.42), (.25, -.42), (.25, -.15), (.16, -.04), (0, 0)], 10)
    add("tips", "Mast beacons", "bow", "signal", S.merge(
        S.place(lens, (x, y, end)) for x, y, _, _, end, lit in masts if lit
    ))


def _bow_services(add, pair, mount, sill_y):
    """Removable belly armour and exposed service runs below the sealed sensor trunk."""
    def panel(x, half_width, a, b, y, depth, bevel=.4):
        outline = _oct(x, (a + b) / 2, half_width, (b - a) / 2, bevel)
        v, f = _loft([(y - depth, outline), (y, outline)])
        return v[:, [0, 2, 1]], f[:, ::-1]

    def belly(mesh):
        # Incline the belly plates and their fasteners with the boat bay floor.
        v, f = mesh
        v[:, 1] += -29.9 + 3.5 * (v[:, 2] - 392) / 26
        return v, f

    add("recovery-keel", "Boat bay access covers", "bow", "carbon", S.merge([
        belly(panel(0, 9.9, 393.7, 416, .24, .55)),
        panel(0, 10, 368, 376.8, -21.8, .64),
    ]))
    add("recovery-panels", "Retrieval equipment shields", "bow", "basalt", pair(S.merge([
        *[belly(panel(5.6, 4.18, a, b, -.28, .6, .72)) for a, b in ((394.2, 406), (406.25, 415.6))],
        *[panel(x, 2.45, 368.5, 376.45, -22.4, .36) for x in (3.9, 9.1)],
    ])))
    add("keel-ribs", "Boat bay service plate ribs", "bow", "iron", pair(S.merge([
        *[belly(panel(x, .12, 394.34, 405.86, -.68, .29, .07)) for x in np.arange(2.2, 9.5, .64)],
        *[belly(panel(x, .12, 406.53, 414.27, -.68, .28, .07)) for x in np.arange(2.2, 9.5, .64)],
        *[panel(x, .11, 368.5, 376.36, -22.48, .42, .06) for x in np.arange(2, 11.36, .54)],
    ])))
    add("sensor-sills", "Sensor impact guards", "bow", "oxide", pair(_case(
        (422.55, 18.23, sill_y + 2.25, .96, 2.25, .3), (459, 18.23, sill_y + 2.25, .96, 2.25, .3),
        (460.9, 18.23, 7.15, .91, .61, .21))))
    # Tie the rack into the trunk above and the mast bulkhead at the nose.
    mount("sensor-bed", "Instrument mounting bed", "bow", "shadow", panel(0, 17.62, 417, 454.3, 5.33, 2.44))
    mount("sensor-frame", "Forecastle equipment frames", "bow", "carbon", pair(S.merge([
        S.box(17.34, 17.94, .47, 6.28, 418, 455.2),
        S.box(15.37, 15.65, .68, 3.18, 418, 454),
        *[S.box(15.5, 17.51, .78, 3.22, z, z + .28) for z in np.linspace(424, 453, 12)],
        S.place(S.box(-.31, .31, 1.89, 3.1, 0, 13.6), (0, 0, 429), (10.7, 0, 8.4)),
        S.box(.54, 1.05, 1.97, 3.14, 417, 442),
        S.box(2, 2.42, 2.18, 3.08, 417, 441),
        S.box(10.18, 10.52, 2.06, 3.02, 417, 454),
        S.box(0, 15.8, 2.17, 3.04, 441.16, 441.71),
        *[S.box(1, 15.47, 2.31, 3.22, z, z + .32) for z in (426.66, 432.02, 449.3)],
        S.box(0, 17.6, -.4, 3.14, 454.55, 455.66),
        S.box(16.32, 17.82, 2.49, 7.62, 454, 457.35),
    ])))
    mount("sensor-cabinets", "Telemetry distribution covers", "bow", "basalt", S.merge([
        *[panel(x, half, a, b, 3.11, depth) for x, half, a, b, depth in (
            (-11.98, 2.37, 433.8, 435.4, 1.11), (-12.2, 1.17, 436.4, 439, 1.72),
            (-11.64, 2.7, 441.38, 442.99, 1.18), (-14.06, .88, 444.4, 449.65, .96),
            (12.26, 1.53, 436.88, 441.03, 1.41), (6.5, 1.34, 440.6, 442.48, 1.04),
            (1.21, 2.84, 451.53, 453.89, 1.94), (12.25, 2.63, 447.88, 450.09, 1.26))],
        *[S.box(x, x + .3, .19, .86, z, z + .42) for z in np.linspace(425, 452, 11)
          for x in (-17.58, 17.28)],
        S.box(-17.34, 17.34, -.76, -.24, 454.87, 455.33),
        S.box(-15.55, 15.5, .45, 2.95, 450.22, 450.47),
        S.tube((1.4, 1.12, 447), (1.4, 3.04, 447), 1.62, .49, 20),
    ]))

    # Three axial accumulators share a return line. Two transverse vessels
    # supply the forward manifold. Keep the retaining bands on the saddles.
    bottle = S.revolve([(0, 0), (.49, .09), (.79, .55), (.79, 3.89), (.48, 4.28), (0, 4.37)], 12)
    straps = S.merge([S.tube((0, 0, t), (0, 0, t + .22), .89, .14, 12) for t in (.84, 3.1)])
    vessels = [(x, 1.26, 427.24) for x in (-12.42, -3.12, 11.82)]
    mounts = [(point, (0, 0, 1)) for point in vessels] + [
        ((-12.6, 1.33, 452.04), (1, 0, 0)), ((-7.64, 1.38, 447.83), (1, 0, 0)),
    ]
    mount("sensor-tanks", "Telemetry coolant accumulators", "bow", "anodized", S.merge([
        *[S.place(bottle, origin, axis) for origin, axis in mounts],
        S.tube((1.4, 1.33, 447), (1.4, 3.04, 447), .89, n_around=16),
        S.tube((-11.8, 1.9, 448), (14.8, 1.9, 448), .19, n_around=8),
    ]))
    saddle = S.merge([straps, S.box(-.74, .74, .53, 1.8, .64, 3.68)])
    mount("sensor-clamps", "Accumulator restraints", "bow", "carbon", S.merge(
        S.place(saddle, origin, axis) for origin, axis in mounts
    ))

    def pipe(y, radius, *path):
        # Each bend has a socket slightly wider than the feed pipe.
        points = [(x, y, z) for x, z in path]
        return S.merge([
            *[S.tube(a, b, radius, n_around=8) for a, b in zip(points, points[1:])],
            *[S.tube((x, y - 1.3 * radius, z), (x, y + 1.3 * radius, z), 1.46 * radius, n_around=8)
              for x, _, z in points[1:-1]],
        ])

    mount("sensor-plumbing", "Sensor coolant and cable conduits", "bow", "iron", S.merge([
        pipe(1.26, .15, (-12.42, 431.5), (-12.42, 432.4), (-6.87, 432.4), (-6.87, 436.5),
             (-14.22, 436.5), (-14.22, 446)),
        pipe(1.26, .15, (11.82, 431.5), (11.82, 432.25), (6.63, 432.25), (6.63, 435.2),
             (15.53, 435.2)),
        pipe(1.38, .16, (-3.12, 431.47), (-3.12, 444.86), (-9.8, 444.86), (-9.8, 451.76)),
        pipe(1.38, .15, (-3.12, 447.83), (-7.65, 447.83)),
        pipe(1.33, .14, (-8.26, 452.04), (-5.81, 452.04), (-5.81, 454.6)),
        pipe(1.52, .12, (11.82, 431.6), (11.82, 433.57), (12.49, 433.57), (12.49, 437.3)),
        pipe(1.72, .11, (-15.47, 432.72), (-4.46, 432.72), (-4.46, 425.6), (-3.12, 425.6)),
        pipe(.85, .12, (9.21, 435.2), (9.21, 442.27), (9.21, 450.46)),
        pipe(1.83, .14, (-3.12, 425.33), (-3.12, 422.3), (11.82, 422.3), (11.82, 427.64)),
        pipe(1.26, .15, (-12.42, 427.42), (-12.42, 425.34), (-3.12, 425.34), (-3.12, 427.58)),
        *[pipe(1.58, .12, (x, 417), (x, z)) for x, z in ((-.4, 440), (0, 440), (.51, 440.7), (2.8, 428))],
        S.tube((9.21, .33, 442.27), (9.21, 3.01, 442.27), .64, n_around=10),
        *[S.box(-.78, .95, 1.24, 3.02, z, z + .18) for z in (423, 429.7, 434, 439.6)],
    ]))
    mount("sensor-unions", "Line unions and terminal blocks", "bow", "titanium", S.merge([
        *[S.tube((x, 1.26, z), (x, 1.26, z + .31), .33, n_around=8)
          for x in (-12.42, -3.12, 11.82) for z in (426.98, 431.43)],
        *[S.box(x, x + .19, .54, 1.11, z, z + .29) for z in np.linspace(425, 452, 11)
          for x in (-15.6, 15.41)],
        *[S.box(x, x + .48, 1.38, 2.1, z, z + .52)
          for x in (10.74, 13.21) for z in (437.28, 438.32, 439.36, 440.4)],
        *[S.box(-3.97, -2.27, 1.08, 2.96, z, z + .14) for z in np.arange(441.24, 443.68, .39)],
    ]))
    # Unequal fin banks leave room for the accumulator feed and the two
    # connector sockets on the service cover next to the forward crosshead.
    fins = ((-3, 2.24, 441.26), (-3.11, 1, 442.27), (-2.82, 4.8, 444.4),
            (-2.82, 4.8, 445.1), (-5, .1, 449.87), (10.73, 14.91, 443.38),
            (11.67, 14.89, 444.59), (11.31, 15.15, 448.94))
    mount("sensor-cooling", "Avionics cooling fins", "bow", "iron", S.merge([
        *[S.box(x, x + .11, 1.06, 2.98, z, z + (.89 if lo > 0 else .39))
          for lo, hi, z in fins for x in np.arange(lo, hi, .35)],
        *[S.tube((x, .57, 452.64), (x, 1.51, 452.64), .53, .22, 10) for x in (1, 3.22)],
    ]))


# The 70 m tower has four 52 m flats and 9 m corner cuts. Deepen the
# cuts at the aft collar for the four canted braking exhausts. Dimensions
# here are in the same transverse template as the reactor trunk.
TOWER_R = 35 / BEAM_SCALE
TOWER_BEVEL = 9 / BEAM_SCALE
AFT_BEVEL = 16
TOWER_AFT, TOWER_FULL = 243, 275
SHIELD_BACK = (2 * TOWER_R - TOWER_BEVEL) / math.sqrt(2)
SHIELD_FACE = SHIELD_BACK + .45 / BEAM_SCALE
SHIELD_OFFSET = 3.65
SPINE_FACE = SHIELD_BACK + .75
SLAT_FACE = SPINE_FACE + 1.15
AFT_JET_Z = 22.6
# Place the rear ring between consecutive longeron straps and the forward
# ring on the tapered fins, beyond the shoulder armour and the PDC row.
WAIST_JET_Z = (290.73 + 295) / 2
FORK_JET_Z = 370
SLAT_LENGTH = 3.15


def _spine_face(z):
    """Radial seat along a 45° longeron, including the rake above the brake."""
    cut = np.interp(z, (TOWER_AFT, TOWER_FULL), (AFT_BEVEL, TOWER_BEVEL))
    return SPINE_FACE - (cut - TOWER_BEVEL) / math.sqrt(2)


def _tower(add):
    faces, corners = _around(), _around(4, 45)
    r, c = TOWER_R, TOWER_BEVEL

    # Keep the forward frame one step above the taper into the fork root.
    def taper(z, lip=0):
        span = (354.5, 359)
        radius = np.interp(z, span, (r, 26)) + lip
        return z, 0, 0, radius, radius, np.interp(z, span, (c, 13))

    add(
        "tower",
        "Octagonal armour belt",
        "hull",
        "basalt",
        _case(
            (TOWER_AFT, 0, 0, r, r, AFT_BEVEL),
            (TOWER_FULL, 0, 0, r, r, c),
            taper(354.5),
            taper(359),
            wall=2.4,
        ),
    )
    add(
        "belt",
        "Tower end frames",
        "hull",
        "iron",
        S.merge([
            _case((240, 0, 0, TRUNK_R + 1, TRUNK_R + 1, TRUNK_BEVEL),
                  (TOWER_AFT, 0, 0, r + 1, r + 1, AFT_BEVEL), wall=3),
            _case((353, 0, 0, r + 1, r + 1, c), (355, 0, 0, r + 1, r + 1, c), wall=3),
            _case(taper(356, 1), taper(358, 1), wall=3),
        ]),
    )

    def diagonal(x0, x1, width, start, stop, bevel):
        v, f = _plate(x0, x1, 0, width, start, stop, bevel)
        v[:, 0] += _spine_face(v[:, 2])
        return v, f

    # The broad straps carry the waist jets. The spine narrows between the
    # paired shield plates forward of them, directly under the slot covers.
    add("spines", "Corner longerons", "hull", "oxide", S.merge([
        diagonal(-1.25, 0, 5.4, TOWER_AFT, TOWER_FULL, .3),
        diagonal(-1.25, 0, 5.4, TOWER_FULL, 295.9, .3),
        diagonal(-1.25, 0, 1.6, 295.9, 352, .3),
    ]), corners)
    add(
        "ties",
        "Longeron straps",
        "hull",
        "carbon",
        S.merge(diagonal(-.07, .46, 5.6, z, z + .73, .2) for z in range(245, 296, 5)),
        corners,
    )
    add("channels", "Waist channels", "hull", "shadow", _plate(r - .1, r + .35, 0, 10, 245, 310, 5), faces)
    add(
        "stringers",
        "Waist runners",
        "hull",
        "iron",
        S.merge(
            [
                *[_plate(r, r + 1, y, .74, 249, 307) for y in (-8, -1.4, 1.4, 8)],
                *[S.box(r + .34, r + .67, y - 2, y + 2, z, z + .4) for y in (-5, 5) for z in range(256, 298, 2)],
            ]
        ),
        faces,
    )
    sides = _around(2)
    add(
        "shoulder",
        "Shoulder casemates",
        "hull",
        "basalt",
        _case((292, 31, 0, 3, 8, 2), (299, 32, 0, 6, 10.7, 2.7), (348, 32, 0, 6, 10.7, 2.7), (356, 31, 0, 3.9, 8, 2)),
        sides,
    )
    # Keep both the trunnions and docking rings at their original radii.
    # The trunk feet overlap the belt, leaving the guards clear of its flats.
    ridges = _around(2, 90)
    lift = 1.35
    sockets = sides + [(0, lift, 0, 90), (0, -lift, 0, 270)]
    add("docking-trunks", "Raised docking trunks", "hull", "basalt", _case(
        (290, r, 0, 1, 11, .65), (294, 31.75, 0, 4.2, 12.45, 1.4),
        (353, 31.75, 0, 4.2, 12.45, 1.4), (356, r, 0, 1, 11, .65),
    ), ridges, "The long upper and lower trunks protect the approach to the axial waist.")
    add("docking-coaming", "Docking hatch coamings", "hull", "oxide", _case(
        (295, 35.85, 0, .74, 11, .45), (298, 37.25, 0, 2.12, 11.6, .9),
        (349, 37.25, 0, 2.12, 11.6, .9), (352, 35.85, 0, .74, 11, .45),
    ), ridges)
    add("docking-guards", "Docking trunk service panels", "hull", "carbon",
        S.merge(_plate(12.15, 12.95, y, 1.75, a, b, .55)
                for y in (-34, 34) for a, b in ((295, 305), (305.3, 313), (313.3, 326), (326.3, 335), (335.3, 352))),
        sides)
    add("edging", "Casemate trim", "hull", "oxide", _plate(37.98, 38.6, 0, 7.65, 298, 349, 3.5), sockets)
    add("hatch", "Umbilical hatches", "hull", "carbon", _plate(38.58, 39.35, 0, 6.6, 299, 348, 3.1), sockets)
    add(
        "umbilical",
        "Umbilical seals",
        "hull",
        "iron",
        S.merge(
            [
                _plate(39.31, 39.8, 0, 4.8, 303, 343, 2.6),
                S.tube((39.7, 0, 320), (40.34, 0, 320), 5.8, 0.84, 28),
            ]
        ),
        sockets,
    )
    add("socket", "Docking ports", "hull", "carbon", S.tube((39.8, 0, 320), (40, 0, 320), 4.9, n_around=32), sockets)
    add(
        "hull-lights",
        "Docking lights",
        "hull",
        "lamp",
        S.merge(
            S.box(39.8, 39.95, y0, y1, z, z + .9)
            for z in (306, 309, 312, 327, 330, 333)
            for y0, y1 in ((-3.45, -.18), (.18, 3.45))
        ),
        sockets,
    )
    add(
        "coaming-lights",
        "Docking approach lights",
        "hull",
        "lamp",
        S.merge(S.box(39.37, 39.51, y - .24, y + .24, z - 1.15, z + 1.15)
                for y in (-9, 9) for z in (305, 323, 341)),
        ridges,
    )
    add(
        "louvres",
        "Shoulder shielding",
        "hull",
        "iron",
        S.merge(
            [
                *[
                    _plate(SHIELD_BACK, SHIELD_FACE, y, 1.95, z, z + h, .65)
                    for y in (-SHIELD_OFFSET, SHIELD_OFFSET)
                    for z, h in ((296, 8), (305, 9), (315, 17), (333, 7), (341, 10))
                ],
                *[
                    _plate(SPINE_FACE - .04, SLAT_FACE, 0, 1.5, z, z + SLAT_LENGTH, .45)
                    for z in range(299, 350, 6)
                ],
            ]
        ),
        corners,
        "Two rows of 450 mm panels flank the slotted strip on each 45° face.",
    )
    add(
        "fins",
        "Shoulder fins",
        "hull",
        "carbon",
        _case(
            (355, SHIELD_FACE - 5, 0, 5, 3.7, 1), (360, 26, 0, 4.7, 3.6, 1),
            (375, 25, 0, 2.8, 2, .7), (377, 24, 0, 1.8, 1.5, .4)
        ),
        corners,
    )
    add(
        "rim-lamps",
        "Collar strip lights",
        "hull",
        "lamp",
        S.merge(S.box(r + 1, r + 1.12, y, y + 1.65, 353.6, 354.2) for y in (-19, -16, -13, 11.35, 14.35, 17.35)),
        faces,
    )

    _battery(add, sides)


def _battery(add, sides):
    """Both poses share the same starboard solids. The range articulates these parts."""
    x, pivot = 49, 318

    def shrouds(*stations, wall=0):
        # Each station gives z, half beam, inner and outer height, and bevel.
        return S.merge(
            _case(*[(z, x, side * (a + b) / 2, w, (b - a) / 2, c) for z, w, a, b, c in stations], wall=wall)
            for side in (-1, 1)
        )

    # The transverse bearing sits in the shoulder socket. The two exposed
    # ends of the vertical pin project through the armour above and below it.
    add(
        "trunnion",
        "Turret bearings",
        "battery",
        "iron",
        S.merge([
            S.tube((39.7, 0, pivot), (45.85, 0, pivot), 6.25, n_around=32),
            *[S.place(
                S.revolve([(0, 7.8), (4.74, 7.8), (4.74, 9.4), (4.45, 10), (0, 10)], 32),
                (x, 0, pivot), (0, s, 0),
            ) for s in (-1, 1)],
        ]),
        sides,
    )
    # The receiver recess has a solid back and a removable outboard cover.
    # Feed lifts the cover with the ribs to expose the actual lining underneath.
    recess = [(326.4, 3.72, 1.12, 8.2, 1.4), (330, 3.6, 1.12, 7.6, 1.25), (334, 3.25, 1.12, 5.8, .95)]

    def cover(side):
        return _case(*[(z, x + side * (w + a) / 2, 0, (w - a) / 2, 1.97, .29) for z, w, a, _, _ in recess])

    add(
        "receiver",
        "Main battery housings",
        "battery",
        "carbon",
        S.merge([
            _case(
                (295, x, 0, 1.9, 2.4, .65), (295.6, x, 0, 2.6, 4, .88),
                (297, x, 0, 3.2, 5.5, 1.1), (300, x, 0, 3.6, 6.4, 1.2),
                (306, x, 0, 3.6, 6.4, 1.2), (311, x, 0, 3.73, 8, 1.5),
                (314, x, 0, 3.8, 8.54, 1.64), (318, x, 0, 3.83, 8.75, 1.7),
                (324, x, 0, 3.8, 8.6, 1.5), (326.4, x, 0, 3.72, 8.2, 1.4),
            ),
            shrouds(*recess),
            cover(-1),
        ]),
        sides,
    )
    add("battery-tube", "Receiver insert", "battery", "shadow",
        S.place(_ring(1.04, .095, 326.4, 332, 32), (x, 0, 0)), sides)
    add("battery-liner", "Dark receiver lining", "battery", "shadow",
        S.place(_ring(.945, .055, 326.4, 332, 32), (x, 0, 0)), sides)

    # The last pair of squared lips sets the tip and the centre of the range rig.
    # A dark bed behind the opening stops short of the two end pieces.
    add(
        "rails-main",
        "Twin linear mounts",
        "battery",
        "shadow",
        shrouds(
            (333, 2.72, 1.1, 3.4, .32), (345, 2.58, 1.1, 2.96, .32),
            (381, 1.72, 1.1, 2.12, .25), (382.3, 2.56, 1.1, 4.92, .48),
            (384.45, 2.56, 1.1, 4.92, .48), (385, 2.36, 1.1, 4.33, .3),
        ),
        sides,
        "Separate tapered rails frame an open slot.",
    )

    # Use the same sweep for the side plates, metal rims and recessed ribs.
    # The two diagonal panel joints wrap around both chamfered outer edges.
    stations = [324, 330, 345, 358.5, 366, 382.3]

    def sweep(z):
        width = np.interp(z, stations, [3.63, 3.81, 3.65, 3.28, 3.07, 2.54])
        height = np.interp(z, stations, [8.56, 8.23, 7.36, 6.52, 6.13, 5.28])
        return width, height

    def panel(start, stop, inner, outer, relief, bevel, wall=0):
        # Bend a straight pair of panels around the taper, keeping their
        # widths proportional to the flanks at each point along the sweep.
        levels = [start, *[z for z in stations if start < z < stop], stop]
        v, f = shrouds(*[(z, 3, 7 * inner, 7 * outer, bevel) for z in levels], wall=wall)
        z = v[:, 2]
        z += (.92 - abs(v[:, 1]) / 7) * np.interp(z, stations, [0, 0, 0, 4, 4, 0])
        width, height = sweep(z)
        v[:, 0] = x + (v[:, 0] - x) * (width + relief) / 3
        v[:, 1] *= height / 7
        return v, f

    joints = [(325, 358.34), (358.66, 365.84), (366.16, 382.1)]
    add("rail-jackets", "Inner rail armour", "battery", "carbon",
        panel(330, 382.05, .33, .96, -.18, .46), sides)
    add("rail-shields", "Swept outer rail shrouds", "battery", "basalt",
        S.merge(panel(a, b, .53, .97, 0, .38, wall=.32) for a, b in joints), sides)

    # Both flanks carry split teeth with a bevel and a thin metal rim. Keep
    # the profiles rectangular so both banks fit the ship's triangle budget.
    # The inboard bank seats on the bed that remains visible in Feed.
    bed = 1.62

    def tooth(y, length, height):
        return np.array([(length, y + height), (-length, y + height),
                         (-length, y - height), (length, y - height)])

    ribs, edges = [], []
    for z in np.linspace(337.2, 381, 32):
        width, height = sweep(z)
        inner, outer = .15, .35 * height
        for s in (-1, 1):
            y, span = s * (inner + outer) / 2, (outer - inner) / 2
            base = tooth(y, .62, span)
            face = tooth(y, .36, span - .12)
            rim = _loft([(width - .66, tooth(y, .58, span - .02)),
                         (width - .51, tooth(y, .5, span - .06))])
            for side, root in ((-1, bed), (1, 1.12)):
                rib = _loft([(root, base), (width - .87, base), (width - .37, face)])
                ribs.append(S.place(rib, (x, 0, z), (side, 0, 0)))
                edges.append(S.place(rim, (x, 0, z), (side, 0, 0)))

    # The low, rounded fairing sits on the removable cover. Its two bands
    # meet flat clamp feet outside the recess. Both lift away in Feed.
    theta = np.arange(24) * math.pi / 12
    oval = np.column_stack((1.18 * np.cos(theta), 2.12 * np.sin(theta)))

    def fairing(*sections):
        return _loft([(z, (52.42, 0) + oval * scale) for z, scale in sections])

    clamps = []
    for z in (326.26, 329.92):
        clamps.append(fairing((z, 1.03), (z + .1, 1.13), (z + .6, 1.13), (z + .7, 1.03)))
        clamps.extend(_plate(52.37, 53.12, s * 2.64, .96, z - .1, z + .8, .18) for s in (-1, 1))

    # Keep the outboard caps below the two vertical pin ends. They follow
    # the cheek plates on recoil while the pin ends stay with the bearing.
    cap_y = 6.39
    add(
        "rail-channel",
        "Split channel ribs and pivot races",
        "battery",
        "shadow",
        S.merge([
            cover(1),
            *ribs,
            _plate(x - 2.05, x - bed, 0, 1.47, 381.48, 384.68, .18),
            _plate(x + 1.12, x + 2.05, 0, 1.47, 381.48, 384.68, .18),
            _plate(52.72, 53.1, 0, 5.95, 312.8, 325, 1.5),
            *[S.tube((52.65, s * cap_y, pivot), (53.59, s * cap_y, pivot), 1.37, n_around=32)
              for s in (-1, 1)],
            *[S.tube((x, s * 9.95, pivot), (x, s * 10.08, pivot), 4.06, n_around=32) for s in (-1, 1)],
            *[_plate(52.52, 52.8, s * 2.55, .7, 299.5, 307.5) for s in (-1, 1)],
        ]),
        sides,
    )
    add(
        "coils-main",
        "Rib edges and cheek plates",
        "battery",
        "basalt",
        S.merge([
            *edges,
            fairing((323.35, .24), (324, .65), (324.85, .88), (326, 1), (331, 1),
                    (331.9, .9), (332.7, .69), (333.4, .27)),
            _case((331.5, 52.23, 0, .29, 1.56, .18), (333, 52.18, 0, .28, 2.2, .18),
                  (336.7, 51.78, 0, .26, 2.28, .18)),
            _plate(53.05, 53.34, 0, 5.46, 313.35, 323.1, 1.38),
            # The rear cheeks ease out from the rounded tail into the pivot.
            shrouds(
                (296, 2.85, 1.9, 3.56, .44), (299, 3.63, 3.45, 5.97, .64),
                (302, 3.81, 3.58, 6.35, .75), (306, 3.81, 3.58, 6.35, .75),
                (311, 3.93, 4.48, 7.95, .96), (313, 3.94, 5.51, 8.25, .9),
                wall=.38,
            ),
            _case((297, 52, 0, .32, .75, .22), (299, 52.36, 0, .49, 1.42, .32),
                  (302, 52.44, 0, .51, 1.72, .35), (306.5, 52.44, 0, .51, 1.56, .35),
                  (308.5, 52.45, 0, .36, 1.05, .2)),
        ]),
        sides,
    )
    add(
        "bearing-caps",
        "Pivot end caps and breech trim",
        "battery",
        "titanium",
        S.merge([
            *[S.tube((x, s * 9.85, pivot), (x, s * 10.3, pivot), 4.56, .52, 32) for s in (-1, 1)],
            *clamps,
            *[_plate(52.6, 53.05, s * cap_y, .56, 313.6, 322.5, .42) for s in (-1, 1)],
            *[S.tube((53.4, s * cap_y, pivot), (53.76, s * cap_y, pivot), 1.19, .28, 32)
              for s in (-1, 1)],
            *[S.tube((53.49, s * cap_y, pivot), (53.81, s * cap_y, pivot), .46, n_around=8)
              for s in (-1, 1)],
            *[_plate(53.27, 53.53, s * 2.54, 2.25, 314.15, 322.18, 1.08) for s in (-1, 1)],
            *[_plate(52.39, 52.98, s * 3.35, .52, 325.1, 331.72, .36) for s in (-1, 1)],
            panel(324.6, 346.5, .762, .809, .12, .085, wall=.24),
            *[_case((298.5, 52.46, s * 4.49, .18, .12, .07),
                    (302, 52.78, s * 5.36, .18, .12, .07),
                    (306, 52.78, s * 5.36, .18, .12, .07),
                    (312.4, 52.91, s * 6.97, .18, .12, .07)) for s in (-1, 1)],
            *[_plate(52.75, 52.98, s * 2.55, .62, z, z + .38) for s in (-1, 1) for z in range(300, 307)],
        ]),
        sides,
    )

    # Both faces of the breech carry a grille that follows the slope up to
    # the pivot. Keep the outer row of access tabs clear of the openings.
    def grille(z0, z1, width, relief):
        def edge(z):
            h = np.interp(z, [297, 300, 306, 312], [5.68, 6.5, 6.5, 8.32])
            return z, width, h - .2, h + relief, .08

        return shrouds(edge(z0), *[edge(z) for z in (300, 306) if z0 < z < z1], edge(z1))

    # Fine lateral louvres in two banks, following the sloping cheek plates.
    beds, hardware = [], []
    for start, stop in ((335, 342.2), (342.8, 350)):
        beds.append(panel(start, stop, .38, .64, .17, .18, wall=.27))
        for z in np.arange(start + .16, stop - .2, .37):
            width, height = sweep(z)
            for s in (-1, 1):
                y, half = s * .51 * height, .11 * height
                for side in (-1, 1):
                    centre = x + side * (width + .195)
                    hardware.append(S.box(centre - .075, centre + .075, y - half, y + half, z, z + .16))

    add("battery-grilles", "Breech grilles and recessed channel bed", "battery", "shadow",
        S.merge([
            *beds,
            grille(297.5, 312, 2.55, .16),
            _plate(x - bed, x - 1.08, 0, 1.75, 333.5, 384.68, .23),
        ]), sides)
    hardware.extend(grille(z, z + .18, 2.24, .28) for z in np.arange(297.85, 311.7, .47))
    for angle in np.arange(12) * math.pi / 6:
        a, z = x + 3.06 * math.cos(angle), pivot + 3.06 * math.sin(angle)
        for s in (-1, 1):
            hardware.append(S.tube((a, s * 10.12, z), (a, s * 10.26, z), .23, n_around=6))
    add("battery-service", "Transverse louvres, breech vanes and cap bolts", "battery", "iron", S.merge(hardware), sides)

    add("battery-cladding", "Bearing shields and rail covers", "battery", "carbon",
        S.merge([
            *[S.tube((x, s * 10, pivot), (x, s * 10.18, pivot), 3.48, n_around=32) for s in (-1, 1)],
            *[panel(max(a, 331), b, .32, .69, .11, .35, wall=.44) for a, b in joints],
        ]), sides)
    # The long worn rims end short of the slot. Two separate metal shoes
    # on each lip pick up the rim and the inside corner of the dark opening.
    add("battery-vents", "Rail edge strips and end shoes", "battery", "titanium",
        S.merge([
            *[panel(max(a, 329), b, .905, 1, .06, .18, wall=.29) for a, b in joints],
            *[_plate(a, b, s * y, hw, 382.44, 384.82, .22)
              for a, b in ((x - 2.67, x - 2.38), (x + 2.38, x + 2.67))
              for s in (-1, 1) for y, hw in ((1.82, .54), (3.87, .72))],
            *[S.tube((x, s * 10.1, pivot), (x, s * 10.28, pivot), 1.38, .32, 24) for s in (-1, 1)],
        ]), sides)


def _rear_hangar(add):
    """The outlined bay opens on the ventral (-y) side between the two drive supports."""
    # Broad flats behind the nacelles. Only the middle of the ventral face
    # opens. Keep the actual frame and interior at their working dimensions.
    base, floor, ceiling, top = _template([BAY_FLOOR - 1, BAY_FLOOR, BAY_CEILING, BAY_CEILING + 1])
    corner = 41 - BAY_FLAT
    outer = _oct(0, 0, 41, 41, corner)
    inner = outer * (1 - 3 / np.linalg.norm(outer[0]))
    walls = [
        _case((STERN, 0, 0, 39, 39, 16.5), (44, 0, 0, 41, 41, corner), (FRAME_AFT, 0, 0, 41, 41, corner), wall=3),
        _case((FRAME_FORE, 0, 0, 41, 41, corner), (top, 0, 0, 41, 41, corner),
              (top + 6, 0, 0, TRUNK_STEP_R, TRUNK_STEP_R, TRUNK_STEP_BEVEL), wall=3),
    ]
    for i in range(8):
        j = (i + 1) % 8
        if outer[i, 1] == outer[j, 1] == -41:
            # Return the side walls into the two jambs. The moving leaves
            # still meet the 38.25 m clear aperture at the same coordinates.
            for end in (i, j):
                x = math.copysign(20, outer[end, 0])
                rim = np.array([[x, -41], outer[end], inner[end], [x, inner[end, 1]]])
                if x < 0:
                    rim = rim[::-1]
                walls.append(_loft([(FRAME_AFT, rim), (FRAME_FORE, rim)]))
            continue
        section = np.array([outer[i], outer[j], inner[j], inner[i]])
        walls.append(_loft([(FRAME_AFT, section), (FRAME_FORE, section)]))
    add("hangar", "Rear hangar shell", "bay", "carbon", S.merge(walls))

    # Inner deck, overhead, side walls and stiffeners. The unobstructed centre leads
    # in from -y. Under thrust the working floor is the boundary nearest the stern.
    add(
        "bay-deck",
        "Hangar deck and overhead",
        "bay",
        "iron",
        S.merge(
            [
                S.box(-18.6, 18.6, -40.7, 38.3, base, floor),
                S.box(-18.6, 18.6, -40.7, 38.3, ceiling, top),
                *[S.box(x, x + 0.6, -38.4, 38.4, floor, ceiling) for x in (-18.6, 18)],
            ]
        ),
        note="Thrust gravity points towards the stern. The bay floor faces the bow.",
    )
    add(
        "bay-guides",
        "Hangar stiffeners",
        "bay",
        "titanium",
        S.merge(
            [
                *[S.box(-15, 15, y - 0.45, y + 0.45, z, z + 0.24)
                  for y in range(-35, 37, 9) for z in (floor, ceiling - 0.24)],
                *[
                    S.box(x - 0.4, x + 0.4, y - 0.5, y + 0.5, floor, ceiling)
                    for x in (-17.65, 17.65)
                    for y in range(-35, 37, 9)
                ],
            ]
        ),
    )
    add(
        "bay-lights",
        "Hangar approach lights",
        "bay",
        "lamp",
        S.merge(
            [
                *[
                    S.box(x - 0.24, x + 0.24, y - 1.6, y + 1.6, z, z + 0.22)
                    for x in (-14, 14)
                    for y in range(-37, 37, 6)
                    for z in (floor, ceiling - 0.24)
                ],
                *[
                    S.box(x - 0.18, x + 0.18, y - 1.5, y + 1.5, z, z + 0.21)
                    for x in (-17.91, 17.91)
                    for y in range(-31, 36, 9)
                    for z in (floor + 4, _template(BAY_CENTRE), ceiling - 4)
                ],
            ]
        ),
    )
    add(
        "bay-bulkhead",
        "Inner maintenance bulkhead",
        "bay",
        "basalt",
        S.merge(
            [
                S.box(-17.9, 17.9, 37.7, 38.3, floor, ceiling),
                *[S.box(x - 3.5, x + 3.5, 37.3, 37.7, floor + 3, ceiling - 3) for x in (-13, -4.3, 4.3, 13)],
            ]
        ),
    )
    add(
        "bay-hatch",
        "Hangar service hatch",
        "bay",
        "iron",
        S.merge(
            [
                _plate(-37.7, -37.17, 0, 4.5, floor + 0.02, floor + 5.2, 1.1),
                *[_plate(-37.17, -37.06, y, 1.84, floor + 0.1, floor + 4.6, 0.5) for y in (-1.92, 1.92)],
                *[S.box(-37.3, -37.05, y - 2, y + 2, _template(BAY_CENTRE), _template(BAY_CENTRE + 0.7)) for y in (-12.8, -4.4, 4.4, 12.8)],
            ]
        ),
        [(0, 0, 0, 270)],
    )
    add(
        "bay-header",
        "Hatch lights",
        "bay",
        "lamp",
        S.merge([S.box(x - 1.6, x + 1.6, 37.03, 37.17, floor + 4.75, floor + 5.1) for x in (-1.88, 1.88)]),
    )
    # Face panels are built on +x, then turned towards the ventral opening.
    ventral = [(0, 0, 0, 270)]
    add(
        "bay-frame",
        "Rear hangar entrance",
        "bay",
        "iron",
        S.merge(
            [
                *[S.box(38.1, 42.6, y - 1.5, y + 1.5, FRAME_AFT, FRAME_FORE) for y in (-18.5, 18.5)],
                S.box(38.1, 42.6, -17, 17, FRAME_AFT, BAY_SILL),
                S.box(38.1, 42.6, -17, 17, BAY_LINTEL, FRAME_FORE),
            ]
        ),
        ventral,
        "Rectangular entrance between the drive supports, just aft of the hull number.",
    )
    add(
        "bay-beacons",
        "Hangar perimeter beacons",
        "bay",
        "beacon",
        S.merge(
            [
                S.box(42.6, 42.76, y - 0.25, y + 0.25, z, z + 0.5)
                for y in (-17.7, 17.7)
                for z in DOOR_BARS - 0.25
            ]
        ),
        ventral,
    )
    add(
        "bay-sill",
        "Hangar frame markings",
        "bay",
        "oxide",
        S.merge(
            [
                *[S.box(42.6, 42.75, y - 0.19, y + 0.19, BAY_SILL - 0.45, BAY_LINTEL + 0.45) for y in (-18.6, 18.6)],
                *[S.box(42.6, 42.75, -17.3, 17.3, z, z + 0.35) for z in (BAY_SILL - 0.75, BAY_LINTEL + 0.4)],
            ]
        ),
        ventral,
    )
    # Only the leaves and their attached hardware are hidden for an interior view.
    add(
        "hangar-doors",
        "Rear hangar doors",
        "bay",
        "basalt",
        S.merge([S.box(39.1, 40.85, y - 8.5, y + 8.5, BAY_SILL, BAY_LINTEL) for y in (-8.5, 8.5)]),
        ventral,
        "Two armoured leaves close the ventral opening on the aft hull.",
    )
    courses = [(a + 0.4, b - 0.4) for a, b in zip(DOOR_BARS, DOOR_BARS[1:])]
    add(
        "door-insets",
        "Hangar door recesses",
        "bay",
        "carbon",
        S.merge(
            [
                _plate(40.84, 40.98, y, 6.25, a, b, 0.5)
                for y in (-10, 10)
                for a, b in courses
            ]
        ),
        ventral,
    )
    add(
        "door-braces",
        "Hangar door bracing",
        "bay",
        "iron",
        S.merge(
            [
                *[
                    S.tube((41.18, sign * 4.3, a + 0.45), (41.18, sign * 15.7, b - 0.45), 0.38, n_around=8)
                    for sign in (-1, 1)
                    for a, b in courses[1:]
                ],
                *[S.box(40.85, 41.7, y - 0.3, y + 0.3, BAY_SILL, BAY_LINTEL) for y in (-16.6, -3.3, 3.3, 16.6)],
                *[
                    S.box(40.85, 41.58, y - 6.35, y + 6.35, z - 0.295, z + 0.295)
                    for y in (-10, 10)
                    for z in DOOR_BARS
                ],
                *[_plate(40.85, 41.7, y, 1.25, BAY_SILL + 0.85, BAY_LINTEL - 0.85, 0.5) for y in (-1.6, 1.6)],
                *[S.box(41.7, 42, -2.8, 2.8, z, z + 1.1) for z in np.arange(BAY_SILL + 2, BAY_LINTEL - 2, 6)],
            ]
        ),
        ventral,
    )
    # Centre the two stencils within the aft course on their respective leaves.
    n = sum(courses[0]) / 2 - 2.55
    add(
        "door-numbers",
        "Rear hangar panel numbers",
        "bay",
        "titanium",
        S.merge(
            [
                S.box(40.98, 41.05, -10.29, -9.71, n + 0.4, n + 5.1),
                S.box(40.98, 41.05, -11.4, -10.29, n + 4.54, n + 5.1),
                S.box(40.98, 41.05, -11.4, -8.6, n, n + 0.45),
                *[S.box(40.98, 41.05, 8.26, 11.74, z, z + 0.55) for z in (n, n + 2.28, n + 4.55)],
                S.box(40.98, 41.05, 8.26, 8.81, n + 0.55, n + 2.28),
                S.box(40.98, 41.05, 11.19, 11.74, n + 2.83, n + 4.55),
            ]
        ),
        ventral,
    )


def _galleries(add):
    """One open berth with perimeter access at six-metre intervals in ship metres."""
    levels = [(0, 0, BAY_FLOOR + (i + 0.5) * GALLERY_PITCH, 0) for i in range(GALLERY_COUNT)]
    floors, rails, lamps = [], [], []
    for side in (-1, 1):
        x = side * 17.45
        floors.append(S.box(x - 2.1, x + 2.1, -41.6, 41.6, -0.55, 0))
        edge = x - side * 2
        for h in (0.55, 1.12):
            rails.append(S.box(edge - 0.07, edge + 0.07, -41.6, 41.6, h, h + 0.08))
        for y in range(-40, 41, 4):
            rails.append(S.box(edge - 0.07, edge + 0.07, y, y + 0.12, 0, 1.2))
        for y in range(-38, 39, 10):
            lamps.append(S.box(edge - 0.12, edge + 0.12, y, y + 2.8, -0.43, -0.22))
    floors.append(S.box(-15.35, 15.35, 37.6, 42.1, -0.55, 0))
    for x in range(-14, 15, 4):
        rails.append(S.box(x, x + 0.12, 37.6, 37.74, 0, 1.2))
        lamps.append(S.box(x, x + 2, 37.55, 37.7, -0.43, -0.22))
    for h in (0.55, 1.12):
        for x0, x1 in ((-15.35, -1.5), (1.5, 15.35)):
            rails.append(S.box(x0, x1, 37.6, 37.74, h, h + 0.08))
    # Only the boarding landing has a gap for the retracting crew bridge.
    guards = [place for level, place in enumerate(levels, 1) if level != HANGAR["boardingLevel"]]
    add("gallery-guards", "Gallery centre guards", "bay", "iron",
        S.merge(S.box(-1.5, 1.5, 37.6, 37.74, h, h + 0.08) for h in (0.55, 1.12)), guards, in_metres=True)
    add("gallery-decks", "Perimeter galleries", "bay", "carbon", S.merge(floors), levels, in_metres=True)
    add("gallery-rails", "Gallery handrails", "bay", "iron", S.merge(rails), levels, in_metres=True)
    add("gallery-lights", "Gallery lights", "bay", "lamp", S.merge(lamps), levels, in_metres=True)


def _shoulder_radius(z):
    """Centreline of each diagonal strut, measured from the ship axis."""
    return 55.5 - 0.22 * (z - 140)


def _drive_shoulders(add, corners, radius, crown):
    """Continuous load paths from the hangar corners up to the tower.

    The local X axis bisects one quadrant. Each section embeds its inner edge in
    the keel's diagonal facet and its outer edge under the nacelle or its cap.
    The four axial faces stay recessed, including the ventral launch corridor.
    """
    # Z, inboard radius, outboard radius, tangential half width, corner bevel.
    # Hold the outer edge under the inboard nacelle plate until clear of the
    # drive core and CO₂ tank, then flare out into the thrust struts.
    stations = [
        (STERN, 41.5, 47.5, 8.5, 1.7),
        (44, 43, 47.5, 9.5, 1.8),
        (48, 43, 49, 9.5, 2),
        (104, 43, 49, 9.5, 2),
        (119, 43, 53, 10.5, 2.5),
        (130, 43, 57, 11.5, 3),
        (136, 42, 60, 11.5, 3),
        # Stay outboard of the gallery walls up to the new hangar overhead.
        # The web and its flank plates then rake in to meet the reactor trunk.
        (POD_SOCKET, 40.5, radius(POD_SOCKET) + 4, 12, 3.4),
        (156, 35, radius(156) + 4, 11.4, 3),
        (TRUNK_STEP_END, 35, radius(TRUNK_STEP_END) + 4, 11, 3),
        (TRUNK_FLAT, 27.5, radius(TRUNK_FLAT) + 4, 10.8, 3),
        (190, 27.5, radius(190) + 4, 10.3, 3),
        (212, 27.5, radius(212) + 4, 9.25, 2.5),
        (232, 27.5, radius(232) + 4, 8.25, 2.5),
        # Step the web in behind the canted brake wells inside the sockets.
        (234.2, 27.5, 35.5, 8.06, 2.5),
        (236, 27.2, 35.4, 7.6, 2.3),
        (240, 26, 33, 6, 1.5),
    ]
    body = _case(*[(z, (a + b) / 2, 0, (b - a) / 2, w, c) for z, a, b, w, c in stations])
    add(
        "drive-shoulders",
        "Integrated thrust bulkheads",
        "arms",
        "carbon",
        body,
        corners,
        "Four closed sections tie the nacelle casings into the hangar, reactor trunk and tower.",
    )

    # Project the armour and service runs onto the two sloping faces of each
    # bulkhead. U goes from the root of the web to the rim of the outer cap.
    levels, roots, tips, widths, bevels = np.array(stations).T

    def flank(u, z, relief):
        inner = np.interp(z, levels, roots + bevels)
        outer = np.interp(z, levels, tips - bevels)
        return inner + u * (outer - inner), -np.interp(z, levels, widths) - relief, z

    def panel(u0, u1, z0, z1, relief, cut=0.14):
        # A bevel around the exposed face catches light at a grazing angle.
        def profile(inset):
            w, h = (u1 - u0) / 2 - inset / 20, (z1 - z0) / 2 - inset
            xy = _oct(0, 0, 1, 1, cut) * (w, h)
            return xy + [(u0 + u1) / 2, (z0 + z1) / 2]

        lip = min(0.18, relief * 0.32, (z1 - z0) / 6, (u1 - u0) * 3)
        v, f = _loft([(-0.3, profile(0)), (relief - lip, profile(0)), (relief, profile(lip))])
        return np.column_stack(flank(*v.T)), f

    def both(pieces):
        v, f = S.merge(pieces)
        return S.merge([(v, f), (v * [1, -1, 1], f[:, ::-1])])

    # Broken courses leave service channels between the larger plates.
    shields = [
        (0.05, 0.55, 144, 158, 0.72),
        (0.61, 1.00, 144, 164, 1.1),
        (0.07, 0.55, 159, TRUNK_STEP_END, 0.82),
        (0.07, 0.55, TRUNK_STEP_END + .15, TRUNK_FLAT, 0.82),
        (0.28, 0.98, 169, 179, 0.68),
        (0.28, 0.61, 180, 188, 0.88),
        (0.64, 1.02, 180, 189, 1.25),
        (0.13, 0.42, 191, 211, 0.73),
        (0.49, 1.01, 191, 203, 0.87),
        (0.58, 0.99, 204, 219, 0.62),
        (0.19, 0.53, 214, 232, 0.73),
        (0.59, 0.99, 220, 233, 0.85),
    ]
    add("flank-plates", "Stepped shoulder armour", "arms", "basalt", both(panel(*p) for p in shields), corners)
    add(
        "flank-flanges",
        "Transverse shear flanges",
        "arms",
        "iron",
        both(panel(0.01, 1.07, z, z + height, 1.44, 0.22)
             for z, height in [(141, 2.1), (166, 1.55), (189, 1.7), (211.5, 1.3), (233.3, 1.7)]),
        corners,
    )
    add(
        "flank-grilles",
        "Recessed cooling shutters",
        "arms",
        "shadow",
        both(panel(0.53, 0.94, z, z + 0.47, 1.07) for z in np.arange(193, 201.7, 0.87)),
        corners,
    )
    add(
        "flank-services",
        "Shoulder coolant returns",
        "arms",
        "iron",
        both(
            S.tube(flank(u + shift, a, 0.44), flank(v + shift, b, 0.44), 0.31, n_around=8)
            for shift in (0, 0.062, 0.124)
            for a, b, u, v in [(158, TRUNK_STEP_END, 0.01, 0.01),
                              (TRUNK_STEP_END, TRUNK_FLAT, 0.01, 0.06),
                              (TRUNK_FLAT, 181, 0.06, 0.06),
                              (181, 185, 0.06, 0.01), (185, 190, 0.01, 0.01), (190, 232, 0.01, 0.01)]
        ),
        corners,
    )
    add(
        "flank-clips",
        "Feed line retainers",
        "arms",
        "copper",
        both(panel(0.034, 0.227, z, z + 0.68, 0.92) for z in (169.8, 174.8, 175.9, 180.6)),
        corners,
    )
    add(
        "flank-caps",
        "Shoulder access covers",
        "arms",
        "iron",
        both([panel(0.18, 0.51, 146, 153, 0.85), panel(0.32, 0.58, 181, 187, 1.17),
              panel(0.2, 0.37, 194, 207, 0.84), panel(0.66, 0.94, 222, 230, 1.05)]),
        corners,
    )

    # Two banks of protected hydraulic runs bridge the joint at the aft end
    # of the segmented cap. The plates overlap the taper beneath the joints.
    add(
        "shoulder-shields",
        "Overlapping crown plates",
        "arms",
        "iron",
        crown(
            _plate(a - 1.4, a, 0, w, z, z + h, cut)
            for z, h, w, a, cut in [
                (142.4, 7, 6.1, 12.7, 1.7), (150.4, 8.1, 5.1, 11.6, 1.2),
                (160, 4.1, 4.9, 10.45, 0.8), (183, 2.9, 4.6, 10.42, 1.2),
                (205, 10.6, 4.65, 10.52, 2.4), (218, 9.6, 4.3, 10.12, 1.7),
                (230, 4.6, 4.5, 9.83, 1.1),
            ]
        ),
        corners,
    )
    add(
        "shoulder-lines",
        "Exposed piston housings",
        "arms",
        "titanium",
        crown([
            *[S.tube((9.32, y, 165), (9.32, y, 184), 0.6, n_around=12) for y in (-3.3, -1.8, 1.8, 3.3)],
            *[_plate(10.4, 10.73, 0, 3.2, z, z + 0.31) for z in (208, 209, 210, 211, 212)],
        ]),
        corners,
    )
    add(
        "shoulder-joints",
        "Diagonal actuator guards",
        "arms",
        "basalt",
        crown([
            *[S.tube((10.03, -5 * s, 166), (10.03, 5 * s, 183), 0.82, n_around=6) for s in (-1, 1)],
            _plate(10, 11.35, 0, 3.1, 172, 177, 1.5),
            *[_plate(9.28, 10.14, s * 4.1, 0.66, 218, 234.8) for s in (-1, 1)],
        ]),
        corners,
    )
    add(
        "joint-trim",
        "Actuator inspection marks",
        "arms",
        "copper",
        crown([
            _plate(11.33, 11.51, 0, 1.84, 173, 176, 0.65),
            *[_plate(11.53, 11.74, y, 0.58, 150.6, 158.2) for y in (-2.8, 2.8)],
            _plate(10.03, 10.25, 0, 2.5, 223.5, 226.9),
        ]),
        corners,
    )


def _stern_panels(add, faces):
    """Armour the broad stern flats and the cheeks either side of the bay."""
    # Split the longer plates at the end of the bevel so each course sits flush.
    def sill(mesh):
        vertices, triangles = mesh
        vertices[:, 0] -= np.maximum(44 - vertices[:, 2], 0) * 2 / (44 - STERN)
        return vertices, triangles

    add(
        "aft-covers",
        "Aft service access",
        "bay",
        "basalt",
        sill(S.merge([
            *[_plate(40.9, 41.75, side * y, w, a, b, 1.35)
              for side in (-1, 1) for y, w in ((6.8, 6.6), (17.9, 4.1))
              for a, b in ((STERN + 1.2, 43.9), (44.1, 48.6))],
            *[_plate(41.65, 42.05, side * 7.4, 5.6, a, b, 1)
              for side in (-1, 1) for a, b in ((STERN + 3.2, 42.8), (44.5, 47.4))],
        ])),
        faces,
    )
    add(
        "aft-ribs",
        "Stern panel retainers",
        "bay",
        "iron",
        sill(S.merge([
            _plate(41.6, 42.14, side * y, 0.29, a, b, 0.18)
            for side in (-1, 1) for y in (0.7, 14.5, 21.5)
            for a, b in ((STERN + 1.9, 43.9), (44.1, 48.35))
        ])),
        faces,
    )
    add(
        "aft-trim",
        "Stern heat shields",
        "bay",
        "oxide",
        sill(S.merge([
            *[_plate(41.25, 42.22, side * 7.5, 4.4, level, level + 0.58)
              for side in (-1, 1) for level in (STERN + 4.25, 45.7)],
            *[_plate(41.6, 41.88, side * 17.95, 1.93, STERN + 3.6, STERN + 6.25)
              for side in (-1, 1)],
        ])),
        faces,
    )
    # A removable service panel on each flat opens onto the reactor compartment.
    # The thrust frames and the drive crossbeams carry the load around the edges.
    add(
        "reactor-shields", "Reactor service shields", "bay", "basalt",
        S.merge([
            _plate(40.95, 41.7, side * 11, 10.86, 55.8, FRAME_AFT - 2.8, 1.1)
            for side in (-1, 1)
        ]), faces,
    )
    add(
        "reactor-hatches", "Reactor service hatches", "bay", "carbon",
        S.merge([
            _plate(41.68, 42.08, side * y, w, z0, z1, 0.75)
            for side in (-1, 1) for y, w in ((7, 6.7), (17.65, 3.55))
            for z0, z1 in ((56.3, 71.8), (72.1, FRAME_AFT - 3.4))
        ]), faces,
    )
    add(
        "reactor-hinges", "Shield locks", "bay", "oxide",
        S.merge([
            _plate(42.07, 42.32, side * y, w, z, z + 0.68, 0.2)
            for side in (-1, 1) for y, w in ((5, 2.2), (17.65, 1.6))
            for z in (58.2, 73.8)
        ]), faces,
    )
    # These longitudinal sills run outside the door jambs on the ventral
    # face and continue around the three fixed faces of the service hull.
    add(
        "bay-cheeks",
        "Longitudinal bay armour",
        "bay",
        "carbon",
        S.merge([
            _plate(40.9, 41.95, side * 22.28, 1.94, a, b, 0.91)
            for side in (-1, 1) for a, b in zip(DOOR_BARS[::2], DOOR_BARS[2::2] - 0.15)
        ]),
        faces,
    )
    add(
        "bay-cheek-rails",
        "Service pipe guards",
        "bay",
        "basalt",
        S.merge([
            *[_plate(41.79, 42.19, side * 21.32, 0.52, BAY_SILL, BAY_LINTEL, 0.34)
              for side in (-1, 1)],
            *[_plate(41.79, 42.43, side * 22.29, 1.94, level, level + 1.05, 0.28)
              for side in (-1, 1) for level in DOOR_BARS[:-1]],
        ]),
        faces,
    )


def _stern(add):
    from . import arsia_reactor

    faces = _around()
    trunk = _template(BAY_CEILING + 1)
    add(
        "spine",
        "Reactor trunk",
        "keel",
        "carbon",
        _case(
            (trunk + 6, 0, 0, TRUNK_STEP_R, TRUNK_STEP_R, TRUNK_STEP_BEVEL),
            (TRUNK_STEP_END, 0, 0, TRUNK_STEP_R, TRUNK_STEP_R, TRUNK_STEP_BEVEL),
            (TRUNK_FLAT, 0, 0, TRUNK_R, TRUNK_R, TRUNK_BEVEL),
            (240, 0, 0, TRUNK_R, TRUNK_R, TRUNK_BEVEL),
            (TOWER_AFT, 0, 0, TOWER_R, TOWER_R, AFT_BEVEL),
            wall=3,
        ),
        note="The service flats step out from the armour belt into the hangar overhead.",
    )
    arsia_reactor.add_details(add)
    r = TRUNK_R
    # Keep the collars clear of the diagonal engine saddles.
    collar = (0, 0, r + 2, r + 2, TRUNK_BEVEL + 3)
    add(
        "brace",
        "Keel collars",
        "keel",
        "iron",
        S.merge(_case((z, *collar), (z + 3, *collar), wall=3) for z in (171, 187, 231)),
    )
    add(
        "service",
        "Service plenums",
        "keel",
        "basalt",
        S.merge(
            [
                _plate(r - .1, r + 1.6, 0, 9.4, 190, 230, 2),
                _plate(r + 1.55, r + 1.9, 0, 8.8, 192, 228, 1),
                *[_plate(r - .1, r + 3, y, 1.25, TRUNK_FLAT, 229) for y in (-10.5, 10.5)],
            ]
        ),
        faces,
    )
    add(
        "piping",
        "Heat exchange loops",
        "keel",
        "brass",
        S.merge(
            [
                *[S.tube((r + .3, y, 168), (r + .3, y, 232), 0.48, n_around=10) for y in (-8.6, 8.6)],
                _plate(r + 2, r + 2.31, 0, 10.5, 232, 233.3),
            ]
        ),
        faces,
    )
    # Recessed fleet stencil and the thermal expansion joints around it.
    add(
        "plaque",
        "Recessed registry plate",
        "keel",
        "carbon",
        _plate(r + 1.82, r + 2.14, 0, 6.75, 198.5, 222.6, 1.4),
        faces,
    )
    add(
        "spine-covers",
        "Keel service trunk covers",
        "keel",
        "iron",
        S.merge([
            *[_plate(r + 1.8, r + 2.7, s * 7.2, 0.44, 198, 223) for s in (-1, 1)],
            *[_plate(r + 1.87, r + 2.7, 0, 6.1, z, z + 0.76) for z in (197.9, 222.92)],
            *[S.box(r + 2.9, r + 3.38, s * 10.5 - .94, s * 10.5 + .94, z, z + 1.3)
              for s in (-1, 1) for z in (177, 184, 205, 216, 224)],
        ]),
        faces,
    )
    add(
        "registry-lights",
        "Registry marker lights",
        "keel",
        "beacon",
        S.merge(S.box(r + 2.66, r + 2.84, y - 0.14, y + 0.14, z, z + 0.34)
                for y in (-7.2, 7.2) for z in (201.7, 211, 220)),
        faces,
    )
    bars = [
        (-4, -3, 0, 8),
        (3, 4, 0, 8),
        (-3, 3, 0, 1),
        (-3, 3, 7, 8),
        (-4, 4, 17, 18),
        (-4, -3, 10, 17),
        (-0.5, 0.5, 11, 17),
        (3, 4, 10, 17),
    ]

    def registry(turn):
        # Read 03 from either broadside. The bow points left when seen from +X.
        strokes = []
        for y0, y1, z0, z1 in bars:
            start, end = (219 - z1, 219 - z0) if turn == 0 else (201 + z0, 201 + z1)
            strokes.append(S.box(r + 2.13, r + 2.21, y0, y1, start, end))
        return S.place(S.merge(strokes), turn_deg=turn)

    add(
        "number",
        "Hull number 03",
        "keel",
        "bone",
        S.merge(registry(turn) for *_, turn in faces),
    )
    add(
        "vents",
        "Service vanes",
        "keel",
        "titanium",
        S.merge(S.box(r - .1, r + 2.15, -6.5, 6.5, z, z + 0.38) for z in range(174, 187)),
        faces,
    )

    _rear_hangar(add)
    _stern_panels(add, faces)

    # Mount the service package on the upper step. Split the long conduits
    # at each change of slope so no chord cuts through a raised corner.
    def shelf(mesh):
        v, f = mesh
        v[:, 2] = np.interp(v[:, 2], [139, 170], [trunk + 6, TRUNK_STEP_END])
        v[:, 0] += TRUNK_STEP_R
        return v, f

    def chase(x0, x1, y, width):
        return _loft([
            (z, np.array([(radius + x0, y - width), (radius + x1, y - width),
                          (radius + x1, y + width), (radius + x0, y + width)]))
            for z, radius in ((trunk, 41), (trunk + 6, TRUNK_STEP_R),
                              (TRUNK_STEP_END, TRUNK_STEP_R), (TRUNK_FLAT, r))
        ])

    add(
        "keel-chase",
        "Reactor feed trunk",
        "keel",
        "basalt",
        S.merge([
            chase(-.5, 1.3, 0, 7.5),
            *[chase(0, 2.4, y, .78) for y in (-8, 8)],
            shelf(_plate(1, 2, 0, 5.4, 144, 153, 1.1)),
            shelf(_plate(1, 2.2, 0, 4.7, 154, 164, 1.4)),
        ]),
        faces,
    )
    add(
        "keel-returns",
        "Exposed return manifolds",
        "keel",
        "iron",
        shelf(S.merge([
            *[S.tube((0.66, s * y, 139), (0.66, s * y, 170), 0.44, n_around=8)
              for s in (-1, 1) for y in (9.4, 10.6, 11.8, 13)],
            *[_plate(-0.3, 1.5, s * 11.2, 2.62, z, z + 0.75)
              for z in (146, 155, 162) for s in (-1, 1)],
            *[S.box(2.13, 2.51, -3.05, 3.05, z, z + .37) for z in range(156, 163)],
        ])),
        faces,
    )
    add(
        "keel-bands",
        "Reactor service bands",
        "keel",
        "copper",
        shelf(S.merge([
            _plate(1.85, 2.34, 0, 4.6, 145, 148),
            *[_plate(2.27, 2.59, y, 0.47, 147, 161) for y in (-8, 8)],
        ])),
        faces,
    )
    # The circular service cover sits in a full octagonal end plate. Reference
    # all the aft fittings to that face, independently of the hangar floor.
    z = STERN
    add(
        "stern-cover",
        "Circular stern cover",
        "keel",
        "basalt",
        S.merge(
            [
                _case((z + 1, 0, 0, 38, 38, 16), (z + 3, 0, 0, 39, 39, 17), wall=18),
                _ring(27, 5.5, z + 3, z + 4, 32),
                _ring(21.5, 21.5, z + 4, z + 5, 40),
                _radial(_case((z + 2, 19, 0, 5, 3, 0.8), (z + 4, 19, 0, 5.5, 4.1, 1.2))),
                _ring(15, 2.2, z + 3, z + 4.1, 32),
                _ring(8, 8, z + 3, z + 4.1, 32),
            ]
        ),
    )
    # The retaining hoop sits outside the octagonal plate, with clearance for
    # the two aft gun heads on each flat. Chamfer both edges on the exposed face.
    add(
        "stern-hoop",
        "Reactor cover retaining hoop",
        "keel",
        "titanium",
        S.revolve([
            (40.45, z - .9), (40.85, z - 1.25), (42.1, z - 1.25),
            (42.5, z - .9), (42.5, z - .15), (40.45, z - .15),
        ], 80),
    )
    # Each diagonal shoe bridges the raised hoop and the recessed end plate.
    # Paired hold-downs at the ends of the flats leave the long arcs exposed.
    add(
        "stern-shoes",
        "Diagonal anchors and hoop straps",
        "keel",
        "carbon",
        S.merge([
            _radial(_case((z - 1.85, 37, 0, 5.6, 3.6, 1.2), (z + 1.1, 36, 0, 6.7, 5, 1.7)), 4, 45),
            _radial(S.merge([S.box(37.5, 43, y - .32, y + .32, z - 1.6, z + .55)
                             for y in (-.88, .88)]), 8, 22.5),
        ]),
    )
    # Four shadowed inspection ports between the broad ribs of the hub.
    panel = np.array([(8.6, -2.6), (11.8, -3.6), (11.8, 3.6), (8.6, 2.6)])
    add("hub-insets", "Reactor inspection ports", "keel", "shadow", S.merge([
        _ring(3.8, 2.1, z + 2.75, z + 3.15, 20),
        _radial(_loft([(z + 3.84, panel), (z + 4.1, panel)]), 4, 45),
    ]))
    add("threshold", "Stern marker lights", "keel", "lamp", _radial(S.box(29, 29.5, -3, 3, z + 0.8, z + 1)))
    add("lock-lamps", "Clamp indicators", "keel", "signal",
        _radial(S.box(35.1, 35.56, -.23, .23, z - 2, z - 1.8), 4, 45))
    add(
        "hangar-bands",
        "Hangar thrust frames",
        "bay",
        "iron",
        S.merge(
            _case((level, 0, 0, 42.2, 42.2, 18.2), (level + 2.3, 0, 0, 42.2, 42.2, 18.2), wall=3)
            for level in (49, FRAME_AFT - 2.5, FRAME_FORE + 0.1)
        ),
    )
    add(
        "apron",
        "Stern cover retainer",
        "keel",
        "iron",
        S.merge(
            [
                _case((z + .25, 0, 0, 26, 26, 10.8), (z + 1.3, 0, 0, 26.6, 26.6, 11), wall=1.5),
                _ring(21, 1.35, z + 1.9, z + 4.1, 40),
                _ring(15.2, 1.3, z + 2.6, z + 3.3, 32),
                _ring(6, 1.3, z + 2.7, z + 3.1, 24),
                _radial(S.box(25, 38.5, -1.4, 1.4, z - .1, z + 1.1), 8, 22.5),
                _radial(_case((z - .5, 32.6, 0, 2.6, 6.25, .6), (z + 1.1, 32.6, 0, 2.8, 6.6, .85))),
            ]
        ),
    )
    add("cover-sockets", "Paired service sockets", "keel", "shadow",
        _radial(S.merge([S.place(_ring(1.45, 1.45, z - .65, z - .45, 12), (32.6, y, 0)) for y in (-3.7, 3.7)])))
    add("cover-locks", "Stern cover clamps", "keel", "oxide", S.merge([
        _radial(S.box(29, 31.3, -1.1, 1.1, z - .35, z), 8, 22.5),
        _radial(S.box(25, 25.65, -9.3, 9.3, z, z + .4)),
    ]))
    add(
        "hangar-skin",
        "Aft service panels",
        "bay",
        "basalt",
        S.merge(
            [
                _plate(41, 41.8, 0, 19.5, FRAME_AFT, 98, 2.2),
                _plate(41, 42.2, 0, 19.5, 136, FRAME_FORE, 1.6),
            ]
        ),
        faces[:3],
    )
    add(
        "hangar-plating",
        "Hangar side armour",
        "bay",
        "basalt",
        S.merge(
            [
                *[_plate(41, 42.2, y, 9.3, 100, 134, 2.7) for y in (-9.8, 9.8)],
                *[_plate(42.2, 42.6, y, 7.7, z, z + 4) for z in range(102, 132, 5) for y in (-9.8, 9.8)],
            ]
        ),
        faces[:3],
    )
    add(
        "stripe-aft",
        "Hangar service stripe",
        "bay",
        "oxide",
        S.merge(
            [
                S.box(41.9, 42.23, -18, 18, FRAME_AFT - 2, FRAME_AFT - 0.8),
                S.box(41.9, 42.23, -18, 18, FRAME_FORE + 0.4, FRAME_FORE + 2),
                *[S.box(41.8, 42.1, y, y + 1, 49.2, 51.1) for y in (-14, 13)],
            ]
        ),
        faces,
    )
    add(
        "pipes",
        "Cross-feed lines",
        "bay",
        "iron",
        S.merge([S.tube((32, -33, z), (32, 33, z), 1.35, n_around=12) for z in (45, 55, trunk + 1.5)]),
        faces,
    )
    add(
        "bridges",
        "Nacelle crossbeams",
        "arms",
        "carbon",
        S.merge([S.box(35, 45, -29, 29, z, z + 3.5) for z in (52, trunk)]),
        faces,
    )

    corners = _around(4, 45)

    def crown(pieces):
        # Keep the struts, sleeves and plating on the same rake. Their cross
        # sections are measured about the strut axis in the shoulder template.
        v, f = S.merge(pieces)
        v[:, :2] *= 0.84
        v[:, 0] += _shoulder_radius(v[:, 2])
        return v, f

    _drive_shoulders(add, corners, _shoulder_radius, crown)

    add(
        "rams",
        "Diagonal thrust struts",
        "arms",
        "iron",
        # End under the brake thrust frames.
        crown(
            S.tube((x, y, 129), (x, y, 232.8), 2.25, 0.17, 16) for x in (-5, 0, 5) for y in (-4.8, 4.8)
        ),
        corners,
    )
    add(
        "feed",
        "Buried feed conduits",
        "arms",
        "brass",
        crown(
            S.tube((x, y, 125), (x, y, 232), 0.67, n_around=12)
            for x in (-3.3, 0, 3.3)
            for y in (-7.9, 7.9)
        ),
        corners,
    )

    def shield(z, w, h):
        return (z, 0, 0, w, h, h * 0.53)

    add(
        "arm-cap",
        "Armoured shoulder sockets",
        "arms",
        "basalt",
        arsia_brakes.shoulder_cap(),
        corners,
        in_metres=True,
    )
    add(
        "arm-bracket",
        "Load spreaders",
        "arms",
        "carbon",
        _case((201, 33, 0, 3, 4.3, 1.8), (226, 31.2, 0, 6.7, 6.4, 3.2), (235, 30.2, 0, 5.3, 6.4, 3.2)),
        corners,
    )
    add(
        "shocks",
        "Strut slip joints",
        "arms",
        "iron",
        crown([_case(shield(z, 10.4, 10.4), shield(z + 0.65, 10.4, 10.4), wall=1.1) for z in (195, 196.5, 202, 203.5)]),
        corners,
    )
    add(
        "armour-arms",
        "Shoulder crown armour",
        "arms",
        "basalt",
        crown(
            [
                _case(shield(133, 13, 13), shield(149, 11, 11), shield(163, 9, 9), wall=1.32),
                _case(shield(186, 10, 10), shield(204, 10, 10), shield(234, 8.9, 9.3), wall=1.32),
                _case(shield(159, 8.7, 8.5), shield(186, 9.5, 8.5), wall=0.8),
            ]
        ),
        corners,
    )
    add(
        "sleeves",
        "Strut couplings",
        "arms",
        "iron",
        crown(
            [
                _case(shield(z, w, w), shield(z + h, w, w), wall=2.5)
                for z, h, w in (
                    (POD_SOCKET, 4, 12.4),
                    (164, 2, 10),
                    (185, 8, 11.8),
                    (216, 1.8, 10),
                    (228, 1.5, 10),
                    (232, 3, 10.6),
                )
            ]
        ),
        corners,
    )
    add(
        "arm-lamps",
        "Spreader lights",
        "arms",
        "lamp",
        crown(S.box(11.8, 12.1, y - .33, y + .33, 188.35, 189.95) for y in (np.arange(8) - 3.5) * 1.25),
        corners,
    )


def _pod_profile(z, *, taper_start=20):
    """Five supporting planes of one half of a nacelle, in its local 45° frame.

    Pull the three outer facets in by 10% under the mantle, keeping the
    exhaust collar, inner hangar flats and forward shoulder socket fixed.
    Interpolate the inset in physical metres to match the straight lofts.
    """
    level = _station(z)
    stations = _station([20, POD_KNEE, POD_SOCKET])
    taper = _station([taper_start, 26, 120, POD_KNEE])

    def outer(aft, knee, socket):
        inset = 0.1 * np.interp(taper[1:3], stations[:2], [aft, knee])
        return np.interp(level, stations, [aft, knee, socket]) - np.interp(level, taper, [0, *inset, 0])

    return (
        outer(20.9, 16.5, 14.8),                        # crown x
        outer(20.4, 16.5, 15.7),                        # flank |y|
        outer(28.8, 22, 20.6),                          # outer bevel x + |y|
        np.interp(level, stations, [19, 19, 19]),        # inner wall -x
        np.interp(level, stations, [28, 28, 25]),        # inner bevel |y| - x
    )


def _mantle_edge(z):
    """Supporting plane x + |y| on the two flats, before the turn under the pod."""
    return np.interp(_station(z), _station([12, 130, 135, 138]), [45.4, 41, 40.5, 39.4])


def _pod_flank(z):
    """Centre of the jet saddle and depth of its seat on the long return."""
    return -.72, _mantle_edge(z) / 2 + arsia_mantle.FLANK_OFFSET


def _radiator_facet(mesh):
    """The radiator bed occupies the flat above the rolled armour course."""
    v, f = S.place(mesh, turn_deg=45)
    v[:, :2] += _mantle_edge(v[:, 2])[:, None] / 2 + np.array([1, -1]) * (7.25 / math.sqrt(2))
    return v, f


def _pods(add):
    # A single nacelle's xy plane points radially outboard along x. The four nozzle axes
    # remain parallel to the keel even though their casings and struts taper inboard.
    pods = [(x, y, z, a + 45) for x, y, z, a in POD_SITES]

    def casing(z, rim=0):
        r, w, edge, root, gap = _pod_profile(z)
        r += rim
        w += rim
        root += rim
        edge += math.sqrt(2) * rim
        gap += math.sqrt(2) * rim
        side = np.array([(-root, gap - root), (w - gap, w), (edge - w, w), (r, edge - r)])
        return z, np.vstack((side * [1, -1], side[::-1]))

    def rake(mesh):
        # The outboard edge of the collar reaches aft over the last exposed
        # focusing coil. The bell and its rings stay square to the thrust axis.
        v, f = mesh
        # Fade the rake across the access plates to meet the straight fin roots.
        v[:, 2] -= LIP_RAKE * v[:, 0] * np.interp(v[:, 2], [11, 19], [1, 0])
        return v, f

    def bearing(z):
        # The load-bearing sleeve follows the arm, offset from the drive
        # axis. Start at the inboard aft corner to match the casing vertices.
        centre = _shoulder_radius(z) - POD_RADIUS
        return z, np.roll(_oct(centre, 0, 10, 10, 5.3), 4, axis=0)

    # The casing stays full size all the way up to the last frame. The solid
    # transverse head takes the arm load before the profile necks down.
    seat = 143.8
    add(
        "cowling",
        "Continuous inner nacelle casing",
        "pods",
        "basalt",
        rake(_loft([casing(POD_LIP + 0.5), casing(20), casing(26), casing(120),
                    casing(POD_KNEE), casing(142), bearing(POD_SOCKET)], wall=2)),
        pods,
    )
    add(
        "pod-bulkheads",
        "Sealed thrust arm bulkheads",
        "pods",
        "iron",
        _loft([casing(141.6, .15), casing(seat, .18)]),
        pods,
        "A solid head closes the casing behind each pair of white markers.",
    )
    add(
        "pod-sockets",
        "Stepped shoulder castings",
        "pods",
        "basalt",
        S.merge([
            # The smaller ledge projects beyond the end of the outer shell.
            _loft([(z, _oct(x, 0, r, h, cut)) for z, x, r, h, cut in (
                (137.1, 3.4, 24.2, 22.4, 12.1), (139.1, 3.4, 24.2, 22.4, 12.1),
                (141, 2.8, 22.5, 21.2, 11.8),
            )], wall=8.9),
            _loft([casing(140.1, 4.2), casing(142, 4.1), casing(143.4, 3.45)], wall=4.8),
            _loft([casing(143.1, 1.46), casing(144.55, 1.43), casing(145, 1.03)], wall=1.94),
        ]),
        pods,
    )
    tank_end = _template(TANK_AFT + TANK_LEN + 0.05)
    add(
        "pod-lips",
        "Nacelle frames & thrust collars",
        "pods",
        "iron",
        S.merge(
            [
                rake(_loft([casing(POD_LIP, 0.35), casing(_template(20.2), 0.35)], wall=2.55)),
                _loft([casing(19.1, 0.3), casing(19.55, 0.3)], wall=0.7),
                # Match the 40-sided, radius-14 core and seat it against the inboard wall.
                _ring(17.35, 3.35, 38, 40, 40),
                _loft([casing(tank_end, -1), casing(tank_end + 0.8, -1)]),
                _loft([casing(141.2, 4.33), casing(142.05, 4.34)], wall=.94),
                _loft([casing(144.45, 1.51), casing(145.25, 1.19)], wall=1.1),
            ]
        ),
        pods,
    )

    def both(mesh):
        v, f = mesh
        return S.merge([mesh, (v * [1, -1, 1], f[:, ::-1])])

    def crown(mesh):
        v, f = mesh
        v[:, 0] += _mantle_edge(v[:, 2]) - 4
        return v, f

    def skirt(mesh):
        # Seat a removable shutter on each of the eight unequal flats between
        # the exhaust collar and the fin roots. Follow the lip at the aft edge.
        _, outline = casing(20)
        panels = []
        for a, b in zip(outline, np.roll(outline, -1, axis=0)):
            dx, dy = b - a
            angle = math.degrees(math.atan2(-dx, dy))
            panels.append(S.place(mesh, (*((a + b) / 2), 0), turn_deg=angle))
        return rake(S.merge(panels))

    add(
        "pod-bands",
        "Ceramic corner bands",
        "pods",
        "oxide",
        S.merge(
            [
                _loft([casing(20.2, 0.29), casing(21.8, 0.32)], wall=0.7),
                _loft([casing(142.28, 4.12), casing(143, 3.85)], wall=.78),
                crown(_case((20.2, 0, 0, 1.32, 7.5, 1), (POD_KNEE, 0, 0, 1.32, 5.4, 1))),
            ]
        ),
        pods,
    )
    arsia_mantle.add_panels(add, pods)
    add(
        "pod-tracks", "Exhaust collar shutters", "pods", "iron",
        skirt(_plate(-.09, .68, 0, 5.55, 11.6, 18.4, .87)), pods,
    )
    add(
        "pod-vents", "Exhaust shutter louvres", "pods", "carbon",
        skirt(S.merge(S.box(.61, .92, -4.3, 4.3, z, z + .46) for z in (12.5, 13.9, 15.3, 16.7))), pods,
    )
    add(
        "pod-plating",
        "Outboard heat shields",
        "pods",
        "carbon",
        crown(S.merge(
            _case((z, 1.1, 0, 1.55, 4.25, 1), (z + height, 1.1, 0, 1.55, 4.25, 1))
            for z, height in ((21, 38), (60, 25), (86, 34))
        )),
        pods,
    )
    add(
        "pod-grilles",
        "Coolant grilles",
        "pods",
        "titanium",
        crown(S.merge(S.box(2.36, 3, -2.3, 2.3, z, z + 0.51) for z in (*range(23, 39, 2), *range(92, 116, 2)))),
        pods,
    )

    # Sweep the blades and their stiffeners together from the outer corners
    # of the crown. Each web retains more than 1,000 m² per exposed face.
    def blades(mesh):
        v, f = S.place(mesh, turn_deg=18)
        v[:, 1] += 3.95
        return both(crown((v, f)))

    add(
        "stab",
        "Paired radiator fins",
        "pods",
        "basalt",
        blades(_case(
            (19.2, 1, 0, 1.85, .61, .29),
            (23, 14, 0, .85, .57, .26),
            (73, 14, 0, .85, .57, .26),
            (82.8, 2, 0, 1.65, .6, .28),
        )),
        pods,
    )
    add(
        "radiators",
        "Radiator blade webs",
        "pods",
        "carbon",
        blades(_case(
            (19.5, 6, 0, 6.5, .34, .18),
            (23, 8.8, 0, 9.4, .37, .19),
            (73, 8.8, 0, 9.4, .37, .19),
            (83, 2.4, 0, 3, .35, .18),
        )),
        pods,
    )
    add(
        "fin-root",
        "Radiator roots",
        "pods",
        "iron",
        both(crown(_case((20, 0.9, 3.95, 2.6, 1.5, 0.75), (83.25, 0.9, 3.95, 2.6, 1.15, 0.62)))),
        pods,
    )
    add(
        "position",
        "Outboard position lights",
        "pods",
        "beacon",
        blades(S.box(17.1, 18.43, -.52, .52, 23, 24)),
        pods,
    )
    add(
        "tank",
        "CO₂ tank liners",
        "tanks",
        "steel",
        S.merge(
            [
                _ring(TANK_R + 0.036, 0.036, TANK_AFT, TANK_AFT + TANK_LEN, 64),
                *[
                    _ring(TANK_R + 0.036, TANK_R + 0.036, z, z + 0.05, 64)
                    for z in (TANK_AFT - 0.05, TANK_AFT + TANK_LEN)
                ],
            ]
        ),
        pods,
        "Each nacelle houses one replaceable CO₂ tank.",
    )
    add(
        "propellant",
        "Martian CO₂ reaction mass",
        "tanks",
        "propellant",
        _ring(TANK_R, TANK_R, TANK_AFT, TANK_AFT + TANK_LEN, 64),
        pods,
        "Chilled CO₂ collected on Mars supplies the drives and steering jets. Fusion fuel is outside the propellant budget.",
    )
    # Match each chamfered winding to the bell in metres, including across
    # the change of station scale under the forward end of the skirt.
    bell = [(17.2, 0), (17.2, 3), (15.9, 12), (9.5, 26), (6, 30)]
    radii, levels = np.array(bell).T

    def winding(a, b, depth):
        r0, r1 = np.interp(_station([a, b]), _station(levels), radii)
        return S.revolve([
            (r0 - 0.18, a), (r0 + depth - 0.18, a), (r0 + depth, a + 0.12),
            (r1 + depth, b - 0.12), (r1 + depth - 0.18, b), (r1 - 0.18, b),
        ], 48)

    add(
        "bell",
        "Magnetic nozzle liners",
        "engines",
        "iron",
        S.revolve(
            [(16.6, 0), *bell, (5.2, 29.5), (8.9, 25), (15.3, 12)], 64
        ),
        pods,
    )
    add(
        "coils",
        "Magnetic focusing rings",
        "engines",
        "coil",
        S.merge([
            winding(1.3, 2.9, 1.2), winding(4.25, 5.15, 1.05), winding(6.45, 8.15, 1.25),
            winding(13, 14.4, 0.84), winding(16.1, 17.75, 1.3),
            winding(19.8, 22.1, 1.45), winding(24.2, 25.9, 1.5),
        ]),
        pods,
    )
    add(
        "ribs",
        "Nozzle vanes",
        "engines",
        "titanium",
        _radial(_case((1, 17.7, 0, 0.8, 0.38, 0.13), (9.4, 16.85, 0, 0.8, 0.38, 0.13)), 32),
        pods,
    )
    add(
        "core",
        "Budker–Tsander drive cores",
        "engines",
        "iron",
        S.revolve([(0, 30), (7, 30), (11, 32), (14, 37), (14, 43), (12, 46), (0, 46)], 40),
        pods,
        "High-efficiency fusion drive. Modelled as a force along +z, with an assumed 32,000 km/s effective exhaust.",
    )
    add(
        "exit",
        "Plasma throats",
        "engines",
        "plasma",
        S.merge([_ring(6, 6, 29.1, 30, 48), _ring(8, 0.42, 23, 23.45, 48), _ring(14.7, 0.38, 13.1, 13.4, 48)]),
        pods,
    )


def _forward_defence(add, mount):
    """Fit the six forward stations to the angled shoulder armour."""
    # Centre one socket on each side of the dorsal slats and retain the
    # rail-side socket below. All three align with the first slat above the pivot.
    # A low, tapered plinth brings the sights above the forecastle rim
    # without building up the entire armour panel.
    lift = 1.2
    radius, station = SHIELD_FACE + lift, 324.575
    seats = []
    for side in (1, -1):
        for turn, offset in ((45, SHIELD_OFFSET), (45, -SHIELD_OFFSET), (-45, SHIELD_OFFSET)):
            angle = turn if side == 1 else 180 - turn
            x, y = (radius + offset) / math.sqrt(2), (radius - offset) / math.sqrt(2)
            seats.append((side * x, y if turn > 0 else -y, station, angle % 360))
    add(
        "pdc-forward",
        "Shoulder shield mounts",
        "defence",
        "gunmetal",
        mount,
        seats,
        "One mount on each plate flanking the dorsal slots and one below each railgun.",
    )

    def fitting(key, name, finish, pieces, note=""):
        add("pdc-support-" + key, name, "hull", finish, S.merge(pieces), seats, note)

    fitting("plinths", "Shield mounting plinths", "basalt", [
        S.place(_loft([
            (-lift, _oct(0, 0, 2.76, 1.86, .53)),
            (-.98, _oct(0, 0, 2.76, 1.86, .53)),
            (0, _oct(0, 0, 2.49, 1.44, .42)),
        ]), axis=(1, 0, 0)),
    ])

    opening = _oct(0, 0, 1.45, 1.22, .32)
    pair = (-1, 1)
    fitting("seats", "Armoured hatch rims", "iron", [
        S.place(_loft([(-.04, opening), (.32, opening)], wall=.19), axis=(1, 0, 0)),
        *[S.box(.27, .45, s * 1.04 - .09, s * 1.04 + .09, -.85, .85) for s in pair],
    ])
    fitting("leaves", "Open point defence hatch leaves", "basalt", [
        S.place(_plate(-.07, .07, 0, .51, -1.21, 1.21, .18), (.81, s * 1.22, 0), turn_deg=s * 112)
        for s in pair
    ])
    fitting("bands", "Hatch edge strips", "oxide", [
        S.place(S.box(-.085, .085, -.055, .055, -.89, .89), (1.22, s * 1.39, 0), turn_deg=s * 112)
        for s in pair
    ])
    fitting("trunks", "Below-deck magazine feeds", "carbon", [
        S.tube((-5.4, 0, 0), (-1.5, 0, 0), .64, n_around=8),
    ], "Each enclosed feed descends through the shielding to a magazine inside the hull.")
    fitting("cores", "Socket and heat exchanger recesses", "shadow", [
        _plate(-.02, .08, 0, 1.18, -1.41, 1.41, .31),
        S.box(-.02, .13, -.9, .9, -2.27, -1.44),
    ])
    fitting("coolers", "Point defence cooling fins", "iron", [
        S.box(.12, .24, y - .05, y + .05, -2.22, -1.48) for y in np.linspace(-.78, .78, 6)
    ])
    fitting("power", "Power and coolant lines", "copper", [
        S.tube((.11, y, 1.4), (.11, y, 2.23), .082, n_around=6) for y in (-.49, .49)
    ])
    fitting("clamps", "Power and coolant couplings", "basalt", [
        S.box(-.18, .25, y - .16, y + .16, 2.09, 2.36) for y in (-.49, .49)
    ])
    fitting("lamps", "Shield socket lights", "lamp", [
        S.box(.32, .36, y - .11, y + .11, 1.36, 1.43) for y in (-.18, .18)
    ])


def _defence(add):
    """One point-defence turret shared by the hardpoints, in physical metres."""

    def polygon(sides):
        phi = np.arange(sides) * (2 * np.pi / sides)
        return np.column_stack((np.cos(phi), np.sin(phi)))

    # The gun lies along +Z in the moving head. Its mirror-image side pods
    # lean in at the top, leaving both sides of the barrel cluster exposed.
    face, muzzle = PDC["faceM"], PDC["muzzleM"]
    body = _oct(0.085, 0, 0.445, 0.365, 0.04)
    receiver = _loft([(-face, body), (face, body)])
    h, w, length = PDC["podHeightM"] / 2, PDC["podWidthM"] / 2, PDC["podLengthM"] / 2
    pod = S.box(-h, h, -w, w, -length, length)
    pods = [
        S.place(pod, (PDC["podRiseM"], sign * PDC["podOffsetM"], 0), turn_deg=-sign * PDC["podCantDeg"])
        for sign in (-1, 1)
    ]
    rim = PDC["ventRadiusM"] * polygon(8)
    vent = _loft([(PDC["ventZM"], rim), (-face, rim)])

    # Undo revolve's area correction to keep the ball inside the viewer sphere.
    r = PDC["sensorRadiusM"]
    step = np.pi / 4
    ball = S.revolve([(r * np.sin(a) * np.sqrt(np.sin(step) / step), -r * np.cos(a))
                      for a in np.linspace(0, np.pi, 5)], 8)
    sensor = S.place(ball, (PDC["sensorXM"], 0, PDC["sensorZM"]))

    barrel = PDC["barrelRadiusM"] * polygon(5)
    bore = (PDC["caliberMm"] / 2000) * polygon(5)
    tube = _loft([(face, barrel), (muzzle, barrel), (muzzle, bore), (muzzle - .09, bore)])
    cluster = _radial(S.place(tube, (PDC["pitchRadiusM"], 0, 0)), PDC["barrels"])
    collar = PDC["collarRadiusM"] * polygon(PDC["barrels"])
    wall = PDC["collarRadiusM"] - PDC["pitchRadiusM"] - PDC["barrelRadiusM"]
    band = _loft([(muzzle - 0.18, collar), (muzzle - 0.13, collar)], wall=wall)
    head = S.merge([receiver, vent, *pods, sensor, cluster, band])

    # The pedestal and the two open brackets stay level as the head tilts.
    pitch = math.radians(PDC["elevationDeg"])
    pivot, top = PDC["pivotM"], PDC["baseTopM"]
    foot = PDC["baseRadiusM"] * polygon(12)
    base = _loft([(-1.88, foot), (top, foot)])
    brackets = [
        S.box(top, pivot - 0.27, y - 0.042, y + 0.042, z - 0.05, z + 0.05)
        for y in (-PDC["bracketOffsetM"], PDC["bracketOffsetM"])
        for z in (-0.22, 0.22)
    ]
    mount = S.merge([
        S.place(base, axis=(1, 0, 0)),
        *brackets,
        S.place(head, (pivot, 0, 0), (math.sin(pitch), 0, math.cos(pitch))),
    ])

    def sectors(rows):
        sites = []
        for angle in range(0, 360, 90):
            for radius, offset, z, turn in rows:
                a = math.radians(angle + turn)
                x = radius * math.cos(a) - offset * math.sin(a)
                y = radius * math.sin(a) + offset * math.cos(a)
                sites.append((x, y, z, angle + turn))
        return sites

    common = sectors(
        [
            (30.5, 0, 361, 45),
            (SLAT_FACE + .4, 0, 302, 45),
            (_spine_face(286) + .45, 0, 286, 45),
            (_spine_face(270) + .45, 0, 270, 45),
            (_spine_face(253) + .45, 0, 253, 45),
            (TOWER_R + 1, 0, 249, 0),
            (51.8, 0, 196, 45),
            (POD_RADIUS + _mantle_edge(132) - 3.93, 0, 132, 45),
            (POD_RADIUS + _mantle_edge(101) - 4 + 3.1, 0, 101, 45),
            (45, -7.5, 54, 0),
            (45, 7.5, 54, 0),
        ]
    )
    lip_mount = _pod_profile(POD_LIP)[0] - 1
    aft = sectors([
        (35.5, -9, STERN + 0.35, 0),
        (35.5, 9, STERN + 0.35, 0),
        (POD_RADIUS + lip_mount, 0, POD_LIP - LIP_RAKE * lip_mount - 0.1, 45),
    ])
    _bow_pair(add, mount)
    add(
        "pdc-cyan",
        "Four-sided mounts",
        "defence",
        "gunmetal",
        mount,
        common,
        "Eleven stations in each quadrant, following the four-sided pattern in the layout.",
    )
    add(
        "pdc-pink",
        "Aft mounts",
        "defence",
        "gunmetal",
        S.place(mount, axis=(1, 0, 0)),
        aft,
        "Two on each side of the aft hangar and one per nacelle. These twelve face aft.",
    )
    add(
        "pdc-red",
        "Bilateral mounts",
        "defence",
        "gunmetal",
        mount,
        [(TRUNK_R + 1.9, 0, 196, 0), (-TRUNK_R - 1.9, 0, 196, 180)],
        "One each to port and starboard.",
    )
    add(
        "pdc-yellow",
        "Optional ventral mount",
        "defence",
        "gunmetal",
        mount,
        [(0, -TRUNK_R - 1.9, 196, 270)],
        "Optional ventral station. Omitting this and the eight forward additions restores the 58-mount layout.",
    )
    _forward_defence(add, mount)


@lru_cache(maxsize=1)
def ship():
    parts = []

    def add(key, label, group, finish, mesh, places=None, note="", thickness=None, *, in_metres=False):
        places = places or [(0, 0, 0, 0)]
        if not in_metres and group not in ("habitat", "decks", "rooms"):
            # The tank modules and point-defence mounts are already sized in
            # metres. Only their attachment stations follow the hull template.
            if group not in ("tanks", "defence"):
                v, faces = mesh
                v = v.copy()
                v[:, :2] *= BEAM_SCALE
                z0 = places[0][2]
                v[:, 2] = _station(z0 + v[:, 2]) - _station(z0)
                mesh = v, faces
            places = [(x * BEAM_SCALE, y * BEAM_SCALE, float(_station(z)), a) for x, y, z, a in places]
        material = "Hyperion " + finish
        claims = [
            ("Geometry", label, "illustrative", note or f"Concept geometry within the {LENGTH} m envelope."),
            ("Mass", "Volume × density", "derived", "Bulk densities include packaging voids."),
        ]
        parts.append(
            Part(
                key,
                label,
                group,
                material,
                mesh,
                "illustrative",
                claims,
                None if thickness is None else thickness * 1000,
                places,
            )
        )

    decks = deck_schedule()
    _habitat(add, decks)
    _bow(add)
    _tower(add)
    _stern(add)
    arsia_stern.add_probes(add)
    _galleries(add)
    _pods(add)
    _defence(add)

    from . import arsia_access, arsia_cooling, arsia_jets, arsia_markings, arsia_plumbing

    for module in (arsia_brakes, arsia_cooling, arsia_jets, arsia_access, arsia_plumbing, arsia_markings):
        module.add_details(add)

    # The design brief constrains total dry mass. Keep steel and propellant
    # densities fixed. Scale only the effective densities of packaged equipment
    # and armour, using the original weights so rebuilding is idempotent.
    steel = sum(p.total_kg for p in parts if p.material == "Hyperion steel")
    bulk = math.fsum(
        S.volume(p.mesh) * len(p.places) * FINISHES[p.material.split()[1]][0]
        for p in parts if p.material not in ("Hyperion steel", "Hyperion propellant")
    )
    scale = (DRY_MASS_KG - steel) / bulk
    MATERIALS.update({
        "Hyperion " + key: (rho * scale, colour, "bulk density fitted to the dry mass budget")
        for key, (rho, colour) in FINISHES.items() if key not in ("steel", "propellant")
    })
    return parts, {
        "length": LENGTH,
        "decks": decks,
        "drives": DRIVES,
        "hangar_doors": HANGAR_DOOR_PARTS,
        "hangar": HANGAR,
        "pdc": PDC,
    }


def _moments(mesh, density):
    """Integrate each oriented surface triangle as a signed tetrahedron with the origin.

    Second moment of (0,a,b,c) is V/20 times (sum(v vᵀ) + sum(v) sum(v)ᵀ).
    Compute once in the local frame and rotate the tensor for each placed copy.
    """
    v, f = mesh
    centre = S.centroid(mesh)
    a, b, c = (v - centre)[f].transpose(1, 0, 2)
    volumes = np.einsum("ij,ij->i", a, np.cross(b, c)) / 6
    second = sum((q.T * volumes) @ q for q in (a, b, c, a + b + c)) * density / 20
    return centre, np.eye(3) * np.trace(second) - second


def _structure(part):
    centre, inertia = _moments(part.mesh, MATERIALS[part.material][0])
    mass = part.copy_kg
    for i, (x, y, z, angle) in enumerate(part.places):
        co, si = math.cos(math.radians(angle)), math.sin(math.radians(angle))
        rot = np.array([[co, -si, 0], [si, co, 0], [0, 0, 1]])
        yield Structure(f"{part.key}-{i + 1}", mass, rot @ centre + [x, y, z], rot @ inertia @ rot.T)


@lru_cache(maxsize=1)
def vehicle():
    """Build a flight.vehicle.Vehicle directly from the shipyard solids."""
    parts, _ = ship()
    dry = tuple(s for p in parts if p.key != "propellant" for s in _structure(p))
    load = next(p.copy_kg for p in parts if p.key == "propellant")
    tanks = [
        Tank(f"co2-{i + 1}", load, TANK_R, TANK_LEN, np.array([x, y, TANK_AFT]))
        for i, (x, y, *_) in enumerate(DRIVES)
    ]
    engines = [
        Engine(
            f"bt-{i + 1}",
            np.array([x, y, _station(30)]),
            np.array([0.0, 0.0, 1.0]),
            DRIVE_THRUST_N,
            IMPULSE_PER_KG / G0,
            0.0,
            1.0,
            None,
            ((tank.name, 1.0),),
        )
        for i, ((x, y, *_), tank) in enumerate(zip(DRIVES, tanks))
    ]
    return build_vehicle("battlecruiser-heavy-v3", NAME, "fiction", dry, tanks, engines)


def corvette_spec():
    """Kite's sealed hull. Treat its load as uniformly distributed inside the facets.

    The supplied cutaway puts about 50 pixels of a 1,030 px length between
    landings. Fittings follow a 3.25 m pitch. The mast and open bell count
    towards the clearance envelope but displace little bay air.
    """
    pitch = 3.25
    # Deck 03 is seven pitches above the cargo deck. Its threshold is flush with gallery 08.
    boarding = (HANGAR["boardingLevel"] - 0.5) * GALLERY_PITCH - HANGAR["heightM"] / 2
    # The 2,135 px elevations set the housing scale at 65 m overall.
    # The aerials and drive truss add 1.25 m at each end of that baseline.
    # Keep the cargo flats broad up to the short drive collar. The shoulders
    # end at different stations in plan and profile.
    stations = [
        (-23.6, 5.95), (-22.9, 6.23), (-21.8, 6.86), (-17.4, 6.91),
        (-17.15, 6.91), (-11.0, 6.91), (-7.75, 6.91), (-6.65, 6.94),
        (-6.44, 7.0), (-4.34, 7.83), (-3.54, 8.21), (-1.88, 8.26),
        (-0.96, 8.69), (5.2, 8.69), (5.77, 8.69), (6.8, 8.08),
        (7.48, 5.96), (13.35, 5.96), (15.2, 5.61), (20.9, 4.12),
        (22.65, 3.4), (24.2, 2.72), (25.55, 2.28),
    ]
    half = [(1, 0), (1, 0.32), (0.41, 0.865), (0.16, 0.865),
            (-0.16, 0.865), (-0.41, 0.865), (-1, 0.32), (-1, 0)]
    corners = np.array([half[i] for i in (1, 2, 5, 6)])
    ring = np.vstack((corners, -corners))
    # Translate the two chines apart along Y, keeping each bevel planar.
    # Share these offsets with the cutaway and the flight renderer.
    # The aft elevation is nearly square across the cargo bay. Keep the
    # dorsal and ventral faces full down to the turn into the jet bank.
    depth = {-21.8: 6.22, -17.4: 6.95, -17.15: 6.9, -11.0: 6.9,
             -7.75: 6.9, -6.65: 6.9, -6.44: 6.92, -4.34: 7.27, -3.54: 7.55, -1.88: 7.55,
             -0.96: 7.55, 5.2: 7.55, 5.77: 6.8, 6.8: 5.71}
    offsets = [depth[z] - width * half[2][1] if z in depth else 0.0 for z, width in stations]
    shift = np.column_stack((np.zeros(len(ring)), np.sign(ring[:, 1])))
    shell = _loft([(z, ring * width + shift * offset)
                   for (z, width), offset in zip(stations, offsets)])
    volume = S.volume(shell)
    centre, specific = _moments(shell, 1 / volume)
    return {
        "lengthM": 67.5,
        "nozzleStationM": 1.11,  # Main engine exit plane forward of the feet.
        "beamM": 24.2,
        "deckBaseM": boarding - 7 * pitch,
        "padOffsetM": 7.1,
        "massKg": 2_500_000,
        "pitchM": pitch,
        "halfSection": [list(point) for point in half],
        "stations": [list(station) for station in stations],
        "depthOffsetsM": offsets,
        "displacementM3": volume,
        "comOffsetZM": float(centre[2]),
        "specificInertiaM2": np.diag(specific).tolist(),
    }


def flight_spec():
    """Rigid body inputs in SI, with +z from the nozzle plane toward the bow."""
    ship_body = vehicle()
    model = MassModel(ship_body)
    dry = model.at(np.zeros_like(model.capacity))
    # The tensor is about the dry centre. Remove roundoff asymmetry from mesh integration.
    inertia = (dry.inertia_kg_m2 + dry.inertia_kg_m2.T) / 2
    return {
        "vehicleId": ship_body.vehicle_id,
        "tier": ship_body.tier,
        "lengthM": LENGTH,
        "dryMassKg": DRY_MASS_KG,
        "crew": {"complement": CREW, "kgPerPerson": 100, "berthsPerDeck": RACKS_PER_DECK * BERTHS_PER_RACK},
        "hangar": HANGAR,
        "corvette": corvette_spec(),
        "dryComM": dry.com_m.tolist(),
        "dryInertiaKgM2": inertia.tolist(),
        "propellantName": "CO₂",
        "propellantKg": float(model.capacity.sum()),
        "propellantEfficiency": PROPELLANT_EFFICIENCY,
        "tanks": [
            {
                "capacityKg": tank.capacity_kg,
                "radiusM": tank.radius_m,
                "lengthM": tank.length_m,
                "aftEndM": tank.aft_end_m.tolist(),
            }
            for tank in ship_body.tanks
        ],
        "thrustN": sum(engine.thrust_n for engine in ship_body.engines),
        "maxGravityG": DESIGN_G,
        "exhaustMps": EXHAUST_SPEED,
        "reactorPowerW": REACTOR_POWER_W,
        "jetEfficiency": JET_EFFICIENCY,
        "radiatorAreaM2": RADIATOR_AREA,
        "standardGravity": G0,
        "nozzles": [[x, y] for x, y, *_ in DRIVES],
        "brakes": arsia_brakes.BRAKES,
        # Equal thrust at the two radial stations acts at their midpoint.
        "rcs": {"pitchArmM": float((_station(WAIST_JET_Z) + _station(FORK_JET_Z)) / 2 - _station(AFT_JET_Z))},
        "decks": deck_schedule(),
    }


def burn(g: float, propellant_fraction: float):
    """Constant proper acceleration until dry, no gravity losses or thermal limits."""
    if not 0 <= g <= DESIGN_G or not 0 <= propellant_fraction <= 1:
        raise ValueError("Acceleration or tank fraction outside the design envelope")
    model = MassModel(vehicle())
    propellant = float(model.capacity.sum()) * propellant_fraction
    mass = model.dry_mass + propellant
    accel = g * G0 if propellant > 0 else 0.0
    thrust = mass * accel
    dv = IMPULSE_PER_KG * math.log1p(propellant / model.dry_mass)
    return {
        "thrust_n": thrust,
        "flow_kg_s": thrust / IMPULSE_PER_KG,
        "gravity_g": accel / G0,
        "throttle": thrust / sum(e.thrust_n for e in vehicle().engines),
        "duration_s": dv / accel if accel else None,
        "delta_v_m_s": dv,
    }


@lru_cache(maxsize=1)
def summary():
    model = MassModel(vehicle())
    full, dry = model.at(model.capacity), model.at(np.zeros_like(model.capacity))
    rows = []
    for group, label in GROUPS:
        members = [p for p in ship()[0] if p.group == group]
        rows.append(
            {
                "label": label,
                "solids_kg": sum(p.total_kg for p in members),
                "budget_kg": sum(p.total_kg for p in members if p.key != "propellant"),
            }
        )
    return {
        "rows": rows,
        "total_solids_kg": full.mass_kg,
        "total_budget_kg": dry.mass_kg,
        "budget_label": "Dry ship",
        "layout_label": "dry ship",
        "length_m": LENGTH,
        "fleet_length_m": LENGTH,
        "com_m": full.com_m[2],
        "fleet_com_m": round(float(dry.com_m[2]), 1),
        "findings": [
            "Deck 01 is nearest the bow. Under thrust the crew stands with their feet toward the drives.",
            "The four drives can sustain 15 g for 24 hours from full tanks. Coasting removes thrust gravity.",
            (
                "Dry mass excludes propellant, payload and crew. The bulk densities fit the 270,000 t design budget. "
                "Bulk densities approximate structure and packaged equipment."
            ),
        ],
    }


def views():
    return [
        {
            "key": "ship",
            "label": "Hyperion",
            "eye": [-675, 320, 670],
            "target": [0, 0, 281.5],
            "note": "From the four corner drives to the split bow and sensor masts.",
        },
        {
            "key": "bow",
            "label": "Bow",
            "eye": [-160, 64, 612],
            "target": [0, 0, 485],
            "note": "Six forward cells and the recessed boat bay.",
        },
        {
            "key": "engines",
            "label": "Drives",
            "eye": [-110, 95, -310],
            "target": [0, 0, 67],
            "note": "Four independent Budker–Tsander fusion engines around the circular stern cover.",
        },
        {
            "key": "hangar",
            "label": "Rear hangar",
            "eye": [-9, -218, BAY_CENTRE],
            "target": [0, -41 * BEAM_SCALE, BAY_CENTRE],
            "note": "Ventral entrance between the drive supports. The doors face out through the side of the ship.",
        },
        {
            "key": "reactor",
            "label": "Reactor",
            "eye": [-170, 12, 81],
            "target": [0, 0, 81],
            "cut": ["lengthwise", -12],
            "note": "The spherical reactor and its mounting frames occupy the compartment aft of the hangar.",
        },
        {
            "key": "stack",
            "label": "Deck stack",
            "eye": [-210, 12, 366],
            "target": [0, 0, 352],
            "cut": ["lengthwise", 0.08],
            "note": "32 transverse levels. Down is toward the engines on the left.",
        },
        {
            "key": "deck",
            "label": "Deck 16",
            "eye": [0, 0, 446],
            "target": [0, 0, 352],
            "cut": ["across", 354.8],
            "note": "Deck 16 seen from the bow. The CIC faces lift B and the side walks lead to lift A.",
        },
    ]
