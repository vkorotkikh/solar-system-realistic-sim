"""Five-tonne autonomous utility rover, x forward, Mars surface z=0, SI.

All masses are *allocations* to assemblies, including their hidden hardware.
Mesh centres of volume locate each allocation. The rear bed is empty at
delivery. Mobility is quasi-static, with rigid tyres on a prepared surface.
No payload, traction, steering torque or terrain qualification is implied.
"""

from __future__ import annotations

from functools import lru_cache
from math import atan2, cos, degrees, hypot, pi, radians, sin, tan

import numpy as np

from . import solids as S
from .parts import MATERIALS, Part

PREFIX = "fr-rover-"
MASS_KG = 5000
AXLE, TRACK, RADIUS = 1.41, 1.69, 0.36
SIDES = (-1, 1)
STATIONS = (-AXLE, 0.0, AXLE)
PIN, LOCK = 0.54, 24.0  # transverse kingpin station, maximum inside lock [deg]
STROKE = 0.09  # downward travel from nominal [m]
FACES = 32

# Keep bulk material entries distinct from the individual mass budgets.
for _mat, _rho, _colour, _what in (
    ("tire", 6400, "#444751", "spring metal mesh"),
    ("alloy", 2700, "#beccd2", "aluminium"),
    ("steel", 7800, "#677989", "steel"),
    ("carbon", 1550, "#2d3845", "composite"),
    ("panel", 180, "#eeeade", "insulated facing"),
    ("teal", 2700, "#167779", "painted aluminium"),
    ("amber", 2700, "#f79338", "painted aluminium"),
    ("foil", 50, "#c59452", "metallic blanket"),
    ("glass", 2200, "#1a3553", "coated optics"),
    ("lamp", 1300, "#b8fbff", "lamp diffuser"),
):
    MATERIALS[PREFIX + _mat] = (
        _rho,
        _colour,
        "Assumed " + _what + ". Assembly mass by allocation.",
    )


def _round(profile, n=FACES):
    """An exact circumradius at each profile station, including the contact patches."""
    a = 2 * pi / n
    k = (sin(a) / a) ** 0.5
    return S.revolve([(r * k, z) for r, z in profile], n)


def _disk(r, lo, hi, bore=0.0, n=16):
    return _round([(bore, lo), (r, lo), (r, hi), (bore, hi)], n)


def _plate(x0, x1, y0, y1, z0, z1, c=0.02):
    """Extrude a rectangular plate with clipped corners."""
    v, f = _disk(1.0, z0, z1, n=8)
    v[[0, -1], :2] = ((x0 + x1) / 2, (y0 + y1) / 2)
    v[1:9, :2] = v[9:17, :2] = [
        (x1, y0 + c),
        (x1, y1 - c),
        (x1 - c, y1),
        (x0 + c, y1),
        (x0, y1 - c),
        (x0, y0 + c),
        (x0 + c, y0),
        (x1 - c, y0),
    ]
    return v, f


def _side(x, y, z, width, height, depth, c=0.02):
    return S.place(
        _plate(-width / 2, width / 2, -height / 2, height / 2, 0, depth, c),
        (x, y, z),
        (0, np.sign(y), 0),
    )


def _face(x, y, z, width, height, depth, c=0.02):
    return S.place(
        _plate(-height / 2, height / 2, -width / 2, width / 2, 0, depth, c),
        (x, y, z),
        (np.sign(x), 0, 0),
    )


