"""Occupied restraint stations for the return module. SI, facing inboard (−x).

One nominal adult in an integral flight suit, with the boots on the deck, hip
and knee near 90° and both elbows supported. The profiles describe occupied
envelopes, including soft goods. The masses are allowances. The two displays
receive the external cameras. No windshield or exterior visibility is assumed.
"""

from __future__ import annotations

from functools import lru_cache

import numpy as np

from . import solids as S
from .parts import MATERIALS

MATERIALS.update(
    {
        "cr-cb-visor": (0.0, "#244062", "Tinted optical stack included in worn mass"),
        "cr-cb-flex": (0.0, "#26323d", "Boots, seals and pressure garment bellows"),
        "cr-cb-harness": (0.0, "#253341", "Webbing and reels included in chair mass"),
        "cr-cb-display": (0.0, "#10283a", "Pilot display assembly allowance"),
    }
)

EYE = (2.60, 0.0, 1.318)
HINGE = (1.863, 0.0, 0.064)
STROKE = 0.285
DISPLAY = (1.924, 1.928, -0.209, 0.209, 1.071, 1.309)


def _loft(sections, n=12, power=0.82, along_x=False):
    """Closed superellipse loft. Stations are z, x, y, rx, ry or x, z, y, rz, ry."""
    z, x, y, rx, ry = np.asarray(sections, float).T[:, :, None]
    theta = np.arange(n) * (2 * np.pi / n)
    unit = np.stack([np.cos(theta), np.sin(theta)])
    u, v = np.sign(unit) * np.abs(unit) ** power
    vertices = np.stack([x + rx * u, y + ry * v, np.broadcast_to(z, (len(z), n))], 2).reshape(-1, 3)
    bottom = np.arange(len(vertices) - n).reshape(-1, n)
    i, j = bottom.ravel(), np.roll(bottom, -1, 1).ravel()
    k = np.arange(1, n - 1)
    ends = np.column_stack([np.zeros_like(k), k + 1, k])
    faces = np.vstack(
        [np.column_stack([i, j, j + n]), np.column_stack([i, j + n, i + n]), ends, ends[:, ::-1] + len(vertices) - n]
    )
    if along_x:
        return vertices[:, ::-1], faces[:, ::-1]
    return vertices, faces


def _across(*sections, n=12, power=0.82):
    return _loft(sections, n, power, along_x=True)


def _flatten(mesh, axis, lo=None, hi=None):
    """Flat interfaces for compressed suit seams and pad bearing surfaces."""
    v, f = mesh
    v[:, axis] = np.clip(v[:, axis], lo, hi)
    return v, f


def _pair(*meshes):
    v, f = S.merge(meshes)
    return S.merge(((v, f), (v * [1.0, -1.0, 1.0], f[:, ::-1])))


def _box(*bounds):
    return S.merge(S.box(*b) for b in bounds)


def _helmet():
    # Divided at physical parting planes along the view axis. Visor, bead,
    # shell and collar can be sectioned without exposing an overlapping head.
    visor = _across(
        (2.440, 1.327, 0, 0.026, 0.027),
        (2.447, 1.327, 0, 0.060, 0.069),
        (2.466, 1.326, 0, 0.085, 0.104),
        (2.499, 1.324, 0, 0.107, 0.136),
        (2.540, 1.322, 0, 0.118, 0.151),
        (2.551, 1.322, 0, 0.117, 0.150),
        n=24,
    )
    shell = _flatten(
        _across(
            (2.574, 1.322, 0, 0.141, 0.165),
            (2.599, 1.322, 0, 0.165, 0.170),
            (2.628, 1.322, 0, 0.171, 0.172),
            (2.686, 1.322, 0, 0.171, 0.172),
            (2.735, 1.323, 0, 0.152, 0.154),
            (2.778, 1.326, 0, 0.118, 0.118),
            (2.810, 1.328, 0, 0.068, 0.066),
            (2.819, 1.328, 0, 0.024, 0.024),
            n=24,
            power=0.90,
        ),
        2,
        lo=1.164,
    )
    seals = S.merge(
        [
            _pair(S.tube((2.656, 0.197, 1.32), (2.656, 0.201, 1.32), 0.024)),
            _across(
                (2.551, 1.322, 0, 0.120, 0.153), (2.557, 1.322, 0, 0.136, 0.163), (2.574, 1.322, 0, 0.141, 0.165), n=24
            ),
            _loft(
                [
                    (z, 2.65, 0, r, r)
                    for z, r in [(1.093, 0.115), (1.104, 0.124), (1.128, 0.124), (1.135, 0.110), (1.164, 0.110)]
                ],
                20,
                1.0,
            ),
            _pair(S.tube((2.656, 0.172, 1.32), (2.656, 0.188, 1.32), 0.050, n_around=20)),
        ]
    )
    plates = _pair(S.tube((2.656, 0.188, 1.32), (2.656, 0.197, 1.32), 0.038, n_around=16))
    return visor, shell, seals, plates


