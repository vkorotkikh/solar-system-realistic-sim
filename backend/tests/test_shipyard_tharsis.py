"""Tharsis uses the same nozzle plane, tanks and mass distribution in the yard and in flight."""

import json
import math
from pathlib import Path

import numpy as np
import pytest
from shipyard import solids, tharsis
from shipyard.parts import placed


def test_closed_parts_and_deployed_envelope():
    parts, dims = tharsis.ship()
    assert len({p.key for p in parts}) == len(parts)
    for part in parts:
        assert solids.open_edges(part.mesh) == 0, part.key
        assert solids.volume(part.mesh) > 0, part.key
    vertices = np.vstack([v for part in parts if part.shown for v, _ in placed(part)])
    assert vertices[:, 2].min() == pytest.approx(0)
    assert vertices[:, 2].max() == dims["length"] == 480
    assert len(dims["berths"]) == 6
    assert len(dims["decks"]) == 24
    assert sum(len(part.mesh[1]) * len(part.places) for part in parts) < 400_000


def test_browser_layout_matches_current_solids():
    path = Path(tharsis.__file__).parent / "Martian/tharsis/layout.json"
    actual = json.loads(path.read_text(encoding="utf-8"))
    expected = tharsis.flight_layout()
    # Allow for platform-specific rounding in trigonometry and the inertia sum.
    assert actual.keys() == expected.keys()
    for key in expected.keys() - {"tanks"}:
        np.testing.assert_allclose(actual[key], expected[key], rtol=1e-12, atol=1e-10, err_msg=key)
    for tank, data in zip(actual["tanks"], expected["tanks"], strict=True):
        assert tank.keys() == data.keys()
        for key in data:
            np.testing.assert_allclose(tank[key], data[key], rtol=1e-12, atol=1e-10, err_msg=key)


def test_drive_axes_and_radiating_faces():
    parts = {p.key: p for p in tharsis.ship()[0]}
    layout = tharsis.flight_layout()
    centres = np.array(parts["drive"].places)[:, :2]
    assert centres.shape == (4, 2)
    np.testing.assert_allclose(layout["nozzles"], centres)
    np.testing.assert_allclose(centres.sum(axis=0), 0, atol=1e-10)
    np.testing.assert_allclose(np.abs(centres), 30 / math.sqrt(2))
    leaf = parts["wing-leaf"]
    assert len(leaf.places) == 6
    area = solids.volume(leaf.mesh) / (leaf.thickness_mm / 1000)
    assert layout["radiatorAreaM2"] == 45_000
    assert layout["radiatorAreaM2"] == pytest.approx(2 * area * len(leaf.places))


def test_dry_moments_and_loaded_mass():
    parts, dims = tharsis.ship()
    layout = tharsis.flight_layout()
    dry = [p for p in parts if p.group != "propellant" and p.copy_kg]
    mass = sum(p.total_kg for p in dry)
    moment = sum(p.copy_kg * solids.centroid(mesh) for p in dry for mesh in placed(p))
    assert 0 < mass <= layout["dryMassKg"]
    np.testing.assert_allclose(layout["dryComM"], moment / mass, atol=1e-7)
    tensor = np.array(layout["dryInertiaKgM2"])
    assert np.array_equal(tensor, tensor.T)
    assert np.linalg.eigvalsh(tensor).min() > 0

    prop = next(p for p in parts if p.key == "co2")
    assert len(layout["tanks"]) == len(prop.places) == 30
    for tank, mesh in zip(layout["tanks"], placed(prop), strict=True):
        assert tank["capacityKg"] == 5_000_000
        assert tank["capacityKg"] == pytest.approx(solids.volume(mesh) * 1000)
        assert math.pi * tank["radiusM"] ** 2 * tank["lengthM"] == pytest.approx(solids.volume(mesh))
        centre = np.array(tank["aftEndM"]) + [0, 0, tank["lengthM"] / 2]
        np.testing.assert_allclose(centre, solids.centroid(mesh), atol=1e-9)
    assert set(layout["quartersM"]) <= set(dims["decks"])
    crew = len(layout["quartersM"]) * layout["berthsPerDeck"]
    assert crew == 800
    assert layout["dryMassKg"] + prop.total_kg + crew * 100 == pytest.approx(300_000_000)
