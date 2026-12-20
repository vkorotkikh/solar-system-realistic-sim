"""Station and animation clearances for the angled shoulder shielding."""

from itertools import product

import numpy as np
from scipy.spatial.transform import Rotation

from shipyard.Martian import arsia
from shipyard.parts import placed


def test_six_sockets_stand_on_separate_shield_plates_above_the_bearings():
    parts = {p.key: p for p in arsia.ship()[0]}
    stations = parts["pdc-forward"]
    assert len(stations.places) == 6
    points = np.array(stations.places)
    assert np.allclose(points[3:, :3], points[:3, :3] * [-1, 1, 1])
    assert np.allclose(points[3:, 3], (180 - points[:3, 3]) % 360)
    assert parts["pdc-support-seats"].places == stations.places
    assert "pdc-support-arms" not in parts

    # The slats stand higher than the thin side plates. Test each seat
    # against its own panel, including its position across the slotted strip.
    shields = {a: v for (*_, a), (v, _) in zip(parts["louvres"].places, placed(parts["louvres"]), strict=True)}
    assert set(points[:, 3]) == set(shields)
    plinths = parts["pdc-support-plinths"]
    assert plinths.places == stations.places
    occupied = set()
    for (x, y, z, turn), (vertices, _) in zip(points, placed(plinths), strict=True):
        local = Rotation.from_euler("z", turn, degrees=True)
        plate = local.inv().apply(shields[turn])
        normal, tangent, _ = local.inv().apply([x, y, z])
        panels = plate.reshape(-1, 16, 3)
        side = panels[np.abs(panels[:, :, 1].mean(1)) > 1]
        assert np.allclose(np.ptp(side[:, :, 0], axis=1), .45)
        foot = local.inv().apply(vertices)
        assert np.allclose(side[:, :, 0].max(1), foot[:, 0].min())
        assert np.isclose(foot[:, 0].max(), normal)
        # Exactly one plate contains the entire foot, including its bevel.
        inside = (side[:, :, 1:].min(1) < foot[:, 1:].min(0)) & (
            side[:, :, 1:].max(1) > foot[:, 1:].max(0)
        )
        (seat,) = side[inside.all(axis=1)]
        assert np.isclose(tangent, seat[:, 1].mean())
        occupied.add((turn, np.sign(tangent)))
        ribs = plate[np.isclose(plate[:, 0], 31.6 * arsia.BEAM_SCALE), 2].reshape(-1, 8)
        first = next(rib for rib in ribs if rib.min() > arsia._station(318))
        assert np.isclose(z, first.mean())
    assert occupied == {(45, -1), (45, 1), (135, -1), (135, 1), (225, -1), (315, 1)}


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


def test_shoulder_jets_form_an_x_and_define_the_flight_lever_arm():
    parts = {p.key: p for p in arsia.ship()[0]}
    jets = parts["shoulder-jets-throats"]
    assert len(jets.places) == 4
    assert {angle for *_, angle in jets.places} == {45, 135, 225, 315}
    for label in ("saddles", "sleeves"):
        assert parts["shoulder-jets-" + label].places == jets.places

    # The three outlet rings lie on the outboard face of each diagonal strip.
    v, _ = jets.mesh
    rim = v[np.isclose(v[:, 0], v[:, 0].max())]
    mouths = rim.reshape(3, -1, 3).mean(1)
    assert np.allclose(mouths[:, 2], mouths[0, 2])
    assert np.allclose(mouths[:, 1], [-mouths[2, 1], 0, mouths[2, 1]])
    assert mouths[2, 1] > np.ptp(rim[:, 2])
    assert mouths[0, 2] > parts["pdc-forward"].places[0][2]
    aft_z = parts["jets-throats"].mesh[0][:, 2]
    separation = mouths[0, 2] - (aft_z.min() + aft_z.max()) / 2
    assert np.isclose(arsia.flight_spec()["rcs"]["pitchArmM"], separation)


def test_rail_motion_does_not_clip_the_fixed_mounts():
    parts, _ = arsia.ship()
    mounts = [p for p in parts if p.key == "pdc-forward" or p.key.startswith("shoulder-jets-")]
    boxes = [(v.min(0), v.max(0)) for p in mounts for v, _ in placed(p) if v[0, 0] > 0]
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
