"""Four recessed braking engines on the forward ends of the diagonal drive struts."""

import math

import numpy as np

from .. import solids as S

# The side elevation shows one of two equal transverse offsets. The true cant is
# larger, so use the axial projection when converting braking force to drive load.
# Ten degrees is the least whole degree that keeps each exhaust outboard of the
# waist steering plumes. The hull alone would allow about half of that.
CANT_DEG = 10
SLOPE = math.sqrt(2) * math.tan(math.radians(CANT_DEG))
COS = 1 / math.hypot(1, SLOPE)
BRAKES = {
    "projectedCantDeg": CANT_DEG,
    "axialFraction": COS,
    "exitRadiusM": 2.1,
    "shutterTravelM": 2.45,
    "travelSeconds": 1.2,
    "maxG": 2,  # Fixed axial force rated at full tanks with crew and Kite aboard.
}

# A magnetic nozzle holds at most the pressure of its field, B²/2μ₀. A 5:1
# expansion gives a monatomic plasma a thrust coefficient of 1.54. The throat
# field is the assumption that sets the rating.
THROAT_RADIUS, THROAT_FIELD_T, THRUST_COEFFICIENT = .935, 38, 1.54
# Fictional upgrades inside the original 26 T sockets. The bell rating
# covers local heat transfer to the ship's shared nozzle coolant circuit.
WINDING_LIMIT_A_M2 = 240e6
HOOP_LIMIT_PA = 2.4e9
BELL_COOLING_W = 60e6

# In a shoulder's radial section, X points out and Z towards the bow. The
# nozzle frame has its origin on the lip and its Z axis along the exhaust.
MOUTH = np.array([44., 283.25])
AXIS = COS * np.array([SLOPE, 1])
ACROSS = COS * np.array([1, -SLOPE])
WELL_X, WELL_Y, FLOOR = 2.9, 5.05, -3.8

# Armoured socket in metres: station, inner and outer radii, tangential half
# width and 45-degree corner cut. The aft half stays inside the last strut
# coupling. The flat between the corners is as wide as the open shutters.
SOCKET = (
    (275.42, 30.71, 48.04, 9.55, 4.35),
    (282.50, 29.25, 48.00, 9.90, 4.70),
    (286.74, 29.59, 38.00, 8.40, 3.20),
)
# Nozzle radii and depths in metres. The shield, throat winding and hoop
# structure fill the space between the plasma and the 5.5 m housing.
CHAMBER_R, COIL_R, HOOP_R, HOUSING_R = 1.0, 1.85, 2.21, 2.75
THROAT_Z, LIP_Z, FRAME_Z = -1.85, -.2, -3.5


def _socket():
    from .arsia import _oct

    return [(z, _oct((a + b) / 2, 0, (b - a) / 2, h, c)) for z, a, b, h, c in SOCKET]


def _face_depth(x):
    """Intersection with the outer bevel, measured along the nozzle axis."""
    a, b = (np.array([ring[0, 0], z]) - MOUTH for z, ring in _socket()[1:])
    slope = ((b - a) @ AXIS) / ((b - a) @ ACROSS)
    return a @ AXIS + (x - a @ ACROSS) * slope


def _clip(outline, axis, limit):
    """Keep the part of a convex outline whose offset from the mouth is within limit along axis."""
    kept = []
    for p, q in zip(outline, np.roll(outline, -1, axis=0), strict=True):
        a, b = ((v - MOUTH) @ axis - limit for v in (p, q))
        if a <= 0:
            kept.append(p)
        if a * b < 0:
            kept.append(p + (q - p) * a / (a - b))
    return np.array(kept)


def _strip(outline, half):
    """Extrude a counterclockwise XZ outline along Y."""
    from .arsia import _loft

    v, f = _loft([(-half, outline), (half, outline)])
    return v[:, [0, 2, 1]] * [1, -1, 1], f


def shoulder_cap():
    """Build the octagonal socket around a blind, canted well for the whole engine."""
    from .arsia import _loft

    rings = _socket()
    parts = []
    # Both chamfered cheeks stay solid outside the shutter tracks.
    for sign in (-1, 1):
        cheek = []
        for z, ring in rings:
            xy = np.vstack(([ring[0, 0], WELL_Y], ring[:4], [ring[3, 0], WELL_Y]))
            cheek.append((z, xy[::sign] * [1, sign]))
        parts.append(_loft(cheek))

    # Between the cheeks the section is a convex hexagon. Split what remains
    # around the well into a floor and two jambs, each convex and closed.
    outline = np.array([(ring[0, 0], z) for z, ring in rings] + [(ring[3, 0], z) for z, ring in rings[::-1]])
    above = _clip(outline, -AXIS, -FLOOR)
    for piece in (_clip(outline, AXIS, FLOOR), _clip(above, ACROSS, -WELL_X), _clip(above, -ACROSS, -WELL_X)):
        parts.append(_strip(piece, WELL_Y))
    return S.merge(parts)


