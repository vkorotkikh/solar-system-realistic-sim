"""Four recessed braking engines on the forward ends of the diagonal drive struts."""

import math

import numpy as np

from .. import solids as S

# The side elevation shows one of two equal transverse offsets. The true cant is
# larger, so use the axial projection when converting braking force to drive load.
CANT_DEG = 12
SLOPE = math.sqrt(2) * math.tan(math.radians(CANT_DEG))
BRAKES = {
    "projectedCantDeg": CANT_DEG,
    "axialFraction": 1 / math.hypot(1, SLOPE),
    "exitRadiusM": 6,
    "shutterTravelM": 7,
    "travelSeconds": 1.2,
    "maxG": 3,
}


def add_details(add):
    from .arsia import _case, _loft, _radial, _ring

    # Every piece shares the mouth centre as its pivot. In a strut's frame X
    # points radially out, Y runs along the door tracks, Z points to the bow.
    # Only the pitch is baked into the vertices. The four yaw rotations remain
    # on the mesh instances for both the flight and inspection animations.
    offset = 50 / math.sqrt(2)
    sites = [(x * offset, y * offset, 289, angle)
             for x, y, angle in ((1, 1, 45), (-1, 1, 135), (-1, -1, 225), (1, -1, 315))]

    def fit(key, label, finish, pieces, note=""):
        mesh = S.place(S.merge(pieces), axis=(SLOPE, 0, 1))
        add("brake-" + key, label, "arms", finish, mesh, sites, note, in_metres=True)

    # The buried end narrows into the web, leaving a pair of side cheeks which
    # spread the load around the existing pipes. Stop short of the flared bore.
    sides = (-1, 1)
    fit("saddle", "Shoulder brake thrust frame", "carbon", [
        _case((-43, 0, 0, 4.2, 10, 2), (-37, 0, 0, 6.3, 12.9, 3.1),
              (-16, 0, 0, 7.4, 12.9, 3.1), (-10, 0, 0, 8, 10.6, 3.1),
              (-6, 0, 0, 8, 10.6, 3.1)),
        _case((-6, 0, 0, 8, 10.6, 3.1), (-1.5, 0, 0, 8, 10.6, 3.1),
              (-.4, 0, 0, 7.6, 10.2, 3.1), wall=1.35),
    ], "Four independent braking engines feed their loads into the drive struts. "
       "The paired transverse components cancel, leaving net thrust toward the stern.")
    fit("cheeks", "Brake service panels", "basalt", [
        _case((z, 0, s * 12.96, 3.2, .14, .12), (z + 8.7, 0, s * 12.96, 3.2, .14, .12))
        for s in sides for z in (-35.6, -25.8)
    ])
    fit("bands", "Brake collar & thrust straps", "oxide", [
        _case((-9.6, 0, 0, 8.13, 10.73, 3.1), (-8.3, 0, 0, 8.13, 10.73, 3.1), wall=.25),
        *[S.box(-3.25, 3.25, s * 12.94 - .1, s * 12.94 + .1, -36.5, -35.8) for s in sides],
    ])
    fit("ribs", "Brake heat exchanger fins", "iron", [
        S.box(-2.6, 2.6, s * 13.14 - .13, s * 13.14 + .13, z, z + .35)
        for s in sides for z in range(-25, -17)
    ])

    # The aperture stays dark at rest. Its own material keeps the hot face
    # independent from both the main drive setting and the reactor cutaway.
    r = BRAKES["exitRadiusM"]
    fit("exit", "Braking engine throat", "brake", [_ring(2.55, 2.55, -6.05, -5.85, 24)])
    fit("bell", "Recessed magnetic brake nozzle", "shadow", [
        S.revolve([(2.54, -6), (6.45, -6), (6.45, -.3), (r, -.3), (3.3, -3.9), (2.54, -5.35)], 24)
    ])
    fit("liner", "Braking nozzle lip", "titanium", [
        S.revolve([(r, -.3), (6.62, -.3), (6.62, -.12), (6.47, 0), (r, 0)], 24),
        _radial(S.box(6.38, 6.94, -.22, .22, -.45, .03), 12),
    ])
    fit("windings", "Brake focusing windings", "coil", [
        _ring(3.6, .35, -3.93, -3.67, 24), _ring(4.94, .31, -2.04, -1.81, 24),
    ])

    # The leaves slide in their own plane just above the nozzle rim. Their
    # guides stay fixed above and below the opening, clear of expanding gas.
    fit("rails", "Brake shutter guides", "iron", [
        S.box(s * 7.13 - .27, s * 7.13 + .27, -10.2, 10.2, -.55, .6) for s in sides
    ])
    fit("lamps", "Brake interlock indicators", "lamp", [
        S.box(s * 7.13 - .11, s * 7.13 + .11, t * 7.5 - .55, t * 7.5 + .55, .59, .66)
        for s in sides for t in sides
    ])
    for sign, side in zip(sides, ("left", "right"), strict=True):
        # Chamfer only the outer corners so the two leaves meet across the lip.
        def panel(inset):
            w, h = 6.72 - inset, 6.72 - inset
            outline = np.array([(w, .03 + inset), (w, h - 3.4), (w - 3.4, h),
                                (3.4 - w, h), (-w, h - 3.4), (-w, .03 + inset)])
            return outline * sign

        key = "door-" + side
        fit(key, "Brake shutter · " + side, "basalt", [
            _loft([(.16, panel(0)), (.48, panel(0)), (.68, panel(.21))]),
        ], "Armoured leaves slide apart before ignition and close only after shutdown.")
        fit(key + "-trim", "Brake shutter safety stripe", "oxide", [
            S.box(-5.9, 5.9, sign * 1.1 - .34, sign * 1.1 + .34, .67, .74),
            S.box(-2.68, 2.68, sign * 5.9 - .16, sign * 5.9 + .16, .67, .74),
        ])
