"""Catalog contract regressions; synthetic rows here are tests, never source snapshots."""
import math
import gzip
import hashlib
import json
import shutil
import sys
import struct
from pathlib import Path
from unittest.mock import patch

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_asteroid_phase1_dataset as asteroid
import build_kuiper_catalog as kuiper
import catalog_sources as sources
import generate_moon_ephemeris as moon


def row(**changes):
    value = dict(spkid="2000001", full_name="1 Example", a="2.7", e="0.1",
                 i="10", om="20", w="30", ma="40", per="1620.12567890123",
                 epoch="2461000.5", diameter="10", h="15", albedo=None,
                 spec_b=None, spec_t=None, **{"class": "MBA"})
    value.update(changes)
    return value


@pytest.mark.parametrize("a", ["2.2", "2.6", "3.1"])
def test_missing_science_is_unknown_at_every_belt_radius(a):
    records, counts, _ = asteroid._build_records([row(a=a)])
    assert records[0]["taxonomy_index"] == 255
    assert records[0]["taxonomy_name"] == "unknown"
    assert records[0]["albedo"] is None
    assert counts["unknown"] == 1


def test_observed_albedo_and_precise_period_survive_conversion():
    records, _, _ = asteroid._build_records([row(albedo="0.423", spec_t="V")])
    assert records[0]["albedo"] == 0.423
    assert records[0]["period_days"] == 1620.12567890123


def test_ambiguous_x_taxonomy_is_not_claimed_to_be_metallic():
    records, _, _ = asteroid._build_records([row(spec_b="X")])
    assert records[0]["taxonomy_index"] != 2


def test_diameter_uses_diameter_coefficient_and_requires_known_albedo():
    assert asteroid._estimate_diameter_km(15, None, 0.25) == pytest.approx(2.658)
    assert asteroid._estimate_diameter_km(15, None, None) is None


def test_missing_period_is_rejected_instead_of_silently_synthesized():
    with pytest.raises(ValueError, match="per"):
        asteroid._build_records([row(per=None)])


def test_source_identity_is_unique():
    with pytest.raises(ValueError, match="duplicate"):
        asteroid._build_records([row(), row()])


def test_population_order_is_diameter_descending_with_stable_identity_ties():
    records, _, _ = asteroid._build_records([
        row(spkid="3", diameter="3"), row(spkid="2", diameter="20"),
        row(spkid="1", diameter="20"),
    ])
    assert [r["source_id"] for r in records] == [1, 2, 3]


def test_publication_failure_cannot_mix_binary_and_metadata(tmp_path):
    output = tmp_path / "bundle"
    sources.publish_directory(output, {"catalog.bin": b"old-binary", "catalog.json": b"old-meta"})
    with patch.object(sources, "_exchange_directories", side_effect=OSError("exchange denied")):
        with pytest.raises(OSError, match="exchange denied"):
            sources.publish_directory(output, {"catalog.bin": b"new-binary", "catalog.json": b"new-meta"})
    assert (output / "catalog.bin").read_bytes() == b"old-binary"
    assert (output / "catalog.json").read_bytes() == b"old-meta"
    sources.publish_directory(output, {"catalog.bin": b"new-binary", "catalog.json": b"new-meta"})
    assert (output / "catalog.bin").read_bytes() == b"new-binary"
    assert (output / "catalog.json").read_bytes() == b"new-meta"


def test_missing_offline_inputs_never_attempt_network_or_touch_output(tmp_path):
    output = tmp_path / "output"
    output.mkdir()
    (output / "keep").write_bytes(b"original")
    with patch("urllib.request.urlopen", side_effect=AssertionError("network forbidden")):
        with pytest.raises(FileNotFoundError):
            asteroid.build_dataset(output, 100000, "a.bin", "a.json", tmp_path / "absent")
    assert {p.name: p.read_bytes() for p in output.iterdir()} == {"keep": b"original"}


def test_pinned_source_corruption_is_rejected_before_parse(tmp_path):
    url = sources.request_url("https://example.test/source", {"id": "1"})
    key = hashlib.sha256(url.encode()).hexdigest()
    raw = b'{"realistic":"test-only"}'
    (tmp_path / "manifest.json").write_bytes(sources.json_bytes({"schemaVersion": 1, "responses": {
        key: {"url": url, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()},
    }}))
    (tmp_path / f"{key}.json.gz").write_bytes(gzip.compress(raw.replace(b"test-only", b"corrupted")))
    with pytest.raises(ValueError, match="checksum"):
        sources.SourceStore(tmp_path).read("https://example.test/source", {"id": "1"})


