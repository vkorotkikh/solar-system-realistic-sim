"""ASGI contract for the replayable thermal source timeline."""
from __future__ import annotations

import asyncio
from collections import OrderedDict
import math
import threading
from unittest.mock import Mock

from fastapi.testclient import TestClient
import pytest

import server
from sim.epoch_contract import SUPPORTED_JD_MAX_TDB, SUPPORTED_JD_MIN_TDB
from solar_delivery import MAX_DECODED_BYTES, MAX_ENCODED_BYTES


ROUTE = "/solar/eruptions"
EPOCH = 2461390.512345678
AT_EPOCH = f"{ROUTE}?jd_tdb={EPOCH}"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(server, "SOLAR_SECURITY_CONFIG", server._load_solar_security_config({}))
    monkeypatch.setattr(server, "_solar_eruptions_rate_locks", OrderedDict())
    monkeypatch.setattr(server, "SOLAR_ERUPTIONS_RATE_LIMIT_PER_WINDOW", 90)
    client = TestClient(server.app)
    try:
        yield client
    finally:
        client.close()


@pytest.mark.parametrize(("query", "code"), [
    ("jd_tdb=2461390&mu=1", "unknown_query_parameters"),
    ("jd_tdb=2461390&jd=2461390", "unknown_query_parameters"),
    ("jd_tdb=2461390&jd%5Ftdb=2461390", "duplicate_query_parameters"),
    ("jd_tdb=2461390&", "invalid_query_parameters"),
    ("jd_tdb=2447892.4999999999", "jd_out_of_range"),
    ("jd_tdb=2469807.5000000001", "jd_out_of_range"),
    *[(f"jd_tdb={value}", "invalid_jd_tdb") for value in
      ("", "NaN", "-Inf", "1e999", "1e-500", "private-marker", "2_461_390", "0" * 65)],
])
def test_invalid_query_precedes_admission(client, query, code):
    response = client.get(f"{ROUTE}?{query}")
    assert response.status_code == 400
    assert response.json()["detail"]["code"] == code
    assert "private-marker" not in response.text
    assert not server._solar_eruptions_rate_locks


def test_only_emission_tdb_is_required(client):
    params = client.get("/openapi.json").json()["paths"][ROUTE]["get"]["parameters"]
    assert len(params) == 1 and params[0]["name"] == "jd_tdb" and params[0]["required"]
    assert "emission" in params[0]["description"] and "TDB" in params[0]["description"]
    assert client.get(ROUTE).status_code == 422
    assert client.get(f"{ROUTE}?jd={EPOCH}").status_code == 422
    assert not server._solar_eruptions_rate_locks


@pytest.fixture
def window(monkeypatch):
    from sim import solar_eruption_window

    def echo(epoch):
        with pytest.raises(RuntimeError):
            asyncio.get_running_loop()
        return {"epoch": epoch}

    fake = Mock(side_effect=echo)
    monkeypatch.setattr(solar_eruption_window, "eruption_window", fake)
    return fake


@pytest.mark.parametrize("profile", ["local", "network"])
def test_authenticated_rate_budget_isolated_from_other_solar_routes(client, window, monkeypatch, profile):
    monkeypatch.setattr(server, "SOLAR_SECURITY_CONFIG", server._load_solar_security_config({
        "SOLAR_SECURITY_PROFILE": profile,
        "SOLAR_PHYSICS_API_KEYS": "first-key,second-key",
    }))
    monkeypatch.setattr(server, "SOLAR_ERUPTIONS_RATE_LIMIT_PER_WINDOW", 1)
    monkeypatch.setattr(server, "_solar_physics_rate_locks", OrderedDict())
    monkeypatch.setattr(server, "_solar_radiation_rate_locks", OrderedDict())
    assert client.get(AT_EPOCH).status_code == 401
    assert not server._solar_eruptions_rate_locks

    first = {"X-API-Key": "first-key"}
    assert client.get(AT_EPOCH, headers=first).json() == {"epoch": EPOCH}
    limited = client.get(AT_EPOCH, headers=first)
    assert limited.status_code == 429 and int(limited.headers["Retry-After"]) > 0
    assert client.get(AT_EPOCH, headers={"X-API-Key": "second-key"}).status_code == 200
    assert window.call_count == 2
    assert not server._solar_physics_rate_locks and not server._solar_radiation_rate_locks


