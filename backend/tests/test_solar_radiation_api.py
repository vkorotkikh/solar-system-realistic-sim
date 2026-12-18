"""ASGI contract for the on-demand synthetic thermal continuum."""
from __future__ import annotations

import asyncio
from collections import OrderedDict
import math
import threading
from unittest.mock import Mock

from fastapi.testclient import TestClient
import pytest

import server
from sim import solar_radiation
from sim.epoch_contract import SUPPORTED_JD_MAX_TDB, SUPPORTED_JD_MIN_TDB


ROUTE = "/solar/radiation"
AT_EPOCH = f"{ROUTE}?jd_tdb=2461390.5"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(server, "SOLAR_SECURITY_CONFIG", server._load_solar_security_config({}))
    monkeypatch.setattr(server, "_solar_radiation_rate_locks", OrderedDict())
    client = TestClient(server.app)
    try:
        yield client
    finally:
        client.close()


@pytest.fixture
def model(monkeypatch):
    def echo(jd_tdb, mu):
        # This worker must have no running asyncio loop.
        with pytest.raises(RuntimeError):
            asyncio.get_running_loop()
        return {"epoch_jd_tdb": jd_tdb, "mu": mu}

    fake = Mock(side_effect=echo)
    monkeypatch.setattr(solar_radiation, "radiation_state", fake)
    return fake


@pytest.mark.parametrize(("query", "epoch", "mu"), [
    (f"jd_tdb={SUPPORTED_JD_MIN_TDB}", SUPPORTED_JD_MIN_TDB, 1.0),
    (f"jd_tdb={SUPPORTED_JD_MAX_TDB}&mu=-1", SUPPORTED_JD_MAX_TDB, -1.0),
    ("mu=0&jd_tdb=2461390.5", 2461390.5, 0.0),
    ("jd%5Ftdb=2.4613905e%2B6&mu=1e-7", 2461390.5, 1e-7),
    ("jd_tdb=2461390.5&mu=5e-324", 2461390.5, math.ulp(0.0)),
])
def test_query_round_trip_off_event_loop(client, model, query, epoch, mu):
    response = client.get(f"{ROUTE}?{query}")
    assert response.status_code == 200
    assert response.json() == {"epoch_jd_tdb": epoch, "mu": mu}
    model.assert_called_once_with(epoch, mu)


def test_required_epoch_and_query_documentation(client, model):
    operation = client.get("/openapi.json").json()["paths"][ROUTE]["get"]
    params = {p["name"]: p for p in operation["parameters"]}
    assert set(params) == {"jd_tdb", "mu"}
    assert params["jd_tdb"]["required"] and "TDB" in params["jd_tdb"]["description"]
    assert params["mu"]["required"] is False
    assert client.get(f"{ROUTE}?mu=1").status_code == 422
    model.assert_not_called()
    assert not server._solar_radiation_rate_locks


@pytest.mark.parametrize(("query", "code"), [
    ("jd_tdb=2461390.5&jd=2461390.5", "unknown_query_parameters"),
    ("jd_tdb=2461390.5&forcing=private-marker", "unknown_query_parameters"),
    ("jd_tdb=2461390.5&jd%5ftdb=2461390.5", "duplicate_query_parameters"),
    ("jd_tdb=2461390.5&mu=0&mu=1", "duplicate_query_parameters"),
    ("jd_tdb=2461390.5&&mu=0", "invalid_query_parameters"),
    (f"jd_tdb={math.nextafter(SUPPORTED_JD_MIN_TDB, -math.inf)}", "jd_out_of_range"),
    (f"jd_tdb={math.nextafter(SUPPORTED_JD_MAX_TDB, math.inf)}", "jd_out_of_range"),
    ("jd_tdb=2447892.4999999999", "jd_out_of_range"),
    ("jd_tdb=2469807.5000000001", "jd_out_of_range"),
    ("jd_tdb=2461390.5&mu=1.0000000000000001", "invalid_mu"),
    ("jd_tdb=2461390.5&mu=1e-500", "invalid_mu"),
    ("jd_tdb=2461390.5&mu=1e99999999999999999999999999", "invalid_mu"),
    *[(f"jd_tdb={value}", "invalid_jd_tdb") for value in
      ("", "NaN", "Inf", "1e999", "private-marker", "%202461390.5", "2_461_390.5", "0" * 128 + "2461390")],
    *[(f"jd_tdb=2461390.5&mu={value}", "invalid_mu") for value in
      ("", "-Inf", "NaN", "1e999", "true", "1.0000000000000002", "-1.0001", "0%20", "０")],
])
def test_bad_queries_do_not_reach_admission_or_model(client, model, query, code):
    response = client.get(f"{ROUTE}?{query}")
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert detail["code"] == code
    assert detail["retryable"] is False
    assert "private-marker" not in response.text
    assert not server._solar_radiation_rate_locks
    model.assert_not_called()


