"""Cross-check physical and rendered assemblies, including discrete cargo handling positions."""

import math

import numpy as np
import pytest

from shipyard import drover, heavy, heavy_review, starship
from shipyard import solids as S
from shipyard.parts import TAGS, placed


def test_replacement_has_no_cone_or_unsupported_views_and_preserves_standalone():
    original, _ = drover.ship()
    ss, _ = starship.ship()
    assert "pair-nose" in {p.key for p in original}
    assert "nose" in {p.key for p in ss}
    parts, d = heavy.assembly("empty")
    assert d["cutoff_z"] == d["z_crew"] + starship.Z_NOSE
    assert d["crew"]["cabins"] >= drover.CREW
    assert not {"pair-nose", "comm-masts", "comm-dishes"} & {p.key for p in parts}
    assert not {"bridge", "crew-section", "comms", "crew-cutaway"} & {v["key"] for v in heavy.views()}
    assert "pair-nose" not in heavy.SURFACES
    assert not heavy.HOLES
    by_key = {p.key: p for p in parts}
    # Only windows serving lost decks disappear. Retain lower-deck windows in the steel barrel.
    for key in ("living-windows", "working-windows", "pair-decks", "pair-ladders"):
        assert max(v[:, 2].max() for v, _ in placed(by_key[key])) <= d["cutoff_z"]
    for old in original:
        if old.group in {"engines", "shield", "tanks", "structure", "power", "service", "propellant"}:
            current = by_key[old.key]
            assert old.places == current.places
            assert math.isclose(old.total_kg, current.total_kg)
    assert drover.ship()[1]["crew"]["length"] > d["cutoff_z"] - d["z_crew"]


def test_open_and_closed_bores_and_continuous_axial_approach():
    report = heavy_review.approach()
    assert report["opposite_clearance_m"] > 1.0
    for state, path in report["paths"].items():
        assert path["radius_m"] <= 5.45, (state, path)
        assert abs(path["docking_gap_m"]) < 1e-7
        assert 9 < path["protected_path_m"] < 11
        assert not path["blocked_path_m3"]
        assert len(path["closed_obstructions_m3"]) >= 6
        assert not path.get("blocked_transfer_m3"), state
    for hits in report["closed_bores_m3"].values():
        assert set(hits) == {"ca-gates", "ca-cover-target", *("ca-cover-" + name for name, *_ in heavy.carrier.LAYERS)}
        for name, _, _, thickness in heavy.carrier.LAYERS:
            assert hits["ca-cover-" + name] >= math.pi * 0.78**2 * thickness - 1e-8


def test_measure_whole_assembly_lengths_and_independent_departures():
    _, docked = heavy.ship()
    lengths, mass = {}, {}
    for key in heavy.ORBIT:
        parts, d = heavy.assembly(key)
        m = heavy.STATES[key]
        assert d["crew_open"] == (bool(m.crew) and m.departing != "crew")
        assert d["freight_open"] == (bool(m.freight) and m.departing != "freight")
        mass[key] = sum(p.total_kg for p in parts)
        assert d["bounds_m"][0][2] == pytest.approx(0)
        for prefix, phase in (("cr-", m.crew), ("fr-", m.freight)):
            assert any(p.key.startswith(prefix) for p in parts) == bool(phase)
        if key in {"recover", "redocked"}:
            assert not any(p.group in {"cr-base", "cr-lift", "cr-entry"} for p in parts)
        shields = [p for p in parts if p.key.startswith("sg-")]
        assert d["shroud_kg"] == pytest.approx(sum(p.total_kg for p in shields))
        assert d["shroud_kg"] == pytest.approx(docked["shroud_kg"])
        assert d["carrier_kg"] == pytest.approx(sum(p.total_kg for p in parts if not p.key.startswith(("cr-", "fr-"))))
        if m.departing:
            assert m.doors == ((1, 0) if m.departing == "crew" else (0, 1))
            prefix = "cr-" if m.departing == "crew" else "fr-"
            assert heavy.bounds([p for p in parts if p.key.startswith(prefix)])[0][2] > heavy.bounds(shields)[1][2]
        else:
            assert 307 < d["length"] < 308
            assert d["length"] == pytest.approx(docked["length"])
        # Only the vehicle complement changes the length inside the permanent sleeves.
        if key in {"empty", "freight", "crew", "both", "redocked"}:
            lengths[key] = heavy.bounds([p for p in parts if not p.key.startswith("sg-")])[1][2]
    assert lengths["empty"] < 300
    assert lengths["empty"] < lengths["freight"] < lengths["crew"] <= lengths["both"] < docked["length"]
    assert lengths["empty"] < lengths["redocked"] < lengths["crew"]
    assert mass["both"] == pytest.approx(mass["crew"] + mass["freight"] - mass["empty"])
    assert mass["empty"] < mass["redocked"] < mass["crew"]
    assert lengths["both"] == pytest.approx(lengths["empty"] + docked["crew_vehicle"]["height"])
    assert mass["both"] == pytest.approx(mass["exposed"])
    assert mass["both"] == pytest.approx(mass["parting"])
    assert mass["sealed"] == pytest.approx(mass["empty"])