def test_moon_missing_pin_fails_offline(tmp_path):
    with patch("urllib.request.urlopen", side_effect=AssertionError("network forbidden")):
        with pytest.raises(FileNotFoundError):
            moon._fetch_result(moon._query_params(moon.TARGETS[0], 2451545, 2451546, 0.5), tmp_path)


def test_moon_rejects_truncated_grid_instead_of_extending_query(tmp_path):
    sample = moon.ElementRow(2451545, 0.01, 1, 2, 3, 4, 5, 1000)
    with patch.object(moon, "_fetch_result", return_value="test-only"), patch.object(moon, "_parse_query", return_value=moon.QueryResult((sample,), 1, "SAT441L", "test")):
        with pytest.raises(RuntimeError, match="grid"):
            moon._query(moon.TARGETS[0], moon.COVERAGE_START_JD, 0.5, tmp_path)


def test_real_100k_artifacts_reproduce_offline_and_match_source_science(tmp_path):
    from fetch_jpl_sbdb import SBDB_API_URL, phase1_query_params
    from urllib.parse import urlparse

    # No source is derived from the committed binary. This independent side of
    # the conversion check consumes the raw provider JSON captured over HTTPS.
    store = sources.SourceStore()
    raw = json.loads(store.read(SBDB_API_URL, phase1_query_params()))
    fields = [name.lower() for name in raw["fields"]]
    original = {int(values[0]): dict(zip(fields, values)) for values in raw["data"]}
    assert len(original) == 100000
    assert urlparse(next(e["url"] for e in store.used.values())).hostname == "ssd-api.jpl.nasa.gov"
    for directory in (tmp_path / "first", tmp_path / "second"):
        with patch("socket.create_connection", side_effect=AssertionError("network forbidden")), patch("urllib.request.urlopen", side_effect=AssertionError("network forbidden")):
            asteroid.build_dataset(directory, 100000, asteroid.DEFAULT_BIN_NAME, asteroid.DEFAULT_META_NAME)
    first = tmp_path / "first"
    for name in (asteroid.DEFAULT_BIN_NAME, asteroid.DEFAULT_META_NAME, "sample_top_10.json"):
        expected = (asteroid.DEFAULT_OUTPUT_DIR / name).read_bytes()
        assert (first / name).read_bytes() == expected
        assert (tmp_path / "second" / name).read_bytes() == expected
    binary = (first / asteroid.DEFAULT_BIN_NAME).read_bytes()
    assert len(binary) == 12 + 88 * 100000
    source_ids = []
    unknown_taxonomy = unknown_albedo = 0
    previous_diameter = math.inf
    for offset in range(12, len(binary), 88):
        values = struct.unpack_from("<I10dBBH", binary, offset)
        source_id, period, diameter, albedo_code, taxonomy_code = values[0], values[8], values[9], values[10], values[11]
        source = original[source_id]
        assert period == float(source["per"])
        for index, field in enumerate(["epoch", "a", "e", "i", "om", "w", "ma"], 1):
            assert values[index] == float(source[field]) % 360 if field in ("om", "w", "ma") else values[index] == float(source[field])
        assert diameter == float(source["diameter"])
        assert diameter <= previous_diameter
        previous_diameter = diameter
        if source["albedo"] is None:
            assert albedo_code == 0
            unknown_albedo += 1
        else:
            assert albedo_code == float(source["albedo"])
        if not source["spec_b"] and not source["spec_t"]:
            assert taxonomy_code == 255
        if taxonomy_code == 2:
            assert source["spec_t"] == "M"
        unknown_taxonomy += taxonomy_code == 255
        source_ids.append(source_id)
    assert len(set(source_ids)) == 100000
    assert unknown_taxonomy > 90000
    metadata = json.loads((first / asteroid.DEFAULT_META_NAME).read_bytes())
    population = metadata["population_policy"]
    assert population["display_prefix_50000"]["fraction_of_stored"] == 0.5
    assert sum(population["stored"]["a_au_counts"]) == 100000
    assert sum(population["display_prefix_50000"]["inclination_deg_counts"]) == 50000
    assert population["stored"]["unknown_albedo_count"] == unknown_albedo
    assert population["stored"]["taxonomy"]["unknown"] == unknown_taxonomy


