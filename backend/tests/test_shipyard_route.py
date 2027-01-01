"""The shipyard's standalone page, shared renderer and HTTP boundaries."""

import ast
import importlib
import json
import logging
import os
import re
import threading
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from unittest.mock import Mock, call

import pytest
from fastapi.testclient import TestClient

import server
from shipyard import drover, starship, viewer

ORIGIN = "http://localhost:5173"
PROTOCOL = '<meta name="shipyard-protocol" content="1">'
client = TestClient(server.app, raise_server_exceptions=False)


@pytest.fixture(autouse=True)
def _fresh_shipyard(monkeypatch):
    # Give each case a fresh rate window and keep stub pages out of other tests.
    monkeypatch.setattr(server.app, "middleware_stack", None)
    monkeypatch.setattr(server, "_shipyard_page_cache", {})


class _BodyParser(HTMLParser):
    attributes = None

    def handle_starttag(self, tag, attrs):
        if tag == "body":
            self.attributes = dict(attrs)


# Value: protects=sealed standalone pages; fails_when=the route opts into embedding or drops CSP;
#   why_new=file output has no HTTP headers; seam=none; no_claim=browser enforcement
def test_drover_is_sealed_and_only_the_app_can_mark_it_embedded():
    """One page per ship gives both URLs identical bytes and exactly one replacement site."""
    response = client.get("/shipyard/drover", headers={"Origin": ORIGIN})
    assert response.status_code == 200
    assert response.headers["content-type"] == "text/html; charset=utf-8"
    assert response.headers["content-security-policy"] == "sandbox allow-scripts"
    assert response.headers["access-control-allow-origin"] == ORIGIN
    assert "content-encoding" not in response.headers
    head = response.text[:response.text.index("</head>")]
    assert f"<title>{drover.NAME}: ship solids</title>" in head
    assert PROTOCOL in head
    body = _BodyParser()
    body.feed(response.text)
    assert "data-embed" not in body.attributes
    assert response.content.count(b"<body>") == 1
    assert client.get("/shipyard/drover?embed=true").content == response.content


# Value: protects=per-ship page reuse; fails_when=the cache is bypassed or aliases ships;
#   why_new=equal HTML alone cannot detect rebuilds; seam=none; no_claim=build speed
def test_cache_builds_once_per_ship(monkeypatch, caplog):
    """Drover twice and Starship once require two builds for two distinct models."""
    page = Mock(side_effect=lambda model: model.NAME)
    monkeypatch.setattr(viewer, "page", page)
    with caplog.at_level(logging.INFO):
        assert client.get("/shipyard/drover").text == drover.NAME
        assert client.get("/shipyard/drover").text == drover.NAME
        assert client.get("/shipyard/starship").text == starship.NAME
    assert page.call_args_list == [call(drover), call(starship)]
    assert sum("shipyard: built the drover page" in line for line in caplog.messages) == 1


# Value: protects=an explicit ship allowlist; fails_when=an unknown ship triggers an import;
#   why_new=the CLI accepts arbitrary module names; seam=none; no_claim=CLI restrictions
@pytest.mark.parametrize("name", ["heavy", "viewer", "solids", "parts", "nonexistent", "drover.py", "x" * 65])
def test_unknown_ship_never_imports_the_name(monkeypatch, name):
    """Only the two ship IDs are public and at most 64 characters of input are echoed."""
    attempt = Mock(side_effect=AssertionError("unexpected dynamic import"))
    monkeypatch.setattr(importlib, "import_module", attempt)
    response = client.get(f"/shipyard/{name}", headers={"Origin": ORIGIN})
    assert response.status_code == 404
    assert response.headers["access-control-allow-origin"] == ORIGIN
    assert response.json()["detail"] == {
        "code": "shipyard_unknown_ship",
        "retryable": False,
        "message": f"no ship named '{name[:64]}'; ships: {', '.join(sorted(viewer.SHIPS))}",
    }
    attempt.assert_not_called()


# Value: protects=one-segment route; fails_when=encoded slashes are accepted;
#   why_new=unknown IDs still match the route; seam=none; no_claim=proxy normalization
def test_encoded_slash_cannot_select_a_ship():
    """Decoding the slash adds a segment beyond the single ship parameter."""
    assert client.get("/shipyard/..%2Fserver").status_code == 404