def _suit():
    torso = _flatten(
        _loft(
            [
                (0.647, 2.565, 0, 0.161, 0.179),
                (0.671, 2.566, 0, 0.157, 0.187),
                (0.688, 2.570, 0, 0.147, 0.178),
                (0.699, 2.571, 0, 0.151, 0.183),
                (0.720, 2.577, 0, 0.142, 0.171),
                (0.739, 2.581, 0, 0.149, 0.178),
                (0.758, 2.584, 0, 0.139, 0.170),
                (0.829, 2.593, 0, 0.150, 0.178),
                (0.870, 2.599, 0, 0.149, 0.185),
                (0.962, 2.612, 0, 0.162, 0.194),
                (1.015, 2.628, 0, 0.157, 0.199),
                (1.061, 2.642, 0, 0.144, 0.180),
                (1.093, 2.650, 0, 0.115, 0.127),
            ],
            16,
            0.73,
        ),
        1,
        -0.187,
        0.187,
    )
    leg = _loft(
        [
            # Boot cuffs to bent knee. Thigh bears on the pan from z=.455.
            (0.235, 2.176, 0.111, 0.076, 0.078),
            (0.248, 2.177, 0.111, 0.081, 0.080),
            (0.260, 2.178, 0.111, 0.076, 0.076),
            (0.284, 2.180, 0.111, 0.084, 0.080),
            (0.296, 2.182, 0.111, 0.079, 0.076),
            (0.312, 2.183, 0.111, 0.088, 0.081),
            (0.367, 2.193, 0.111, 0.092, 0.086),
            (0.389, 2.194, 0.111, 0.086, 0.081),
            (0.400, 2.196, 0.111, 0.093, 0.086),
            (0.414, 2.198, 0.111, 0.087, 0.082),
            (0.435, 2.203, 0.111, 0.093, 0.088),
            (0.455, 2.204, 0.111, 0.092, 0.085),
            (0.461, 2.402, 0.111, 0.296, 0.095),
            (0.490, 2.411, 0.111, 0.307, 0.098),
            (0.538, 2.412, 0.111, 0.315, 0.099),
            (0.589, 2.415, 0.111, 0.303, 0.099),
            (0.630, 2.447, 0.111, 0.260, 0.090),
            (0.647, 2.487, 0.111, 0.210, 0.077),
        ],
        16,
        0.54,
    )
    # Compress the backs of the thighs flat against the cushion.
    v = leg[0]
    v[(v[:, 2] == 0.461) & (v[:, 0] > 2.520), 2] = 0.455
    legs = _pair(leg)
    sleeves = _pair(
        _loft(
            [
                (0.806, 2.536, 0.274, 0.071, 0.060),
                (0.836, 2.543, 0.274, 0.084, 0.072),
                (0.851, 2.550, 0.274, 0.077, 0.068),
                (0.869, 2.556, 0.274, 0.086, 0.074),
                (0.882, 2.566, 0.274, 0.079, 0.069),
            ]
        ),
        _flatten(
            _loft(
                [
                    (0.923, 2.580, 0.269, 0.086, 0.076),
                    (0.963, 2.601, 0.266, 0.098, 0.083),
                    (1.018, 2.616, 0.258, 0.096, 0.082),
                    (1.064, 2.628, 0.244, 0.074, 0.068),
                    (1.081, 2.637, 0.232, 0.046, 0.049),
                ]
            ),
            1,
            lo=0.187,
        ),
        _across(
            (2.298, 0.754, 0.253, 0.056, 0.053),
            (2.325, 0.755, 0.255, 0.062, 0.058),
            (2.353, 0.753, 0.258, 0.057, 0.055),
            (2.384, 0.749, 0.261, 0.064, 0.062),
            (2.415, 0.744, 0.264, 0.056, 0.056),
            (2.476, 0.741, 0.271, 0.065, 0.065),
            (2.555, 0.741, 0.274, 0.065, 0.065),
            (2.597, 0.744, 0.274, 0.046, 0.055),
            (2.617, 0.744, 0.274, 0.021, 0.029),
        ),
    )
    mitt = _flatten(
        _across(
            (2.151, 0.751, 0.241, 0.035, 0.050),
            (2.178, 0.756, 0.242, 0.044, 0.055),
            (2.246, 0.754, 0.252, 0.038, 0.047),
        ),
        1,
        lo=0.190,
    )
    fingers = [
        _across(
            (2.151 - length, 0.710, y, 0.010, 0.009),
            (2.164 - length, 0.725, y, 0.019, 0.011),
            (2.181 - length, 0.744, y, 0.021, 0.011),
            (2.151, 0.751, y, 0.022, 0.011),
            n=8,
        )
        for y, length in zip((0.205, 0.229, 0.253, 0.277), (0.077, 0.086, 0.079, 0.066))
    ]
    thumb = _across(
        (2.106, 0.746, 0.177, 0.015, 0.011),
        (2.123, 0.762, 0.173, 0.020, 0.016),
        (2.178, 0.756, 0.173, 0.022, 0.017),
        n=8,
    )
    gloves = _pair(mitt, thumb, *fingers)
    boots = _pair(
        _loft(
            [
                (0.058, 2.106, 0.111, 0.147, 0.081),
                (0.084, 2.106, 0.111, 0.147, 0.081),
                (0.121, 2.121, 0.111, 0.134, 0.079),
                (0.139, 2.142, 0.111, 0.109, 0.074),
                (0.171, 2.166, 0.111, 0.087, 0.077),
                (0.190, 2.173, 0.111, 0.078, 0.075),
            ],
            power=0.58,
        )
    )
    seals = _pair(
        _loft(
            [
                (0.882, 2.566, 0.274, 0.081, 0.070),
                (0.889, 2.568, 0.274, 0.085, 0.074),
                (0.909, 2.574, 0.271, 0.086, 0.076),
            ]
        ),
        _loft(
            [
                (0.025, 2.106, 0.111, 0.146, 0.081),
                (0.043, 2.106, 0.111, 0.151, 0.085),
                (0.058, 2.106, 0.111, 0.150, 0.084),
            ],
            power=0.55,
        ),
        _loft(
            [
                (0.190, 2.173, 0.111, 0.078, 0.076),
                (0.197, 2.174, 0.111, 0.085, 0.083),
                (0.224, 2.175, 0.111, 0.085, 0.083),
                (0.235, 2.176, 0.111, 0.076, 0.078),
            ]
        ),
        _across(
            (2.246, 0.754, 0.252, 0.049, 0.049),
            (2.258, 0.754, 0.252, 0.057, 0.057),
            (2.264, 0.754, 0.253, 0.057, 0.057),
        ),
        _across(
            (2.275, 0.754, 0.253, 0.057, 0.057),
            (2.287, 0.754, 0.253, 0.057, 0.057),
            (2.298, 0.754, 0.253, 0.056, 0.053),
        ),
        _across(
            (2.065, 0.538, 0.111, 0.048, 0.055),
            (2.081, 0.538, 0.111, 0.073, 0.070),
            (2.097, 0.538, 0.111, 0.078, 0.074),
            power=0.64,
        ),
    )
    catches = _pair(
        S.tube((2.656, 0.201, 1.32), (2.656, 0.204, 1.32), 0.011, n_around=12),
        _loft([(0.909, 2.574, 0.271, 0.088, 0.078), (0.923, 2.580, 0.269, 0.087, 0.077)]),
        _across((2.264, 0.754, 0.253, 0.058, 0.058), (2.275, 0.754, 0.253, 0.058, 0.058)),
        S.box(2.062, 2.065, 0.080, 0.142, 0.556, 0.566),
    )
    # Suit pressure controller with screen, two isolation controls and status lights.
    case = _across(
        (2.393, 0.921, 0.0, 0.041, 0.055),
        (2.401, 0.921, 0.0, 0.050, 0.065),
        (2.450, 0.921, 0.0, 0.050, 0.065),
        power=0.30,
    )
    window = S.box(2.389, 2.393, -0.045, 0.045, 0.919, 0.949)
    valves = _pair(S.tube((2.393, 0.025, 0.899), (2.382, 0.025, 0.899), 0.012, n_around=12))
    lights = _box((2.387, 2.389, -0.036, 0.029, 0.936, 0.941), (2.387, 2.389, -0.036, 0.004, 0.926, 0.931))
    return (
        S.merge((torso, legs, sleeves, gloves, boots)),
        S.merge([seals, case]),
        S.merge([catches, valves]),
        window,
        lights,
    )