def test_serialized_poses_match_real_hardware_for_every_mode():
    # Check topology and evidence once per catalogue variant, even when many phases use it.
    catalogue = heavy.viewer_parts()
    variants = {p.key: p for p in catalogue}
    groups = dict(heavy.GROUPS)
    assert len(variants) == len(catalogue)
    for p in variants.values():
        assert S.open_edges(p.mesh) == 0 and S.volume(p.mesh) > 0, p.key
        assert np.isfinite(p.mesh[0]).all()
        assert p.group in groups and p.material in heavy.MATERIALS
        assert p.tag in TAGS and all(len(c) == 4 and c[2] in TAGS for c in p.claims)
        assert p.copy_kg >= 0
    assert set(heavy.SURFACES) <= variants.keys()
    metadata = heavy.viewer_data()
    assert set(heavy.STATES) == {m["key"] for m in metadata["missions"]}
    for m in metadata["missions"]:
        scene, _ = heavy.assembly(m["key"])
        actual = {p.key: p for p in scene}
        assert len(m["poses"]) == len(actual)
        assert {k.split("--")[0] for k in m["poses"]} == actual.keys(), m["key"]
        for k, poses in m["poses"].items():
            p = variants[k]
            q = actual[k.split("--")[0]]
            assert p.copy_kg == pytest.approx(q.copy_kg)
            assert len(poses) == len(q.places)
            local = p.mesh[0]
            # Distributed samples per mesh catch axis, sign and origin errors in the JS transform contract.
            idx = np.linspace(0, len(local) - 1, min(11, len(local)), dtype=int)
            for pose, copy in zip(poses, q.places, strict=True):
                x, y, z, turn, flip = pose
                v = S.place((local[idx], None), turn_deg=turn)[0]
                if flip:
                    v *= [1, -1, -1]
                expected = S.place((q.mesh[0][idx], None), copy[:3], turn_deg=copy[3])[0]
                assert np.allclose(v + [x, y, z], expected, rtol=0, atol=1e-7), (m["key"], k)
        if m["key"] in heavy.SURFACE:
            assert all(not q[4] for poses in m["poses"].values() for q in poses)


def test_camera_never_controls_membership_and_route_has_all_steps():
    presets = heavy.views()
    index = {v["key"]: v for v in presets}
    assert len(index) == len(presets)
    assert index["door-sweep"]["steps"] == ["both", "parting", "exposed"]
    assert index["fr-route"]["steps"] == [
        "deployed",
        "open",
        "unloading",
        "extended",
        "lowered",
        "clear",
        "bags",
        "unloaded",
    ]
    for state, m in heavy.STATES.items():
        assert state in index[m.view]["missions"]
        if state in heavy.SURFACE:
            assert list(index[m.view]["up"]) == [0, 0, 1]
    assert all(np.linalg.norm(np.subtract(v["target"], v["eye"])) > 0 for v in presets)
    with pytest.raises(KeyError):
        heavy.assembly("obsolete-cones")


def test_departure_mass_comparison_uses_actual_removed_parts_and_no_future_waste():
    data = heavy.summary()
    parts, d = heavy.ship()
    assert data["total_budget_kg"] == pytest.approx(sum(p.total_kg for p in drover.ship()[0]))
    assert data["total_solids_kg"] == pytest.approx(sum(p.total_kg for p in parts))
    assert data["total_solids_kg"] == pytest.approx(sum(row["solids_kg"] for row in data["rows"]))
    _, carrier = heavy.carrier.build(False, False)
    for key in ("goods_m3", "waste_m3", "goods_kg", "waste_capacity_kg"):
        assert d[key] == carrier[key]
    assert not any(p.material == "ca-waste" and p.total_kg for p in parts)
    assert d["growth_kg"] == pytest.approx(d["added_kg"] - d["removed_kg"])
    assert 0 < data["com_m"] < d["length"]
