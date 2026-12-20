"""Station and animation clearances for the angled shoulder shielding."""

from itertools import product

import numpy as np
from scipy.spatial.transform import Rotation

from shipyard.Martian import arsia
from shipyard.parts import placed


def test_six_sockets_are_flush_on_the_first_shield_above_the_bearing():
    parts = {p.key: p for p in arsia.ship()[0]}
    stations = parts["pdc-forward"]
    assert len(stations.places) == 6
    points = np.array(stations.places)
    assert np.allclose(points[3:, :3], points[:3, :3] * [-1, 1, 1])
    assert np.allclose(points[3:, 3], (180 - points[:3, 3]) % 360)
    assert parts["pdc-support-seats"].places == stations.places
    assert "pdc-support-arms" not in parts

    # Find the outer faces of the actual iron plates. There should be one
    # socket on each of the four diagonal faces, plus a second dorsal pair.
    shields = {a: v for (*_, a), (v, _) in zip(parts["louvres"].places, placed(parts["louvres"]), strict=True)}
    assert set(points[:, 3]) == set(shields)
    for x, y, z, turn in points:
        local = Rotation.from_euler("z", turn, degrees=True)
        plate = local.inv().apply(shields[turn])
        normal, tangent, _ = local.inv().apply([x, y, z])
        assert np.isclose(normal, plate[:, 0].max())
        # Keep the whole pedestal inside the edges of its plate.
        shields_outer = plate[np.isclose(plate[:, 0], normal)].reshape(-1, 8, 3)
        r = arsia.PDC["baseRadiusM"]
        inside = (shields_outer[:, :, 1:].min(1) + r < [tangent, z]) & (
            shields_outer[:, :, 1:].max(1) - r > [tangent, z]
        )
        assert inside.all(axis=1).sum() == 1
        ribs = plate[np.isclose(plate[:, 0], 31.6 * arsia.BEAM_SCALE), 2].reshape(-1, 8)
        first = next(rib for rib in ribs if rib.min() > arsia._station(318))
        assert np.isclose(z, first.mean())


def test_six_new_mounts_are_visible_in_the_bow_elevation():
    parts, dims = arsia.ship()
    stations = next(p for p in parts if p.key == "pdc-forward")
    faces = np.vstack([v[f] for p in parts if p is not stations for v, f in placed(p)])
    low, high = faces.min(1), faces.max(1)
    spec = dims["pdc"]
    pitch = np.radians(spec["elevationDeg"])
    for x, y, z, turn in stations.places:
        normal = np.array([np.cos(np.radians(turn)), np.sin(np.radians(turn))])
        reach = spec["pivotM"] + spec["muzzleM"] * np.sin(pitch)
        marker = spec["pivotM"] + spec["podRiseM"] + spec["podHeightM"] / 2 + .25
        for height in (reach, marker):
            # Broad-phase XY boxes include empty space over a sloped
            # louvre. Also reject faces behind the plane of the socket.
            center = [x, y] + height * normal
            radius = spec["collarRadiusM"]
            overlaps = np.all((low[:, :2] < center + radius) & (high[:, :2] > center - radius), axis=1)
            forward = faces[overlaps & (high[:, 2] > z), :, :2]
            assert np.all((forward - center) @ normal < -radius)


def test_rail_motion_does_not_clip_the_fixed_mounts():
    parts, _ = arsia.ship()
    mounts = next(p for p in parts if p.key == "pdc-forward")
    boxes = [(v.min(0), v.max(0)) for v, _ in placed(mounts) if v[0, 0] > 0]
    # Mirror copies share the same geometry. As in range/mount.mjs, leave
    # the transverse axle on the ship and turn the two exposed pin ends.
    battery = []
    for p in parts:
        if p.group == "battery":
            v, f = next(iter(placed(p)))
            if p.key == "trunnion":
                f = f[np.abs(v[f[:, 0], 1]) > 8]
            battery.append(v[f])
    pivot = np.array([49 * arsia.BEAM_SCALE, 0, arsia._station(318)])
    moving = np.vstack(battery) - pivot
    limit = np.tan(np.radians(8))
    for x, y, recoil in product((-limit, 0, limit), (-limit, 0, limit), (0, 1.5)):
        axis = np.array([x, y, 1.0])
        axis /= np.linalg.norm(axis)
        rotation, _ = Rotation.align_vectors(axis, [0, 0, 1])
        triangles = moving @ rotation.as_matrix().T + pivot - recoil * axis
        low, high = triangles.min(1), triangles.max(1)
        for lower, upper in boxes:
            assert not np.any(np.all((low < upper) & (high > lower), axis=1))