def _chair():
    # Stroke cartridges under the chair. Forward foot plates land on deck
    # separately so the space behind the occupant's heels remains open.
    mount = _pair(
        _box(
            (1.946, 2.278, 0.015, 0.212, 0.0, 0.025),
            (2.334, 2.834, 0.125, 0.236, 0.0, 0.031),
            (2.320, 2.841, 0.125, 0.285, 0.306, 0.362),
            (2.319, 2.709, 0.237, 0.310, 0.631, 0.676),
            (2.396, 2.674, 0.269, 0.303, 0.362, 0.631),
        ),
        *[S.tube((x, 0.18, 0.031), (x, 0.18, 0.213), 0.043, n_around=12) for x in (2.40, 2.770)],
    )
    back = _flatten(
        _loft(
            [
                (0.362, 2.807, 0, 0.071, 0.235),
                (0.538, 2.810, 0, 0.080, 0.263),
                (0.812, 2.847, 0, 0.085, 0.244),
                (1.015, 2.868, 0, 0.083, 0.233),
                (1.089, 2.876, 0, 0.077, 0.233),
                (1.115, 2.878, 0, 0.079, 0.233),
                (1.175, 2.891, 0, 0.061, 0.235),
                (1.486, 2.891, 0, 0.061, 0.235),
                (1.517, 2.892, 0, 0.037, 0.212),
            ],
            power=0.24,
        ),
        1,
        -0.217,
        0.217,
    )
    # Flat mounting pockets for both shoulder reels.
    v = back[0]
    mask = (v[:, 2] >= 1.089) & (v[:, 2] <= 1.115)
    v[mask, 0] = np.maximum(v[mask, 0], 2.811)
    pads = S.merge(
        [
            _loft(
                [
                    (0.362, 2.529, 0, 0.190, 0.246),
                    (0.385, 2.529, 0, 0.201, 0.258),
                    (0.432, 2.529, 0, 0.201, 0.258),
                    (0.455, 2.529, 0, 0.185, 0.244),
                ],
                power=0.27,
            ),
            back,
            _pair(
                _flatten(
                    _loft(
                        [
                            (1.183, 2.764, 0.231, 0.061, 0.017),
                            (1.218, 2.764, 0.231, 0.113, 0.024),
                            (1.451, 2.764, 0.231, 0.113, 0.024),
                            (1.488, 2.770, 0.231, 0.061, 0.017),
                        ],
                        power=0.35,
                    ),
                    1,
                    lo=0.217,
                )
            ),
        ]
    )
    # Rotate a lateral web run so the 48 mm band lies flat on the hips.
    lap = _across(
        (0.094, 0.735, 2.384, 0.024, 0.006),
        (0.145, 0.728, 2.401, 0.024, 0.006),
        (0.180, 0.711, 2.439, 0.024, 0.006),
        (0.213, 0.681, 2.498, 0.022, 0.008),
        n=8,
        power=0.15,
    )
    web = _pair(
        # Separate shoulder and lap runs terminate at the cam plate.
        _loft(
            [
                (0.767, 2.389, 0.034, 0.006, 0.021),
                (0.845, 2.424, 0.098, 0.006, 0.025),
                (0.989, 2.462, 0.139, 0.006, 0.025),
                (1.061, 2.496, 0.148, 0.006, 0.025),
                (1.093, 2.551, 0.153, 0.006, 0.025),
            ],
            8,
            0.15,
        ),
        S.box(2.545, 2.773, 0.128, 0.178, 1.093, 1.104),
        _loft(
            [
                (0.482, 2.649, 0.239, 0.025, 0.004),
                (0.619, 2.575, 0.226, 0.025, 0.004),
                (0.664, 2.498, 0.217, 0.017, 0.004),
            ],
            8,
            0.15,
        ),
        (lap[0][:, [1, 0, 2]], lap[1][:, ::-1]),
    )
    trim = S.merge(
        [
            _pair(
                *[S.tube((x, 0.18, 0.213), (x, 0.18, 0.306), 0.029, n_around=12) for x in (2.40, 2.770)],
                S.tube((2.589, 0.303, 0.512), (2.589, 0.317, 0.512), 0.044),
                S.box(2.773, 2.811, 0.117, 0.191, 1.089, 1.115),
                S.box(2.623, 2.686, 0.224, 0.250, 0.455, 0.482),
            ),
            S.box(2.371, 2.401, -0.094, 0.094, 0.708, 0.767),
            S.tube((2.371, 0.0, 0.738), (2.355, 0.0, 0.738), 0.043),
        ]
    )
    release = S.merge(
        [
            S.tube((2.355, 0.0, 0.738), (2.342, 0.0, 0.738), 0.032),
            S.box(2.334, 2.342, -0.022, 0.022, 0.732, 0.744),
            _pair(
                S.tube((2.589, 0.317, 0.512), (2.589, 0.324, 0.512), 0.021, n_around=12),
                S.box(2.319, 2.344, 0.244, 0.303, 0.676, 0.681),
            ),
        ]
    )
    return mount, pads, web, trim, release


