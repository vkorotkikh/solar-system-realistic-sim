"""Armoured heat exchangers on the two sloping faces of each Hyperion nacelle."""

from itertools import pairwise

import numpy as np

from .. import solids as S


def _outline(lo, hi, aft, fore, trim=0):
    """Clip opposite corners. Each transverse joint follows z = station + slope * v."""
    lo, hi = lo + trim, hi - trim
    cut = min(1.1, (hi - lo) * 0.18)
    a, da = aft
    b, db = fore
    a, b = a + trim, b - trim
    ring = np.array([
        (lo, a + cut), (lo + cut, a), (hi, a),
        (hi, b - cut), (hi - cut, b), (lo, b),
    ])
    ring[:3, 1] += ring[:3, 0] * da
    ring[3:, 1] += ring[3:, 0] * db
    return ring


def _relief(rings):
    from .arsia import _loft

    # Loft out from the face, then cycle (across, station, depth) into pod axes.
    v, f = _loft(rings)
    return v[:, [2, 0, 1]], f


def add_panels(add, pods):
    from .arsia import BANK_WIDTH, RADIATOR_BANKS, _radiator_facet

    def both(pieces):
        v, f = _radiator_facet(S.merge(pieces))
        return S.merge([(v, f), (v * [1, -1, 1], f[:, ::-1])])

    # Carbon beds extend under the seams. The ends of each buried header
    # meet the two collectors in arsia_cooling.
    half = BANK_WIDTH / 2
    beds = [S.box(-0.04, 0.16, -half, half, a, b) for a, b in RADIATOR_BANKS]
    headers = [S.box(-0.32, 0.22, -half, half, b, b + 1.3) for _, b in RADIATOR_BANKS]
    shields, ribs, insets = [], [], []

    def plate(parts, lo, hi, aft, fore, height, hatch=None):
        # Shared cuts give even seam widths across the changes in course.
        rim = _outline(lo, hi, aft, fore, 0.16)
        face = _outline(lo, hi, aft, fore, 0.46)
        rings = [(-0.05, rim), (height - 0.24, rim), (height, face)]
        if hatch:
            v, z, width, length = hatch
            edges = (v - width / 2, v + width / 2, (z - length / 2, 0), (z + length / 2, 0))
            # Turn the lip back down to a recessed carbon gasket. Sink the
            # removable iron cover below the surrounding bevel.
            hole = _outline(*edges)
            rings.extend([(height, hole), (0.29, hole)])
            seal = _outline(*edges, 0.04)
            insets.append(_relief([(0.27, seal), (0.39, seal)]))
            ribs.append(_relief([
                (0.37, _outline(*edges, 0.31)), (height - 0.13, _outline(*edges, 0.46)),
            ]))
        parts.append(_relief(rings))

    # Broad carbon covers follow the supply side. Offset their joints from
    # the heavier plates below so no seam crosses the whole cheek.
    aft, fore = (18, 0), (121, 0)
    joints = (aft, (36, 0.42), (49, -0.32), (67, -0.32), (83, 0.48), (100, 0.36), (108, -0.25), fore)
    heights = (0.58, 0.49, 0.55, 0.44, 0.56, 0.48, 0.58)
    for (a, b), height in zip(pairwise(joints), heights, strict=True):
        plate(insets, -10.55, -4.3, a, b, height)

    # Taller shields run down to the roll. Split their neighbours at different
    # levels, stepping the joints round the four access hatches.
    top, bottom = -4.3, 10.3
    a, b, c, d, e, f = (29, -0.34), (41, 0.34), (60, -0.16), (76, 0.36), (91, 0.18), (106, -0.36)
    plate(shields, top, 2.3, aft, a, 0.79)
    plate(ribs, 2.3, bottom, aft, a, 0.92)
    plate(shields, top, bottom, a, b, 1.14, (5.2, 34.5, 4.2, 5.4))

    split = (50, 0.36)
    plate(shields, top, 4.9, b, split, 0.83)
    plate(ribs, top, 4.9, split, c, 0.97)
    plate(shields, 4.9, bottom, b, c, 0.78)

    split = (68, -0.28)
    plate(shields, top, 1.7, c, d, 1.02, (-1.3, 66.4, 3.1, 6.8))
    plate(shields, 1.7, bottom, c, split, 0.85)
    plate(ribs, 1.7, bottom, split, d, 0.97)
    plate(shields, top, bottom, d, e, 1.17, (3.7, 85.6, 5.4, 3.8))

    plate(ribs, top, 5.0, e, f, 0.91)
    plate(shields, 5.0, bottom, e, f, 0.74)
    plate(shields, top, 0.6, f, fore, 0.82)
    plate(shields, 0.6, bottom, f, fore, 1.04, (5.9, 111, 3.5, 5.7))

    add(
        "pod-radiators", "Flush radiator banks", "pods", "carbon", both(beds), pods,
        "The raised plates conduct heat from the carbon beds. Each bank counts its projected emitting area once.",
    )
    add("pod-ribs", "Radiator armour & service covers", "pods", "iron", both(ribs), pods)
    add("radiator-headers", "Radiator service headers", "pods", "copper", both(headers), pods)
    add("radiator-shields", "Bevelled radiator armour", "pods", "basalt", both(shields), pods)
    add("radiator-insets", "Carbon supply covers & hatch seals", "pods", "carbon", both(insets), pods)
