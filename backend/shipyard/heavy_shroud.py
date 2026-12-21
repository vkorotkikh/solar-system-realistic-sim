"""Retained cylindrical transport shields for the two Drover Heavy payloads.

All local z coordinates refer to the common carrier mating plane. Slider positions
are fractions of stroke. Only the four cassettes move, always with their cover
plates, guides and ribs. See docs/drover-heavy/protection.md.
"""

from __future__ import annotations

import math
from dataclasses import replace
from functools import cache

from . import heavy_carrier as carrier
from . import solids as S
from .parts import MATERIALS, Part

GROUPS = [
    ("sg-shell", "Transport sleeves and aft collars"),
    ("sg-door", "Transverse armored doors"),
    ("sg-rail", "Captive rails and drives"),
]
MATERIALS.update(
    {
        "sg-bumper": (2700.0, "#e0e2dc", "Aluminium bumper. Same density as the carrier bumper."),
        "sg-back": (2700.0, "#7f95a0", "Aluminium catch wall. Same density as 6061 fittings."),
        "sg-cloth": (300.0, "#d6a24d", "Ceramic and aramid blanket. Assumed carrier blanket density."),
        "sg-beam": (2700.0, "#526779", "Extruded aluminium. Same density as 6061 fittings."),
        "sg-slide": (2700.0, "#d57632", "Anodised aluminium runners at the density of 6061."),
        "sg-drive": (3000.0, "#405567", "Drive and brake allocation, housing envelope shown."),
    }
)
LENGTHS = {"crew": 9.56, "freight": 5.90}
TRAVEL = 5.82
INNER_R, OUTER_R, DOOR_R = 5.51, 5.62, 5.68
SIDES = 128
# Layer, material, thickness, cylinder inner radius, door z and seam x, aft z.
LAYERS = (
    ("outer", "sg-bumper", 0.002, 5.618, 0.148, 0.0, -0.062),
    ("cloth", "sg-cloth", 0.008, 5.560, 0.066, 0.10, -0.037),
    ("inner", "sg-back", 0.003, 5.510, 0.000, -0.10, -0.006),
)
AREAL = sum(MATERIALS[mat][0] * t for _, mat, t, *_ in LAYERS)
FIG = {
    "Shroud inner radius": {
        "value": INNER_R,
        "unit": "m",
        "tag": "assumed",
        "source": "5.45 m approach envelope plus running clearance",
    },
    "Shield door stroke": {
        "value": TRAVEL,
        "unit": "m",
        "tag": "assumed",
        "source": "Clear the staggered center seam and opening",
    },
    "Transport shield areal mass": {
        "value": AREAL,
        "unit": "kg/m²",
        "tag": "derived",
        "source": "Sum of three thicknesses times density",
    },
}


def _ring(ri, ro, z0, z1):
    # Use exact vertex radii. Account for the polygon's apothem in clearances.
    step = math.tau / SIDES
    f = math.sqrt(math.sin(step) / step)
    return S.revolve([(ri * f, z0), (ro * f, z0), (ro * f, z1), (ri * f, z1)], SIDES)


def _plate(side, seam, z, t):
    blank = carrier._solid(_ring(0, DOOR_R, z, z + t))
    return carrier._mesh(blank.trim_by_plane((side, 0, 0), side * seam))


def _box(x0, x1, y0, y1, z0, z1, sx=1, sy=1):
    return S.box(*sorted((sx * x0, sx * x1)), *sorted((sy * y0, sy * y1)), z0, z1)


def _cassette(length, side):
    """Blade webs, two running bogies at either edge and their attachment bars."""
    ribs, supports, bogies = [], [], []
    for z0, z1 in ((0.003, 0.066), (0.074, 0.148)):
        for x in (0.36, 2.25, 4.15):
            lim = math.sqrt(DOOR_R**2 - (x + 0.02) ** 2) - 0.07
            ribs.append(_box(x - 0.004, x + 0.004, -lim, lim, length + z0, length + z1, side))
        for y in (-3.0, 0.0, 3.0):
            for x0, x1 in ((0.364, 2.246), (2.254, 4.146), (4.154, 4.70)):
                ribs.append(_box(x0, x1, y - 0.004, y + 0.004, length + z0, length + z1, side))
    for sy in (-1, 1):
        for x in (0.36, 1.86):
            supports.append(_box(x - 0.085, x + 0.085, 5.18, 5.84, length + 0.150, length + 0.177, side, sy))
            bogies.append(_box(x - 0.155, x + 0.155, 5.84, 5.95, length + 0.130, length + 0.220, side, sy))
    # Two transverse returns arrest many shallow paths at the shoulder.
    # Cut the web ends against the actual polygon before fitting the returns.
    keep = carrier._solid(_ring(0, 5.53, length, length + 0.075))
    lower = S.merge(rib for rib in ribs if rib[0][0, 2] < length + 0.07)
    upper = S.merge(rib for rib in ribs if rib[0][0, 2] > length + 0.07)
    trimmed = S.merge([carrier._mesh(carrier._solid(lower) ^ keep), upper])
    returns = S.merge(_ring(r, r + 0.0022, length + 0.003, length + 0.066) for r in (5.53, 5.64))
    rim = carrier._mesh(carrier._solid(returns).trim_by_plane((side, 0, 0), 0))
    return trimmed, S.merge(supports), S.merge(bogies), rim