def _wheel(add):
    # Axial dimension in this subassembly is distance outward from the centreline.
    # Use the same facets on pressing, bead and spoke feet for genuine contact.
    def six(mesh):
        return S.merge(
            S.place(mesh, (x, 0, RADIUS), (0, s, 0)) for x in STATIONS for s in SIDES
        )

    def repeat(mesh, count):
        return S.merge(S.place(mesh, turn_deg=i * 360 / count) for i in range(count))

    step = 2 * pi / FACES
    tire = _round(
        [
            (0.236, 0.721),
            (0.299, 0.703),
            (0.317, 0.711),
            (0.344, 0.741),
            (0.344, 0.949),
            (0.317, 0.979),
            (0.299, 0.987),
            (0.236, 0.969),
        ]
    )

    # Each chevron has a flat pad and two swept bars on *one* tyre facet.
    # Inner vertices lie on its chord, outer vertices on the rolling circle.
    def bar(lo, hi, start, end):
        v, f = S.box(0, 1, 0, 0.32, lo, hi)
        t = v[:, 1] + np.where(v[:, 2] == lo, start, end)
        a = step * t
        outer = RADIUS * np.column_stack([np.cos(a), np.sin(a)])
        inner = 0.344 * np.column_stack([1 + t * (cos(step) - 1), t * sin(step)])
        v[:, :2] = np.where(v[:, 0:1] > 0, outer, inner)
        return v, f

    tread = repeat(
        S.merge(
            [
                bar(0.743, 0.826, 0.61, 0),
                bar(0.826, 0.864, 0, 0),
                bar(0.864, 0.947, 0, 0.61),
            ]
        ),
        FACES,
    )
    add(
        "tire",
        "Spring mesh tyres and V grousers",
        "tire",
        six(S.merge([tire, tread])),
        240,
        "Six 40 kg compliant wheels, 720 mm rolling diameter. No soil model.",
    )

    # Open spokes use box coordinates mapped to radius, angle and axis.
    v, f = S.box(0.136, 0.202, 0, step, 0.841, 0.921)
    v[:, :2] = v[:, 0:1] * np.column_stack([np.cos(v[:, 1]), np.sin(v[:, 1])])
    rim = _round([(0.202, 0.721), (0.236, 0.721), (0.236, 0.969), (0.202, 0.969)])
    add("rim", "Forged open rims", "alloy", six(S.merge([rim, repeat((v, f), 8)])), 150)
    add(
        "beads",
        "Removable bead retainers",
        "amber",
        six(_disk(0.236, 0.969, 0.978, 0.219, FACES)),
        6,
    )

    motor = _round(
        [
            (0, 0.615),
            (0.071, 0.615),
            (0.071, 0.68),
            (0.113, 0.68),
            (0.136, 0.714),
            (0.136, 0.935),
            (0.125, 0.946),
            (0.092, 0.946),
            (0.092, 0.960),
            (0, 0.960),
        ]
    )
    add(
        "motors",
        "Six geared hub motors and brakes",
        "steel",
        six(motor),
        480,
        "80 kg per complete electric drive. Brake hold and stall loads unverified.",
    )
    bolts = [(0.109 * cos(a), 0.109 * sin(a)) for a in np.arange(8) * pi / 4]
    add(
        "caps",
        "Bolted planetary covers",
        "panel",
        six(
            S.merge(
                [
                    S.hex_prisms(bolts, 0.019, 0.946, 0.963),
                    _disk(0.085, 0.96, 0.978, 0.054),
                ]
            )
        ),
        12,
    )
    add(
        "key",
        "Recessed wheel release sockets",
        "carbon",
        six(_disk(0.053, 0.96, 0.980, 0.032, 6)),
        3,
    )


def _suspension(add):
    def six(mesh):
        return S.merge(
            S.place(mesh, (x, s * PIN, 0), turn_deg=180 if s < 0 else 0)
            for x in STATIONS
            for s in SIDES
        )

    # The knuckle rotates at the bottom bearing. The rods above it only slide.
    knuckle = S.merge(
        [_plate(-0.085, 0.085, -0.075, 0.075, 0.27, 0.45), _disk(0.071, 0.45, 0.485)]
    )
    add(
        "steer",
        "Independent wheel carriers and steering",
        "carbon",
        six(knuckle),
        210,
        "Four corner actuators, centre pair held straight. Steering inhibited on lift.",
    )
    # The first 90 mm of enclosed rod is available to extend at the platform toe.
    add(
        "rods",
        "Six active suspension rods",
        "alloy",
        six(_disk(0.033, 0.485, 0.78)),
        42,
    )
    barrel = _round(
        [
            (0.033, 0.625),
            (0.064, 0.625),
            (0.064, 0.655),
            (0.078, 0.67),
            (0.078, 0.81),
            (0, 0.81),
            (0, 0.78),
            (0.033, 0.78),
        ],
        16,
    )
    add(
        "jacks",
        "Suspension barrels with captive slides",
        "teal",
        six(barrel),
        120,
        f"{STROKE * 1000:.0f} mm extension from level. Force and control system unqualified.",
    )


