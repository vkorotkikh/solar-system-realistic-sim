"""Service runs and approach marks on Hyperion's ventral entrance."""

from .. import solids as S


def add_details(add):
    from .arsia import BAY_SILL, DOOR_BARS, FRAME_AFT, FRAME_FORE, _case, _plate

    # Same +X template as bay-frame. The outer face is at 42.6, beyond
    # the moving locking bars at 42.0. Keep the orange jamb stripes clear.
    jambs = [(x, 0, 0, 270) for x in (-19.4, 19.4)]
    # Each service hatch lines up with a transverse brace on the closed leaf.
    stations = DOOR_BARS
    spans = [(a + 0.96, b - 0.96) for a, b in zip(stations, stations[1:])]
    add(
        "access-guards",
        "Jamb service channels",
        "bay",
        "shadow",
        S.merge([
            _plate(42.6, 42.68, 0, 0.55, stations[0] - 1.08, stations[-1] + 1.08, 0.2),
            *[S.box(42.68, 42.98, y - 0.05, y + 0.05, a, b)
              for a, b in spans for y in (-0.49, 0.49)],
        ]),
        jambs,
        "Raised lips protect the paired pressure lines along the outside of each jamb.",
    )
    add(
        "access-lines",
        "Hangar seal lines",
        "bay",
        "titanium",
        S.merge(
            S.tube((42.81, y, a), (42.81, y, b), 0.10, wall_t=0.012, n_around=8)
            for a, b in spans for y in (-0.18, 0.18)
        ),
        jambs,
        "Supply and return lines connect the inflatable door seal to its service valves.",
    )
    cover = _case(
        (42.68, 0, 0, 0.96, 0.49, 0.17),
        (42.95, 0, 0, 0.96, 0.49, 0.17),
        (43.03, 0, 0, 0.88, 0.41, 0.12),
    )
    add(
        "access-hatches",
        "Seal valve covers",
        "bay",
        "basalt",
        S.merge(S.place(cover, (0, 0, z), (1, 0, 0)) for z in stations),
        jambs,
        "Bevelled covers give access to each valve without removing the armoured door leaves.",
    )
    add(
        "access-latches",
        "Valve cover latches",
        "bay",
        "oxide",
        S.merge(
            S.box(43.03, 43.09, -0.22, 0.22, z + dz - 0.09, z + dz + 0.09)
            for z in stations for dz in (-0.56, 0.56)
        ),
        jambs,
        "Two captive latches retain each removable valve cover.",
    )

    marks = []
    for z in (FRAME_AFT + 0.56, FRAME_FORE - 0.55):
        for y in (-14, 14):
            marks.append(_plate(42.6, 42.65, y, 0.27, z - 0.36, z + 0.36, 0.06))
        # Opposed chevrons bracket the door seam, even with both leaves retracted.
        for side in (-1, 1):
            for start in (z - 0.39, z):
                v, f = S.box(42.6, 42.65, -0.44, 0.44, start, start + 0.39)
                v[:, 1] += side * (0.55 + 2.7 * abs(v[:, 2] - z))
                marks.append((v, f))
    add(
        "access-guides",
        "Berth alignment marks",
        "bay",
        "bone",
        S.merge(marks),
        [(0, 0, 0, 270)],
        "The chevrons mark the berth centreline. Short bars align with the deck and overhead lights.",
    )

    # Two groups of four transverse strips straddle the seam. Attach a half
    # to each leaf, clear of the sliding bolts at 6-unit intervals. The glass
    # stays below the outer face of the locks even when the doors retract.
    ventral = [(0, 0, 0, 270)]
    strips = [
        (side * 1.49, BAY_SILL + lock + offset)
        for lock in (14.55, 44.55)
        for offset in (-3, -1, 1, 3)
        for side in (-1, 1)
    ]
    add("door-lamp-seats", "Hangar door lamp sockets", "bay", "shadow",
        S.merge(_plate(41.69, 41.8, y, 1.45, z - .36, z + .36, .12) for y, z in strips), ventral)
    add("door-lights", "Hangar door alignment lights", "bay", "lamp",
        S.merge(_plate(41.8, 41.95, y, 1.38, z - .22, z + .22, .08) for y, z in strips), ventral,
        "The paired bars meet along the seam when both leaves are closed.")

    # Eight shorter lamps across each threshold flank the painted chevrons.
    # Longitudinal triplets on the cheeks mark the two ends of the run.
    # Unlike the seam bars these remain on station with the bay open.
    fixed = [
        (42.6, side * (2.47 + 1.18 * i), z, .25, .4)
        for side in (-1, 1) for i in range(4)
        for z in (FRAME_AFT + .55, FRAME_FORE - .55)
    ]
    # Bridge off the raised pipe guards, above the swept volume of the locks.
    seats = []
    for side in (-1, 1):
        for i, (a, b) in enumerate(spans):
            z = (a + b) / 2
            h = 2.06 if i in (1, 4) else .8
            seats.append(_plate(42.16, 42.26, side * 22.64, 1.38, z - h, z + h, .12))
            if i in (1, 4):
                fixed.extend((42.26, side * y, (a + b) / 2, .16, 1.82) for y in (22.3, 22.94, 23.58))
            else:
                fixed.append((42.26, side * 22.94, (a + b) / 2, .19, .56))
    add("apron-seats", "Approach light recesses", "bay", "shadow",
        S.merge(seats + [_plate(x - .01, x + .09, y, w + .11, z - h - .1, z + h + .1, .09)
                for x, y, z, w, h in fixed]), ventral)
    add("apron-lights", "Fixed approach light banks", "bay", "lamp",
        S.merge(_plate(x + .09, x + .2, y, w, z - h, z + h, .055)
                for x, y, z, w, h in fixed), ventral,
        "White lamps trace the two thresholds and the edges of the clear approach lane.")
