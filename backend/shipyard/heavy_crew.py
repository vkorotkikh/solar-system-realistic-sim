"""Crew lander concept. SI, +z up on Mars. No propulsion credit from the surface.

The cabin crown rests on an expendable annular lander. Below the joint the
return stage is *inside* an open launch well. No landing strut, heat shield,
tank or support deck has to pass through the departing cabin. Flight analysis
lives in heavy_flight. These are packaging and mass estimates, not ratings.
"""

from __future__ import annotations

import itertools
import math
from dataclasses import replace
from functools import cache

import numpy as np

from . import solids as S
from .parts import MATERIALS, Part

GROUPS = [
    ("cr-cabin", "Crew · pressure cabin & transfer"),
    ("cr-people", "Crew · restraints & 16 occupants"),
    ("cr-life", "Crew · lockers & life support"),
    ("cr-return", "Crew · return stage"),
    ("cr-base", "Crew · landing base"),
    ("cr-lift", "Crew · medical lift"),
    ("cr-entry", "Crew · entry decelerator"),
]

# Display colours separate structural joints, hot surfaces, mechanisms and supplies.
# Where a part is an equipment envelope its allowance overrides the bulk density.
MATERIALS.update(
    {
        "cr-alloy": (2700.0, "#bfc9cd", "Assumed aluminium alloy"),
        "cr-core": (160.0, "#d3d9d5", "Assumed honeycomb assembly bulk density"),
        "cr-carbon": (1560.0, "#3d4853", "Assumed composite"),
        "cr-blanket": (42.0, "#dbaf69", "Assumed insulation blanket"),
        "cr-panel": (170.0, "#e7e6db", "Assumed insulated sandwich facing"),
        "cr-metal": (4400.0, "#667781", "Assumed titanium alloy"),
        "cr-liner": (350.0, "#282e38", "Assumed insulating liner"),
        "cr-ch4": (422.0, "#e3ae58", "Assumed liquid methane density"),
        "cr-o2": (1141.0, "#73bbcf", "Assumed liquid oxygen density"),
        "cr-amber": (1100.0, "#f79944", "Assumed polymer trim"),
        "cr-green": (1280.0, "#008780", "Assumed moulded trim"),
        "cr-screen": (1480.0, "#66e9ee", "Assumed luminous panel"),
        "cr-glass": (1940.0, "#344764", "Visor coating and optics, mass budgeted"),
        "cr-suit": (0.0, "#f2f0de", "Suited crew mass allowance"),
        "cr-seat": (0.0, "#43586c", "Seat assembly allowance"),
        "cr-tps": (0.0, "#58443e", "Flexible ablative laminate allowance, unqualified"),
    }
)


FIG = {}


def _fig(key, value, unit, why):
    FIG["cr-" + key] = {"value": value, "unit": unit, "tag": "assumed", "source": why}
    return value


PEOPLE = _fig("return seats", 16, "people", "One return flight with two pilots")
SUITED = _fig(
    "suited occupant", 130.0, "kg", "85 kg occupant plus worn 45 kg pressure suit"
)
FILL_UP = _fig("ascent load", 44000.0, "kg", "Carried on descent, no depot credit")
FILL_DOWN = _fig("landing load", 34000.0, "kg", "Landing stage only")
OF = _fig("mixture", 3.6, "kg/kg", "LOX per kg methane, both stages")
ULLAGE = _fig("tank margin", 0.05, "m³/m³", "Excess volume over liquid load")
ENTRY_D = _fig(
    "entry shield", 25.0, "m", "Deployed projected diameter, inflation unverified"
)
ENTRY_KG = (
    _fig("entry system", 12.0, "kg/m²", "Projected area including centre")
    * math.pi
    * (ENTRY_D / 2) ** 2
    + 250
)
HOURS = _fig(
    "free flight limit",
    8.0,
    "h",
    "One leg on batteries, open loop cooling and expendables",
)
DECK = 6.20
ROOF = DECK + 2.36
HEIGHT = ROOF + 0.55
APOTHEM = 3.24
JOINT = 5.98
PIVOT = 2.14
EXIT_Z = 1.0
RISE = 7.0
SEATS = [18 * s * i for i in range(2, 10) for s in (-1, 1)]
STAGES = {
    "ascent": {
        "count": 6,
        "radius": 1.65,
        "offset": 0.0,
        "thrust_n": 115000.0,
        "min_throttle": 0.30,
        "isp_s": 365.0,
        "gimbal_deg": 10.0,
        "propellant_kg": FILL_UP,
    },
    "descent": {
        "count": 8,
        "radius": 4.10,
        "offset": 22.5,
        "thrust_n": 255000.0,
        "min_throttle": 0.22,
        "isp_s": 355.0,
        "gimbal_deg": 10.0,
        "propellant_kg": FILL_DOWN,
    },
}


def _at(r, a, z=0.0):
    t = math.radians(a)
    return (r * math.cos(t), r * math.sin(t), z, a)


def _around(count, r, z=0.0, offset=0.0):
    return [_at(r, offset + i * 360 / count, z) for i in range(count)]


def _disc(r, z0, z1, bore=0.0, n=64):
    return S.revolve([(bore, z0), (r, z0), (r, z1), (bore, z1)], n)


def _boxes(*bounds):
    return S.merge(S.box(*b) for b in bounds)


def _copies(mesh, angles):
    return S.merge(S.place(mesh, turn_deg=a) for a in angles)


def _builder(parts, group):
    def add(key, label, material, mesh, kg=None, places=None, why="", thickness=None):
        mat = "cr-" + material
        claims = [
            (
                "One copy",
                f"{kg:g} kg",
                "assumed",
                why or "Equipment allowance incl. mounting hardware",
            )
            if kg is not None
            else (
                "Mass basis",
                f"{MATERIALS[mat][0]:g} kg/m³",
                "assumed",
                why or MATERIALS[mat][2],
            )
        ]
        parts.append(
            Part(
                "cr-" + key,
                label,
                "cr-" + group,
                mat,
                mesh,
                "assumed",
                claims,
                thickness_mm=thickness,
                places=places or [(0.0, 0.0, 0.0, 0.0)],
                mass_kg=kg,
            )
        )

    return add


def _tank_curve(r, cap, capacity):
    """Size a cylindrical midsection to the actual faceted volume of two ellipsoidal caps."""
    bottom = S.ellipse_dome(r, cap, cap, False, n=6)
    top = S.ellipse_dome(r, cap, cap, True, n=6)
    barrel = (capacity - S.volume(S.revolve(bottom + top[1:], 24))) / (math.pi * r * r)
    if barrel <= 0:
        raise ValueError("tank load too small for end domes")
    return bottom + [(x, z + barrel) for x, z in top]


