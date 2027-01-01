"""Illustrative Mars landing site for Drover Heavy, in the landed frame.

Both vehicles, their lifts and the rover manoeuvre on one exact z=0 datum.
Regolith beyond the clearing has synthetic relief. Rocks are part of the
triangulated surface so they cannot float or intersect the surrounding soil.
There is no site survey, footing strength, sinkage or plume erosion model.
The closed reference solid contributes no mass to any spacecraft ledger.
"""

from functools import lru_cache

import numpy as np
from scipy.spatial import Delaunay

from . import solids as S
from .parts import MATERIALS, Part

MATERIALS["site-regolith"] = (
    0.0,
    "#a46445",
    "Display reference only, excluded from vehicle masses",
)


@lru_cache(maxsize=1)
def _terrain() -> S.Mesh:
    """A single closed patch, flat out to the first polygon and rougher towards the horizon."""
    rng = np.random.default_rng(672)
    # Even the closest chord of the first ring lies beyond the four corners of
    # x=-9..26, y=-17..17 about (8.5,0). Use a convex outer ring for the side wall.
    n = 128
    radii = np.r_[np.arange(27.0, 48.0, 2.0), np.arange(49.0, 110.0, 3.0), 114.0, 120.0]
    phi = np.arange(n) * (2 * np.pi / n)
    a = phi + rng.uniform(-0.015, 0.015, (len(radii), n))
    r = radii[:, None] + rng.uniform(-0.52, 0.52, a.shape)
    r[[0, -1]] = radii[[0, -1], None]
    xy = np.stack([r * np.cos(a), r * np.sin(a)], axis=-1).reshape(-1, 2)

    # Local relief for scattered exposed stones. Give each a skirt of boundary
    # points at ground level and a smaller angular crown. All heights are single
    # valued at each XY. One Delaunay mesh joins rock, scree and low ridges.
    centres = rng.choice(np.arange(n, n * 10), size=180, replace=False)
    radius = rng.uniform(0.12, 0.55, (len(centres), 1))
    angle = rng.uniform(0.0, np.pi, (len(centres), 1)) + np.arange(6) * np.pi / 3
    offset = np.stack([np.cos(angle), np.sin(angle)], axis=-1) * radius[:, :, None]
    base = xy[centres, None, :] + offset
    crown = xy[centres, None, :] + offset[:, ::2] * rng.uniform(
        0.33, 0.82, (len(centres), 3, 1)
    )
    xy = np.vstack([xy, [0.0, 0.0], base.reshape(-1, 2), crown.reshape(-1, 2)])
    x, y = xy.T
    distance = np.hypot(x, y)
    hills = (
        np.sin(x * 0.07 + y * 0.09)
        + 0.55 * np.cos(y * 0.11 - x * 0.04)
        + 0.32 * np.cos(y * 0.23 + x * 0.14)
        + 0.18 * np.sin(x * 0.29 - y * 0.46)
    )
    rim = np.clip((distance - 36.0) / 44.0, 0.0, 1.0)
    z = rim**2 * (3.0 - 2.0 * rim) * (4.8 + 2.25 * hills)
    z += np.clip((distance - 27.1) / 16.0, 0.0, 1.0) * (
        0.17 * np.sin(x * 0.9) + 0.21 * np.cos(y * 0.73 + x * 0.31)
    )
    z[centres] += radius[:, 0] * rng.uniform(0.46, 0.97, len(centres))
    z[-3 * len(centres) :] += (
        radius * rng.uniform(0.24, 0.79, crown.shape[:2])
    ).ravel()
    top = np.column_stack((x + 8.5, y, z))
    faces = Delaunay(xy).simplices

    # The horizon runs anticlockwise. Continue it down to the underside,
    # then close the bottom with a clockwise fan.
    i = np.arange(n) + len(radii) * n - n
    b = np.arange(n) + len(top)
    j, c = np.roll(i, -1), np.roll(b, -1)
    bottom = top[i].copy()
    bottom[:, 2] = -1.0
    vertices = np.vstack((top, bottom, [8.5, 0.0, -1.0]))
    faces = np.vstack(
        (
            faces,
            np.c_[i, b, j],
            np.c_[b, c, j],
            np.c_[c, b, np.full(n, len(vertices) - 1)],
        )
    )
    return vertices, faces


def build() -> list[Part]:
    return [
        Part(
            "site-ground",
            "Mars · level landing site",
            "site",
            "site-regolith",
            _terrain(),
            "illustrative",
            [
                (
                    "Clear terrain",
                    "35 × 34 m, z = 0",
                    "assumed",
                    "x = −9 to +26 m, y = −17 to +17 m",
                ),
                (
                    "Relief outside clearing",
                    "Synthetic",
                    "illustrative",
                    "Soil strength, settling, dust and plume erosion unverified",
                ),
            ],
            mass_kg=0.0,
        )
    ]
