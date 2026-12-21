"""Restraint, fit, sightline and fold checks in the seat's own frame."""

from dataclasses import replace
from itertools import product

import manifold3d as m
import numpy as np
import pytest

from shipyard import heavy_cabin as cabin
from shipyard import heavy_crew as crew
from shipyard import heavy_intersections as ix
from shipyard import solids as S


def _parts():
    parts = []
    cabin.furnish(crew._builder(parts, "people"), [(0.0, 0.0, 0.0, angle) for angle in crew.SEATS])
    return parts


def test_sixteen_people_two_terminals_and_clear_aisle():
    parts = _parts()
    assert len({p.key for p in parts}) == len(parts)
    for p in parts:
        angles = [place[3] for place in p.places]
        assert angles == (crew.SEATS[-2:] if p.key.startswith("cr-pilot-") else crew.SEATS)
        x, y, z = p.mesh[0].T
        assert x.min() >= 1.84 and x.max() <= 2.96
        assert z.min() >= 0 and z.max() <= 1.68
        assert (abs(y) <= np.minimum(0.41, 0.15 * x)).all()
        assert S.open_edges(p.mesh) == 0 and S.volume(p.mesh) > 0
    assert sum(p.total_kg for p in parts if p.key.startswith("cr-person-")) == 16 * crew.SUITED == 2080.0
    assert sum(p.total_kg for p in parts) == 2080.0 + 700.0
    result = ix.audit(parts)
    assert not result["invalid"] and not result["overlaps"]


def test_restraint_and_occupant_contact():
    # Every shell has a mechanical path to deck. Check the webbing
    # separately to verify all four straps actually have two terminations.
    parts = [replace(p, places=[(0.0, 0.0, 0.0, 0.0)]) for p in _parts()]
    invalid = []
    bodies = list(ix.Auditor()._bodies(parts, invalid))
    assert not invalid
    graph = [set() for _ in bodies]
    for a, b in ix._pairs(np.array([b.bounds() for b in bodies])):
        if bodies[a].solid.min_gap(bodies[b].solid, 1e-4) < 1e-8:
            graph[a].add(b)
            graph[b].add(a)
    deck = {i for i, b in enumerate(bodies) if abs(b.bounds()[0, 2]) < 1e-9}
    frontier = list(deck)
    while frontier:
        edges = graph[frontier.pop()] - deck
        deck.update(edges)
        frontier.extend(edges)
    assert len(deck) == len(bodies)
    web = [i for i, b in enumerate(bodies) if b.key == "cr-seat-harness"]
    assert len(web) == 8
    for i in web:
        assert sorted(bodies[j].key for j in graph[i]) == ["cr-seat-fittings", "cr-seat-harness"]


def test_pilot_view_both_eyes_through_visor():
    # Occupied masses fill the closed helmet. Check the external sightline
    # from screen toward eye, ending on the first optical surface.
    solids = {}
    for p in _parts():
        v, f = p.mesh
        solids[p.key] = m.Manifold(m.Mesh64(v, f.astype(np.uint64)))
    _, x, y0, y1, z0, z1 = cabin.DISPLAY
    for y, z, side in product((y0, 0.0, y1), (z0, 1.19, z1), (-1, 1)):
        start = (x + 0.0001, y, z)
        eye = np.asarray(cabin.EYE) + [0.0, side * 0.032, 0.0]
        hits = [(h.distance, key) for key, solid in solids.items() for h in solid.ray_cast(start, eye)]
        assert min(hits)[1] == "cr-person-visor"
    checks = cabin.checks()
    assert 0.65 < checks["screen_distance_m"] < 0.7
    assert 9.0 < checks["gaze_down_deg"] < 12.0
    assert checks["helmet_clear_m"] >= 0.18
    assert checks["boot_clear_m"] >= 0.016
    assert checks["knee_clear_m"] >= 0.12


def test_terminal_telescopes_then_folds_clear():
    with pytest.raises(ValueError):
        cabin._terminal(0.85, 0.1)
    metrics = cabin.checks()
    assert metrics["swept_radius_m"] > 1.43 and metrics["step_over_m"] < 0.14
    # Bound both screens throughout travel by the unused half-angle between
    # pilots. Projection onto the adjacent passenger axis clears its toe plate.
    v = np.vstack([a for a, _ in cabin._terminal()])
    angle = np.radians(18.0)
    assert abs(v[:, 1]).max() < metrics["swept_radius_m"] * np.tan(angle)
    neighbor = v[:, 0].max() * np.cos(angle) + abs(v[:, 1]).max() * np.sin(angle)
    parts = _parts()
    assert neighbor < min(p.mesh[0][:, 0].min() for p in parts if not p.key.startswith("cr-pilot-"))
    # Sweep snapshots independently check nested sliders, pivots and deck.
    pilot = [p for p in parts if p.key.startswith("cr-pilot-")]
    auditor = ix.Auditor()
    for progress in np.linspace(0.0, 2.0, 21):
        meshes = cabin._terminal(min(1.0, progress), max(0.0, progress - 1.0))
        assert min(v[:, 2].min() for v, _ in meshes) >= 0.0
        report = auditor.audit([replace(p, mesh=mesh) for p, mesh in zip(pilot, meshes, strict=True)])
        assert not report["invalid"] and not report["overlaps"]