def _load(curve, requested):
    """Settle liquid on the aft end. Intersect the inner profile with the free surface."""
    vs = 0.0
    for i, ((r, z), (r1, z1)) in enumerate(itertools.pairwise(curve)):

        def segment(u, radius=r, delta=r1 - r, dz=z1 - z):
            rr = radius + delta * u
            return math.pi * dz * u * (radius * radius + radius * rr + rr * rr) / 3

        if vs + segment(1.0) >= requested:
            lo, hi = 0.0, 1.0
            for _ in range(52):
                mid = (lo + hi) / 2
                if vs + segment(mid) < requested:
                    lo = mid
                else:
                    hi = mid
            end = z + (z1 - z) * hi
            return S.revolve(curve[: i + 1] + [(r + (r1 - r) * hi, end), (0, end)], 24)
        vs += segment(1.0)
    raise ValueError("crew propellant overfill")


def _tank_sets(add, up, fraction):
    data = {}
    for fuel, share in (("o2", OF / (OF + 1)), ("ch4", 1 / (OF + 1))):
        oxygen = fuel == "o2"
        if up:
            positions = _around(3, 1.91, 2.31, 0.0 if oxygen else 60.0)
            if oxygen:
                positions.append((0.0, 0.0, 2.31, 0.0))
            r, depth, wall = 0.91, 0.67, 0.002
        else:
            positions = _around(8, 4.1, 2.31, 22.5 if oxygen else 0.0)
            r, depth, wall = 0.73, 0.56, 0.0018
        per = (FILL_UP if up else FILL_DOWN) * share / len(positions)
        capacity = per / MATERIALS["cr-" + fuel][0] * (1 + ULLAGE)
        curve = _tank_curve(r, depth, capacity)
        name = ("up-" if up else "down-") + fuel
        liquid = "LOX" if oxygen else "Methane"
        tag = name + ("-reserve" if fraction < 1 else "-fill")
        add(
            name + "-tank",
            liquid + " · welded tank",
            "alloy",
            S.revolve(S.wall(curve, wall, inside=False), 24),
            places=positions,
            thickness=1000 * wall,
            why="Al alloy, 0.30 MPa operating assumption. Caps and welds unqualified.",
        )
        outside = S.wall(curve, wall, inside=False)
        skin = outside[: len(curve)]
        add(
            name + "-mli",
            liquid + " · insulation",
            "blanket",
            S.revolve(S.wall(skin, 0.021, inside=False), 24),
            places=positions,
            thickness=21.0,
        )
        sleeve = r + wall + 0.021
        add(
            name + "-socket",
            liquid + " · tank saddle",
            "carbon",
            _disc(sleeve + 0.002, -0.06, depth + 0.105, sleeve, 24),
            places=positions,
            thickness=2.0,
            why="Bonded around equator band. Local thermal bridges unverified.",
        )
        add(
            tag,
            liquid + (" · reserve" if fraction < 1.0 else " · load"),
            fuel,
            _load(curve, capacity * fraction / (1 + ULLAGE)),
            places=positions,
            why=f"{liquid} load by volume, {100 * fraction:g}% of departure fill",
        )
        data[fuel] = {
            "key": "cr-" + tag,
            "count": len(positions),
            "per_kg": per * fraction,
            "capacity_m3": capacity,
            "radius_m": r,
            "height_m": curve[-1][1],
            "curve": curve,
        }
    return data


def _propulsion(parts, up, fraction):
    stage = "ascent" if up else "descent"
    spec = STAGES[stage].copy()
    motors = _around(spec.pop("count"), spec.pop("radius"), 0.0, spec.pop("offset"))
    prefix, label = ("up-", "Ascent") if up else ("down-", "Landing")
    add = _builder(parts, "return" if up else "base")
    tanks = _tank_sets(add, up, fraction)
    # Pc 12 MPa, nominal Cf 1.75. Bell, throat and chamber are a single open-sided gas path.
    throat = math.sqrt(spec["thrust_n"] / (math.pi * 1.75 * 12e6))
    radius = 0.35 if up else 0.45
    contour = [
        (radius, EXIT_Z),
        (radius * 0.78, 1.27),
        (radius * 0.42, 1.53),
        (throat * 1.4, 1.70),
        (throat, 1.735),
        (throat, 1.76),
        (throat * 1.8, 1.84),
        (throat * 1.8, 2.00),
    ]
    add(
        prefix + "bell",
        label + " · regenerative bell and throat",
        "metal",
        S.revolve(S.wall(contour, 0.004, inside=False), 32),
        places=motors,
        thickness=4.0,
    )
    add(
        prefix + "mount",
        label + " · injector, pump & gimbal",
        "carbon",
        _disc(0.22, 2.04, PIVOT, n=24),
        145.0 if up else 275.0,
        motors,
        "Assumed per engine including TVC and valves, bell weighed separately",
    )
    add(
        prefix + "plate",
        label + " · thrust frame",
        "carbon",
        _disc(2.92 if up else 5.01, PIVOT, 2.25, 0.0 if up else 3.05),
        350.0 if up else 435.0,
        why="Sandwich thrust frame including thrust posts",
    )
    add(
        prefix + "feeds",
        label + " · distribution valves",
        "green",
        _boxes(
            (-0.18, 0.18, -0.14, 0.14, 2.25, 2.27),
            (-0.11, 0.11, -0.095, 0.095, 2.27, 2.284),
        ),
        25.0,
        motors,
        "Budget for valves and manifold in thrust frame. Plumbing schematic.",
    )
    # Stay outside the tanks at every azimuth, including the polygon correction in revolve.
    if up:
        add(
            "up-skirt",
            "Return · shear cylinder",
            "carbon",
            _disc(2.916, 2.25, JOINT, 2.913),
            thickness=3.0,
        )
        add(
            "up-tie",
            "Return · thrust cradle to deck",
            "core",
            _disc(3.30, JOINT, DECK - 0.10),
            285.0,
            why="Sandwich adapter and separation catches",
        )
        add(
            "up-straps",
            "Return · skirt hoops",
            "alloy",
            S.merge(
                _disc(2.928, z, z + 0.065, 2.916) for z in (2.27, 3.42, 4.56, 5.88)
            ),
        )
    else:
        add(
            "down-well",
            "Open launch well · blast liner",
            "liner",
            _disc(3.07, 2.25, JOINT, 3.05),
            thickness=20.0,
        )
        add(
            "down-skin",
            "Landing stage · outer barrel",
            "carbon",
            _disc(5.00, 2.25, JOINT, 4.997),
            thickness=3.0,
        )
        add(
            "down-crown",
            "Landing stage · separation ledge",
            "core",
            _disc(4.996, 5.88, JOINT, 3.07),
            385.0,
            why="Annular truss including explosive nuts",
        )
    return dict(
        **spec,
        engines=[(x, y, PIVOT) for x, y, _, _ in motors],
        exit_r=radius,
        exit_z=EXIT_Z,
        throat_r=throat,
        tanks=tanks,
        propellant_keys=[t["key"] for t in tanks.values()],
        fraction=fraction,
    )