# Value: protects=shared ship quota; fails_when=unknown IDs consume it or each ship gets its own;
#   why_new=the trajectory budget has different paths and error text; seam=none; no_claim=cluster quotas
def test_request_limit_counts_only_ship_pages(monkeypatch):
    """Five unknown IDs cost zero, then 30 Drover pages exhaust both ships' minute."""
    monkeypatch.setattr(viewer, "page", lambda model: "<body>")
    for _ in range(5):
        assert client.get("/shipyard/unknown").status_code == 404
    for _ in range(30):
        assert client.get("/shipyard/drover").status_code == 200
    for ship in ("drover", "starship"):
        response = client.get(f"/shipyard/{ship}", headers={"Origin": ORIGIN})
        assert response.status_code == 429
        assert 1 <= int(response.headers["retry-after"]) <= 60
        assert response.headers["access-control-allow-origin"] == ORIGIN
        assert response.json()["detail"] == {
            "code": "shipyard_rate_limit_exceeded",
            "message": "Ship page request limit exceeded; retry later.",
            "retryable": True,
            "context": {"maximumRequests": 30, "windowSeconds": 60.0},
        }
    assert client.get("/shipyard/unknown").status_code == 404
    assert client.post("/planner/vehicle-check", json={}).status_code == 422


# Value: protects=recovery from transient build failures; fails_when=errors leak or poison the cache;
#   why_new=the shared error handler does not test retries; seam=none; no_claim=browser retry UI
def test_failure_is_logged_and_sanitized_then_retried(monkeypatch, caplog):
    """One failure and one successful retry require two calls even after a third GET."""
    page = Mock(side_effect=[RuntimeError("private build details"), "<body>recovered"])
    monkeypatch.setattr(viewer, "page", page)
    response = client.get("/shipyard/drover", headers={"Origin": ORIGIN})
    assert response.status_code == 500
    assert response.text == "Internal Server Error"
    assert response.headers["access-control-allow-origin"] == ORIGIN
    assert caplog.messages.count("shipyard: building the drover page failed") == 1
    for _ in range(2):
        retry = client.get("/shipyard/drover")
        assert retry.status_code == 200
        assert retry.text == "<body>recovered"
    assert page.call_count == 2


# Value: protects=template edits on a warm backend; fails_when=stale bytes outlive an edit;
#   why_new=ordinary hits do not exercise invalidation; seam=none; no_claim=file watching
def test_template_mtime_invalidates_the_page(monkeypatch, tmp_path):
    """Two distinct modification times require exactly two builds over three GETs."""
    template = tmp_path / "viewer.html"
    template.write_bytes(viewer.TEMPLATE.read_bytes())
    monkeypatch.setattr(viewer, "TEMPLATE", template)
    page = Mock(side_effect=["first", "second"])
    monkeypatch.setattr(viewer, "page", page)
    assert client.get("/shipyard/drover").text == "first"
    stamp = template.stat().st_mtime_ns + 1_000_000_000
    os.utime(template, ns=(stamp, stamp))
    assert client.get("/shipyard/drover").text == "second"
    assert client.get("/shipyard/drover").text == "second"
    assert page.call_count == 2


# Value: protects=responsive liveness during unlocked builds; fails_when=the event loop or another build blocks;
#   why_new=sequential requests only see warm hits; seam=none; no_claim=production throughput
def test_concurrent_cold_builds_leave_liveness_responsive(monkeypatch):
    """Two builders plus this thread meet before either builder may finish."""
    started = threading.Barrier(3, timeout=10)
    release = threading.Event()

    def build(model):
        started.wait()
        assert release.wait(timeout=10)
        return model.NAME

    monkeypatch.setattr(viewer, "page", build)
    # A context-managed client shares one event loop across these requests.
    with TestClient(server.app) as shared_client, ThreadPoolExecutor(max_workers=2) as pool:
        requests = [pool.submit(shared_client.get, "/shipyard/drover") for _ in range(2)]
        try:
            started.wait()
            assert shared_client.get("/health/live").json() == {"status": "ok"}
        finally:
            release.set()
        for request in requests:
            assert request.result().text == drover.NAME