def _body(add):
    rails = [
        S.box(-1.61, 1.61, y - 0.035, y + 0.035, 0.315, 0.81) for y in (-0.38, 0.38)
    ]
    tray = _plate(-1.58, 1.58, -0.345, 0.345, 0.285, 0.31)
    deck = _plate(-1.66, 1.66, -0.625, 0.625, 0.81, 0.86, 0.074)
    add(
        "frame",
        "Longerons, undertray and cross deck",
        "steel",
        S.merge([*rails, tray, deck]),
        460,
    )
    add(
        "cells",
        "Six low-mounted traction battery modules",
        "carbon",
        S.merge(
            _plate(x - 0.251, x + 0.251, -0.345, 0.345, 0.31, 0.81)
            for x in np.arange(-2.5, 3, 1) * 0.519
        ),
        1680,
        "Six 280 kg packs including heaters, contactors and cases. External recharge required.",
    )
    add(
        "bus",
        "Drive converters, avionics and coolant plant",
        "carbon",
        S.box(-1.66, 1.66, -0.56, 0.56, 0.86, 1.23),
        520,
    )
    # Structural seams terminate at the interface ring beneath the open rear bed.
    intervals = [(-1.64, -0.52), (-0.51, 0.25), (0.26, 0.96), (0.97, 1.64)]
    skin = [
        _side((a + b) / 2, s * 0.56, 1.07, b - a, 0.31, 0.030)
        for a, b in intervals
        for s in SIDES
    ]
    skin += [_face(s * 1.66, 0, 1.07, 1.08, 0.31, 0.07, 0.057) for s in SIDES]
    add("fairing", "Removable ceramic service panels", "panel", S.merge(skin), 100)
    bumper = [_face(s * 1.61, 0, 0.704, 0.986, 0.185, 0.12, 0.044) for s in SIDES]
    bumper += [S.place(_disk(0.017, 0.674, 0.746), (s * 1.818, 0, 0)) for s in SIDES]
    add(
        "bumper", "End impact beams and vertical tow pins", "steel", S.merge(bumper), 90
    )
    clevis = [
        _face(s * 1.73, 0, z, 0.154, 0.028, 0.121, 0.006)
        for s in SIDES
        for z in (0.660, 0.760)
    ]
    clevis += [
        _side(x, s * 0.590, z, 0.053, 0.016, 0.011, 0.004)
        for x in (-1.54, -0.56, -0.43, 0.18, 0.32, 0.90, 1.05, 1.56)
        for s in SIDES
        for z in (0.952, 1.185)
    ]
    add("lugs", "Tow clevises and panel fasteners", "amber", S.merge(clevis), 14)

    stripe = [_side(0, s * 0.56, 0.885, 3.28, 0.05, 0.043, 0.01) for s in SIDES]
    stripe += [_face(s * 1.66, 0, 0.885, 1.08, 0.05, 0.051, 0.01) for s in SIDES]
    stripe += [
        _face(s * 1.73, y, 1.06, 0.187, 0.164, 0.025)
        for s in SIDES
        for y in (-0.391, 0.391)
    ]
    add("trim", "Sealed lamp housings and dust rails", "teal", S.merge(stripe), 43)
    add(
        "lights",
        "Twin sealed driving and work lights",
        "lamp",
        S.merge(
            _face(s * 1.755, y, z, 0.146, 0.035, 0.007, 0.009)
            for s in SIDES
            for y in (-0.391, 0.391)
            for z in (1.028, 1.092)
        ),
        2,
    )

    # Recessed service interfaces, separate from the thermal louvers.
    rings, pins = [], []
    for s in SIDES:
        for x in (-0.303, -0.089, 0.095):
            mount = (x, s * 0.59, 1.07)
            rings.append(S.place(_disk(0.070, 0, 0.040, 0.054), mount, (0, s, 0)))
            pins.append(S.place(_disk(0.039, 0, 0.026, n=8), mount, (0, s, 0)))
    add("ports", "Charge, coolant and data sockets", "steel", S.merge(rings), 9)
    add("plugs", "Capped recessed connectors", "teal", S.merge(pins), 3)
    fins = [_side(0.607, s * 0.59, 1.07, 0.472, 0.24, 0.012) for s in SIDES]
    fins += [_side(0.705, s * 0.415, 0.54, 0.554, 0.341, 0.072, 0.044) for s in SIDES]
    fins += [
        _side(0.607, s * 0.602, z, 0.436, 0.011, 0.023, 0.002)
        for s in SIDES
        for z in np.linspace(0.978, 1.163, 7)
    ]
    add(
        "radiator",
        "Thermal louvers and liquid cold plates",
        "steel",
        S.merge(fins),
        140,
        "Includes cold loop hardware. No thermal rejection credited.",
    )


