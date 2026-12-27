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
    plates = next(p for p in arsia.ship()[0] if p.key == "pod-bulkheads")
    assert len(plates.places) == 4
    # Sight the whole octagonal flat, including the area between the lights.
    # Isolate the plate so an arm, lamp or distant tank cannot mask a hole.
    x, y = np.mgrid[-21:17:.5, -17.5:18:.5]
    inside = (x + abs(y) <= 23) & (abs(y) - x <= 28)
    samples = np.column_stack((x[inside], y[inside]))
    for (cx, cy, *_), (v, f) in zip(arsia.DRIVES, placed(plates), strict=True):
        frame = np.array([[cx, cy], [-cy, cx]]) / np.hypot(cx, cy)
        face = v[f][np.all(v[f, 2] == v[:, 2].max(), axis=1)]
        assert 177.8 < v[:, 2].max() < 177.9
        assert _covers(face[:, :, :2], [cx, cy] + samples @ frame)


def test_arm_and_raised_rim_frame_a_shallow_sealed_recess():
    parts, _ = arsia.ship()
    # In each drive's radial and tangential frame, sight the arm and lip,
    # then a 5 × 8 m patch of the bulkhead and both sides of the coupling.
    samples = np.array([
        (0, 0), (16, 0),
        (8, -4), (8, 4), (10, 0), (13, -4), (13, 4),
        (4, -12), (4, 12),
    ])
    sites = []
    for x, y, *_ in arsia.DRIVES:
        frame = np.array([[x, y], [-y, x]]) / np.hypot(x, y)
        sites.append([x, y] + samples @ frame)
    z = _visible_z(parts, np.vstack(sites)).reshape(4, -1)
    arm, lip, plate = z[:, 0], z[:, 1], z[:, 2:]
    assert np.all(arm > lip)
    assert np.allclose(plate, arsia._station(143.8))
    depth = lip[:, None] - plate
    assert np.all((depth > 1) & (depth < 2))


def test_each_nacelle_has_a_spaced_mantle_clear_of_the_bell():
    keys = ("cowling", "pod-mantle", "mantle-rails", "bell")
    parts = {p.key: placed(p) for p in arsia.ship()[0] if p.key in keys}
    assert len(parts["pod-mantle"]) == 4
    samples = [(offset, z) for z in range(32, 162) for offset in (-3, 0, 3)]
    for (x, y, *_), (c, g), (v, f), rails, (bell, _) in zip(
        arsia.DRIVES, *(parts[key] for key in keys), strict=True
    ):
        mantle = v[f] - [x, y, 0]
        cowl = c[g] - [x, y, 0]
        # The armour now wraps behind the drive. Sight from the axis towards
        # each cheek, excluding the return on the opposite side of the bell.
        for axis, sign in enumerate(np.sign([x, y])):
            normal = sign * np.eye(3)[axis]
            frame = np.column_stack((np.cross([0, 0, 1], normal), [0, 0, 1], normal))
            near = mantle @ frame
            inside = _surface_z(near[near[:, :, 2].min(1) > 0], samples, aft=True)
            outside = _surface_z(cowl @ frame, samples)
            assert np.all(inside - outside > 10), (x, y, axis)

        # For each triangle over the bell, find a plane separating all three
        # vertices from its bounding cylinder. This protects the edges and
        # interior even where the curved return cuts across a diagonal.
        shell, faces = S.merge([(v, f), rails])
        over_bell = shell[faces, 2].min(1) <= bell[:, 2].max()
        skirt = shell[faces[over_bell], :2] - [x, y]
        assert len(skirt)
        radius = np.linalg.norm(bell[:, :2] - [x, y], axis=1).max()
        angles = np.radians(np.arange(0, 360, 5))
        distances = skirt @ np.vstack((np.cos(angles), np.sin(angles)))
        assert np.all(distances.min(1).max(1) > radius + 2), (x, y)


def _nacelle_faces():
    """Check all four mounts before testing their shared geometry in pod coordinates."""
    parts = {p.key: p for p in arsia.ship()[0]}
    sites = [(x, y, z, angle + 45) for x, y, z, angle in arsia.DRIVES]
    assert parts["pod-mantle"].places == parts["cowling"].places == sites
    v, f = parts["pod-mantle"].mesh
    c, g = parts["cowling"].mesh
    return v[f], c[g]


def test_mantle_wraps_both_flanks_and_overlaps_the_inboard_bevels():
    mantle, cowl = _nacelle_faces()
    stations = np.arange(13, 138)
    widths = arsia._pod_profile(stations)[1]
    sides = [
        (sign * (width + d) * arsia.BEAM_SCALE, z)
        for width, z in zip(widths, arsia._station(stations), strict=True)
        for sign in (-1, 1) for d in np.linspace(.25, 6, 7)
    ]
    # Looking out from the keel, the returns cover the full gap along both
    # flanks before reaching the drive axis at x = 0.
    wall = _surface_z(mantle[:, :, [1, 2, 0]], sides, aft=True)
    assert np.all((-20 < wall) & (wall < -10))

    # Sight tangentially along the joints. The skin must straddle the casing
    # from one end plate to the other, including each break in the taper.
    aft, fore = mantle[:, :, 2].min(), mantle[:, :, 2].max()
    levels = np.unique(np.r_[np.arange(aft, fore), mantle[:, :, 2].ravel(), cowl[:, :, 2].ravel()])
    levels = levels[(aft <= levels) & (levels <= fore)]
    sites = [(z, -18 * arsia.BEAM_SCALE) for z in levels]
    for side in (-1, 1):
        near = mantle[(side * mantle[:, :, 1]).min(1) > 0][:, :, [2, 0, 1]]
        base = side * _surface_z(cowl[:, :, [2, 0, 1]], sites, aft=side < 0)
        inside = side * _surface_z(near, sites, aft=side > 0)
        outside = side * _surface_z(near, sites, aft=side < 0)
        assert np.all(inside < base - 1)
        assert np.all(outside > base + 1)


def test_mantle_end_plates_span_the_full_arc_from_casing_to_armour():
    mantle, cowl = _nacelle_faces()
    ends = arsia._station([12, 138])
    angles = np.radians(np.arange(-150, 151, 2))
    radial = np.column_stack((np.cos(angles), np.sin(angles)))
    # Measure both actual contours at each end, including the rolled flanks.
    inner, outer = [], []
    sites = [(0, z) for z in ends]
    for x, y in radial:
        frame = np.array([[-y, 0, x], [x, 0, y], [0, 1, 0]])
        inner.append(_surface_z(cowl @ frame, sites))
        outer.append(_surface_z(mantle @ frame, sites))
    inner, outer = np.array(inner), np.array(outer)
    assert np.all(outer > inner + .5)
    # Only count outward-facing triangles on the end itself. Both plates lap
    # into the cowling, preventing an axial sightline through the chamber.
    for i, z in enumerate(ends):
        cap = mantle[(mantle[:, :, 2] == z).all(1), :, :2]
        distances = np.linspace(inner[:, i] - .25, outer[:, i] - .25, 13)
        samples = (distances[:, :, None] * radial).reshape(-1, 2)
        assert _covers(cap if i else cap[:, ::-1], samples), z
