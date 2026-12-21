"""The Kuiper catalog builder: selection, size estimates, layout and reproducibility."""
from __future__ import annotations

import json
import math
import struct

import pytest

import build_kuiper_catalog as kc


def row(**overrides):
    base = {
        "spkid": "3000001", "full_name": "  (2001 AB)", "h": "6.0", "diameter": None, "albedo": None,
        "e": "0.05", "a": "44.0", "i": "2.0", "om": "10", "w": "20", "ma": "30", "per": "106000",
        "epoch": "2461200.5", "class": "TNO", "condition_code": "3", "sats": "0",
    }
    return {**base, **overrides}


def test_orbit_bins_follow_the_documented_rules():
    assert kc.orbit_bin(39.4, 0.25, 15.0) == (kc.RESONANCE_CANDIDATE, False)
    assert kc.orbit_bin(47.8, 0.30, 10.0) == (kc.RESONANCE_CANDIDATE, False)
    assert kc.orbit_bin(44.0, 0.05, 2.0) == (kc.CLASSICAL, True)      # cold: 42-48 AU, i < 5, e < 0.1
    assert kc.orbit_bin(47.6, 0.05, 2.0) == (kc.CLASSICAL, True)      # the belt's outer edge, inside the 2:1 band
    assert kc.orbit_bin(47.8, 0.20, 2.0) == (kc.RESONANCE_CANDIDATE, False)  # flat but eccentric: not cold
    assert kc.orbit_bin(44.0, 0.15, 2.0) == (kc.CLASSICAL, False)     # flat but eccentric, outside the bands
    assert kc.orbit_bin(44.0, 0.05, 12.0) == (kc.CLASSICAL, False)    # hot
    assert kc.orbit_bin(37.0, 0.05, 2.0) == (kc.CLASSICAL, False)     # inner belt is never cold
    assert kc.orbit_bin(80.0, 0.40, 20.0) == (kc.DETACHED, False)     # q = 48 AU
    assert kc.orbit_bin(80.0, 0.60, 20.0) == (kc.SCATTERED, False)    # q = 32 AU
    assert kc.orbit_bin(44.0, 0.40, 5.0) == (kc.SCATTERED, False)     # q = 26 AU


def test_albedo_comes_from_the_class_median_unless_jpl_measured_it():
    record = kc.build_records([row()])[0]
    assert record["albedo"] == 0.15 and not record["albedo_measured"]
    measured = kc.build_records([row(albedo="0.31", diameter="250")])[0]
    assert measured["albedo"] == 0.31 and measured["albedo_measured"]
    assert measured["diameter_km"] == 250.0 and measured["diameter_measured"]


def test_size_is_estimated_from_brightness_at_the_assumed_albedo():
    record = kc.build_records([row(h="6.0", a="44.0", e="0.05", i="12.0")])[0]   # hot classical, p = 0.08
    assert record["diameter_km"] == pytest.approx(1329.0 / math.sqrt(0.08) * 10 ** (-6.0 / 5.0), rel=1e-12)
    assert not record["diameter_measured"]


def test_selection_keeps_fair_orbits_and_drops_pluto_the_named_and_unusable_rows():
    rows = [
        row(spkid="3000001", condition_code="7"),
        row(spkid="3000002", condition_code="8"),
        row(spkid="3000003", condition_code=None),
        row(spkid=str(kc.PLUTO_SPKID)),
        row(spkid=str(next(iter(kc.NAMED_SPKIDS)))),
        row(spkid="3000004", h=None),
        row(spkid="3000005", **{"class": "CEN"}),
    ]
    records, excluded = kc.select(rows)
    assert [r["source_id"] for r in records] == [3000001]
    assert excluded == {"condition_code_above_7": 1, "no_condition_code": 1, "pluto_is_a_planet_catalog_body": 1,
                        "named_objects_kept_from_horizons": 1, "no_brightness_or_diameter": 1, "not_tno": 1}


def test_records_round_trip_through_the_binary_layout():
    records = kc.build_records([row(spkid="3000009", sats="2", condition_code="5"), row(spkid="3000008")])
    binary = kc.pack(records)
    magic, version, _, stride, _, count = struct.unpack_from("<4sBBBBI", binary)
    assert (magic, version, stride, count) == (b"KBOC", 1, kc.STRIDE_BYTES, 2)
    assert len(binary) == kc.HEADER_BYTES + 2 * kc.STRIDE_BYTES
    first = struct.unpack_from(kc.RECORD_FORMAT, binary, kc.HEADER_BYTES)
    assert first[0] == 3000008                                     # sorted by source id
    second = struct.unpack_from(kc.RECORD_FORMAT, binary, kc.HEADER_BYTES + kc.STRIDE_BYTES)
    assert second[0] == 3000009 and second[12] == 5 and second[13] == 2


def test_the_pinned_snapshot_builds_the_same_bytes_every_time():
    first = kc.dataset_artifacts()
    second = kc.dataset_artifacts()
    assert first == second
    meta = json.loads(first[kc.META_NAME])
    assert meta["stored_count"] * kc.STRIDE_BYTES + kc.HEADER_BYTES == len(first[kc.BIN_NAME])
    assert meta["selection"]["condition_code_max"] == 7
    kept = meta["stored_count"] + sum(meta["selection"]["excluded"].values())
    assert kept == meta["source_rows"] == 9220
    assert meta["counts"]["with_satellites"] > 50