def _tracks(length):
    """Two opposing C channels carry each leaf through its full horizontal stroke."""
    beams, feet, drives = [], [], []
    trim = carrier._solid(_ring(0, OUTER_R, length - 0.25, length))
    for sy in (-1, 1):
        for y0, y1, z0, z1 in ((5.85, 5.966, 0.12, 0.13), (5.95, 5.966, 0.13, 0.22), (5.85, 5.966, 0.22, 0.23)):
            beams.append(_box(-8.30, 8.30, y0, y1, length + z0, length + z1, sy=sy))
        for sx in (-1, 1):
            for x in (0.65, 2.84):
                foot = _box(x - 0.09, x + 0.09, 4.7, 5.94, length - 0.18, length - 0.15, sx, sy)
                feet.append(carrier._mesh(carrier._solid(foot) - trim))
                feet.append(_box(x - 0.09, x + 0.09, 5.865, 5.94, length - 0.15, length + 0.12, sx, sy))
            drives.append(_box(7.94, 8.28, 5.855, 5.95, length + 0.13, length + 0.22, sx, sy))
    return S.merge(beams), S.merge(feet), S.merge(drives)


@cache
def _fabricate(berth):
    length = LENGTHS[berth]
    items = []

    def add(name, label, group, mat, mesh, purpose, *, wall=None, mass=None, side=0):
        title = f"{berth.title()} · {label}"
        claims = [
            ("Function", purpose, "assumed", "Carrier-mounted transport enclosure"),
            ("Impact response", "Unverified", "illustrative", "No ballistic, thermal or dose rating"),
        ]
        p = Part(
            f"sg-{berth}-{name}", title, "sg-" + group, mat, mesh, "assumed", claims, thickness_mm=wall, mass_kg=mass
        )
        items.append((p, side))

    for key, mat, t, r, z, seam, aft in LAYERS:
        add(
            "side-" + key,
            "Continuous side " + key,
            "shell",
            mat,
            _ring(r, r + t, -0.044, length),
            "Full circumference. Retained around the empty flight corridor.",
            wall=t * 1000,
        )
        add(
            "aft-" + key,
            "Aft annulus " + key,
            "shell",
            mat,
            _ring(4.50, INNER_R, aft, aft + t),
            "Overlap onto the permanent carrier face, outside the inner port, latches and joint strips.",
            wall=t * 1000,
        )
        for name, s in (("left", -1), ("right", 1)):
            add(
                f"door-{name}-{key}",
                name.title() + " leaf " + key,
                "door",
                mat,
                _plate(s, seam, length + z, t),
                f"Staggered joint x={seam:+.2f} m. Independent {TRAVEL:.2f} m travel on captive rails.",
                wall=t * 1000,
                side=s,
            )

    bands = S.merge(
        _ring(a, b, z, z + 0.008)
        for a, b in ((5.513, 5.56), (5.568, 5.618))
        for z in (0.0, length * 0.25, length * 0.50, length * 0.75, length - 0.008)
    )
    add(
        "rings",
        "Circumferential frames",
        "shell",
        "sg-beam",
        bands,
        "Five closures tie the bumper, blanket and catch wall together.",
        wall=8,
    )
    # Welded collar at the carrier interface with positive metallic contact.
    collar = S.merge(
        _ring(r, r + 0.018, z0, z1) for r in (4.52, 5.49) for z0, z1 in ((-0.060, -0.037), (-0.029, -0.006))
    )
    add(
        "collar",
        "Aft return flanges",
        "shell",
        "sg-beam",
        collar,
        "Concentric webs tie the annular closure to the existing head and the sleeve.",
        wall=18,
    )
    for name, s in (("left", -1), ("right", 1)):
        ribs, supports, bogies, rim = _cassette(length, s)
        add(
            f"door-{name}-rim",
            name.title() + " shoulder returns",
            "door",
            "sg-beam",
            rim,
            "Two curved 2.2 mm webs behind the inner edge reduce shallow paths at the rim.",
            wall=2.2,
            side=s,
        )
        for part, mat, label, mesh in (
            ("ribs", "sg-beam", "internal ribs", ribs),
            ("links", "sg-slide", "load straps", supports),
            ("bogies", "sg-slide", "captive shoes", bogies),
        ):
            add(
                f"door-{name}-{part}",
                name.title() + " leaf " + label,
                "door",
                mat,
                mesh,
                "Two bearing shoes per edge stay captive through the stroke.",
                side=s,
            )
    rails, feet, drives = _tracks(length)
    add(
        "rails",
        "Transverse guides",
        "rail",
        "sg-beam",
        rails,
        "Upper and lower C rails clear the 5.50 m axial route even with no vehicle present.",
    )
    add(
        "feet",
        "Rail feet",
        "rail",
        "sg-beam",
        feet,
        "Anchors are trimmed to the cylinder and set between the camera and node sightlines.",
    )
    add(
        "drives",
        "Independent drive and brake sets",
        "rail",
        "sg-drive",
        drives,
        "Assume four 55 kg drives including cable, seals, encoders and fail-hold brakes. Controls unqualified.",
        mass=220,
    )
    return tuple(items)


def build(port_z, crew=0.0, freight=0.0):
    """Slider endpoints and all intermediate poses retain the same meshes and mass."""
    if not math.isfinite(port_z) or not (0.0 <= crew <= 1.0 and 0.0 <= freight <= 1.0):
        raise ValueError("Expected a finite mating plane and two stroke fractions from 0 to 1")
    return [
        replace(p, places=[(s * TRAVEL * stroke, y, port_z, 0.0)])
        for berth, y, stroke in (("crew", 6.0, crew), ("freight", -6.0, freight))
        for p, s in _fabricate(berth)
    ]