def _terminal(retract=0.0, fold=0.0):
    """First nest the four rails behind the display, then tip it into the aisle.

    Each left/right edge of this assembly stays in its own pilot's sector.
    The screen folds face up, with a step over the assembly to leave the seat.
    """
    if not (0 <= retract <= 1 and 0 <= fold <= 1 and (fold == 0 or retract == 1)):
        raise ValueError("retract before folding")
    x, _, z = HINGE
    base = S.merge(
        [S.box(1.840, 1.914, -0.092, 0.092, 0.0, 0.016), _pair(S.box(1.842, 1.902, 0.054, 0.086, 0.016, 0.088))]
    )
    angle = np.pi * fold / 2
    c, s = np.cos(angle), np.sin(angle)

    def move(mesh, stage=3):
        v, f = mesh
        v = v - HINGE - [0.0, 0.0, stage * STROKE * retract]
        return v @ np.array([[c, 0.0, s], [0.0, 1.0, 0.0], [-s, 0.0, c]]) + HINGE, f

    axle = S.tube((x, -0.054, z), (x, 0.054, z), 0.022, n_around=12)
    rail = (1.85, 1.864, 1.874, 1.882, 1.890)
    stem = [
        move(S.box(rail[i], rail[i + 1], -0.045, 0.045, axle[0][:, 2].max() + i * STROKE, 0.454 + i * STROKE), i)
        for i in range(4)
    ]
    brace = S.merge([axle, *stem])
    bezel = move(
        _across(
            (1.890, 1.19, 0.0, 0.140, 0.238),
            (1.901, 1.19, 0.0, 0.156, 0.256),
            (1.919, 1.19, 0.0, 0.156, 0.256),
            (1.924, 1.19, 0.0, 0.150, 0.250),
            n=16,
            power=0.16,
        )
    )
    keys = move(
        _pair(
            *[S.box(1.886, 1.890, 0.081, 0.209, h, h + 0.004) for h in (1.241, 1.254, 1.267)],
            *[S.box(1.924, 1.934, 0.219, 0.239, h, h + 0.012) for h in np.linspace(1.105, 1.267, 6)],
            *[S.box(1.924, 1.929, y, y + 0.022, 1.049, 1.059) for y in (0.015, 0.052, 0.089, 0.126, 0.163)],
        )
    )
    controls = move(_pair(S.tube((1.924, 0.224, 1.082), (1.938, 0.224, 1.082), 0.011, n_around=12)))
    return base, brace, bezel, move(S.box(*DISPLAY)), keys, controls