def _services(add):
    # Side cassettes are attached to the longerons between suspension posts.
    # Keep the coolant and hydraulic lines inboard of the steering sweep.
    valves = [_side(-0.705, s * 0.415, 0.54, 0.554, 0.341, 0.072, 0.044) for s in SIDES]
    straps, foil, guards = [], [], []
    for s in SIDES:
        foil.append(_side(-0.705, s * 0.487, 0.54, 0.526, 0.302, 0.009, 0.035))
        straps += [
            _side(x, s * 0.496, 0.54, 0.041, 0.302, 0.011, 0.008)
            for x in (-0.89, -0.705, -0.52)
        ]
        guards += [_side(0.705, s * 0.487, 0.54, 0.49, 0.265, 0.008, 0.033)]
        straps += [
            _side(0.705, s * 0.495, z, 0.435, 0.013, 0.014, 0.004)
            for z in np.linspace(0.432, 0.648, 8)
        ]
        # The lower run passes the rotating knuckle at axle height.
        for z, y, r in ((0.343, 0.426, 0.008), (0.742, 0.440, 0.014)):
            straps.append(S.place(_disk(r, -1.53, 1.53, n=8), (0, s * y, z), (1, 0, 0)))
            for x in (-1.53, -0.705, 0.705, 1.53):
                guards.append(
                    _side(x, s * 0.415, z, 0.051, 0.046, y - r - 0.415, 0.006)
                )
    add("valves", "Hydraulic pumps and servo packs", "steel", S.merge(valves), 109)
    add("insulation", "Insulated hydraulic cases", "foil", S.merge(foil), 1)
    add(
        "grilles",
        "Cooling fins, case straps and service lines",
        "alloy",
        S.merge(straps),
        17,
    )
    add("guards", "Recessed vents and line mounts", "carbon", S.merge(guards), 5)


def _bed(add):
    plate = _plate(-1.664, 1.664, -0.607, 0.607, 1.23, 1.276, 0.064)
    strips = [
        _plate(-1.606, 0.879, y - 0.038, y + 0.038, 1.276, 1.302, 0.012)
        for y in (-0.503, -0.165, 0.165, 0.503)
    ]
    add(
        "bed",
        "Cargo bed and cargo restraint rails",
        "alloy",
        S.merge([plate, *strips]),
        200,
        "Delivered empty. No backhaul cargo in the mass or stability model.",
    )
    locks = [
        S.place(_disk(0.038, 1.302, 1.33, 0.022, 8), (x, y, 0))
        for x in (-1.50, -0.94, -0.38, 0.18, 0.73)
        for y in (-0.503, 0.503)
    ]
    add("locks", "Deck tie points and recovery anchors", "teal", S.merge(locks), 5)
    # Bed winch sits between the side rails, clear of all tie points.
    shoes = [_side(0.581, s * 0.284, 1.416, 0.38, 0.28, 0.06) for s in SIDES]
    drum = S.place(
        _round(
            [
                (0, -0.284),
                (0.092, -0.284),
                (0.092, -0.25),
                (0.133, -0.25),
                (0.133, -0.23),
                (0.073, -0.23),
                (0.073, 0.23),
                (0.133, 0.23),
                (0.133, 0.25),
                (0.092, 0.25),
                (0.092, 0.284),
                (0, 0.284),
            ],
            24,
        ),
        (0.581, 0, 1.446),
        (0, 1, 0),
    )
    add(
        "winch",
        "Cargo bed capstan and geared mounts",
        "carbon",
        S.merge([*shoes, drum]),
        160,
    )
    rope = S.merge(
        _disk(0.109, y - 0.008, y + 0.008, 0.073, 24)
        for y in np.linspace(-0.22, 0.22, 25)
    )
    add(
        "rope",
        "Recovery line on bed drum",
        "amber",
        S.place(rope, (0.581, 0, 1.446), (0, 1, 0)),
        27,
        "Schematic turns. Line pull, bend radius and arrest brake unqualified.",
    )