def _faceted(a, b, z0, z1):
    """An axial plate between concentric regular 20-gons given actual apothems."""
    factor = math.sqrt(math.sin(math.pi / 10) / (math.pi / 10)) / math.cos(math.pi / 20)
    return S.place(_disc(b * factor, z0, z1, a * factor, 20), turn_deg=9.0)


def _wall_face(apothem, z0, z1, width=0.004):
    # Bevel both edges so adjacent faces meet without laps.
    mesh, f = S.box(apothem, apothem + width, -1.0, 1.0, z0, z1)
    mesh[:, 1] *= mesh[:, 0] * math.tan(math.pi / 20)
    return mesh, f


def _pressure_cabin(parts, berthed, surface, inner_open=False):
    """Three independently translating barriers. Slide the lock leaves into side pockets."""
    if surface and inner_open:
        raise ValueError("dust lock requires one closed barrier")
    add = _builder(parts, "cabin")
    add(
        "wall",
        "Return cabin · twenty pressure panels",
        "alloy",
        S.merge(
            [
                _copies(_wall_face(APOTHEM, DECK, ROOF), range(18, 360, 18)),
                _wall_face(APOTHEM, DECK + 2.10, ROOF),
            ]
        ),
        thickness=4.0,
        why="4 mm assumed, 70 kPa design differential. Local frames and flat faces unverified.",
    )
    add(
        "floor",
        "Pressure deck · attachment grid",
        "core",
        _faceted(0, 3.244, DECK - 0.10, DECK),
        420.0,
        why="Pressure liner, honeycomb and load spreaders",
    )
    add(
        "ceiling",
        "Pressure ceiling · 1.604 m throat",
        "core",
        S.merge(
            [
                _faceted(0.802, 3.244, ROOF, ROOF + 0.065),
                _faceted(0.802, 3.244, ROOF + 0.12, ROOF + 0.20),
                _faceted(3.235, 3.244, ROOF + 0.065, ROOF + 0.12),
            ]
        ),
        595.0,
        why="Two diaphragm decks about a sealed transverse door pocket",
    )
    add(
        "slide",
        "Roof hatch · 1.78 m transverse travel",
        "green",
        _disc(0.86, ROOF + 0.065, ROOF + 0.120),
        55.0,
        [(-1.78 if berthed else 0.0, 0.0, 0.0, 0.0)],
    )
    add(
        "port",
        "Return port · transfer and clamp seats",
        "alloy",
        S.revolve(
            [
                (0.80, ROOF + 0.20),
                (1.135, ROOF + 0.20),
                (1.135, ROOF + 0.225),
                (0.874, ROOF + 0.29),
                (0.874, HEIGHT - 0.085),
                (1.05, HEIGHT - 0.045),
                (1.05, HEIGHT),
                (0.80, HEIGHT),
            ],
            64,
        ),
        255.0,
        why="Flush capture ring, seals, latches, power and data couplings",
    )
    add(
        "clamps",
        "Ring latch drives · twelve stations",
        "metal",
        S.box(0.875, 0.994, -0.078, 0.078, ROOF + 0.29, HEIGHT - 0.09),
        5.5,
        _around(12, 0),
    )
    add(
        "port-band",
        "Capture target · clocking marks",
        "amber",
        S.merge(
            _disc(1.054, z, z + 0.012, 1.05) for z in (HEIGHT - 0.042, HEIGHT - 0.016)
        ),
    )
    edge = APOTHEM * math.tan(math.pi / 20)
    add(
        "lock",
        "Dust isolation · independent pressure cell",
        "core",
        _boxes(
            (0.98, 3.24, -edge, -0.50, DECK, DECK + 2.10),
            (0.98, 3.24, 0.50, edge, DECK, DECK + 2.10),
            (0.98, 3.24, -edge, edge, DECK + 2.10, DECK + 2.16),
        ),
        130.0,
        why="Twin sandwich walls and ceiling, vacuum isolation unverified",
    )
    # The leaves run on opposite sides of the pressure walls. No use of display clipping.
    for outside, opened in ((False, inner_open), (True, surface)):
        name = "outer" if outside else "inner"
        x0, x1 = (3.244, 3.29) if outside else (0.934, 0.98)
        for s in (-1, 1):
            y0, y1 = sorted((0.0, s * 0.52))
            dz = [(0.0, 0.532 * s if opened else 0.0, 0.0, 0.0)]
            leaf = name + ("-right" if s < 0 else "-left")
            add(
                leaf,
                "Dust lock · " + name + " pressure leaf",
                "green",
                S.box(x0, x1, y0, y1, DECK, DECK + 2.10),
                34.0,
                dz,
            )
            stripe = (x1, x1 + 0.006) if outside else (x0 - 0.006, x0)
            add(
                leaf + "-stripe",
                "Interlock indicator",
                "amber",
                _boxes(
                    (*stripe, y0 + 0.03, y1 - 0.03, DECK + 0.19, DECK + 0.235),
                    (*stripe, y0 + 0.03, y1 - 0.03, DECK + 1.85, DECK + 1.89),
                ),
                places=dz,
            )
            bracket = (x1, x1 + 0.023) if outside else (x0 - 0.023, x0)
            add(
                leaf + "-grip",
                "Manual release",
                "carbon",
                S.box(
                    *bracket, *sorted((s * 0.075, s * 0.115)), DECK + 0.86, DECK + 1.22
                ),
                places=dz,
            )
    # Replaceable pressure slide guides above the opening, runner and bridge sill.
    add(
        "sill",
        "Transfer threshold · 13 mm bridge joint",
        "metal",
        S.box(3.244, 3.332, -0.512, 0.512, DECK - 0.014, DECK),
        3.6,
    )
    add(
        "gate-guide",
        "Dust lock · slide guides",
        "carbon",
        _boxes(
            (3.244, 3.328, -1.115, 1.115, DECK + 2.10, DECK + 2.12),
            (0.923, 0.98, -1.115, 1.115, DECK + 2.10, DECK + 2.12),
            (3.244, 3.328, -1.115, 1.115, DECK + 2.19, DECK + 2.27),
            (0.923, 0.98, -1.115, 1.115, DECK + 2.19, DECK + 2.27),
        ),
        14.0,
    )
    add(
        "drives",
        "Dust lock · opening drives",
        "metal",
        _boxes(
            *[
                (
                    x,
                    x + 0.05,
                    s * 0.90 - 0.169,
                    s * 0.90 + 0.169,
                    DECK + 2.12,
                    DECK + 2.19,
                )
                for x in (0.93, 3.26)
                for s in (-1, 1)
            ]
        ),
        8.0,
    )
    add(
        "seal",
        "Lock · vertical running seals",
        "liner",
        _boxes(
            *[
                (x, x + 0.013, s * 0.498 - 0.002, s * 0.498 + 0.002, DECK, DECK + 2.10)
                for x in (0.98, 3.227)
                for s in (-1, 1)
            ]
        ),
        0.4,
    )
    add(
        "pedals",
        "Lock · cycle indicators",
        "screen",
        _boxes(
            *[
                (
                    x,
                    x + 0.08,
                    s * 0.497 - 0.003,
                    s * 0.497 + 0.003,
                    DECK + z,
                    DECK + z + 0.036,
                )
                for x in (1.12, 2.99)
                for s in (-1, 1)
                for z in (1.04, 1.10, 1.16)
            ]
        ),
        0.32,
    )
    add(
        "cleats",
        "Lock · recessed hold bars",
        "metal",
        _boxes(
            *[
                (
                    x,
                    x + 0.036,
                    s * 0.481 - 0.019,
                    s * 0.481 + 0.019,
                    DECK + 0.84,
                    DECK + 1.36,
                )
                for x in (1.44, 2.63)
                for s in (-1, 1)
            ]
        ),
        3.0,
    )
    add(
        "lock-drive",
        "Lock · scrubber and interlocked drive",
        "carbon",
        S.box(1.07, 3.18, -0.44, 0.44, DECK + 2.16, DECK + 2.33),
        68.0,
        why="Dust filter, gas recovery, drive. Cycle loss not qualified.",
    )
    add(
        "air-curtain",
        "Dirty side · inlet slots",
        "metal",
        S.merge(
            S.box(x, x + 0.045, -0.46, 0.46, DECK + 2.092, DECK + 2.10)
            for x in np.arange(1.10, 3.18, 0.16)
        ),
        5.0,
    )
    add(
        "lock-lights",
        "Lock and threshold task lights",
        "screen",
        _boxes(
            (3.244, 3.262, -0.42, 0.42, DECK + 2.12, DECK + 2.18),
            (0.96, 0.98, -0.43, 0.43, DECK + 2.12, DECK + 2.19),
        ),
        1.5,
    )


