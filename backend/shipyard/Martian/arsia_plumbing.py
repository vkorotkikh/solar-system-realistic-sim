"""Water transfer lines along the two chamfers of each thrust bulkhead."""

from .. import solids as S


def add_details(add):
    from .arsia import _around, _case

    corners = _around(4, 45)

    def pair(pieces):
        # Across the trough, out of the trough, along the shoulder. Follow the
        # 0.22 rake of the strut and the taper from the pod to the tower socket.
        v, f = S.place(S.merge(pieces), turn_deg=-45)
        v[:, 0] += 58.3 - 0.22 * (v[:, 2] - 150)
        v[:, 1] += 9.3 - 0.012 * (v[:, 2] - 150)
        return S.merge([(v, f), (v * [1, -1, 1], f[:, ::-1])])

    # Interrupt the channel walls at the armoured strut sleeve. Both hollow
    # lines continue through it, between the two terminal blocks.
    channel = (
        (-1.41, 1.41, -0.74, -0.53),
        (-1.7, -1.41, -2.5, 0.57),
        (1.41, 1.7, -2.5, 0.57),
    )
    add(
        "plumbing-channels",
        "Recessed transfer channels",
        "arms",
        "shadow",
        pair(S.box(*section, a, b) for a, b in ((152, 185), (193, 230)) for section in channel),
        corners,
        "The raised edges shield each transfer run between the flank plates and the shoulder crown.",
    )
    axes = (-0.7, 0.7)
    add(
        "plumbing-lines",
        "Water feed & return lines",
        "arms",
        "iron",
        pair(S.tube((u, 0, 151), (u, 0, 231), 0.42, wall_t=0.06, n_around=8) for u in axes),
        corners,
        "Paired lines connect the pod manifold to the transfer trunk. The flight model draws from each tank directly.",
    )
    add(
        "plumbing-unions",
        "Transfer line unions",
        "arms",
        "copper",
        pair(
            S.tube((u, 0, a), (u, 0, b), 0.56, wall_t=0.16, n_around=6)
            for u in axes for a, b in ((151.97, 153.3), (228.7, 230.03))
        ),
        corners,
        "A pair of hex couplings at each end allows the isolated lines to be removed.",
    )
    add(
        "plumbing-anchors",
        "Terminal blocks & pipe restraints",
        "arms",
        "basalt",
        pair([
            *[_case((a, 0, -0.53, 1.96, 1.36, 0.49), (b, 0, -0.53, 1.96, 1.36, 0.49))
              for a, b in ((150.3, 152), (230, 232))],
            *[S.box(-1.66, 1.66, 0.41, 0.77, z, z + 0.86) for z in (164.5, 176, 204, 216.5)],
        ]),
        corners,
        "Terminal blocks anchor the ends. Intermediate saddles restrain the lines across each exposed span.",
    )
