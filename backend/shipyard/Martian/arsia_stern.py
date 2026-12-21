"""Aft telemetry probes on Hyperion's recessed reactor cover."""

from .. import solids as S


def add_probes(add):
    from .arsia import BEAM_SCALE, STERN, _around, _station

    # The inner feet sit between the hub rings, the outer ones to one
    # side of the paired service sockets. Opposite probes share a length.
    feet, stems, tips = [], [], []
    for x, y, step, horizontal, vertical in (
        (10.3, 1.6, 4, 9.8, 8.2),
        (31.4, -9.4, 1, 6.6, 9.4),
    ):
        seat = _station(STERN + step)

        def mounted(profile, turn):
            # Rake outward 1 in 12, keeping the feet flush with the plate.
            v, f = S.revolve(profile, 6)
            v[:, 0] += x * BEAM_SCALE - v[:, 2] / 12
            v[:, 1] += y * BEAM_SCALE
            v[:, 2] += seat
            return S.place((v, f), turn_deg=turn)

        for angle, end in ((0, -horizontal), (90, -vertical)):
            feet.append(mounted([(0, -.9), (.2, -.9), (.47, -.26), (.47, 0), (0, 0)], angle))
            stems.append(mounted([(0, end + .3), (.1, end + .3), (.16, -.9), (0, -.9)], angle))
            tips.append(mounted([(0, end), (.14, end), (.18, end + .3), (0, end + .3)], angle))

    pair = _around(2)
    add("stern-probe-feet", "Aft probe mounts", "keel", "copper", S.merge(feet), pair, in_metres=True)
    add("stern-probes", "Aft telemetry probes", "keel", "titanium", S.merge(stems), pair, in_metres=True)
    add("stern-probe-tips", "Aft probe markers", "keel", "signal", S.merge(tips), pair, in_metres=True)