def _navigation(add):
    # The scan head clears the empty cargo bed and sits below the lift rails.
    pylon = _plate(0.943, 1.60, -0.471, 0.471, 1.276, 1.449, 0.115)
    stem = S.place(
        _round(
            [
                (0, 1.449),
                (0.17, 1.449),
                (0.17, 1.497),
                (0.10, 1.545),
                (0.10, 1.723),
                (0.13, 1.723),
                (0.13, 1.751),
                (0, 1.751),
            ],
            16,
        ),
        (1.27, 0, 0),
    )
    head = _plate(1.152, 1.388, -0.386, 0.386, 1.751, 1.92, 0.041)
    add(
        "mast",
        "Pan head and navigation mast",
        "panel",
        S.merge([pylon, stem, head]),
        97,
    )
    add(
        "boot",
        "Insulating mast bellows",
        "foil",
        S.place(
            _round(
                [
                    (0.10, 1.55),
                    *[(0.115 if i % 2 else 0.106, 1.55 + i * 0.017) for i in range(11)],
                    (0.10, 1.72),
                ],
                16,
            ),
            (1.27, 0, 0),
        ),
        1,
    )
    # Short paired antennas on the pedestal outside the stem.
    radome, bearings = [], []
    for s in SIDES:
        p = (1.27, s * 0.338, 0)
        radome.append(
            S.place(
                _round(
                    [
                        (0, 1.449),
                        (0.074, 1.449),
                        (0.074, 1.477),
                        (0.047, 1.477),
                        (0.047, 1.56),
                        (0.022, 1.583),
                        (0, 1.583),
                    ],
                    16,
                ),
                p,
            )
        )
        bearings.append(
            S.place(_disk(0.068, 0.386, 0.414), (1.27, 0, 1.836), (0, s, 0))
        )
        bearings.append(
            S.place(_disk(0.043, 0.414, 0.424, 0.022), (1.27, 0, 1.836), (0, s, 0))
        )
        bearings.append(_face(1.60, s * 0.146, 1.361, 0.271, 0.084, 0.011, 0.012))
    add("radios", "UHF antenna pair", "teal", S.merge(radome), 5)
    add(
        "pivots",
        "Elevation bearings and avionics access",
        "steel",
        S.merge(bearings),
        14,
    )
    hoods, lenses = [], []
    for s in SIDES:
        for y in (-0.255, 0.255):
            q = (1.27 + s * 0.118, y, 1.836)
            hoods.append(S.place(_disk(0.069, 0, 0.077, 0.054), q, (s, 0, 0)))
            lenses.append(S.place(_disk(0.053, 0, 0.060), q, (s, 0, 0)))
    for z in (1.92, 2.001):
        hoods.append(S.place(_disk(0.104, z, z + 0.028), (1.27, 0, 0)))
    lenses.append(S.place(_disk(0.093, 1.948, 2.001), (1.27, 0, 0)))
    add("hoods", "Camera sunshades and laser scanner", "carbon", S.merge(hoods), 21)
    add(
        "eyes",
        "Fore and aft stereo optics, scanning lidar",
        "glass",
        S.merge(lenses),
        14,
        "510 mm stereo baselines. Autonomous navigation remains unverified.",
    )


@lru_cache(maxsize=1)
def _assemblies():
    items = []

    def add(
        key,
        label,
        mat,
        mesh,
        kg,
        basis="Preliminary hardware allocation including installation",
    ):
        claims = [("Assembly allocation", f"{kg:,} kg", "assumed", basis)]
        items.append(
            Part(
                PREFIX + key,
                label,
                "fr-rover",
                PREFIX + mat,
                mesh,
                "assumed",
                claims,
                mass_kg=kg,
            )
        )

    for build in (_wheel, _suspension, _body, _services, _bed, _navigation):
        build(add)
    return tuple(items)


def parts() -> list[Part]:
    """Unplaced rover in its loaded posture. Callers replace the default place."""
    return list(_assemblies())