@lru_cache(maxsize=1)
def _stations():
    visor, shell, seals, plates = _helmet()
    garment, flex, catches, window, lights = _suit()
    mounts, pads, web, trim, release = _chair()
    foot, mast, panel, glass, keys, controls = _terminal()
    return [
        (
            "person-suit",
            "Flight suit · body, gloves and boots",
            "suit",
            garment,
            100.0,
            "80 kg excluding head plus 20 kg of the 45 kg worn allowance",
        ),
        (
            "person-helmet",
            "Helmet · crown and audio pods",
            "panel",
            S.merge([shell, plates]),
            12.0,
            "5 kg head plus 7 kg helmet and communications",
        ),
        (
            "person-visor",
            "Helmet · visor and instrument glass",
            "cb-visor",
            S.merge([visor, window]),
            2.0,
            "Optical protection",
        ),
        (
            "person-seals",
            "Suit · flex seals and knee shells",
            "cb-flex",
            S.merge([seals, flex]),
            12.0,
            "Joints, boots, neck bearing, visor gasket and integrated lines",
        ),
        (
            "person-locks",
            "Suit · wrist locks and knee tabs",
            "amber",
            catches,
            2.0,
            "Suit fittings, visor clamps and arm bands",
        ),
        (
            "person-instruments",
            "Suit · pressure indicators",
            "screen",
            lights,
            2.0,
            "Suit pressure controller with isolation valves. Display illustrative.",
        ),
        ("seat-frame", "Chair · seat rails and boot plates", "carbon", mounts, 15.0, "Frame, supports and armrests"),
        ("seat-pads", "Chair · contoured impact pads", "seat", pads, 9.0, "Back shell, head supports and pads"),
        ("seat-harness", "Chair · four-point harness", "cb-harness", web, 5.0, "Shoulder reels and lap webbing"),
        ("seat-fittings", "Chair · pivots and stroke cartridges", "metal", trim, 9.0, "Absorbers and fittings"),
        ("seat-locks", "Chair · harness and arm releases", "amber", release, 2.0, "Latch and release mechanisms"),
        ("pilot-foot", "Pilot · folding console mount", "carbon", foot, 3.0, "Deck restraint"),
        ("pilot-mast", "Pilot · retracting guide rails", "metal", mast, 8.0, "Nested slides, latch and drive"),
        ("pilot-panel", "Pilot · remote camera terminal", "carbon", panel, 10.0, "Display computer and power"),
        ("pilot-display", "Pilot · flight director", "cb-display", glass, 7.0, "Static illustrative readout"),
        ("pilot-keys", "Pilot · bezel controls", "alloy", keys, 1.0, "Glove switches"),
        ("pilot-dials", "Pilot · feed selectors", "amber", controls, 1.0, "Source selectors"),
    ]