def _collar(radius, half_x, half_y, z0, z1, n=24):
    """A rectangular plate with a round hole."""
    turn = 2 * np.pi * np.arange(n) / n
    unit = np.column_stack((np.cos(turn), np.sin(turn)))
    reach = np.min(np.array([half_x, half_y]) / np.maximum(np.abs(unit), 1e-9), axis=1)
    outer = unit * reach[:, None]
    # Move the nearest sample onto each corner.
    for corner in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
        point = np.array(corner) * (half_x, half_y)
        outer[np.argmin(np.linalg.norm(outer - point, axis=1))] = point
    rings = [(outer, z0), (outer, z1), (unit * radius, z1), (unit * radius, z0)]
    v = np.vstack([np.column_stack((xy, np.full(n, z))) for xy, z in rings])
    i, j = np.arange(n), (np.arange(n) + 1) % n
    f = []
    for a in range(4):
        b = (a + 1) % 4
        f += [np.column_stack((a * n + i, a * n + j, b * n + j)), np.column_stack((a * n + i, b * n + j, b * n + i))]
    return v, np.concatenate(f)


def add_details(add):
    from .arsia import _around, _loft, _radial, _ring, _station

    # Preserve each mouth as the mesh pivot for animation and plume emission.
    offset = MOUTH[0] / math.sqrt(2)
    sites = [(x * offset, y * offset, MOUTH[1], angle)
             for x, y, angle in ((1, 1, 45), (-1, 1, 135), (-1, -1, 225), (1, -1, 315))]
    sides = (-1, 1)

    def fit(key, label, finish, pieces, note=""):
        mesh = S.place(S.merge(pieces), axis=(SLOPE, 0, 1))
        add("brake-" + key, label, "arms", finish, mesh, sites, note, in_metres=True)

    # The bell opens from the magnetic throat to the lip. Its hot face stays
    # independent of the four main drives and of the reactor cutaway.
    r, wall = BRAKES["exitRadiusM"], .15

    def bell(z):
        return np.interp(z, (THROAT_Z, LIP_Z), (THROAT_RADIUS, r))

    fit("exit", "Braking engine throat", "brake", [_ring(THROAT_RADIUS, THROAT_RADIUS, -2, -1.88, 24)],
        "Four canted engines brake the ship without turning. Opposed shoulders cancel lateral thrust.")
    fit("bell", "Recessed magnetic brake nozzle", "shadow", [
        S.revolve([(THROAT_RADIUS, -2), (THROAT_RADIUS + wall, -2), (r + wall, LIP_Z), (r, LIP_Z),
                   (THROAT_RADIUS, THROAT_Z)], 24)
    ])
    fit("liner", "Braking nozzle lip", "titanium", [
        S.revolve([(r, LIP_Z), (2.45, LIP_Z), (2.45, -.09), (2.36, 0), (r, 0)], 24),
        _radial(S.box(2.4, 2.56, -.1, .1, -.3, -.03), 8, 22.5),
    ])
    fit("bands", "Brake liner coolant bands", "copper", [
        S.revolve([(bell(z) - .05, z), (bell(z + .1) + .02, z), (bell(z + .1) + .02, z + .1)], 24) for z in (-1.35, -.8)
    ])

    # Behind the bell, from the plasma outwards: shield, winding, hoop.
    fit("shield", "Brake magnet radiation shield", "iron", [
        S.revolve([(CHAMBER_R, FRAME_Z + .3), (COIL_R, FRAME_Z + .3), (COIL_R, -.78), (CHAMBER_R + wall, -1.85),
                   (CHAMBER_R, -2)], 12),
    ], "0.85 m of shielding separates the throat winding from the plasma and thins as the bell flares.")
    fit("windings", "Brake throat & lip windings", "coil", [
        _ring(HOOP_R, HOOP_R - COIL_R, -2.9, -1.25, 12), _ring(2.5, .16, -.78, -.42, 12),
    ], f"The fictional {THROAT_FIELD_T} T refit assumes {WINDING_LIMIT_A_M2 / 1e6:g} A/mm² windings, "
       f"{HOOP_LIMIT_PA / 1e9:g} GPa hoops and {BELL_COOLING_W / 1e6:g} MW of cooling per bell.")
    fit("housing", "Brake magnet hoop structure", "titanium", [
        S.revolve([(HOOP_R, FRAME_Z), (HOUSING_R, FRAME_Z), (HOUSING_R, -.36), (2.54, -.36),
                   (2.54, -1.1), (HOOP_R, -1.1)], 12),
    ])
    fit("injector", "Brake CO₂ injector & heating plate", "copper", [
        _ring(HOOP_R, HOOP_R, FRAME_Z, FRAME_Z + .3, 12),
    ])

    # Negative offsets run into the socket, keeping even the raised stripes
    # below the armour line. Y is tangential to the spine. Both
    # sliding leaves stay in this plane over their full stroke.
    def inset(mesh):
        v, f = mesh
        v[:, 2] += _face_depth(v[:, 0])
        return v, f

    fit("rails", "Brake shutter guides", "iron", [
        inset(S.box(s * 2.73 - .16, s * 2.73 + .16, -WELL_Y, WELL_Y, -.31, -.03)) for s in sides
    ])
    fit("lamps", "Brake interlock indicators", "lamp", [
        inset(S.box(s * 2.73 - .05, s * 2.73 + .05, t * 3.7 - .38, t * 3.7 + .38, -.03, -.01))
        for s in sides for t in sides
    ])
    # Fixed armour overlaps the sliding leaves. This hides the tracks at
    # rest and receives both leaves under the skin when the nozzle fires.
    fit("pockets", "Brake shutter pockets", "basalt", [
        inset(S.box(-2.56, 2.56, s * 3.76 - 1.29, s * 3.76 + 1.29, -.10, 0)) for s in sides
    ])
    fit("deck", "Brake housing deck", "iron", [
        _collar(2.45, WELL_X, HOUSING_R, -.36, -.2),
    ])
    # The base plate and its two side frames carry the reversed thrust into
    # the seat on the end of the diagonal beam.
    fit("saddle", "Brake thrust frame", "carbon", [
        S.box(-WELL_X, WELL_X, -WELL_Y, WELL_Y, FLOOR, FRAME_Z),
        *[S.box(-WELL_X, WELL_X, *sorted((s * HOUSING_R, s * WELL_Y)), FRAME_Z, -.1) for s in sides],
    ])
    for sign, side in zip(sides, ("left", "right"), strict=True):
        def panel(inset):
            w, h = 2.55 - inset, 2.5 - inset
            return sign * np.array([(w, inset), (w, h - .12), (w - .12, h),
                                    (.12 - w, h), (-w, h - .12), (-w, inset)])

        key = "door-" + side
        fit(key, "Brake shutter · " + side, "basalt", [
            inset(_loft([(-.38, panel(0)), (-.23, panel(0)), (-.17, panel(.06))])),
        ], "Armoured leaves slide apart before ignition and close only after shutdown.")
        fit(key + "-trim", "Brake shutter safety stripe", "oxide", [
            inset(S.box(-2.28, 2.28, sign * .42 - .13, sign * .42 + .13, -.17, -.14)),
            inset(S.box(-1.04, 1.04, sign * 2.24 - .06, sign * 2.24 + .06, -.17, -.14)),
        ])

    corners = _around(4, 45)

    def plumb(key, label, finish, radius, runs, note):
        # Bury each run in the socket and mirror it about the shoulder's midplane.
        v, f = S.merge([S.tube(a, b, radius, n_around=6) for a, b in runs])
        add("brake-" + key, label, "arms", finish, S.merge([(v, f), (v * [1, -1, 1], f[:, ::-1])]), corners, note,
            in_metres=True)

    def inside(x, y, z):
        """Shoulder coordinates of a point in the nozzle frame."""
        radial, station = MOUTH + x * ACROSS + z * AXIS
        return radial, y, station

    # Pick up the two CO₂ lines at their terminal block in arsia_plumbing and
    # the three coolant runs at the fore end of the beam's flank.
    end = float(_station(232))
    plumb("feed", "Brake CO₂ feed & return", "brass", .36, [
        ((45.29 + u, 9.36 - u, end - .3), inside(u, 1.9, FRAME_Z + .15)) for u in (-.56, .56)
    ], "The transfer lines continue from the shoulder terminal block to the brake injector.")
    plumb("coolant", "Brake coolant supply & return", "iron", .3, [
        ((x, 9.78, end - .1), inside(-2.3, 1.6, depth)) for x, depth in ((33.9, -3.1), (34.6, -2.2), (35.3, -1.3))
    ], "Shoulder coolant runs continue under the socket armour to the liner, shield and throat winding.")

    # A wedge closes the gap between the step in the beam and the canted frame.
    root, tip = (_station(z) for z in (232, 234.2))
    add("brake-seat", "Brake thrust seat", "arms", "carbon", _strip(np.array([
        (39.94, tip), (44.17, root), MOUTH + WELL_X * ACROSS + FLOOR * AXIS, MOUTH - WELL_X * ACROSS + FLOOR * AXIS,
    ]), WELL_Y), corners, "Reversed thrust passes from the brake frame into the diagonal beam.", in_metres=True)
