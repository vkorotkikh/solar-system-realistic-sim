"""Attitude jets on the four aft nacelles and two rings bracketing the main batteries."""

import numpy as np

from .. import solids as S


def add_details(add):
    from .arsia import AFT_JET_Z, FORK_JET_Z, POD_SITES, WAIST_JET_Z, _around, _case, _pod_flank, _pod_profile

    # Centre the opposed banks on the ceramic band between the raked
    # exhaust collar and the shutter tracks at station 26.
    pods = [(x, y, z, angle + 45) for x, y, z, angle in POD_SITES]
    level = AFT_JET_Z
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
    # Follow the narrowing shell under each saddle while the three exhausts
    # on its outer face stay parallel and level with the collar.
    saddles = flanks(saddle)
    v, _ = saddles
    feet = np.abs(v[:, 1]) < width
    v[feet, 1] = np.sign(v[feet, 1]) * (_pod_profile(v[feet, 2])[1] - 0.42)
    add(
        "jets-saddles",
        "Aft manoeuvring jet saddles",
        "pods",
        "carbon",
        saddles,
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
        "The flight model applies the net steering torque and tracks CO₂ consumption.",
    )

    # The diagonal straps have room for a transverse row. On the narrower
    # nose fins turn the row lengthwise and deepen its foot into the taper.
    corners = _around(4, 45)
    scale = .65
    collar = S.revolve([(1.56, .5), (1.98, .5), (1.8, 1.17), (1.56, 1.17)], 8)
    fin_saddle = _case(
        (-3.6, 0, 0, 6.7, 2.4, .88),
        (.35, 0, 0, 7.1, 2.8, .96),
        (.53, 0, 0, 6.87, 2.57, .83),
    )

    def bank(name, label, station, radius, base, turn, note):
        def radial(mesh, spacing=(0,)):
            v, f = mesh
            return S.merge(
                S.place((v * scale, f),
                        (radius, dy * scale, station) if turn else (radius, 0, station + dy * scale),
                        axis=(1, 0, 0), turn_deg=turn)
                for dy in spacing
            )

        add(name + "-saddles", label + " jet saddles", "hull", "carbon", radial(base), corners, note)
        add(name + "-sleeves", label + " jet heat shields", "hull", "titanium", radial(collar, offsets), corners)
        add(name + "-throats", label + " jet throats", "hull", "shadow", radial(throat, offsets), corners,
            "Two rings share the pitch and yaw load equally, opposing the aft nacelle jets.")

    bank("waist-jets", "Waist", WAIST_JET_Z, 30.45 + .72 * scale, saddle, 90,
         "Four radial triples sit between the straps on the diagonal longerons behind the railgun bearings.")
    bank("fork-jets", "Bow fin", FORK_JET_Z, 30, fin_saddle, 0,
         "Four lengthwise triples form a second X on the fork fins beyond the shoulder shielding.")
