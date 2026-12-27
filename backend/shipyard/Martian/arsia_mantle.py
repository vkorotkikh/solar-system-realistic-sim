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


def _panel(y, half, aft, fore, height):
    # Each joint is shared with its neighbour. Keep the same slope across the
    # bevel so the narrow dark seam stays parallel even on a trapezoidal plate.
    a, da = aft
    b, db = fore

    def edge(trim):
        return _outline(y, half - trim, a + 0.16 + trim, b - 0.16 - trim, da / half, db / half)

    rim = edge(0)
    rings = [(0.08, rim), (height - 0.21, rim), (height, edge(0.22))]
    return _relief(rings)


# Each pair is (distance across the cheek, fall from the flat), in the 45°
# frame of a radiator. The last facet is tangent to the return over the jets.
ROLL = np.array([(-4, 0), (1, .28), (5, 1.08), (9, 2.53), (12, 4.14), (14.5, 6.03), (15.3, 6.83)])
FLANK_OFFSET = (ROLL[-1, 0] - ROLL[-1, 1]) / np.sqrt(2)


def _section(z):
    """Open on the keel side only. Both ends of the arc bury into the casing."""
    from .arsia import _mantle_edge, _pod_profile

    edge = _mantle_edge(z)
    gap = _pod_profile(z)[-1]
    across, fall = ROLL.T
    radius = edge / np.sqrt(2) - fall
    roll = np.column_stack((radius - across, radius + across)) / np.sqrt(2)
    side = np.array([
        (edge - 4, 3.05), (edge - 4.4, 4.3), (edge - 5.65, 5.65),
        *roll, (-8.1, roll[-1, 1]), (-11.3, 23.5), (-15.4, 17.8),
        (-17.7, gap - 15.8), (-18.64, gap - 19.15),
    ])
    return np.vstack((side[::-1] * [1, -1], side))


