"""The viewer's point-defence close-ups use the same local frame as the exported solids."""

import numpy as np

from shipyard.Martian import arsia
from shipyard.parts import placed


def _heads():
    parts, dimensions = arsia.ship()
    spec = dimensions["pdc"]
    tilt = np.radians(spec["elevationDeg"])
    for part in parts:
        if part.group != "defence":
            continue
        for (v, _), (x, y, z, turn) in zip(placed(part), part.places, strict=True):
            angle = np.radians(turn)
            radial = np.array([np.cos(angle), np.sin(angle), 0])
            axial = np.array([0, 0, 1])
            normal, forward = (-axial, radial) if part.key == "pdc-pink" else (radial, axial)
            pivot = [x, y, z] + spec["pivotM"] * normal
            axis = np.cos(tilt) * forward + np.sin(tilt) * normal
            side = np.cross(forward, normal)
            basis = np.column_stack((np.cross(side, axis), side, axis))
            yield spec, v, pivot, basis


def test_six_separate_barrels_line_up_with_the_viewer_at_both_ends():
    for spec, vertices, pivot, basis in _heads():
        points = (vertices - pivot) @ basis
        assert spec["barrels"] == 6
        for z in (spec["faceM"], spec["muzzleM"]):
            xy = points[np.isclose(points[:, 2], z), :2]
            for angle in np.arange(6) * np.pi / 3:
                center = spec["pitchRadiusM"] * np.array([np.cos(angle), np.sin(angle)])
                rim = xy[np.isclose(np.linalg.norm(xy - center, axis=1), spec["barrelRadiusM"])]
                assert len(rim) >= 3
                assert np.allclose(rim.mean(axis=0), center)
                if z == spec["muzzleM"]:
                    assert spec["caliberMm"] == 40
                    bore = xy[np.isclose(np.linalg.norm(xy - center, axis=1), .020)]
                    assert len(bore) >= 3
                    assert np.allclose(bore.mean(axis=0), center)


def _pod_frames(spec, points):
    for side in (-1, 1):
        angle = np.radians(-side * spec["podCantDeg"])
        c, s = np.cos(angle), np.sin(angle)
        center = [spec["podRiseM"], side * spec["podOffsetM"], 0]
        yield (points - center) @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def _pod_size(spec):
    return np.array([spec["podHeightM"], spec["podWidthM"], spec["podLengthM"]])


def test_canted_pods_and_sensor_share_viewer_dimensions():
    for spec, vertices, pivot, basis in _heads():
        points = (vertices - pivot) @ basis
        for local in _pod_frames(spec, points):
            corners = local[np.all(np.isclose(np.abs(local), _pod_size(spec) / 2), axis=1)]
            assert len(corners) == 8
        center = [spec["sensorXM"], 0, spec["sensorZM"]]
        ball = points[np.isclose(np.linalg.norm(points - center, axis=1), spec["sensorRadiusM"])]
        assert np.allclose(np.ptp(ball, axis=0), 2 * spec["sensorRadiusM"])


def _touches_box(triangles, center, half):
    # Separating axes for a triangle and a box in the turret frame. Testing
    # vertices alone misses long sections of armour crossing a barrel.
    half = np.asarray(half)
    t = triangles - center
    t = t[np.all((t.max(1) >= -half) & (t.min(1) <= half), axis=1)]
    edges = np.roll(t, -1, axis=1) - t
    normal = np.cross(edges[:, 0], edges[:, 1])
    axes = [normal[:, None], *(np.cross(edges, axis) for axis in np.eye(3))]
    axes = np.concatenate(axes, axis=1)
    proj = t @ axes.transpose(0, 2, 1)
    extent = np.abs(axes) @ half
    return np.any(np.all((proj.max(1) >= -extent) & (proj.min(1) <= extent), axis=1))


def test_pedestals_meet_the_hull_and_turret_heads_clear_it():
    hull = np.vstack([v[f] for p in arsia.ship()[0] if p.group != "defence" for v, f in placed(p)])
    low, high = hull.min(1), hull.max(1)
    for spec, _, pivot, basis in _heads():
        nearby = hull[np.all((low < pivot + 5) & (high > pivot - 5), axis=1)]
        local = (nearby - pivot) @ basis

        # Undo the head tilt to check that each foot reaches the armour,
        # while the space above its rotating platform remains open.
        tilt = np.radians(spec["elevationDeg"])
        c, s = np.cos(tilt), np.sin(tilt)
        base = local @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]]) + [spec["pivotM"], 0, 0]
        bottom, top = -1.88, spec["baseTopM"]
        assert _touches_box(base, [(top + bottom) / 2, 0, 0], [(top - bottom) / 2, 0.02, 0.02]), pivot
        assert not _touches_box(base, [top + 0.5, 0, 0], [0.5, spec["baseRadiusM"], spec["baseRadiusM"]]), pivot

        for pod in _pod_frames(spec, local):
            assert not _touches_box(pod, [0, 0, 0], _pod_size(spec) / 2), pivot
        face, muzzle, back = spec["faceM"], spec["muzzleM"], spec["ventZM"]
        assert not _touches_box(local, [0.085, 0, 0], [0.445, 0.365, face]), pivot
        sensor = [spec["sensorXM"], 0, spec["sensorZM"]]
        assert not _touches_box(local, sensor, [spec["sensorRadiusM"]] * 3), pivot
        for start, end, radius in ((back, -face, spec["ventRadiusM"]), (face, muzzle, spec["collarRadiusM"])):
            assert not _touches_box(local, [0, 0, (start + end) / 2], [radius, radius, (end - start) / 2]), pivot
