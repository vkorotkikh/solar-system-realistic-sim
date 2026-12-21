"""Attachment, movement, instrumentation and free-flight control of the D16."""

import math

import manifold3d as m
import numpy as np
import pytest

from shipyard import heavy_airframe as airframe
from shipyard import heavy_crew as crew
from shipyard import solids as S
from shipyard.heavy_intersections import audit
from shipyard.parts import Part, placed


def _fittings(phase="docked"):
    return {p.key: p for p in crew.build(phase)[0] if p.key.startswith("cr-af-")}


def _solid(mesh):
    return m.Manifold(m.Mesh64(*mesh))


def test_every_fitting_has_a_contact_path_to_its_stage():
    # Check every disconnected body, including each latch or individual tile.
    roots = {"cr-wall", "cr-up-plate", "cr-down-skin", "cr-down-crown", "cr-ceiling"}
    parts = [p for p in crew.build()[0] if p.key in roots or p.key.startswith("cr-af-")]
    report = audit(parts)
    assert not report["invalid"] and not report["overlaps"]
    pieces = [(p.key, shell) for p in parts for mesh in placed(p) for shell in _solid(mesh).decompose()]
    lo, hi = np.array([s.bounding_box() for _, s in pieces]).reshape(-1, 2, 3).transpose(1, 0, 2)
    neighbours = [set() for _ in pieces]
    for i, (_, shape) in enumerate(pieces):
        possible = (hi[:i] + 1e-8 >= lo[i]).all(1) & (lo[:i] - 1e-8 <= hi[i]).all(1)
        for j in np.flatnonzero(possible):
            if shape.min_gap(pieces[j][1], 1e-6) <= 1e-8:
                neighbours[i].add(j)
                neighbours[j].add(i)
    linked = {i for i, (key, _) in enumerate(pieces) if key in roots}
    new = linked.copy()
    while new:
        new = set().union(*(neighbours[i] for i in new)) - linked
        linked.update(new)
    assert not [key for i, (key, _) in enumerate(pieces) if i not in linked]


def test_covers_clear_the_entire_lift_stroke_and_vertical_separation():
    docked, ascent, returned = _fittings(), _fittings("ascent"), _fittings("redocked")
    assert docked.keys() == ascent.keys()
    assert returned.keys() == {p.key for p in docked.values() if p.group == "cr-return"}
    # Reach is horizontal while the carriage is above the barrel, then pure
    # vertical at full extension. No interpolation between sparse poses needed.
    surface, _ = crew.build("unloaded")
    platform = next(p for p in surface if p.key == "cr-lift-deck")
    x_limit = placed(platform)[0][0][:, 0].min()
    stowed = next(p for p in crew.build()[0] if p.key == platform.key)
    z_limit = placed(stowed)[0][0][:, 2].min()
    swept_bore = _solid(S.tube((0.0, 0.0, 0.0), (0.0, 0.0, 12.0), 3.47, n_around=96))
    for k, p in docked.items():
        v = p.mesh[0]
        shift = [0.0, 0.0, crew.RISE if k in returned else 0.0]
        assert np.allclose(placed(ascent[k])[0][0], v + shift)
        if k in returned:
            assert np.hypot(*v[:, :2].T).max() < 3.46
            assert v[:, 2].max() < crew.HEIGHT - 0.02
        else:
            assert np.hypot(*v[:, :2].T).max() < 5.26
            assert x_limit - v[:, 0].max() > 0.29
            assert z_limit - v[:, 2].max() > 0.17
            assert (_solid(p.mesh) ^ swept_bore).is_empty()


def test_radiator_area_and_recessed_service_sockets():
    parts = _fittings()
    panels = parts["cr-af-radiators"]
    assert S.volume(panels.mesh) / (panels.thickness_mm * 1e-3) == pytest.approx(10 * 6 * 0.131 * 1.51)
    cap = _solid(parts["cr-af-caps"].mesh)
    shroud = _solid(parts["cr-af-sockets"].mesh)
    for i in range(1, 16):
        # The opening must run clear to the actual carbon plug. A display-only
        # hole would leave a hit on the underlying front surface.
        a = math.radians(i * 22.5 + 2.8125)
        direction = np.array([math.cos(a), math.sin(a), 0.0])
        offset = np.array([-direction[1], direction[0], 0.0]) * 0.014
        for z in (3.482, 3.795):
            start = direction * 5.097 + offset + [0.0, 0.0, z]
            end = start - 0.055 * direction
            assert not shroud.ray_cast(start, end)
            hits = cap.ray_cast(start, end)
            assert min(h.distance for h in hits) * 0.055 == pytest.approx(0.032)


def test_nominal_cold_gas_plumes_and_docking_sightlines_clear_the_free_vehicle():
    # Use a free return module with the lower stage and entry device gone.
    # These 1.5 m truncated exhaust cones make no carrier plume qualification.
    parts = [p for p in crew.build("redocked")[0] if p.group in ("cr-return", "cr-cabin")]
    plumes = []
    for i, jet in enumerate(airframe.rcs()["jets"]):
        start = np.array(jet["origin"]) + np.array(jet["axis"]) * (jet["length"] + 0.0001)
        r = jet["exit_r"] + 0.005
        cone = S.revolve([(0.0, 0.0), (r, 0.0), (r + 1.5 * math.tan(math.radians(15)), 1.5), (0.0, 1.5)], 32)
        key = f"jet-{i}"
        plumes.append(Part(key, key, "probe", "cr-af-n2", S.place(cone, start, jet["axis"]), "assumed", []))
    optics = next(p for p in parts if p.key == "cr-af-range-optics")
    eyes = _solid(optics.mesh).decompose()
    assert len(eyes) == 6
    for i, eye in enumerate(eyes):
        lower, upper = np.reshape(eye.bounding_box(), (2, 3))
        x, y, _ = (lower + upper) / 2
        column = S.tube((x, y, upper[2] + 1e-4), (x, y, 10.0), 0.08)
        key = f"optic-{i}"
        plumes.append(Part(key, key, "probe", "cr-glass", column, "assumed", []))
    result = audit(parts + plumes)
    assert not result["invalid"] and not result["overlaps"]


@pytest.mark.parametrize("phase", ["docked", "redocked"])
def test_independent_control_survives_any_isolated_quad(phase):
    # Use actual occupied ascent-stage mass moments at both main tank extremes.
    # Ignore the base and carrier in this free-body calculation.
    parts, dimensions = crew.build(phase)
    stage = dimensions["ascent"]
    up = [p for p in parts if p.key in stage["keys"]]
    gas = next(p for p in up if p.key == "cr-af-n2")
    assert gas.total_kg == pytest.approx(airframe.rcs()["propellant_kg"])
    assert len(airframe.rcs()["jets"]) == 16
    centre = sum(S.centroid(mesh) * p.copy_kg for p in up for mesh in placed(p)) / stage["mass_kg"]
    result = airframe.control_authority(centre)
    assert np.all(np.array(result["nominal"]) > [150, 150, 450, 720, 720, 900])
    assert np.all(np.array(result["one_quad_out"]) > [75, 75, 225, 360, 360, 450])