def _half(profile, caps=None):
    """Revolve an (r,z) section through +x and seal both cut ends at x=0.

    Unlike the main solids, use circumradius directly to keep the deployed
    envelope at its specified diameter. The west module rotates 180°.
    """
    theta = np.linspace(-math.pi / 2, math.pi / 2, 33)
    points, faces, rows = [], [], []
    for r, z in profile:
        if r == 0:
            rows.append([len(points)] * len(theta))
            points.append((0.0, 0.0, z))
        else:
            rows.append(range(len(points), len(points) + len(theta)))
            points.extend((r * math.cos(t), r * math.sin(t), z) for t in theta)
    for first, second in zip(rows, rows[1:] + rows[:1]):
        for i in range(len(theta) - 1):
            a, b, c, d = first[i], first[i + 1], second[i + 1], second[i]
            if a != b:
                faces.append((a, b, c))
            if c != d:
                faces.append((a, c, d))
    for a, b, c in caps or [(0, k, k + 1) for k in range(1, len(profile) - 1)]:
        faces.extend(
            [
                (rows[a][0], rows[b][0], rows[c][0]),
                (rows[a][-1], rows[c][-1], rows[b][-1]),
            ]
        )
    return np.asarray(points), np.asarray(faces)


def _entry(parts, deployed):
    """Stroke 2.20 m along −z, then eject paired half-shells along ±x.

    Geometric clearance only. Aeroelastic behaviour, pyrotechnic release,
    impulse, trim, fragment control and no-recontact require validation.
    """
    add = _builder(parts, "entry")

    def pair(key, label, material, mesh, kg, why):
        for side, a in (("east", 0.0), ("west", 180.0)):
            add(
                key + "-" + side,
                label + " · " + side,
                material,
                mesh,
                kg / 2,
                [(0.0, 0.0, 0.0, a)],
                why,
            )

    if not deployed:
        pair(
            "pack",
            "Entry · folded decelerator",
            "tps",
            _half([(0.0, 0.16), (2.48, 0.16), (2.48, 0.84), (0.0, 0.84)]),
            ENTRY_KG - 170.0,
            "Flexible TPS, support and toroids packed under launch well",
        )
    else:
        web = [
            (0.0, -1.74),
            (2.48, -1.74),
            (ENTRY_D / 2, 0.765),
            (ENTRY_D / 2, 0.817),
            (2.48, -1.688),
            (0.0, -1.688),
        ]
        pair(
            "web",
            "Entry · deployed hot face",
            "tps",
            _half(web, [(0, 1, 4), (0, 4, 5), (1, 2, 3), (1, 3, 4)]),
            ENTRY_KG - 2170.0,
            "12 kg/m² projected area less 2 t ring allowance, plus deployment fittings",
        )
        rings = []
        for i in range(10):
            r = 3.1 + i * 0.972
            z = -1.688 + 0.25 * (r - 2.48) + 0.48 * math.hypot(1, 0.25)
            rings.append(
                _half(
                    [
                        (r + 0.48 * math.cos(a), z + 0.48 * math.sin(a))
                        for a in np.arange(16) * math.pi / 8 - math.atan2(1, 0.25)
                    ]
                )
            )
        pair(
            "toroids",
            "Entry · ten half-rings",
            "blanket",
            S.merge(rings),
            2000.0,
            "Inflation, membranes, reinforcement and restraint allowance",
        )
        pair(
            "post",
            "Entry · telescoping support",
            "metal",
            _half([(0.76, -1.688), (0.81, -1.688), (0.81, 0.84), (0.76, 0.84)]),
            0.0,
            "Moving section already counted with the deployment system",
        )
    pair(
        "pack-seat",
        "Entry · release collar",
        "carbon",
        _half([(0.76, 0.84), (0.815, 0.84), (0.815, PIVOT), (0.76, PIVOT)]),
        170.0,
        "Part of entry allowance. Release timing and drag clearance unresolved.",
    )


