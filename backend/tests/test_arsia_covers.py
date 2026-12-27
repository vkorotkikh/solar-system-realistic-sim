"""Sightlines and clearances at the stern and nacelles."""

import numpy as np

from shipyard import solids as S
from shipyard.Martian import arsia
from shipyard.parts import placed


def _covers(front, samples):
    """Cast axial rays at the counterclockwise faces in the projection."""
    edge = np.roll(front, -1, axis=1) - front
    delta = samples[:, None, None, :] - front
    cross = edge[..., 0] * delta[..., 1] - edge[..., 1] * delta[..., 0]
    return (cross >= -1e-8).all(axis=2).any(axis=1).all()


def test_forward_nacelle_frames_cover_the_tanks():
    parts = {p.key: p for p in arsia.ship()[0]}
    frames = placed(parts["pod-lips"])
    shells = placed(parts["cowling"])
    tanks = placed(parts["tank"])
    cores = placed(parts["core"])
    assert len(frames) == len(shells) == len(tanks) == 4
    for frame, shell, (tank, _), (core, _) in zip(frames, shells, tanks, cores, strict=True):
        # The longer exhaust shifts the liner and core forward together,
        # preserving the two metres between them.
        assert 2 < tank[:, 2].min() - core[:, 2].max() < 2.2

        # An open rim left the liner visible next to each shoulder. Its surface
        # is only 50 mm ahead of the water, so the two flicker at long range.
        vertices, faces = S.merge([frame, shell])
        height = vertices[faces, 2] - tank[:, 2].max()
        ahead = (height > 1e-8).all(axis=1)

        # The nose slopes into the shoulder. A ray may hit the sloped armour
        # or the recessed bulkhead. Include the actual outer rim of the liner.
        centre = tank[:, :2].mean(axis=0)
        line = np.linspace(-arsia.TANK_R, arsia.TANK_R, 57)
        xy = np.array(np.meshgrid(line, line)).reshape(2, -1).T
        disk = centre + xy[np.linalg.norm(xy, axis=1) <= arsia.TANK_R]
        samples = np.vstack([disk, tank[:, :2]])
        assert _covers(vertices[faces[ahead], :2], samples)

        # The opposite face of the bulkhead seats directly against the liner.
        flush = (np.abs(height) < 1e-8).all(axis=1)
        assert _covers(vertices[faces[flush, ::-1], :2], samples)


def _visible_z(parts, samples, *, aft=False):
    """First surface on each axial ray, interpolating the station on sloping faces."""
    triangles = np.vstack([v[f] for p in parts for v, f in placed(p)])
    return _surface_z(triangles, samples, aft=aft)


def _surface_z(triangles, samples, *, aft=False):
    low, high = triangles.min(1), triangles.max(1)
    stations = []
    for x, y in samples:
        near = (low[:, 0] <= x) & (x <= high[:, 0]) & (low[:, 1] <= y) & (y <= high[:, 1])
        faces = triangles[near]
        # The signed area opposite each vertex gives its barycentric weight.
        offsets = faces[:, :, :2] - [x, y]
        a, b = np.roll(offsets, -1, axis=1), np.roll(offsets, 1, axis=1)
        weights = a[:, :, 0] * b[:, :, 1] - a[:, :, 1] * b[:, :, 0]
        if aft:
            weights = -weights
        area = weights.sum(1)
        hit = (weights >= -1e-8).all(1) & (area > 1e-8)
        assert hit.any(), (x, y)
        z = (weights[hit] * faces[hit, :, 2]).sum(1) / area[hit]
        stations.append(z.min() if aft else z.max())
    return np.array(stations)


def test_stern_hoop_wraps_the_cover_and_shows_between_the_engines():
    parts, _ = arsia.ship()
    hoop = next(p for p in parts if p.key == "stern-hoop")
    ((vertices, faces),) = placed(hoop)
    # Check both edges of a continuous metre-wide band, even under the clamps.
    angles = np.radians(np.arange(360))
    radial = np.column_stack((np.cos(angles), np.sin(angles)))
    assert np.linalg.norm(vertices[:, :2], axis=1).min() > 43
    assert _covers(vertices[faces[:, ::-1], :2], np.vstack([46 * radial, 47 * radial]))

    # The hoop shows ahead of the 45 m end plate on all four cardinal axes.
    # Each diagonal clamp stands proud of it between the plate and an engine.
    sites = 46.5 * radial[::45]
    rim = _visible_z([hoop], sites, aft=True)
    front = _visible_z(parts, sites, aft=True)
    assert np.all(rim < 45)
    assert np.allclose(front[::2], rim[::2])
    assert np.all(front[1::2] < rim[1::2] - .1)


