"""Armoured heat exchangers on the two sloping faces of each Hyperion nacelle."""

from itertools import pairwise

import numpy as np

from .. import solids as S


def _outline(y, half, aft, fore, aft_slope=0, fore_slope=0):
    """Plate outline in (across, station) with opposite corners clipped."""
    cut = min(0.8, half * 0.32)
    ring = np.array([
        (-half, aft + cut), (cut - half, aft), (half, aft),
        (half, fore - cut), (half - cut, fore), (-half, fore),
    ])
    ring[:3, 1] += ring[:3, 0] * aft_slope
    ring[3:, 1] += ring[3:, 0] * fore_slope
    ring[:, 0] += y
    return ring


def _relief(rings):
    from .arsia import _loft

    # Loft out from the face, then cycle (across, station, depth) into pod axes.
    v, f = _loft(rings)
    return v[:, [2, 0, 1]], f


def _panel(y, half, aft, fore, height, recess=None):
    # Each joint is shared with its neighbour. Keep the same slope across the
    # bevel so the narrow dark seam stays parallel even on a trapezoidal plate.
    a, da = aft
    b, db = fore

    def edge(trim):
        return _outline(y, half - trim, a + 0.16 + trim, b - 0.16 - trim, da / half, db / half)

    rim = edge(0)
    rings = [(0.12, rim), (height - 0.21, rim), (height, edge(0.22))]
    if recess is not None:
        # Turn the lip down inside the opening to leave a solid floor below the hatch.
        rings.extend([(height, recess), (0.38, recess)])
    return _relief(rings)


def add_panels(add, pods):
    from .arsia import BANK_WIDTH, POD_KNEE, RADIATOR_BANKS, _radiator_facet

    def both(pieces):
        v, f = _radiator_facet(S.merge(pieces))
        return S.merge([(v, f), (v * [1, -1, 1], f[:, ::-1])])

    # The carbon beds retain the full emitting footprint, including the seams.
    half = BANK_WIDTH / 2
    beds = [S.box(-0.04, 0.16, -half, half, a, b) for a, b in RADIATOR_BANKS]
    headers = [S.box(-0.04, 0.63, -half, half, b, b + 1.3) for _, b in RADIATOR_BANKS]
    shields, ribs, insets = [], [], []
    # Service plate index and internal joints (station, axial offset at +half).
    courses = (
        (1, ((29.4, 1.4),)),
        (1, ((50.8, -1.3), (63.8, 1.05))),
        (0, ((83.2, 1.15), (89.6, -0.8))),
        (1, ((103.6, -1.35), (113.7, -1.2))),
    )
    for (a, b), (service, joints) in zip(RADIATOR_BANKS, courses, strict=True):
        for i, (aft, fore) in enumerate(pairwise([(a, 0), *joints, (b, 0)])):
            if i == service:
                mid = (aft[0] + fore[0]) / 2
                opening = _outline(1.95, 1.32, mid - 1.63, mid + 1.63)
                shields.append(_panel(0, half - 0.09, aft, fore, 1.04, opening))
                seat = _outline(1.95, 1.27, mid - 1.58, mid + 1.58)
                insets.append(_relief([(0.36, seat), (0.48, seat)]))
                ribs.append(S.box(0.46, 0.86, 1, 2.9, mid - 1.27, mid + 1.27))
            elif i == 0:
                ribs.append(_panel(0, half - 0.09, aft, fore, 0.88))
            else:
                shields.append(_panel(0, half - 0.09, aft, fore, 0.76))

        # Interrupt the low side lips at every header to admit the collectors.
        for y in (-half - 0.28, half + 0.28):
            ribs.append(S.box(-0.04, 0.5, y - 0.2, y + 0.2, a, b))

    # Longitudinal armour between the outboard coolant line and the lamp strip.
    insets.append(S.box(-0.04, 0.16, -10.5, -7.8, 20, POD_KNEE))
    joints = ((20, 0), (36, 0.63), (54, 0.63), (77, -0.57), (101, -0.57), (POD_KNEE, 0))
    for aft, fore in pairwise(joints):
        shields.append(_panel(-9.15, 1.26, aft, fore, 0.59))

    add(
        "pod-radiators", "Flush radiator banks", "pods", "carbon", both(beds), pods,
        "The raised plates conduct heat from the carbon beds. Each bank counts its projected emitting area once.",
    )
    add("pod-ribs", "Radiator lips & service covers", "pods", "iron", both(ribs), pods)
    add("radiator-headers", "Radiator service headers", "pods", "copper", both(headers), pods)
    add("radiator-shields", "Bevelled radiator armour", "pods", "basalt", both(shields), pods)
    add("radiator-insets", "Recessed hatch & plate seats", "pods", "shadow", both(insets), pods)