# Value: protects=both real model pages; fails_when=the renderer selects the wrong model or protocol;
#   why_new=the route tests use mostly stubs; seam=none; no_claim=WebGL output
@pytest.mark.parametrize("model", viewer.SHIPS.values(), ids=viewer.SHIPS.keys())
def test_page_uses_the_ships_title_and_protocol(model):
    """Each model supplies its own display name and both use protocol 1."""
    html = viewer.page(model)
    head = html[:html.index("</head>")]
    assert f"<title>{model.NAME}: ship solids</title>" in head
    assert PROTOCOL in head


# Value: protects=existing file exports; fails_when=the CLI and HTTP renderers diverge;
#   why_new=previous file tests only checked a name; seam=none; no_claim=OBJ files
def test_build_writes_exact_render_bytes(tmp_path):
    """UTF-8 encoding the same text once gives the bytes on disk."""
    data = {"name": "Stage Δ"}
    out = tmp_path / "stage.html"
    viewer.build(data, out)
    assert out.read_bytes() == viewer.render(data).encode("utf-8")


# Value: protects=escaped titles and inline JSON; fails_when=ship data can close a tag or supply code;
#   why_new=real models lack these sentinels; seam=none; no_claim=browser enforcement
def test_render_escapes_title_and_data_and_defaults_to_no_detail_layer():
    """The title uses HTML entities, and every '<' in the script data uses a JSON escape."""
    data = {"name": "Stage <A> & B", "detailScript": "</script>"}
    expected = viewer.TEMPLATE.read_text(encoding="utf-8").replace("__TITLE__", "Stage &lt;A&gt; &amp; B: ship solids")
    expected = expected.replace("/*__SHIP_DETAIL__*/", "const detailLayer = null;")
    expected = expected.replace(
        "/*__DATA__*/", r'window.DATA = {"name":"Stage \u003cA> & B","detailScript":"\u003c/script>"};'
    )
    assert viewer.render(data) == expected, "Keep tests/browser/shipyardPage.ts in sync with viewer.render"


# Value: protects=realistic browser fixture shape; fails_when=the model or fixture gains unmatched keys;
#   why_new=browser tests load synthetic meshes; seam=none; no_claim=geometric accuracy
def test_mini_fixture_matches_real_ship_data():
    """The two synthetic parts use the same fields as the first real Drover part."""
    path = "tests/browser/fixtures/shipyard-mini.json"
    fixture = json.loads((Path(__file__).resolve().parents[2] / path).read_text(encoding="utf-8"))
    model = viewer.ship_data(drover)

    def check_keys(sample, real):
        missing, extra = real.keys() - sample.keys(), sample.keys() - real.keys()
        assert not missing and not extra, (
            f"{path}: missing keys {missing}, extra keys {extra} against viewer.ship_data: update the fixture"
        )

    check_keys(fixture, model)
    assert len(fixture["parts"]) == 2
    for part in fixture["parts"]:
        check_keys(part, model["parts"][0])


# Value: protects=rate coverage for every allowed ship; fails_when=one of the lists changes alone;
#   why_new=paths must be available before lazy viewer import; seam=none; no_claim=app picker options
def test_limited_paths_match_the_ship_allowlist():
    """Each module gets exactly one path with its public ID after /shipyard/."""
    assert viewer.SHIPS == {"starship": starship, "drover": drover}
    limited = server.SHIPYARD_PAGE_PATHS
    routes = {f"/shipyard/{ship}" for ship in viewer.SHIPS}
    assert limited == routes, (
        f"the request limit (backend/server.py, SHIPYARD_PAGE_PATHS) has only {limited - routes}; "
        f"the route (backend/shipyard/viewer.py, SHIPS) has only {routes - limited}: add each ship to the other"
    )


# Value: protects=flame placement on real ships; fails_when=no modeled part matches the nozzle list;
#   why_new=the synthetic ship has only one nozzle type; seam=none; no_claim=flame brightness
@pytest.mark.parametrize("ship,model", viewer.SHIPS.items())
def test_each_ship_has_a_nozzle_in_the_template(ship, model):
    """At least one listed part per ship provides the nozzle exit ring and placements."""
    html = viewer.TEMPLATE.read_text(encoding="utf-8")
    match = re.search(r"const\s+NOZZLES\s*=\s*(\[[^\]]*\])", html)
    assert match, "Missing NOZZLES array in viewer_template.html"
    nozzles = ast.literal_eval(match.group(1))
    parts, _ = model.ship()
    assert any(part.key in nozzles for part in parts), (
        f"no engine flame for {ship}: add its nozzle part's key to NOZZLES in viewer_template.html"
    )