def test_shoulder_plates_seal_the_full_socket_behind_the_marker_lights():
    parts, _ = arsia.ship()
    plates = next(p for p in parts if p.key == "pod-bulkheads")
    assert len(plates.places) == 4
    # Check the entire forward flat, including the area between the lights.
    # Use the plate alone so an arm, lamp or distant tank cannot mask a hole.
    grid = np.arange(-19, 20, .5)
    x, y = np.meshgrid(grid, grid)
    inside = (x >= -19) & (x <= 15) & (abs(y) <= 16)
    inside &= (x + abs(y) <= 21) & (abs(y) - x <= 26)
    samples = np.column_stack((x[inside], y[inside]))
    for (cx, cy, *_), (v, f) in zip(arsia.DRIVES, placed(plates), strict=True):
        frame = np.array([[cx, cy], [-cy, cx]]) / np.hypot(cx, cy)
        face = v[f][np.all(v[f, 2] == v[:, 2].max(), axis=1)]
        assert 175 < v[:, 2].max() < 176
        assert _covers(face[:, :, :2], [cx, cy] + samples @ frame)


def test_bearing_and_rim_step_forward_of_the_sealed_face():
    parts, _ = arsia.ship()
    samples = np.array([(0, 0), (4.9, 0), (11.75, 0), (16.5, 0)])
    sites = []
    for x, y, *_ in arsia.DRIVES:
        frame = np.array([[x, y], [-y, x]]) / np.hypot(x, y)
        sites.append([x, y] + samples @ frame)
    arm, bearing, plate, rim = _visible_z(parts, np.vstack(sites)).reshape(4, -1).T
    assert np.all(arm > bearing)
    assert np.all(bearing > plate + .5)
    assert np.all((rim - plate > 1) & (rim - plate < 4))
    assert np.all(plate > 175)


def test_each_nacelle_has_a_spaced_v_mantle_clear_of_the_bell():
    parts = {p.key: placed(p) for p in arsia.ship()[0] if p.key in ("cowling", "pod-mantle", "bell")}
    mantles = parts["pod-mantle"]
    assert len(mantles) == 4
    samples = np.array([(offset, z) for z in range(50, 139) for offset in (-3, 0, 3)])
    for (x, y, *_), (v, f), (c, g), (bell, _) in zip(
        arsia.DRIVES, mantles, parts["cowling"], parts["bell"], strict=True
    ):
        mantle = v[f] - [x, y, 0]
        cowl = c[g] - [x, y, 0]
        # Each V straddles a diagonal. Its two outward normals align with the
        # ship's X and Y axes. Sight along each normal from both sides of the gap.
        for axis, sign in enumerate(np.sign([x, y])):
            normal = sign * np.eye(3)[axis]
            frame = np.column_stack((np.cross([0, 0, 1], normal), [0, 0, 1], normal))
            inside = _surface_z(mantle @ frame, samples, aft=True)
            outside = _surface_z(cowl @ frame, samples)
            assert np.all(inside - outside >= 3), (x, y, axis)

        # Bound each triangle over the bell's length, including its edges.
        skirt = mantle[mantle[:, :, 2].min(1) <= bell[:, 2].max(), :, :2]
        assert len(skirt)
        nearest = np.maximum(0, np.maximum(skirt.min(1), -skirt.max(1)))
        radius = np.linalg.norm(bell[:, :2] - [x, y], axis=1).max()
        assert np.all(np.linalg.norm(nearest, axis=1) > radius)


def _mantle_faces(*, include_returns=True):
    """Each placed shell in its pod frame, with axial distances still in metres."""
    mantles = [placed(p) for p in arsia.ship()[0]
               if "mantle" in p.key and (include_returns or p.key != "mantle-returns")]
    for (x, y, _, angle), *pieces in zip(arsia.DRIVES, *mantles, strict=True):
        v, f = S.merge(pieces)
        v, _ = S.place((v - [x, y, 0], f), turn_deg=-45 - angle)
        v[:, :2] /= arsia.BEAM_SCALE
        yield x, y, v[f]