@pytest.mark.parametrize("profile", ["local", "network"])
def test_authentication_and_rate_budget_are_independent_of_physics(client, model, monkeypatch, profile):
    config = server._load_solar_security_config({
        "SOLAR_SECURITY_PROFILE": profile,
        "SOLAR_PHYSICS_API_KEYS": "first-key,second-key",
    })
    monkeypatch.setattr(server, "SOLAR_SECURITY_CONFIG", config)
    monkeypatch.setattr(server, "SOLAR_PHYSICS_RATE_LIMIT_PER_WINDOW", 1)
    monkeypatch.setattr(server, "_solar_physics_rate_locks", OrderedDict())
    assert client.get(AT_EPOCH).status_code == 401
    assert not server._solar_radiation_rate_locks

    first = {"X-API-Key": "first-key"}
    assert client.get(AT_EPOCH, headers=first).status_code == 200
    limited = client.get(AT_EPOCH, headers=first)
    assert limited.status_code == 429
    assert int(limited.headers["Retry-After"]) > 0
    assert client.get(AT_EPOCH, headers={"X-API-Key": "second-key"}).status_code == 200
    assert model.call_count == 2
    assert not server._solar_physics_rate_locks


@pytest.mark.parametrize("failure", [
    RuntimeError("private-marker"),
    {"source": {"radiated_j": math.nan}},
    {"receivers": [{"euv": {"normal_w_m2": math.inf}}]},
])
def test_failed_and_nonfinite_results_are_sanitized(client, model, failure):
    model.side_effect = [failure]
    response = client.get(AT_EPOCH)
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "solar_radiation_unavailable"
    assert int(response.headers["Retry-After"]) > 0
    assert "private-marker" not in response.text


def test_timeout_keeps_capacity_owned_until_worker_returns(client, model, monkeypatch):
    release = threading.Event()
    guard = threading.BoundedSemaphore(1)
    monkeypatch.setattr(server, "_solar_radiation_concurrent_guard", guard)
    monkeypatch.setattr(server, "SOLAR_RADIATION_REQUEST_TIMEOUT_SECONDS", 0.1)

    def blocked(*_args):
        assert release.wait(timeout=5)
        return {}

    model.side_effect = blocked
    try:
        timed_out = client.get(AT_EPOCH)
        assert timed_out.status_code == 503
        assert timed_out.json()["detail"]["code"] == "solar_radiation_timeout"
        busy = client.get(AT_EPOCH)
        assert busy.status_code == 503
        assert busy.json()["detail"]["code"] == "solar_radiation_saturated"
        assert int(busy.headers["Retry-After"]) > 0
        model.assert_called_once()
    finally:
        release.set()
    assert guard.acquire(timeout=2)
    guard.release()


@pytest.mark.parametrize(("epoch", "mu"), [
    (SUPPORTED_JD_MIN_TDB, -0.5), (2461390.5, 1.0), (SUPPORTED_JD_MAX_TDB, 0.5),
])
def test_real_snapshot_has_three_receivers_and_finite_json(client, epoch, mu):
    response = client.get(ROUTE, params={"jd_tdb": epoch, "mu": mu})
    assert response.status_code == 200, response.text
    state = response.json()
    assert state["model"] == "synthetic-thermal-continuum-v1"
    assert state["epoch_jd_tdb"] == epoch and state["mu"] == mu
    assert sorted(r["body"] for r in state["receivers"]) == ["earth", "mars", "moon"]
    for receiver in state["receivers"]:
        assert receiver["emission_jd_tdb"] < epoch
        for band in ("xray", "euv"):
            data = receiver[band]
            assert math.isfinite(data["normal_w_m2"])
            assert data["upper_w_m2"] == data["normal_w_m2"] * max(0, mu) * data["transmission_upper"]