def _shell(levels):
    """Loft a continuous bent sheet, including the two transverse end plates."""
    from .arsia import _loft, _pod_profile

    stations = []
    for z, outer, inner in levels:
        face = _section(z)
        ray = face / np.linalg.norm(face, axis=1)[:, None]
        if inner is None:
            # Intersect each radial line with the five supporting planes of
            # the casing. Lap the end plate into it so no seam can see inside.
            x, y = ray[:, 0], abs(ray[:, 1])
            planes = np.column_stack((x, y, x + y, -x, y - x))
            radius = 1 / (planes / _pod_profile(z)).max(axis=1)
            back = np.minimum(radius - .5, np.linalg.norm(face, axis=1) - 1.15)[:, None] * ray
        else:
            back = face + inner * ray
        stations.append((z, np.vstack((face + outer * ray, back[::-1]))))

    # Close the ends across the thickness instead of spanning the arc.
    v, f = _loft(stations)
    count = len(stations[0][1])
    i = np.arange(count // 2 - 1)
    j = count - 1 - i
    cap = np.vstack((np.column_stack((i, j, j-1)), np.column_stack((i, j - 1, i+1))))
    sides = f[:2 * count * (len(levels) - 1)]
    return v, np.vstack((sides, cap, cap[:, ::-1] + len(v) - count))


def _rolled_plate(aft, fore, relief, *, trim=False):
    """Carry the panel joints over the curved lower cheek without flattening it."""
    from .arsia import _loft, _mantle_edge

    sections = []
    for u, fall in (ROLL[1:5] if trim else ROLL[:-1]):
        # Kink the seams at the start of the turn, then sweep them forward.
        t = min((u + 4) / 9, 1)
        a, b = (z + slope * t + .31 * max(u - 5, 0) for z, slope in (aft, fore))
        if trim:
            a += .85 if u in (1, 12) else 0
            b -= .9 if u == 12 else 0
        base = .32 if trim else -.1
        shape = np.array([
            (a + .2, base), (b - .2, base), (b - .2, relief - .19),
            (b - .4, relief), (a + .4, relief), (a + .2, relief - .19),
        ])
        shape[:, 1] -= fall
        sections.append((u, shape))
    v, f = _loft(sections)
    # Cycle (station, depth, across) into the cheek frame.
    z, depth, u = v.T
    h = depth + _mantle_edge(z) / np.sqrt(2)
    return np.column_stack(((h - u) / np.sqrt(2), (h + u) / np.sqrt(2), z)), f


def add_shell(add, pods):
    from .arsia import _plate, _pod_flank

    def mirror(pieces):
        v, f = S.merge(pieces)
        return S.merge([(v, f), (v * [1, -1, 1], f[:, ::-1])])

    def flank(pieces):
        v, f = S.place(S.merge(pieces), turn_deg=90)
        v[:, 1] += _pod_flank(v[:, 2])[1]
        return mirror([(v, f)])

    add("pod-mantle", "Wraparound nacelle armour", "pods", "basalt", _shell([
        (12, 0, None), (13.3, 0, -1.15), (122, 0, -1.15), (130, 0, -1.15),
        (135, 0, -1.15), (136.7, 0, -1.15), (138, 0, None),
    ]), pods, "The two rolled edges seat against the inboard facets of the sealed casing.")
    add("mantle-rails", "Armour edge bands", "pods", "iron", S.merge([
        _shell([(9.9, .03, -1.31), (10.4, .2, -1.44), (13.7, .2, -.16)]),
        _shell([(135.5, .33, -.12), (137.5, .33, -.16), (138.4, .05, -1.39)]),
    ]), pods)
    add("mantle-band", "Ceramic shoulder rim", "pods", "oxide",
        _shell([(130.6, .31, -.16), (135, .31, -.16), (135.3, .31, -.16)]), pods)

    joints = [(14, 0), (25, 1.8), (39, 1.8), (52, 1.9), (66, 1.9),
              (77, -1.7), (93, -2.3), (110, -2.3), (119, -.8), (127, 0)]
    add("mantle-plates", "Rolled cheek plates", "pods", "basalt",
        mirror(_rolled_plate(a, b, .65 if i in (0, 5, 8) else .44)
               for i, (a, b) in enumerate(pairwise(joints))), pods)
    # Three keyed straps lock the break in the plate pattern to the curved
    # shoulder. They sit proud of the primary skin and end above the sill.
    add("mantle-keys", "Cheek plate retainers", "pods", "iron", mirror([
        _rolled_plate((16, 2), (21.5, 1.8), .98, trim=True),
        _rolled_plate((75, -1.7), (79, -1.7), .96, trim=True),
        _rolled_plate((106, -2.3), (114, -2.3), .87, trim=True),
    ]), pods)
    add("mantle-skirts", "Recessed radiator sills", "pods", "carbon",
        flank([_plate(-.19, .26, -2.4, 1.9, 26, 130)]), pods)
    add("mantle-grille", "Radiator sill ribs", "pods", "iron",
        flank(S.box(.19, .44, -3.8, -.94, z, z + .29) for z in range(27, 130, 3)), pods)
    add("pod-codes", "Pod recognition bars", "pods", "bone",
        flank(S.box(-.05, .16, 2.7, 6.9, z, z + 1.1) for z in (46, 49.5, 53)), pods)


def add_panels(add, pods):
    from .arsia import BANK_WIDTH, RADIATOR_BANKS, _radiator_facet

    add_shell(add, pods)

    def both(pieces):
        v, f = _radiator_facet(S.merge(pieces))
        return S.merge([(v, f), (v * [1, -1, 1], f[:, ::-1])])

    # The carbon beds retain the original thermal footprint. The common
    # skin hides the plumbing and breaks the outlines of adjacent banks.
    half = BANK_WIDTH / 2
    beds = [S.box(-.13, .16, -half, half, a, b) for a, b in RADIATOR_BANKS]
    headers = [S.box(-.12, .2, -half, half, b, b + 1.3) for _, b in RADIATOR_BANKS]
    shields, ribs, insets = [], [], []
    joints = [(14, 0), (33, -.32), (57, -.32), (78, 1.5), (89, 1.5),
              (109, -1), (121, -.5), (130, 0)]
    for i, (aft, fore) in enumerate(pairwise(joints)):
        # The low edge joins the first row of curved plates at u = -4.
        cover = _panel(-.65, 3.72, aft, fore, .78 if i in (1, 4) else .54)
        (ribs if i in (3, 6) else shields).append(cover)
    # Long, interrupted belt beneath the lamp stripe.
    insets.append(S.box(-.14, .21, -6.5, -4.48, 14, 130))
    insets.append(S.box(-.15, .155, -4.49, 3.22, 13.5, 130.2))
    for a, b in ((16, 36), (37, 71), (72, 97), (99, 120)):
        ribs.append(S.box(.17, .43, -6.38, -4.73, a, b))

    add(
        "pod-radiators", "Flush radiator banks", "pods", "carbon", both(beds), pods,
        "The raised plates conduct heat from the carbon beds. Each bank counts its projected emitting area once.",
    )
    add("pod-ribs", "Radiator plates & longitudinal guards", "pods", "iron", both(ribs), pods)
    add("radiator-headers", "Radiator service headers", "pods", "copper", both(headers), pods)
    add("radiator-shields", "Bevelled radiator armour", "pods", "basalt", both(shields), pods)
    add("radiator-insets", "Recessed plate seats", "pods", "shadow", both(insets), pods)