def test_v_mantles_close_both_flanks_and_ends():
    # Check the underlying shell joint independently of the added skirt.
    # Look radially out through the gap from just above each cowl flat to
    # the rolled edge, following the taper for the length of the mantle.
    stations = np.arange(13, 142)
    widths = arsia._pod_profile(stations)[1]
    reach = np.interp(stations, [125, 141], [6, 1])
    sides = [
        (sign * (width + d), z)
        for width, z, height in zip(widths, arsia._station(stations), reach, strict=True)
        for sign in (-1, 1) for d in np.linspace(.25, height, 7)
    ]
    for x, y, faces in _mantle_faces(include_returns=False):
        # A ray past the widest fold at x = 12 can see the back of the cheek.
        wall = _surface_z(faces[:, :, [1, 2, 0]], sides, aft=True)
        assert np.all((wall > 0) & (wall < 12)), (x, y)

        # At each end the first axial hit must be near that end, across
        # the ridge (constant x) and both cheeks (constant x + |y|).
        for aft, station, ridge, cheek in (
            (True, 12, (22, 27, 32), (30, 33, 36)),
            (False, 142.8, (16, 17, 18), (21.4, 22.2, 22.8)),
        ):
            sites = [(r, 0) for r in ridge]
            sites += [(r - abs(t), t) for r in cheek for t in (-15, -13, -8, 8, 13, 15)]
            cap = _surface_z(faces, sites, aft=aft)
            assert np.all(np.abs(cap - arsia._station(station)) < 3), (x, y, station)


def test_outer_skirts_wrap_both_flanks_and_turn_onto_the_inboard_bevel():
    parts, _ = arsia.ship()
    returns = next(p for p in parts if p.key == "mantle-returns")
    # Follow the casing from the outboard flat to the inboard turn. Both
    # layers must continue past that bend without narrowing the hangar.
    stations = np.arange(27, 142)
    _, width, _, _, gap = arsia._pod_profile(stations)
    levels = arsia._station(stations)
    for (x, y, _, angle), (v, f) in zip(arsia.DRIVES, placed(returns), strict=True):
        assert np.abs(v[:, :2]).min() > arsia.HANGAR["widthM"] / 2
        v, _ = S.place((v - [x, y, 0], f), turn_deg=-45 - angle)
        v[:, :2] /= arsia.BEAM_SCALE
        for offset in (0, -4):
            sites = np.column_stack((levels, width - gap + offset))
            for side in (-1, 1):
                lip = _surface_z(v[f][:, :, [2, 0, 1]], sites, aft=side < 0)
                assert np.all(side * lip > width + offset + 1)


def test_mantle_cheeks_roll_back_under_the_radiators():
    # Locate the return just above the cowl on each side of the drive.
    stations = np.arange(36, 117, 20)
    levels = arsia._station(stations)
    widths = arsia._pod_profile(stations)[1]
    for x, y, faces in _mantle_faces():
        for side in (-1, 1):
            sites = np.column_stack((side * (widths + 4), levels))
            wall = _surface_z(faces[:, :, [1, 2, 0]], sites, aft=True)
            assert np.all((wall > 0) & (wall < 4)), (x, y, side)

            # Sight tangentially. The skin widens from the cheek to the lip,
            # then curls back to the casing over the last few metres.
            samples = [
                (z, base + offset) for z, base in zip(levels, wall, strict=True)
                for offset in (8, 2.6, 1.4, .2)
            ]
            hits = _surface_z(faces[:, :, [2, 0, 1]], samples, aft=side < 0)
            cheek, lip, bend, foot = side * hits.reshape(-1, 4).T
            assert np.all(lip - cheek > 3), (x, y, side)
            assert np.all(lip - foot > 1), (x, y, side)
            # The halfway point stands proud of a straight chamfer.
            assert np.all(bend > (lip + foot) / 2 + .25), (x, y, side)


def test_forward_mantle_rounds_into_the_arm_socket():
    # Equally spaced sections from the radiator banks to the coupling.
    # The ridge and both cheeks turn in more sharply near the socket.
    levels = np.linspace(*arsia._station([123, 141]), 3)
    samples = [(t, z) for z in levels for t in (-8, 0, 8)]
    for x, y, faces in _mantle_faces():
        radius = _surface_z(faces[:, :, [1, 2, 0]], samples)
        shoulder, middle, nose = radius.reshape(3, 3)
        assert np.all(shoulder - middle > .5), (x, y)
        assert np.all(middle - nose > 2 * (shoulder - middle)), (x, y)
