"""Catalog vehicle ids in the planner's two vehicle checks (design task T4, decision D17).

A catalog id is checked with full tanks as one stage, collapsed by the flight layer's
stage export. For the shipped Starship Block 3 ship that stage is, by hand:
dry 85,000 kg, propellant 1,252,173.913 + 347,826.087 = 1,600,000 kg, and specific
impulse 2 / (1/350 + 1/380) = 364.3835616 s (three engines at 350 s, three at 380 s,
equal thrust, all along the ship's axis).
"""

from __future__ import annotations

from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

import server

STARSHIP_STAGE = {"name": "Starship ship, Block 3", "dry_mass_kg": 85_000.0,
                  "propellant_mass_kg": 1_600_000.0, "isp_s": 364.3835616438356}
CHECK = {"burns_km_s": [3.6, 1.2], "payload_mass_kg": 10_000.0, "reserve_fraction": 0.05}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(server.app, "middleware_stack", None)  # out of the suite-wide rate-limit window
    with TestClient(server.app, raise_server_exceptions=False) as test_client:
        yield test_client


def _same(a, b) -> bool:
    """Two JSON answers that agree, numbers to 1e-12 (pytest.approx does not take nested dicts)."""
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(_same(a[key], b[key]) for key in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(map(_same, a, b))
    if isinstance(a, float) and isinstance(b, float):
        return a == pytest.approx(b, rel=1e-12)
    return a == b


def test_a_catalog_id_checks_the_same_stage_as_typing_it_in(client) -> None:
    """Rejects: a catalog ship checked with anything but its full tanks and exported stage.
    The typed stage carries the hand value of the specific impulse, one digit from the export's."""
    typed = client.post("/planner/vehicle-check", json={**CHECK, "stages": [STARSHIP_STAGE]})
    by_id = client.post("/planner/vehicle-check", json={**CHECK, "vehicle_id": "starship-block3-ship"})
    assert typed.status_code == by_id.status_code == 200
    assert _same(by_id.json(), typed.json())
    assert by_id.json()["feasible"] is True
    assert by_id.json()["totalPropellantInitialKg"] == 1_600_000.0


def _refusal_type(response) -> str:
    """The kind of the first schema error, after checking it is the trajectory routes' 422."""
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["code"] == "trajectory_request_validation_error"
    return detail["context"]["errors"][0]["type"]


@pytest.mark.parametrize(
    "body, error_type",
    [
        ({**CHECK, "vehicle_id": "enterprise"}, "value_error"),
        ({**CHECK, "vehicle_id": "starship-block3-ship", "stages": [STARSHIP_STAGE]}, "value_error"),
        (dict(CHECK), "value_error"),
        ({**CHECK, "vehicle_id": ""}, "string_too_short"),
        ({**CHECK, "vehicle_id": 7}, "string_type"),
    ],
)
def test_the_vehicle_check_needs_exactly_one_known_vehicle(client, body: dict, error_type: str) -> None:
    """Rejects: an unknown id reaching the catalog lookup as a server error; a doubled or
    missing vehicle being checked anyway. The error kind keeps "unknown field" from passing."""
    assert _refusal_type(client.post("/planner/vehicle-check", json=body)) == error_type


MISSION = {"from_id": "earth", "target_id": "mars", "return_id": "earth", "departure_jd": 2460500.5,
           "ephemeris_provider": "kepler", "assist_pool": [], "max_assists": 0, "risk_samples": 30}


@pytest.fixture
def mission(monkeypatch):
    """The real route and request model; the planner itself is replaced by a recorder."""
    received: list[dict] = []

    def recorder(payload, context):
        received.append(payload)
        return {"recommendation": {"recorded": True}}  # no recommendation would answer 422

    monkeypatch.setattr(server, "SOLAR_SECURITY_CONFIG", replace(server.SOLAR_SECURITY_CONFIG, profile="local"))
    monkeypatch.setattr(server.app, "middleware_stack", None)
    monkeypatch.setattr(server, "_run_mission_plan", recorder)
    with TestClient(server.app, raise_server_exceptions=False) as test_client:
        yield test_client, received


def test_the_mission_planner_receives_the_catalog_vehicle_as_its_stage(mission) -> None:
    client, received = mission
    response = client.post("/mission/plan", json={**MISSION, "vehicle_id": "starship-block3-ship"})
    assert response.status_code == 200
    assert received[0]["vehicle"] == {"name": "Starship ship, Block 3", "stages": [pytest.approx(STARSHIP_STAGE)]}


def test_a_mission_without_a_vehicle_still_uses_the_planners_default(mission) -> None:
    client, received = mission
    assert client.post("/mission/plan", json=MISSION).status_code == 200
    assert "vehicle" not in received[0]


def test_fictional_catalog_vehicle_uses_the_shipyard_stage_in_both_planners(mission):
    from flight.catalog import full_stage, get_vehicle
    from shipyard.Martian import arsia

    client, received = mission
    ship_id = "battlecruiser-heavy-v3"
    assert get_vehicle(ship_id) is arsia.vehicle()
    stage = full_stage(ship_id)
    assert stage.isp_s * arsia.G0 == pytest.approx(10 * arsia.EXHAUST_SPEED)
    result = client.post("/planner/vehicle-check", json={**CHECK, "vehicle_id": ship_id})
    assert result.status_code == 200 and result.json()["feasible"]
    assert result.json()["totalPropellantInitialKg"] == pytest.approx(arsia.flight_spec()["propellantKg"])
    # The catalog-only performance envelope must not change validation of typed stages.
    assert client.post("/planner/vehicle-check", json={**CHECK, "stages": [vars(stage)]}).status_code == 422
    assert client.post("/mission/plan", json={**MISSION, "vehicle_id": ship_id}).status_code == 200
    assert received[0]["vehicle"]["stages"] == [pytest.approx(vars(stage))]


@pytest.mark.parametrize(
    "extra",
    [
        {"vehicle_id": "enterprise"},
        {"vehicle_id": "starship-block3-ship", "vehicle": {"name": "typed", "stages": [STARSHIP_STAGE]}},
    ],
)
def test_a_mission_with_an_unknown_or_doubled_vehicle_is_refused_before_any_work(mission, extra: dict) -> None:
    client, received = mission
    assert _refusal_type(client.post("/mission/plan", json={**MISSION, **extra})) == "value_error"
    assert received == []