def test_check_and_dry_run_do_not_create_or_replace_output(tmp_path):
    absent = tmp_path / "absent"
    asteroid.build_dataset(absent, 1, "a.bin", "a.json", dry_run=True)
    assert not absent.exists()
    with pytest.raises(ValueError, match="artifact differs"):
        asteroid.build_dataset(absent, 1, "a.bin", "a.json", check=True)
    assert not absent.exists()
    output = tmp_path / "present"
    sources.publish_directory(output, {"a.bin": b"old", "a.json": b"old", "sample_top_10.json": b"old"})
    with pytest.raises(ValueError, match="artifact differs"):
        asteroid.build_dataset(output, 1, "a.bin", "a.json", check=True)
    assert {p.read_bytes() for p in output.iterdir()} == {b"old"}


def test_bad_artifact_names_fail_without_writing(tmp_path):
    for binary, meta in (("../escape", "a.json"), ("same", "same"), ("sample_top_10.json", "a.json")):
        with pytest.raises(ValueError):
            asteroid.build_dataset(tmp_path / "output", 1, binary, meta)
    assert list(tmp_path.iterdir()) == []


def test_single_moon_artifact_write_failure_retains_old_bytes(tmp_path):
    path = tmp_path / "moon.json"
    path.write_bytes(b"old")
    with patch.object(sources.os, "replace", side_effect=OSError("injected rename failure")):
        with pytest.raises(OSError):
            sources.publish_file(path, b"new")
    assert path.read_bytes() == b"old"
    assert list(tmp_path.iterdir()) == [path]


def test_moon_multi_target_failure_does_not_publish_partial_artifact(tmp_path):
    path = tmp_path / "moon.json"
    original = sources.json_bytes({"bodies": {t.body_id: {} for t in moon.TARGETS}})
    path.write_bytes(original)
    with patch.object(sys, "argv", ["generator", "--write", "--offline", "--output-path", str(path)]), patch.object(moon, "_generate_target", side_effect=[{"test-only": True}, RuntimeError("injected second target failure")]):
        with pytest.raises(RuntimeError, match="second target"):
            moon.main()
    assert path.read_bytes() == original


def test_moon_subset_cannot_silently_replace_full_population(tmp_path):
    path = tmp_path / "moon.json"
    original = sources.json_bytes({"bodies": {t.body_id: {} for t in moon.TARGETS}})
    path.write_bytes(original)
    with patch.object(sys, "argv", ["generator", "--write", "--bodies", "titan", "--output-path", str(path)]):
        with pytest.raises(SystemExit) as failure:
            moon.main()
    assert failure.value.code == 2
    assert path.read_bytes() == original


# ── Kuiper catalog (build_kuiper_catalog.py) ─────────────────────────────────

def kuiper_row(**overrides):
    base = {
        "spkid": "3000001", "full_name": "  (2001 AB)", "h": "6.0", "diameter": None, "albedo": None,
        "e": "0.05", "a": "44.0", "i": "2.0", "om": "10", "w": "20", "ma": "30", "per": "106000",
        "epoch": "2461200.5", "class": "TNO", "condition_code": "3", "sats": "0",
    }
    return {**base, **overrides}


def test_kuiper_orbit_bins_follow_the_documented_rules():
    assert kuiper.orbit_bin(39.4, 0.25, 15.0) == (kuiper.RESONANCE_CANDIDATE, False)
    assert kuiper.orbit_bin(47.8, 0.30, 10.0) == (kuiper.RESONANCE_CANDIDATE, False)
    assert kuiper.orbit_bin(44.0, 0.05, 2.0) == (kuiper.CLASSICAL, True)      # cold: 42-48 AU, i < 5, e < 0.1
    assert kuiper.orbit_bin(47.6, 0.05, 2.0) == (kuiper.CLASSICAL, True)      # the belt's outer edge, inside the 2:1 band
    assert kuiper.orbit_bin(47.8, 0.20, 2.0) == (kuiper.RESONANCE_CANDIDATE, False)  # flat but eccentric: not cold
    assert kuiper.orbit_bin(44.0, 0.15, 2.0) == (kuiper.CLASSICAL, False)     # flat but eccentric, outside the bands
    assert kuiper.orbit_bin(44.0, 0.05, 12.0) == (kuiper.CLASSICAL, False)    # hot
    assert kuiper.orbit_bin(37.0, 0.05, 2.0) == (kuiper.CLASSICAL, False)     # inner belt is never cold
    assert kuiper.orbit_bin(80.0, 0.40, 20.0) == (kuiper.DETACHED, False)     # q = 48 AU
    assert kuiper.orbit_bin(80.0, 0.60, 20.0) == (kuiper.SCATTERED, False)    # q = 32 AU
    assert kuiper.orbit_bin(44.0, 0.40, 5.0) == (kuiper.SCATTERED, False)     # q = 26 AU


