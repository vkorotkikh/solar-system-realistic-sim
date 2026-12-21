"""Mechanical and contact checks for the retained transport sleeves."""

import math

import manifold3d as md
import numpy as np
import pytest

from shipyard import drover as d
from shipyard import heavy_carrier as carrier
from shipyard import heavy_shroud as shield
from shipyard import solids as s
from shipyard.parts import MATERIALS, placed


def _intersections(probe, meshes):
    return {k: v for k, shape in meshes.items() if (v := abs((probe ^ shape).volume())) > 1e-9}


def test_retained_shields_independent_strokes_and_mass():
    rest = shield.build(0.0)
    assert len(rest) == len({p.key for p in rest}) == 50
    assert all(p.material.startswith("sg-") and p.key.startswith("sg-") for p in rest)
    assert all(p.total_kg > 0 and s.open_edges(p.mesh) == 0 for p in rest)
    assert all(p.group in dict(shield.GROUPS) for p in rest)
    assert sum(p.total_kg for p in rest) == pytest.approx(16121.98553, abs=0.001)
    assert sum(p.total_kg for p in rest if p.mass_kg is not None) == 440.0
    for crew, freight in ((0.0, 1.0), (0.23, 0.91), (1.0, 1.0), (1.0, 0.0)):
        posed = shield.build(297.0, crew, freight)
        for a, b in zip(rest, posed, strict=True):
            assert a.key == b.key and a.mesh is b.mesh
            assert a.total_kg == b.total_kg and len(b.places) == 1
            moving = 1 if "-door-right-" in a.key else -1 if "-door-left-" in a.key else 0
            fraction = crew if a.key.startswith("sg-crew-") else freight
            x, y, z, turn = b.places[0]
            assert x == pytest.approx(moving * fraction * shield.TRAVEL)
            assert (y, z, turn) == (a.places[0][1], 297.0, 0.0)
    for bad in ((-1, 0), (0, 1.001), (float("nan"), 1)):
        with pytest.raises(ValueError):
            shield.build(0, *bad)


def test_actual_stack_and_fully_open_corridor():
    for name, length in shield.LENGTHS.items():
        prefix = "sg-" + name + "-"
        parts = {p.key[len(prefix) :]: p for p in shield.build(0) if p.key.startswith(prefix)}
        seams = []
        assert shield.AREAL == pytest.approx(15.9)
        for key, mat, t, r, z, seam, aft in shield.LAYERS:
            seams.append(seam)
            side = parts["side-" + key]
            x, y, h = side.mesh[0].T
            assert np.hypot(x, y).min() == pytest.approx(r)
            assert np.ptp(np.hypot(x, y)) == pytest.approx(t)
            assert h.max() == pytest.approx(length)
            assert parts["aft-" + key].mesh[0][:, 2].min() == pytest.approx(aft)
            a, b = parts["door-left-" + key], parts["door-right-" + key]
            assert a.mesh[0][:, 0].max() == pytest.approx(seam)
            assert b.mesh[0][:, 0].min() == pytest.approx(seam)
            assert a.mesh[0][:, 2].max() == pytest.approx(length + z + t)
            area = shield.SIDES * math.sin(math.tau / shield.SIDES) * shield.DOOR_R**2 / 2
            assert a.total_kg + b.total_kg == pytest.approx(area * t * MATERIALS[mat][0])
        assert len(set(seams)) == 3
        assert sum(p.total_kg for k, p in parts.items() if k.endswith("-rim")) > 25.0
        for opening in (1.0, 0.96):
            # Full aperture required even for the narrower freight lander.
            pose = shield.build(0.0, opening, opening)
            objects = {
                p.key: carrier._solid(p.mesh).translate((p.places[0][0], 0, 0))
                for p in pose
                if p.key.startswith(prefix)
            }
            path = md.Manifold.cylinder(length + 0.4, 5.50 / math.cos(math.pi / 128), quality=128)
            blocked = _intersections(path, objects)
            if opening == 1.0:
                assert not blocked
            else:
                assert prefix + "door-right-inner" in blocked


def test_camera_and_node_rays_at_end_stops_and_during_travel():
    _, dims = carrier.build()
    z = dims["port_z"]
    for f in (0.0, 1.0, 0.14, 0.5):
        meshes = {p.key: carrier._solid(placed(p)[0]) for p in shield.build(z, f, f)}
        # Full entrance pupil at both stops. In-motion eclipses are a
        # deliberate dispatch inhibit, also checked on node apertures.
        affected = 0
        for sy in (-1, 1):
            for x in (-1.15, 1.15):
                eye = md.Manifold.cylinder(16, 0.103 / math.cos(math.pi / 64), quality=64).translate(
                    (x, sy * 11.73, z - 0.35)
                )
                assert bool(_intersections(eye, meshes)) == (f == 0.14)
                if f == 0.14:
                    axis = md.Manifold.cylinder(16, 0.001, quality=32).translate((x, sy * 11.73, z - 0.35))
                    assert any(k.endswith("-links") for k in _intersections(axis, meshes))
        for x, y, _, _, _, h, r in d.HOLES["node-armor"]:
            ray = md.Manifold.cylinder(32, r / math.cos(math.pi / 64), quality=64).translate((x, y, h))
            affected += bool(_intersections(ray, meshes))
        assert affected == (6 if f in (0.14, 0.5) else 0)
