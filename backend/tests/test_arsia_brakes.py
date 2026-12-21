"""The four shoulder engines must clear the bow and each other's shutter tracks."""

import numpy as np
from scipy.spatial.transform import Rotation

from shipyard.Martian import arsia
from shipyard.parts import placed


def test_brakes_cancel_lateral_thrust_and_moment():
    parts, _ = arsia.ship()
    exits = next(p for p in parts if p.key == "brake-exit")
    spec = arsia.flight_spec()["brakes"]
    assert len(exits.places) == 4
    centres = np.array(exits.places)[:, :3]
    # Recover each physical axis independently from its recessed throat.
    axes = centres - np.array([v.mean(0) for v, _ in placed(exits)])
    axes /= np.linalg.norm(axes, axis=1)[:, None]
    assert np.allclose(axes[:, 2], spec["axialFraction"])
    assert np.allclose(np.abs(axes[:, :2] / axes[:, 2:]), np.tan(np.radians(spec["projectedCantDeg"])))
    assert np.all(axes[:, :2] * centres[:, :2] > 0)
    assert np.allclose(axes[:, :2].sum(0), 0)
    assert np.allclose(np.cross(centres, axes).sum(0), 0)


def test_brakes_clear_the_entire_swept_door_envelope_and_expanding_plumes():
    parts = {p.key: p for p in arsia.ship()[0]}
    spec = arsia.flight_spec()["brakes"]
    sites = parts["brake-exit"].places
    travel = spec["shutterTravelM"]
    tilt = Rotation.from_euler("y", np.arccos(spec["axialFraction"]))
    leaves = [k for k in parts if k.startswith("brake-door-")]
    assert {"brake-door-left", "brake-door-right"} <= set(leaves)
    assert all(parts[k].places == sites for k in leaves)
    closed = tilt.inv().apply(np.vstack([parts[k].mesh[0] for k in leaves]))
    start = closed.min(0) - [0, travel, 0]
    stop = closed.max(0) + [0, travel, 0]

    for x, y, z, angle in sites:
        local = (Rotation.from_euler("z", angle, degrees=True) * tilt).inv()
        for key, part in parts.items():
            for index, (v, f) in enumerate(placed(part)):
                vertices = local.apply(v - [x, y, z])
                moving = key in leaves and sites[index][3] == angle
                if moving:
                    vertices[:, 1] += -travel if key.startswith("brake-door-left") else travel
                if vertices[:, 2].max() <= 0:
                    continue
                # Bound each triangle in nozzle coordinates. The nearest point
                # of its rectangle must miss even the cone's widest section.
                triangles = vertices[f]
                low, high = triangles.min(1), triangles.max(1)
                if not moving:
                    assert not ((high > start) & (low < stop)).all(1).any(), key
                front = high[:, 2] > 1e-6
                nearest = np.maximum(0, np.maximum(low[front, :2], -high[front, :2]))
                radius = spec["exitRadiusM"] + high[front, 2] * np.tan(np.radians(3))
                assert np.all(np.linalg.norm(nearest, axis=1) > radius), key