def furnish(add, seats):
    """Add shared local geometry once, with the last two stations as pilots."""
    for key, label, mat, mesh, kg, why in _stations():
        add(key, label, mat, mesh, kg, seats[-2:] if key.startswith("pilot-") else seats, why)


def checks(overhead_m=1.68):
    """Static fit plus continuous console travel. Assumes nominal suit and relaxed posture.

    Folding about −y moves all rail and screen points toward the aisle. The
    original rear face therefore bounds knee and toe clearance throughout
    both strokes. The largest radius about the axle bounds inward excursion.
    Independent external feeds, emergency release and human escape under load
    still need qualification. Default overhead is the reserved seat envelope.
    """
    points = {k: mesh[0] for k, _, _, mesh, _, _ in _stations()}
    pilot = np.vstack([v for k, v in points.items() if k.startswith("pilot-")])
    person = np.vstack([v for k, v in points.items() if k.startswith("person-")])
    rear = pilot[:, 0].max()
    nested = np.vstack([v for v, _ in _terminal(1.0)]) - HINGE
    folded = np.vstack([v for v, _ in _terminal(1.0, 1.0)])
    knee = person[(person[:, 2] >= 0.41) & (person[:, 2] <= 0.65)]
    lo, hi = DISPLAY[-2:]
    distance = EYE[0] - DISPLAY[1]
    return {
        "helmet_clear_m": float(overhead_m - person[:, 2].max()),
        "boot_clear_m": float(person[:, 0].min() - rear),
        "knee_clear_m": float(knee[:, 0].min() - rear),
        "nominal_radius_m": float(pilot[:, 0].min()),
        "swept_radius_m": float(HINGE[0] - np.hypot(nested[:, 0], nested[:, 2]).max()),
        "step_over_m": float(folded[:, 2].max()),
        "screen_distance_m": distance,
        "gaze_down_deg": float(np.degrees(np.arctan2(EYE[2] - (lo + hi) / 2, distance))),
    }
