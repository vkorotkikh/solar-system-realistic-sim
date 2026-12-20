"""Tangential manoeuvring jets on the aft nacelle flanks."""

from .. import solids as S


def add_details(add):
    from .arsia import POD_SITES, _case, _pod_flank

    # Centre the opposed banks on the ceramic band between the raked
    # exhaust collar and the shutter tracks at station 26.
    pods = [(x, y, z, angle + 45) for x, y, z, angle in POD_SITES]
    level = 22.6
    x, width = _pod_flank(level)

    def flanks(mesh, offsets=(0,)):
        return S.merge(
            S.place(mesh, (x + dx, side * width, level), axis=(0, side, 0))
            for side in (-1, 1)
            for dx in offsets
        )

    saddle = _case(
        (-0.72, 0, 0, 7.1, 2.8, 0.96),
        (0.35, 0, 0, 7.1, 2.8, 0.96),
        (0.53, 0, 0, 6.87, 2.57, 0.83),
    )
    add(
        "jets-saddles",
        "Aft manoeuvring jet saddles",
        "pods",
        "carbon",
        flanks(saddle),
        pods,
        "Opposed banks sit across the ceramic collar on each nacelle. Diagonally opposite banks can pair for roll.",
    )

    # A chamfered sleeve surrounds each recessed, flared exhaust. Its lip
    # stays level with the adjacent armour tracks, clear of the blade roots.
    offsets = (-4.5, 0, 4.5)
    sleeve = S.revolve([(1.56, 0.5), (1.98, 0.5), (1.98, 0.93), (1.8, 1.17), (1.56, 1.17)], 8)
    throat = S.revolve([(0, 0.49), (1.56, 0.49), (1.56, 1.17), (0.92, 0.6), (0, 0.6)], 8)
    add(
        "jets-sleeves",
        "Jet heat shields",
        "pods",
        "iron",
        flanks(sleeve, offsets),
        pods,
        "Replaceable octagonal sleeves shield the nacelle plating around each exhaust.",
    )
    add(
        "jets-throats",
        "Lateral jet throats",
        "pods",
        "shadow",
        flanks(throat, offsets),
        pods,
        "Three jets per bank exhaust tangentially for attitude control. "
        "The flight model applies the net steering torque and tracks jet water use.",
    )