def test_kuiper_albedo_comes_from_the_class_median_unless_jpl_measured_it():
    record = kuiper.build_records([kuiper_row()])[0]
    assert record["albedo"] == 0.15 and not record["albedo_measured"]
    measured = kuiper.build_records([kuiper_row(albedo="0.31", diameter="250")])[0]
    assert measured["albedo"] == 0.31 and measured["albedo_measured"]
    assert measured["diameter_km"] == 250.0 and measured["diameter_measured"]


def test_kuiper_size_is_estimated_from_brightness_at_the_assumed_albedo():
    record = kuiper.build_records([kuiper_row(h="6.0", a="44.0", e="0.05", i="12.0")])[0]   # hot classical, p = 0.08
    assert record["diameter_km"] == pytest.approx(1329.0 / math.sqrt(0.08) * 10 ** (-6.0 / 5.0), rel=1e-12)
    assert not record["diameter_measured"]


def test_kuiper_selection_keeps_fair_orbits_and_drops_pluto_the_named_and_unusable_rows():
    rows = [
        kuiper_row(spkid="3000001", condition_code="7"),
        kuiper_row(spkid="3000002", condition_code="8"),
        kuiper_row(spkid="3000003", condition_code=None),
        kuiper_row(spkid=str(kuiper.PLUTO_SPKID)),
        kuiper_row(spkid=str(next(iter(kuiper.NAMED_SPKIDS)))),
        kuiper_row(spkid="3000004", h=None),
        kuiper_row(spkid="3000005", **{"class": "CEN"}),
    ]
    records, excluded = kuiper.select(rows)
    assert [r["source_id"] for r in records] == [3000001]
    assert excluded == {"condition_code_above_7": 1, "no_condition_code": 1, "pluto_is_a_planet_catalog_body": 1,
                        "named_objects_kept_from_horizons": 1, "no_brightness_or_diameter": 1, "not_tno": 1}


def test_kuiper_records_round_trip_through_the_binary_layout():
    records = kuiper.build_records([kuiper_row(spkid="3000009", sats="2", condition_code="5"), kuiper_row(spkid="3000008")])
    binary = kuiper.pack(records)
    magic, version, _, stride, _, count = struct.unpack_from("<4sBBBBI", binary)
    assert (magic, version, stride, count) == (b"KBOC", 1, kuiper.STRIDE_BYTES, 2)
    assert len(binary) == kuiper.HEADER_BYTES + 2 * kuiper.STRIDE_BYTES
    first = struct.unpack_from(kuiper.RECORD_FORMAT, binary, kuiper.HEADER_BYTES)
    assert first[0] == 3000008                                     # sorted by source id
    second = struct.unpack_from(kuiper.RECORD_FORMAT, binary, kuiper.HEADER_BYTES + kuiper.STRIDE_BYTES)
    assert second[0] == 3000009 and second[12] == 5 and second[13] == 2


def test_kuiper_pinned_snapshot_builds_the_same_bytes_every_time():
    first = kuiper.dataset_artifacts()
    second = kuiper.dataset_artifacts()
    assert first == second
    meta = json.loads(first[kuiper.META_NAME])
    assert meta["stored_count"] * kuiper.STRIDE_BYTES + kuiper.HEADER_BYTES == len(first[kuiper.BIN_NAME])
    assert meta["selection"]["condition_code_max"] == 7
    kept = meta["stored_count"] + sum(meta["selection"]["excluded"].values())
    assert kept == meta["source_rows"] == 9220
    assert meta["counts"]["with_satellites"] > 50


def test_committed_kuiper_catalog_is_byte_identical_to_an_offline_rebuild(tmp_path):
    # What `build_kuiper_catalog.py --offline --check` does, run here so CI's script tests cover it.
    kuiper.build(kuiper.DEFAULT_OUTPUT_DIR, check=True)
    changed = tmp_path / "kuiper-catalog"
    shutil.copytree(kuiper.DEFAULT_OUTPUT_DIR, changed)
    binary = bytearray((changed / kuiper.BIN_NAME).read_bytes())
    binary[-1] ^= 1
    (changed / kuiper.BIN_NAME).write_bytes(bytes(binary))
    with pytest.raises(ValueError, match="artifact differs"):
        kuiper.build(changed, check=True)
