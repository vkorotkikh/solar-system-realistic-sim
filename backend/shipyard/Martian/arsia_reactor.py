"""Hyperion's spherical main reactor and its mounts aft of the hangar."""

import math

from .. import solids as S

CENTRE_Z = 81
RADIUS = 24
WALL = 1.8
CORE_RADIUS = 11.5


def _arc(radius, start=-90, stop=90):
    """All mating surfaces share the same latitude stations, measured from the equator."""
    return [(radius * math.cos(a), radius * math.sin(a))
            for a in map(math.radians, range(start, stop + 1, 9))]


def _pair(profile):
    """Mirror a fitting at the forward pole onto the aft hemisphere."""
    front = S.revolve(profile, 40)
    return S.merge([front, S.place(front, axis=(0, 0, -1))])


def add_details(add):
    from .arsia import BAY_FLOOR, STERN, _around, _case, _station

    # Work about the sphere's centre in ship metres. Applying the plating
    # template's unequal transverse and axial scales would distort the shell.
    def fit(key, label, finish, mesh, places=None, note="", thickness=None):
        add(key, label, "keel", finish, S.place(mesh, (0, 0, CENTRE_Z)), places,
            note, thickness, in_metres=True)

    inside = RADIUS - WALL
    fit(
        "reactor", "Main spherical reactor", "titanium",
        S.revolve(_arc(RADIUS) + _arc(inside)[::-1], 40),
        note="A 48 m spherical casing sits between the stern service cover and the hangar floor.",
        thickness=WALL,
    )
    fit(
        "reactor-core", "Luminous reactor core", "plasma",
        S.revolve(_arc(CORE_RADIUS), 32),
        note="The bright central volume identifies the fictional power source in section.",
    )

    # Eight curved ribs leave the core in view through a lengthwise cut.
    # Both ends seat on the flat ledges of the two inner caps.
    ledge = 16.4
    fit(
        "reactor-caps", "Reactor end caps", "coil",
        _pair([(0, 13.6), (5, 13.6), (6.25, 14.8), (6.25, ledge), (10.6, ledge),
               *_arc(inside, 54, 90)]),
    )
    fit(
        "reactor-ribs", "Arched reactor ribs", "copper",
        _case(*[(z, math.sqrt(18.4**2 - z**2), 0, 1.1, 0.86, 0.32)
                for z in (-ledge, -14, -10, -5, 0, 5, 10, 14, ledge)]),
        _around(8, 22.5),
    )

    # The belt wraps the casing, with a flat shoulder for each diagonal frame.
    seat = RADIUS * math.sin(math.radians(9))
    fit(
        "reactor-belt", "Equatorial support belt", "carbon",
        S.revolve([*_arc(RADIUS, -9, 9)[::-1], (26, -seat), (26.4, -2.8),
                   (26.4, 2.8), (26, seat)], 40),
    )
    fit(
        "reactor-bands", "Reactor casing bands", "copper",
        S.merge([
            S.revolve([(26.4, -1), (26.85, -1), (26.85, 1), (26.4, 1)], 40),
            _pair(_arc(RADIUS + 0.88, 27, 36) + _arc(RADIUS, 27, 36)[::-1]),
        ]),
    )

    # The two bulkheads are different distances from the equator. Land each
    # frame and service connection on the actual inner face of its bulkhead.
    frames, sockets, lines = [], [], []
    for face, direction in ((_station(STERN + 5), -1), (BAY_FLOOR - 1, 1)):
        end = abs(face - CENTRE_Z)

        def mounted(mesh):
            return S.place(mesh, axis=(0, 0, direction))

        frames.append(mounted(_case(
            (seat, 25, 0, 0.82, 1.6, 0.4),
            (6, 25.6, 0, 0.95, 1.6, 0.4),
            (end - 2.6, 20.5, 0, 1.1, 1.65, 0.48),
            (end - 1.3, 20.5, 0, 2, 2.8, 0.7),
            (end, 20.5, 0, 2, 2.8, 0.7),
        )))
        sockets.append(mounted(S.revolve([
            *_arc(RADIUS, 63, 90)[::-1], (8.5, 25), (4.5, 25),
            (4.5, end - 1), (8.5, end - 1), (8.5, end), (0, end),
        ], 40)))
        lines.append(mounted(S.tube((6.5, 0, 25), (6.5, 0, end - 1), 0.54, n_around=10)))

    fit(
        "reactor-cradle", "Reactor cradle", "iron", S.merge(frames), _around(4, 45),
        "Four pairs of splayed arms brace the equatorial belt against the cover and the deck.",
    )
    fit("reactor-sockets", "Polar service connections", "basalt", S.merge(sockets))
    fit("reactor-lines", "Reactor service lines", "brass", S.merge(lines), _around(8))
