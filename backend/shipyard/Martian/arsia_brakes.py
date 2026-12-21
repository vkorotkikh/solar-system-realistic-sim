"""Four recessed braking engines on the forward ends of the diagonal drive struts."""

import math

import numpy as np

from .. import solids as S

# The side elevation shows one of two equal transverse offsets. The true cant is
# larger, so use the axial projection when converting braking force to drive load.
CANT_DEG = 12
SLOPE = math.sqrt(2) * math.tan(math.radians(CANT_DEG))
COS = 1 / math.hypot(1, SLOPE)
BRAKES = {
    "projectedCantDeg": CANT_DEG,
    "axialFraction": COS,
    "exitRadiusM": 1.55,
    "shutterTravelM": 1.94,
    "travelSeconds": 1.2,
    "maxG": 3,
}

# In a shoulder's radial section, X points out and Z towards the bow. The
# nozzle frame has its origin on the lip and its Z axis along the exhaust.
MOUTH = np.array([43., 283.])
AXIS = COS * np.array([SLOPE, 1])
ACROSS = COS * np.array([1, -SLOPE])
WELL_X, WELL_Y, FLOOR = 2.2, 4.05, -1.2


def _socket():
    """Original external socket rings in metres, including the raked front face."""
    from .arsia import BEAM_SCALE, _oct, _station

    return [(_station(z), BEAM_SCALE * _oct(x, 0, w, h, c)) for z, x, w, h, c in (
        (230, 35, 7.7, 8.2, 4.2), (235, 34.2, 8.2, 8.3, 4.1), (240, 30.5, 4.2, 6.5, 2.7))]


def _face_depth(x):
    """Intersection with the outer bevel, measured along the nozzle axis."""
    a, b = (np.array([ring[0, 0], z]) - MOUTH for z, ring in _socket()[1:])
    slope = ((b - a) @ AXIS) / ((b - a) @ ACROSS)
    return a @ AXIS + (x - a @ ACROSS) * slope


def shoulder_cap():
    """Retain the original octagon and cut a blind, canted well across the front bevel."""
    from .arsia import _loft

    rings = _socket()
    parts = [_loft(rings[:2])]
    # Retain both chamfered cheeks outside the tracks.
    for sign in (-1, 1):
        cheek = []
        for z, ring in rings[1:]:
            xy = np.vstack(([ring[0, 0], WELL_Y], ring[:4], [ring[3, 0], WELL_Y]))
            cheek.append((z, xy[::sign] * [1, sign]))
        parts.append(_loft(cheek))

    # Between the cheeks, extrude three convex XZ profiles along -Y. The two
    # jambs meet the same inclined plane as the shutters. The floor stops
    # short of the socket's aft section and the thrust web behind it.
    def strip(*points):
        v, f = _loft([(-WELL_Y, points), (WELL_Y, points)])
        parts.append((v[:, [0, 2, 1]] * [1, -1, 1], f))

    _, (z0, root), (z1, tip) = rings
    foot, back, front = [], [], []
    for x in (-WELL_X, WELL_X):
        start = MOUTH + x * ACROSS
        foot.append(start + AXIS * (z0 - start[1]) / COS)
        back.append(start + AXIS * FLOOR)
        front.append(start + AXIS * _face_depth(x))
    strip(foot[1], (root[0, 0], z0), front[1])
    strip(foot[0], foot[1], back[1], back[0])
    strip((root[3, 0], z0), foot[0], front[0], (tip[0, 0], z1), (tip[3, 0], z1))
    return S.merge(parts)


def add_details(add):
    from .arsia import _loft, _radial, _ring

    # Preserve each mouth as the mesh pivot for animation and plume emission.
    offset = MOUTH[0] / math.sqrt(2)
    sites = [(x * offset, y * offset, MOUTH[1], angle)
             for x, y, angle in ((1, 1, 45), (-1, 1, 135), (-1, -1, 225), (1, -1, 315))]

    def fit(key, label, finish, pieces, note=""):
        mesh = S.place(S.merge(pieces), axis=(SLOPE, 0, 1))
        add("brake-" + key, label, "arms", finish, mesh, sites, note, in_metres=True)

    # The bell seats directly on the socket floor. Keep its hot face independent
    # of the four main drives and of the reactor cutaway.
    r = BRAKES["exitRadiusM"]
    fit("exit", "Braking engine throat", "brake", [_ring(.69, .69, FLOOR, -1.1, 24)],
        "Four canted engines brake the ship without turning. Opposed shoulders cancel lateral thrust.")
    fit("bell", "Recessed magnetic brake nozzle", "shadow", [
        S.revolve([(.69, FLOOR), (1.84, FLOOR), (1.84, -.16), (r, -.16), (.69, -1.07)], 24)
    ])
    fit("liner", "Braking nozzle lip", "titanium", [
        S.revolve([(r, -.16), (1.84, -.16), (1.84, -.07), (1.77, 0), (r, 0)], 24),
        _radial(S.box(1.79, 1.93, -.075, .075, -.28, -.03), 12),
    ])
    fit("windings", "Brake focusing windings", "coil", [
        _ring(.93, .12, -.92, -.86, 24), _ring(1.32, .12, -.51, -.45, 24),
    ])

    # Negative offsets run into the socket, keeping even the raised stripes
    # below the original armour line. Y is tangential to the spine. Both
    # sliding leaves stay in this plane over their full stroke.
    def inset(mesh):
        v, f = mesh
        v[:, 2] += _face_depth(v[:, 0])
        return v, f

    sides = (-1, 1)
    fit("rails", "Brake shutter guides", "iron", [
        inset(S.box(s * 2.06 - .14, s * 2.06 + .14, -WELL_Y, WELL_Y, -.31, -.03)) for s in sides
    ])
    fit("lamps", "Brake interlock indicators", "lamp", [
        inset(S.box(s * 2.06 - .05, s * 2.06 + .05, t * 2.9 - .32, t * 2.9 + .32, -.03, -.01))
        for s in sides for t in sides
    ])
    # Fixed armour overlaps the sliding leaves. This hides the tracks at
    # rest and receives both leaves under the skin when the nozzle fires.
    fit("pockets", "Brake shutter pockets", "basalt", [
        inset(S.box(-1.92, 1.92, s * 2.91 - 1.14, s * 2.91 + 1.14, -.10, 0)) for s in sides
    ])
    fit("saddle", "Brake thrust frame", "carbon", [
        S.box(-WELL_X, WELL_X, s * 3 - 1.05, s * 3 + 1.05, FLOOR, -.04) for s in sides
    ])
    for sign, side in zip(sides, ("left", "right"), strict=True):
        def panel(inset):
            w, h = 1.89 - inset, 1.88 - inset
            return sign * np.array([(w, inset), (w, h - .09), (w - .09, h),
                                    (.09 - w, h), (-w, h - .09), (-w, inset)])

        key = "door-" + side
        fit(key, "Brake shutter · " + side, "basalt", [
            inset(_loft([(-.36, panel(0)), (-.23, panel(0)), (-.17, panel(.06))])),
        ], "Armoured leaves slide apart before ignition and close only after shutdown.")
        fit(key + "-trim", "Brake shutter safety stripe", "oxide", [
            inset(S.box(-1.68, 1.68, sign * .33 - .10, sign * .33 + .10, -.17, -.14)),
            inset(S.box(-.77, .77, sign * 1.68 - .05, sign * 1.68 + .05, -.17, -.14)),
        ])
