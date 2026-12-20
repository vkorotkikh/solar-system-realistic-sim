"""Raised identification stencils on the fixed sides of the hangar."""

import numpy as np

from .. import solids as S


# Convex strokes in a six-by-eight grid. Gaps leave bridges in the stencil.
_A = (
    [(0, 0), (1.6, 0), (2.88, 8), (1.82, 8)],
    [(3.12, 8), (4.4, 0), (6, 0), (4.18, 8)],
    [(2.04, 2), (3.96, 2), (3.74, 3.4), (2.26, 3.4)],
)
_R = (
    [(0, 0), (1.55, 0), (1.55, 8), (0, 8)],
    [(1.85, 6.5), (4.3, 6.5), (5.84, 7.1), (4.94, 8), (1.85, 8)],
    [(4.45, 4.72), (6, 4.12), (6, 6.92), (4.45, 6.32)],
    [(1.85, 3.04), (4.94, 3.04), (5.84, 3.94), (4.3, 4.54), (1.85, 4.54)],
    [(4.22, 0), (6, 0), (4.18, 2.86), (2.4, 2.86)],
)
_S = (
    [(1.76, 6.5), (5.9, 6.5), (5.9, 8), (1.06, 8), (0.16, 7.1)],
    [(0, 4.33), (1.55, 4.93), (1.55, 6.32), (0, 6.92)],
    [(0.16, 4.15), (1.06, 3.25), (4.24, 3.25), (5.84, 3.85), (4.94, 4.75), (1.76, 4.75)],
    [(4.45, 1.68), (6, 1.08), (6, 3.67), (4.45, 3.07)],
    [(0.1, 0), (4.94, 0), (5.84, 0.9), (4.24, 1.5), (0.1, 1.5)],
)
_I = ([(0, 0), (1.6, 0), (1.6, 8), (0, 8)],)


def add_details(add):
    from .arsia import BAY_CENTRE, _around, _loft, _plate, _template

    centre = _template(BAY_CENTRE)

    # The nameplates bridge the centre seam of the armour courses at x = ±42.6.
    add(
        "markings-plate",
        "Hangar identification plates",
        "bay",
        "carbon",
        _plate(42.58, 42.82, 0, 4.95, centre - 15, centre + 15, 1.25),
        _around(2),
        "The plates attach to the fixed port and starboard armour between the nacelles.",
    )

    # Rotate the text out towards each broadside, keeping +y up in both profiles.
    letters = [(0, _A), (7.35, _R), (14.7, _S), (22.05, _I), (25, _A)]
    strokes = []
    for offset, letter in letters:
        for stroke in letter:
            outline = (np.array(stroke) + [offset - 15.5, -4]) * 0.9
            strokes.append(_loft([(42.81, outline), (43, outline)]))
    name = S.merge(strokes)
    add(
        "markings-arsia",
        "ARSIA hull stencils",
        "bay",
        "bone",
        S.merge(S.place(name, (0, 0, centre), axis=(side, 0, 0)) for side in (-1, 1)),
        note="Pale raised letters identify Arsia on a broadside approach to the hangar.",
    )