def _gear(parts):
    add = _builder(parts, "base")
    legs = _around(8, 4.80)
    add(
        "pad",
        "Touchdown · crush pad",
        "carbon",
        S.revolve(
            [(0.0, 0.0), (0.42, 0.0), (0.42, 0.065), (0.24, 0.13), (0.0, 0.13)], 24
        ),
        21.0,
        legs,
    )
    add(
        "damper",
        "Landing gear · stroke cylinder",
        "metal",
        S.merge(
            [
                _disc(0.105, 0.13, 0.70, n=16),
                _disc(0.148, 0.70, 1.86, n=16),
                _disc(0.23, 1.86, PIVOT, n=16),
            ]
        ),
        47.0,
        legs,
        "Per leg including valve block and compression limiter",
    )
    add(
        "stroke",
        "Landing gear · inspection bands",
        "amber",
        S.merge([_disc(0.157, z, z + 0.055, 0.148, 16) for z in (0.71, 1.77)]),
        1.0,
        legs,
    )
    add(
        "yoke",
        "Landing gear · brace yokes",
        "metal",
        _disc(0.301, 0.87, 0.914, 0.148, 16),
        8.0,
        legs,
    )
    braces = []
    for s in (-1, 1):
        v, faces = _disc(0.048, 0.914, PIVOT, 0.043, 16)
        t = (v[:, 2] - 0.914) / (PIVOT - 0.914)
        v[:, 0] -= 0.15 + 0.63 * t
        v[:, 1] += s * (0.15 + 0.26 * t)
        braces.append((v, faces))
    add(
        "tie",
        "Landing gear · drag braces",
        "carbon",
        S.merge(braces),
        places=legs,
        thickness=5.0,
    )
    return [(x, y) for x, y, _, _ in legs]


# The suit bays are actual empty cells when all sixteen suits are worn.
LOCKER_M3 = 0.84 * 0.64 * 0.51
EQUIPMENT = (
    (
        "battery",
        "Two DC strings · 84 kWh",
        "carbon",
        4,
        135.0,
        "4 × 21 kWh packs, 156 Wh/kg assumed",
    ),
    (
        "thermal",
        "Cooling loop and 140 kg feedwater",
        "metal",
        2,
        120.0,
        "Each includes 70 kg water. Expendable sublimator, no radiator credit.",
    ),
    (
        "power",
        "Converters, bus and cold start",
        "green",
        2,
        42.0,
        "Two protected distribution channels",
    ),
    (
        "oxygen",
        "Air · oxygen, makeup gas, cabin charge",
        "screen",
        2,
        133.0,
        "24 kg oxygen, 12 kg gas makeup, 60 kg charge and 170 kg vessels, regulators and manifolds",
    ),
    (
        "scrub",
        "Replaceable carbon dioxide beds and fans",
        "liner",
        2,
        86.0,
        "Dual air trains with 12 kg CO₂ working capacity combined, filters and monitors",
    ),
    (
        "water",
        "Potable water and emergency kits",
        "green",
        2,
        78.0,
        "64 kg water, food, first aid, locator beacon and filtration",
    ),
    (
        "guidance",
        "Flight computers, wiring and cooling",
        "metal",
        2,
        86.0,
        "Separate protected flight buses and pilot camera receivers",
    ),
)


def _interior(parts):
    add = _builder(parts, "life")
    positions = [(0.0, 0.0, DECK, a) for a in SEATS]
    # Shallow utility cassettes behind the chairs, split into symmetric pairs.
    first = 0
    for name, label, material, n, kg, why in EQUIPMENT:
        add(
            name,
            label,
            material,
            S.box(2.978, 3.216, -0.43, 0.43, 0.08, 1.63),
            kg,
            positions[first : first + n],
            why,
        )
        first += n
    assert first == PEOPLE
    add(
        "rails",
        "Utility cassette mounts",
        "alloy",
        _boxes(
            (3.216, 3.24, -0.41, 0.41, 0.1, 0.136),
            (3.216, 3.24, -0.41, 0.41, 1.56, 1.596),
        ),
        places=positions,
    )
    add(
        "lockers",
        "Sixteen overhead suit lockers",
        "panel",
        _boxes(
            (2.38, 3.24, -0.34, 0.34, 1.733, 1.75),
            (2.38, 3.24, -0.34, 0.34, 2.26, 2.278),
            (2.38, 3.24, -0.34, -0.32, 1.75, 2.26),
            (2.38, 3.24, 0.32, 0.34, 1.75, 2.26),
            (3.22, 3.24, -0.32, 0.32, 1.75, 2.26),
        ),
        8.0,
        positions,
        "0.274 m³ clear per folded flight suit",
    )
    add(
        "lids",
        "Suit lockers · latch faces",
        "green",
        S.box(2.363, 2.38, -0.335, 0.335, 1.74, 2.269),
        1.8,
        positions,
    )
    add(
        "tabs",
        "Emergency pull tabs",
        "amber",
        _boxes(
            (2.333, 2.363, -0.14, 0.14, 1.79, 1.824),
            (2.352, 2.363, -0.29, -0.14, 2.172, 2.203),
        ),
        0.22,
        positions,
    )
    add(
        "aisle-light",
        "Indirect cabin lighting",
        "screen",
        S.box(2.40, 2.49, -0.30, 0.30, 1.724, 1.733),
        0.42,
        positions,
    )
    add(
        "ducts",
        "Ventilation and mist suppression",
        "metal",
        _boxes(
            (2.48, 3.09, -0.275, 0.275, 2.278, 2.35),
            (2.48, 2.56, -0.265, 0.265, 2.35, 2.36),
        ),
        5.0,
        positions,
    )
    # Emergency hygiene recess on the unseated facet between the pilots.
    add(
        "head",
        "Sealed sanitation · waste cartridge",
        "panel",
        _boxes(
            (-3.24, -3.08, -0.39, 0.39, DECK, DECK + 1.65),
            (-3.08, -2.69, -0.25, 0.25, DECK, DECK + 0.43),
        ),
        54.0,
        why="Short-duration vacuum toilet, liners and sealed waste",
    )
    add(
        "wc",
        "Sanitation · collection seat",
        "carbon",
        S.place(_disc(0.197, 0.43, 0.47, 0.134, 24), (-2.88, 0.0, DECK)),
        2.0,
    )
    add(
        "privacy",
        "Folded privacy screens",
        "green",
        _boxes(
            (-3.08, -2.49, -0.384, -0.355, DECK, DECK + 2.09),
            (-3.08, -2.49, 0.355, 0.384, DECK, DECK + 2.09),
        ),
        9.0,
    )
    edge = APOTHEM * math.tan(math.pi / 20)
    add(
        "aid",
        "Lock tools and first aid",
        "panel",
        _boxes(
            (2.16, 2.68, edge, 0.74, DECK + 0.34, DECK + 1.39),
            (2.16, 2.68, -0.74, -edge, DECK + 0.34, DECK + 1.39),
        ),
        39.0,
    )
    add(
        "mark",
        "Emergency locker crosses",
        "green",
        S.merge(
            _boxes(
                (
                    2.314,
                    2.526,
                    s * 0.744 - 0.004,
                    s * 0.744 + 0.004,
                    DECK + 0.9,
                    DECK + 0.97,
                ),
                (
                    2.385,
                    2.455,
                    s * 0.744 - 0.004,
                    s * 0.744 + 0.004,
                    DECK + 0.829,
                    DECK + 0.9,
                ),
                (
                    2.385,
                    2.455,
                    s * 0.744 - 0.004,
                    s * 0.744 + 0.004,
                    DECK + 0.97,
                    DECK + 1.041,
                ),
            )
            for s in (-1, 1)
        ),
        0.04,
    )
    return positions