def toe_profile(x, rise=0.07, run=0.40):
    """Height of the body and rear/mid/front rod extensions across the lift toe.

    x is the rover centre measured from the *upper* break in the ramp.
    Offset the two straight surfaces by tyre radius along each normal.
    The upper corner inserts a circular arc. At the lower break the higher
    of the ramp and floor envelopes supports the tyre. Keep the chassis
    horizontal by extending each jack down from the highest axle.
    """
    if run <= 0 or not 0 <= rise <= STROKE:
        raise ValueError("toe must have positive run and fit the suspension stroke")
    slope = rise / run
    angle = atan2(rise, run)

    def support(u):
        if u <= 0.0:
            return rise
        if u < RADIUS * sin(angle):
            return rise + (RADIUS**2 - u * u) ** 0.5 - RADIUS
        return max(0.0, rise - slope * u + RADIUS * (1 / cos(angle) - 1))

    z = tuple(support(x + station) for station in STATIONS)
    return max(z), tuple(max(z) - h for h in z)


def _knuckle_clearance(v, fixed, lock):
    """Minimum lateral clearance from rotating knuckles to adjacent hardware."""
    dx = abs(v[:, :1] - STATIONS).min(1)
    dy = abs(v[:, 1]) - PIN
    # The analytic minimum for each vertex is either at a lock stop or
    # where that vertex points directly toward the vehicle centreline.
    a = np.minimum(lock, np.arctan2(dx, -dy))
    inside = PIN + np.min(dy * np.cos(a) - dx * np.sin(a))
    reach = np.hypot(dx, dy).max()
    near = np.zeros(len(fixed), dtype=bool)
    for x in STATIONS:
        near |= (fixed[:, :, 0].min(1) < x + reach) & (
            fixed[:, :, 0].max(1) > x - reach
        )
    near &= fixed[:, :, 2].min(1) <= v[:, 2].max()
    return float(inside - abs(fixed[near, :, 1]).max())


def mobility():
    """Conservative clearances on a flat pad, without credit for the tread width.

    With counter-steering fore and aft the turn centre is on the middle
    axle. The kingpin track determines both steering angles. The
    tyre support cylinders bound every wheel roll angle.
    """
    items = {p.key.removeprefix(PREFIX): p for p in parts()}
    mass = sum(p.total_kg for p in items.values())
    cg = sum(p.total_kg * S.centroid(p.mesh) for p in items.values()) / mass
    wheels = {"tire", "rim", "beads", "motors", "caps", "key"}
    clearance = min(
        float(p.mesh[0][:, 2].min()) for k, p in items.items() if k not in wheels
    )
    lock = radians(LOCK)
    turn = PIN + AXLE / tan(lock)
    # A cylinder enclosing a tyre prior to steering is also a bound on
    # its reach from a kingpin, including its 305 mm scrub offset.
    tire = items["tire"].mesh[0]
    inner, outer = np.abs(tire[:, 1]).min(), np.abs(tire[:, 1]).max()
    reach = hypot(RADIUS, outer - PIN)
    swept = hypot(AXLE, turn + PIN) + reach
    # At the inner extreme the tyre must clear both the vertical jack and
    # the body below the cross deck. Both margins hold for every lock angle.
    jack = max(abs(items["jacks"].mesh[0][:, 1])) - PIN
    fixed = np.vstack(
        [
            p.mesh[0][p.mesh[1]]
            for k, p in items.items()
            if k not in wheels | {"steer", "rods", "jacks"}
        ]
    )
    body = abs(fixed[fixed[:, :, 2].min(1) <= 2 * RADIUS, :, 1]).max()
    lateral = PIN + (inner - PIN) * cos(lock) - RADIUS * sin(lock)
    return {
        "cg": tuple(map(float, cg)),
        "wheelbase_m": 2 * AXLE,
        "track_m": TRACK,
        "ground_clearance_m": clearance,
        "min_turn_radius_m": turn,
        "swept_radius_m": swept,
        "static_roll_deg": degrees(atan2(TRACK / 2 - abs(cg[1]), cg[2])),
        "static_pitch_deg": degrees(atan2(AXLE - abs(cg[0]), cg[2])),
        "inside_lock_deg": LOCK,
        "outside_lock_deg": degrees(atan2(AXLE, turn + PIN)),
        "wheel_body_gap_m": float(lateral - body),
        "wheel_jack_gap_m": float(inner - PIN - jack),
        "knuckle_gap_m": _knuckle_clearance(items["steer"].mesh[0], fixed, lock),
        "wheel_pair_gap_m": AXLE - 2 * reach,
        "stroke_m": STROKE,
    }
