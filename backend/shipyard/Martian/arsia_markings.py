"""Raised identification stencils on the fixed sides of the hangar."""

import numpy as np

from .. import solids as S


# Convex strokes in a six-by-eight grid. Gaps leave bridges in the stencil.
_LEFT = [(0, 0), (1.55, 0), (1.55, 8), (0, 8)]
_RIGHT = [(4.45, 0), (6, 0), (6, 8), (4.45, 8)]
_H = (_LEFT, _RIGHT, [(1.85, 3.25), (4.15, 3.25), (4.15, 4.75), (1.85, 4.75)])
_Y = (
    [(2.23, 0), (3.77, 0), (3.77, 3.2), (2.23, 3.2)],
    [(2.2, 3.5), (2.85, 3.5), (2.85, 5.63), (1.7, 8), (0, 8)],
    [(3.15, 3.5), (3.8, 3.5), (6, 8), (4.3, 8), (3.15, 5.63)],
)
_P = (
    _LEFT,
    [(1.85, 6.5), (4.3, 6.5), (5.84, 7.1), (4.94, 8), (1.85, 8)],
    [(4.45, 4.72), (6, 4.12), (6, 6.92), (4.45, 6.32)],
    [(1.85, 3.04), (4.94, 3.04), (5.84, 3.94), (4.3, 4.54), (1.85, 4.54)],
)
_E = (
    _LEFT,
    [(1.85, 6.5), (6, 6.5), (6, 8), (1.85, 8)],
    [(1.85, 3.25), (5.35, 3.25), (5.35, 4.75), (1.85, 4.75)],
    [(1.85, 0), (6, 0), (6, 1.5), (1.85, 1.5)],
)
_R = (*_P, [(4.22, 0), (6, 0), (4.18, 2.86), (2.4, 2.86)])
_I = (_LEFT,)
_O = (
    [(0.16, 7.1), (1.76, 6.5), (4.24, 6.5), (5.84, 7.1), (4.94, 8), (1.06, 8)],
    [(0, 1.08), (1.55, 1.68), (1.55, 6.32), (0, 6.92)],
    [(4.45, 1.68), (6, 1.08), (6, 6.92), (4.45, 6.32)],
    [(0.16, 0.9), (1.06, 0), (4.94, 0), (5.84, 0.9), (4.24, 1.5), (1.76, 1.5)],
)
_N = (_LEFT, _RIGHT, [(1.85, 4.28), (4.15, 0), (4.15, 3.72), (1.85, 8)])


def add_details(add):
    from .arsia import BAY_CENTRE, _around, _loft, _plate, _template

    centre = _template(BAY_CENTRE)

    # The nameplates bridge the centre seam of the armour courses at x = ±42.6.
    add(
        "markings-plate",
        "Hangar identification plates",
        "bay",
        "carbon",
        _plate(42.58, 42.82, 0, 4.95, centre - 21, centre + 21, 1.25),
        _around(2),
        "The plates attach to the fixed port and starboard armour between the nacelles.",
    )

    # Rotate the text out towards each broadside, keeping +y up in both profiles.
    letters = (_H, _Y, _P, _E, _R, _I, _O, _N)
    gap = 1.35
    widths = [max(x for stroke in letter for x, _ in stroke) for letter in letters]
    offset = -(sum(widths) + gap * (len(letters) - 1)) / 2
    strokes = []
    for letter, width in zip(letters, widths, strict=True):
        for stroke in letter:
            outline = (np.array(stroke) + [offset, -4]) * [0.74, 0.9]
            strokes.append(_loft([(42.81, outline), (43, outline)]))
        offset += width + gap
    name = S.merge(strokes)
    add(
        "markings-arsia",
        "HYPERION hull stencils",
        "bay",
        "bone",
        S.merge(S.place(name, (0, 0, centre), axis=(side, 0, 0)) for side in (-1, 1)),
        note="Pale raised letters identify Hyperion on a broadside approach to the hangar.",
    )