LIFT_LIMIT = _fig(
    "medical lift", 350.0, "kg", "Payload excluding carriage and 27 kg empty litter"
)
STOW_X = 3.35
TRAVEL = 2.02
PAD_Z = 0.08


def _lift(parts, extension, drop, inside=False):
    """Extend above the fixed bridge first. Only then lower on four synchronized lines."""
    if not 0 <= extension <= 1 or not 0 <= drop <= DECK or drop and extension != 1:
        raise ValueError("extend medical carriage before lowering")
    add = _builder(parts, "lift")
    travel = TRAVEL * extension
    deck_x = STOW_X + travel
    top = DECK + PAD_Z - drop
    poses = [(deck_x, 0.0, top, 0.0)]
    add(
        "bridge",
        "Cleanable transfer bridge",
        "core",
        S.box(3.345, 5.335, -0.595, 0.595, 6.06, DECK),
        47.0,
    )
    add(
        "bridge-curbs",
        "Tracked litter · bridge curbs",
        "amber",
        _boxes(
            *[
                (3.355, 5.326, s * 0.611 - 0.016, s * 0.611 + 0.016, 6.17, 6.23)
                for s in (-1, 1)
            ]
        ),
        2.1,
    )
    add(
        "roots",
        "Lift · deck foundations",
        "carbon",
        _boxes(
            (3.405, 3.59, -0.90, 0.90, JOINT, 6.06),
            (4.77, 4.97, -0.90, 0.90, JOINT, 6.06),
        ),
        52.0,
    )
    add(
        "posts",
        "Lift · two rigid portals",
        "metal",
        _boxes(
            *[
                (x, x + 0.12, s * 0.83 - 0.057, s * 0.83 + 0.057, 6.091, 8.519)
                for s in (-1, 1)
                for x in (3.42, 4.81)
            ]
        ),
        93.0,
    )
    for name, y, shift, material, mass in (
        ("rail", 0.83, 0.0, "carbon", 58.0),
        ("slideway", 0.74, 0.5, "metal", 44.0),
        ("trolley", 0.65, 1.0, "green", 38.0),
    ):
        add(
            name,
            "Lift · telescoping " + name,
            material,
            _boxes(
                *[
                    (3.37, 5.30, s * y - 0.045, s * y + 0.045, 8.55, 8.71)
                    for s in (-1, 1)
                ]
            ),
            mass,
            [(shift * travel, 0.0, 0.0, 0.0)],
        )
    anchors = [(x, s * 0.55) for s in (-1, 1) for x in (0.13, 1.91)]
    add(
        "winch",
        "Lift · synchronized winches",
        "carbon",
        _boxes(
            *[
                (x - 0.073, x + 0.073, y - 0.138, y + 0.138, 8.40, 8.55)
                for x, y in anchors
            ]
        ),
        55.0,
        [(deck_x, 0.0, 0.0, 0.0)],
        "Four independent 1.5 kN holding brakes, including spooled lines",
    )
    add(
        "brakes",
        "Lift · brake inspection caps",
        "metal",
        S.merge(
            S.tube(
                (x, y + math.copysign(0.138, y), 8.47),
                (x, y + math.copysign(0.165, y), 8.47),
                0.057,
                None,
                16,
            )
            for x, y in anchors
        ),
        3.0,
        [(deck_x, 0.0, 0.0, 0.0)],
    )
    add(
        "targets",
        "Lift · cable witness marks",
        "amber",
        S.merge(
            S.tube(
                (x, y + math.copysign(0.165, y), 8.47),
                (x, y + math.copysign(0.167, y), 8.47),
                0.031,
                None,
                16,
            )
            for x, y in anchors
        ),
        0.09,
        [(deck_x, 0.0, 0.0, 0.0)],
    )
    add(
        "portal-flanges",
        "Lift · portal clamps",
        "carbon",
        _boxes(
            *[
                (x - 0.01, x + 0.13, s * 0.83 - 0.071, s * 0.83 + 0.071, z, z + 0.031)
                for x in (3.42, 4.81)
                for s in (-1, 1)
                for z in (6.06, 8.519)
            ]
        ),
        8.0,
    )
    add(
        "lines",
        "Lift · payout",
        "metal",
        S.merge(S.tube((x, y, top), (x, y, 8.40), 0.008, None, 8) for x, y in anchors),
        0.0,
        [(deck_x, 0.0, 0.0, 0.0)],
        "Line mass included with the winches",
    )
    add(
        "lift-deck",
        "Lift · 350 kg platform",
        "carbon",
        S.box(0.0, 2.04, -0.595, 0.595, -PAD_Z, 0.0),
        54.0,
        poses,
    )
    add(
        "platform-cleats",
        "Lift · guide shoes",
        "metal",
        _boxes(
            *[
                (x - 0.04, x + 0.04, s * 0.57 - 0.025, s * 0.57 + 0.025, 0.0, 0.05)
                for x in (0.73, 1.28)
                for s in (-1, 1)
            ]
        ),
        1.8,
        poses,
    )
    add(
        "handrails",
        "Lift · guard rails",
        "amber",
        S.merge(
            [
                _boxes(
                    *[
                        (x, x + 0.042, y - 0.021, y + 0.021, 0.0, 0.96)
                        for x in (0.22, 1.78)
                        for y in (-0.51, 0.51)
                    ]
                ),
                _boxes(
                    *[
                        (0.03, 2.01, y - 0.021, y + 0.021, 0.96, 1.002)
                        for y in (-0.51, 0.51)
                    ]
                ),
            ]
        ),
        9.0,
        poses,
    )
    add(
        "bridge-lights",
        "Amber threshold lamps",
        "amber",
        _boxes(
            *[
                (x, x + 0.12, y - 0.014, y + 0.014, 6.09, 6.16)
                for y in (-0.609, 0.609)
                for x in (3.41, 4.74, 5.05)
            ]
        ),
        0.5,
    )
    # Remote guided litter, a suited attendant follows on a separate lift cycle.
    if inside:
        if extension != 1 or top != DECK:
            raise ValueError("transfer litter only at the cabin sill")
        poses = [(1.075, 0.0, DECK, 0.0)]
    add(
        "litter",
        "Reversible medical litter",
        "panel",
        _boxes(
            (0.02, 2.02, -0.36, 0.36, 0.22, 0.28),
            (0.03, 2.01, -0.34, 0.34, 0.28, 0.365),
            (0.04, 0.35, -0.294, 0.294, 0.365, 0.443),
        ),
        17.0,
        poses,
    )
    add(
        "undercarriage",
        "Litter skids and handles",
        "metal",
        _boxes(
            *[(0.10, 1.94, y - 0.021, y + 0.021, 0.0, 0.22) for y in (-0.28, 0.28)],
            *[(0.02, 2.02, y - 0.019, y + 0.019, 0.224, 0.27) for y in (-0.379, 0.379)],
        ),
        8.0,
        poses,
        "Powered skid transfer across sill. Medical loading assisted from ground.",
    )
    add(
        "retention",
        "Litter restraints",
        "green",
        _boxes(
            *[(x, x + 0.08, -0.335, 0.335, 0.365, 0.377) for x in (0.51, 1.11, 1.74)]
        ),
        2.0,
        poses,
    )
    return {
        "x_m": deck_x,
        "z_m": top,
        "stroke_m": DECK,
        "capacity_kg": LIFT_LIMIT,
        "clear_m": 0.978,
        "rating_n": 1500.0,
        "bed_kg": 27.0,
        "moving_kg": 91.8,
    }


