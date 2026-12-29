"""The impact physics draws Drover Heavy from numbers written in TypeScript. Hold them to the ship model."""

import re
from pathlib import Path

import pytest

from shipyard import drover, starship

LAYOUT = Path(__file__).parents[2] / "src/frontend/features/spacecraft-physics/craft/droverHeavy.ts"


def _number(name: str) -> float:
    found = re.search(rf"\b{name}: (-?[0-9.]+)", LAYOUT.read_text(encoding="utf-8"))
    assert found, name
    return float(found.group(1))


def test_stations_match_the_ship_model():
    _, d = drover.ship()
    crew, tank, node, haven = d["z_crew"], d["tank"], d["node"], d["haven"]
    expected = {
        "hullRadiusM": drover.R_HULL,
        "tankCount": len(d["z_tank"]),
        "firstTankZ": d["z_tank"][0],
        "tankPitchM": d["z_tank"][1] - d["z_tank"][0],
        "tankDomeM": tank["h"],
        "tankBarrelM": tank["barrel"],
        "tankCapacityM3": tank["capacity_m3"],
        "tankBumperRadiusM": drover.R_HULL + drover.BUMPER_GAP + drover.BUMPER_T,
        "crewAftZ": crew,
        "steelEndZ": crew + starship.Z_NOSE,
        "crewAxisY": drover.Y_PAIR,
        "halfLengthM": drover.HAVEN_HALF,
        "shelterHalfM": drover.SHELTER_HALF,
        "x": abs(node["x"]),
        "aftZ": node["z"][0],
        "forwardZ": node["z"][1],
        # The storage deck is one deck above the last whole one under the cut; the head is 6.5 m above it.
        "headZ": crew + 40.09 + 6.50,
        "shoulderZ": crew + 40.09 + 6.50 + 3.78,
        "matingZ": crew + 50.59,
    }
    for name, value in expected.items():
        assert _number(name) == pytest.approx(value, rel=1e-4), name
    assert haven["z"] == pytest.approx(242.2597, abs=1e-4)
    assert 40.09 in [round(z, 2) for z in d["crew"]["floors"]]