@pytest.mark.parametrize("failure", [
    RuntimeError("private-marker"),
    {"events": [{"samples": [{"temperature_k": math.nan}]}]},
])
def test_worker_errors_and_nonfinite_json_are_sanitized(client, window, failure):
    window.side_effect = [failure]
    response = client.get(AT_EPOCH)
    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "solar_eruptions_unavailable"
    assert int(response.headers["Retry-After"]) > 0
    assert "private-marker" not in response.text


def test_over_budget_results_are_not_delivered(client, window):
    window.side_effect = [{"events": ["x" * MAX_DECODED_BYTES]}]
    response = client.get(AT_EPOCH, headers={"Accept-Encoding": "gzip"})
    assert response.status_code == 413
    assert response.json()["detail"]["code"] == "solar_eruptions_too_large"


def test_timeout_retains_worker_permit_until_recovery(client, window, monkeypatch):
    release = threading.Event()
    guard = threading.BoundedSemaphore(1)
    monkeypatch.setattr(server, "_solar_eruptions_concurrent_guard", guard)
    monkeypatch.setattr(server, "SOLAR_ERUPTIONS_REQUEST_TIMEOUT_SECONDS", 0.1)

    def blocked(_epoch):
        assert release.wait(timeout=5)
        return {}

    window.side_effect = blocked
    try:
        timeout = client.get(AT_EPOCH)
        assert timeout.status_code == 503 and timeout.json()["detail"]["code"] == "solar_eruptions_timeout"
        busy = client.get(AT_EPOCH)
        assert busy.status_code == 503 and busy.json()["detail"]["code"] == "solar_eruptions_saturated"
        assert int(busy.headers["Retry-After"]) > 0
        window.assert_called_once_with(EPOCH)
    finally:
        release.set()
    assert guard.acquire(timeout=2)
    guard.release()
    assert client.get(AT_EPOCH).status_code == 200


@pytest.mark.parametrize("epoch", [SUPPORTED_JD_MIN_TDB, EPOCH, SUPPORTED_JD_MAX_TDB, 2450767.533154812])
def test_real_window_has_exact_clipped_bounds_and_lossless_delivery(client, epoch):
    # The last epoch covers a dense cluster with 26 possible midlife starts including cooling.
    params = {"jd_tdb": epoch}
    response = client.get(ROUTE, params=params, headers={"Accept-Encoding": "gzip"})
    assert response.status_code == 200, response.text
    assert response.headers["Cache-Control"] == "no-store"
    assert response.headers["Content-Encoding"] == "gzip"
    assert "Accept-Encoding" in response.headers["Vary"]
    assert int(response.headers["Content-Length"]) <= MAX_ENCODED_BYTES
    assert len(response.content) <= MAX_DECODED_BYTES
    state = response.json()
    assert state["model"] == "synthetic-thermal-eruptions-v1"
    assert state["start_jd_tdb"] == max(epoch - 2, SUPPORTED_JD_MIN_TDB)
    assert state["end_jd_tdb"] == min(epoch + 2, SUPPORTED_JD_MAX_TDB)
    assert state["events"]
    assert all(event["samples"][0]["age_s"] == 0 for event in state["events"])
    uncompressed = client.get(ROUTE, params=params, headers={"Accept-Encoding": "identity"})
    assert uncompressed.status_code == 200 and "Content-Encoding" not in uncompressed.headers
    assert uncompressed.content == response.content


def test_seek_into_quiet_interval_clears_prior_events(client):
    # No midlife onset between 2459193.315 and 2459200.760 TDB. Even the
    # longest three-day cooling curve ends before this second window.
    assert client.get(AT_EPOCH).json()["events"]
    quiet = client.get(ROUTE, params={"jd_tdb": 2459198.5})
    assert quiet.status_code == 200 and quiet.json()["events"] == []
    assert quiet.headers["Cache-Control"] == "no-store"