def _volume(parts):
    """Cubic metres below the pressure ceiling, excluding dirty side and occupied equipment.

    Charge rectangular dead space behind the chairs using the cassette solids.
    Report free volume with all 16 suited people seated. No volume above roof,
    inside the tanks, or in the lift is counted as habitable.
    """
    gross = 20 * APOTHEM**2 * math.tan(math.pi / 20) * (ROOF - DECK)
    # Dirty cell, wall thicknesses, drive, pocket and unoccupied overhead gap.
    dead = (APOTHEM - 0.934) * 2 * APOTHEM * math.tan(math.pi / 20) * (ROOF - DECK)
    contents = (
        sum(
            S.volume(p.mesh) * len(p.places)
            for p in parts
            if p.group in ("cr-life", "cr-people")
        )
        + PEOPLE * LOCKER_M3
    )
    return {
        "gross_m3": gross,
        "dust_exclusion_m3": dead,
        "contents_m3": contents,
        "net_m3": gross - dead - contents,
    }


def endurance():
    """Open-loop per-leg consumables. No unattended surface endurance credit."""
    # Assumed independent margins. No duty cycle credit for cold starts or failed strings.
    return {
        "battery_h": 84 * 0.8 / 6.5,
        "oxygen_h": 24 / (PEOPLE * 0.05),
        "water_h": 64 / (PEOPLE * 0.25),
        "carbon_dioxide_h": 12 / (PEOPLE * 0.063),
        "cooling_h": 140 * 2e6 / (8400 * 3600),
        "makeup_kg": PEOPLE * 2 * 2.26 * 2.10 * 0.83 * (1 - 0.95),
        "rated_h": HOURS,
    }


def _stage_meta(stage, parts):
    stage["keys"] = [p.key for p in parts]
    stage["mass_kg"] = sum(p.total_kg for p in parts)
    stage["dry_kg"] = sum(
        p.total_kg
        for p in parts
        if p.key not in stage["propellant_keys"] and not p.key.startswith("cr-person-")
    )
    return stage


@cache
def build(phase="docked"):
    """Assemble in surface coordinates. The carrier performs its own mating transform."""
    from . import heavy_airframe, heavy_cabin

    if phase not in (
        "docked",
        "entry",
        "landed",
        "unloading",
        "unloaded",
        "ascent",
        "redocked",
        "transfer",
    ):
        raise ValueError(f"unknown crew phase {phase!r}")
    berthed = phase in ("docked", "redocked")
    surface = phase in ("landed", "unloading", "unloaded")
    up, base, entry = [], [], []
    ascent = _propulsion(up, True, 0.015 if phase == "redocked" else 1.0)
    _pressure_cabin(up, berthed, surface, phase == "transfer")
    positions = _interior(up)
    heavy_cabin.furnish(_builder(up, "people"), positions)
    heavy_airframe.detail(_builder(up, "return"), base=False)
    if phase == "ascent":
        up = [
            replace(p, places=[(x, y, z + RISE, a) for x, y, z, a in p.places])
            for p in up
        ]
    _stage_meta(ascent, up)
    descent, lift, feet = None, None, []
    if phase != "redocked":
        has_shield = phase in ("docked", "entry")
        descent = _propulsion(base, False, 1.0 if has_shield else 0.08)
        feet = _gear(base)
        heavy_airframe.detail(_builder(base, "base"), base=True)
        lift = _lift(
            base,
            float(surface or phase == "transfer"),
            DECK
            if phase == "unloaded"
            else PAD_Z
            if surface or phase == "transfer"
            else 0.0,
            inside=phase == "transfer",
        )
        _stage_meta(descent, base)
        if has_shield:
            _entry(entry, phase == "entry")
    parts = up + base + entry
    stages = [s for s in (ascent, descent) if s]
    payload = sum(p.total_kg for p in up if p.key.startswith("cr-person-"))
    propellant = sum(s["propellant_kg"] * s["fraction"] for s in stages)
    mass = sum(p.total_kg for p in parts)
    return parts, {
        "height": HEIGHT,
        "seats": PEOPLE,
        "deck": DECK,
        "ascent": ascent,
        "descent": descent,
        "feet": feet,
        "entry_diameter_m": ENTRY_D,
        "entry_keys": [p.key for p in entry],
        "entry_kg": sum(p.total_kg for p in entry),
        "lift": lift,
        "medical_kg": LIFT_LIMIT,
        "cabin": _volume(up),
        "endurance": endurance(),
        "suit_lockers": len(positions),
        "hours": HOURS,
        "payload_kg": payload,
        "propellant_kg": propellant,
        "dry_kg": mass - propellant - payload,
        "mass_kg": mass,
    }


