"""Determinism and in-range requests for /solar/physics (R4).

The old PFSS cache keyed results only by Carrington rotation, so the
first request's fidelity could affect later results for that rotation.

`wall_epoch_jd_tdb` and its deprecated alias are response metadata, so they are
excluded from comparisons. All physical state must be reproducible for a
fixed explicit epoch.
"""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

import server
from server import app

pytestmark = pytest.mark.usefixtures("runner_independent_solar_deadline")
client = TestClient(app)

_JD = 2_461_000.5


def _payload(**params):
    resp = client.get("/solar/physics", params={"jd_tdb": _JD, "forcing": "synthetic", **params})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    body.pop("wall_epoch_jd_tdb", None)
    body.pop("wall_epoch_jd", None)
    return body


def test_identical_requests_are_byte_identical() -> None:
    assert _payload(fidelity="operational") == _payload(fidelity="operational")


def test_different_fidelity_yields_a_different_payload() -> None:
    # The PFSS cache must not serve an operational result to a high-fidelity caller.
    assert _payload(fidelity="operational") != _payload(fidelity="high")


def test_jd_inside_the_window_is_accepted() -> None:
    resp = client.get("/solar/physics", params={"jd_tdb": server.J2000_JD})
    assert resp.status_code == 200