def views():
    """Presets remain in vehicle coordinates. Heavy translates the whole camera for site scenes."""
    cabin = build("landed")[1]["cabin"]
    landed = ["deployed", "unloading", "unloaded", "transfer"]

    def view(key, label, scenes, eye, target, note, labels, cut=None, up=(0, 0, 1)):
        return {
            "key": "cr-" + key,
            "label": label,
            "missions": scenes,
            "eye": eye,
            "target": target,
            "note": note,
            "cut": cut,
            "up": up,
            "labels": [{"at": p, "text": t, "side": s} for p, t, s in labels],
        }

    def pilot(x, y, z):
        a = math.radians(SEATS[-1])
        return (
            x * math.cos(a) - y * math.sin(a),
            x * math.sin(a) + y * math.cos(a),
            z + DECK,
        )

    return [
        view(
            "entry",
            "Inflated shield",
            ["entry"],
            (22.0, -22.0, 19.0),
            (0.0, 0.0, 1.55),
            f"{ENTRY_D:g} m deployable shield. Two halves must drop 2.20 m and peel 6 m apart per side. "
            "Deployment, heating, release impulse and freedom from recontact remain unproven.",
            [
                ((3.0, -2.0, 7.7), "Return cabin", "right"),
                ((-4.0, -7.0, 0.55), "Paired pressure rings", "left"),
                ((9.0, -7.0, 0.55), "Split heat shield", "right"),
            ],
        ),
        view(
            "aisle",
            "Cabin aisle",
            landed,
            (0.12, -1.60, 7.48),
            (-0.39, 2.26, 7.25),
            f"{PEOPLE} suited stations around the aisle. Each has a {LOCKER_M3 * 1000:.0f} L suit locker. "
            f"{HOURS:g} h independent operation per leg. Recharge, replenish and verify the return load on Mars.",
            [
                ((-0.74, 2.25, 8.12), "Suit locker", "left"),
                ((0.72, 2.23, 6.85), "Four-point restraint", "right"),
            ],
        ),
        view(
            "seats",
            "Cabin plan",
            landed,
            (-0.25, -0.22, 18.77),
            (0.48, 0.0, 7.16),
            f"Two pilots on the left, 14 passengers. {cabin['net_m3']:.1f} m³ estimated free of "
            f"{cabin['gross_m3']:.1f} m³ gross, excluding the dust lock, equipment, lockers and seated crew.",
            [
                ((-1.83, -0.59, 7.39), "Pilot displays", "left"),
                ((2.7, 0.51, 7.05), "Dust lock", "right"),
                ((-0.04, 3.13, 7.45), "Utility cassettes", "right"),
            ],
            ("across", DECK + 1.69),
            (0, 1, 0),
        ),
        view(
            "pilot",
            "Pilot station",
            landed,
            pilot(2.534, -0.253, 1.40),
            pilot(1.928, 0.0, 1.19),
            "Both pilots have independent displays. Indications are illustrative. "
            "The consoles telescope below the knee and fold toward the aisle before exit.",
            [
                (pilot(1.928, -0.14, 1.20), "Flight display", "left"),
                (pilot(1.938, 0.224, 1.082), "Glove controls", "right"),
            ],
        ),
        view(
            "stage",
            "Crew stages",
            landed,
            (-15.6, -3.0, 6.66),
            (0.0, 0.0, 4.50),
            f"{FILL_UP / 1000:g} t of LOX and methane in the seven inner tanks. The outer 16 tanks serve "
            "the expendable base only. The cut shows the descent reserve after touchdown.",
            [
                ((0.05, -2.92, 4.08), "Return skirt", "right"),
                ((0.04, 4.08, 3.28), "Landing tanks", "left"),
                ((1.65, 0.0, 1.36), "Ascent nozzle", "right"),
            ],
            ("lengthwise", 0.0),
        ),
        view(
            "exit",
            "Surface exit",
            ["deployed", "unloading"],
            (11.36, -3.24, 8.55),
            (5.12, 0.0, 7.13),
            f"Outer doors open after isolation and pump-down. The {LIFT_LIMIT:g} kg hoist carries a "
            "two-metre litter. The inner pressure barrier stays closed during outdoor access.",
            [
                ((3.29, -0.84, 7.54), "Pressure leaves", "left"),
                ((6.44, 0.0, 6.56), "Medical litter", "right"),
                ((7.28, -0.55, 8.45), "Four winches", "right"),
            ],
        ),
        view(
            "ground",
            "Medical lift",
            ["unloaded"],
            (14.9, -10.5, 8.67),
            (2.25, 0.0, 4.62),
            "The platform reaches the ground with an 80 mm loading lip. Attendants load from grade "
            "and ride separately. Level footing, synchronized payout and powered recovery need validation.",
            [
                ((6.39, 0.0, 0.42), "Litter at grade", "right"),
                ((3.50, -0.54, 6.12), "6.20 m above grade", "left"),
            ],
        ),
        view(
            "transfer",
            "Dust lock",
            ["transfer"],
            (-1.93, 0.085, 7.52),
            (2.09, 0.0, 7.015),
            "The empty litter fits between closed barriers. After cleaning and repressurization the inner "
            "leaves open. At orbit the litter pivots upright through the roof. Dust isolation is unverified.",
            [
                ((1.01, 0.77, 7.37), "Inner leaf", "left"),
                ((2.02, 0.32, 6.56), "2 m stretcher", "right"),
                ((3.24, -0.29, 7.25), "Sealed outer door", "right"),
            ],
        ),
        view(
            "ascent",
            "Base separation",
            ["ascent"],
            (22.0, -20.0, 13.9),
            (0.0, 0.0, 7.98),
            f"The loaded return stage is shown {RISE:g} m above the launch joint. Exhaust reaches the "
            "expendable liner during departure. Plume heating and ejecta are unqualified. A second landing needs a new base.",
            [
                ((2.0, -2.0, RISE + 7.7), "All 16 seats", "right"),
                ((0.83, -1.43, RISE + 1.34), "Return engines", "left"),
                ((3.0, -2.6, 5.96), "Expendable base", "right"),
            ],
        ),
    ]
