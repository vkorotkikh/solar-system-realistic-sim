"""Timing, identity and geometry of replayable synthetic heat pulses."""
import math

import pytest

from sim import solar_eruption_window as windows
from sim.epoch_contract import SUPPORTED_JD_MAX_TDB, SUPPORTED_JD_MIN_TDB
from sim.solar_active_regions import (
    J2000_JD,
    build_active_regions,
    region_lifetime,
    region_polarity_dirs,
)
from sim.solar_eruption_curve import MAX_AGE_S
from sim.solar_radiation import region_emission


@pytest.mark.parametrize("jd", [
    math.nan, math.inf, -math.inf, None, True, "2451545",
    math.nextafter(SUPPORTED_JD_MIN_TDB, -math.inf),
    math.nextafter(SUPPORTED_JD_MAX_TDB, math.inf),
])
def test_reject_invalid_emission_epoch(jd):
    with pytest.raises(ValueError, match="TDB"):
        windows.eruption_window(jd)


@pytest.mark.parametrize("jd", [SUPPORTED_JD_MIN_TDB, J2000_JD + 0.123456, SUPPORTED_JD_MAX_TDB])
def test_exact_clipped_window_is_complete_sorted_and_unique(jd):
    window = windows.eruption_window(jd)
    start = max(SUPPORTED_JD_MIN_TDB, jd - 2)
    end = min(SUPPORTED_JD_MAX_TDB, jd + 2)
    assert window["model"] == "synthetic-thermal-eruptions-v1"
    assert window["start_jd_tdb"] == start
    assert window["end_jd_tdb"] == end
    events = window["events"]
    assert events == sorted(events, key=lambda e: (e["start_jd_tdb"], e["event_id"]))
    assert len({event["event_id"] for event in events}) == len(events) <= 105
    expected = []
    for region in build_active_regions():
        _, birth, lifetime = region_lifetime(region, jd)
        if start <= birth + lifetime / 2 <= end:
            expected.append((birth + lifetime / 2, f"ar-{region.idx:03d}@{birth}"))
    observed = [(e["start_jd_tdb"], e["event_id"]) for e in events if e["start_jd_tdb"] >= start]
    assert observed == sorted(expected)
    for event in events:
        last_age = event["samples"][-1]["age_s"]
        assert 200 < last_age <= MAX_AGE_S
        assert event["start_jd_tdb"] + last_age / 86_400 >= start
    if jd == SUPPORTED_JD_MIN_TDB:
        # Synthetic ar-036 is already cooling when the simulation opens.
        assert any(e["event_id"].startswith("ar-036@") and e["start_jd_tdb"] < start for e in events)


def test_quiet_interval_is_empty():
    # A 7.45 day gap between successive onsets leaves this whole window quiet.
    assert windows.eruption_window(2459198.5)["events"] == []


def test_budget_and_rotating_footpoints_match_the_same_emergence():
    # Close onsets 1.704 s apart must remain separate even in one 0.01-day bin.
    jd = 2456755.69305
    events = windows.eruption_window(jd)["events"]
    pair = [e for e in events if abs(e["start_jd_tdb"] - jd) * 86_400 < 2]
    assert len(pair) == 2
    for event in pair:
        onset = event["start_jd_tdb"]
        region = build_active_regions()[int(event["event_id"][3:6])]
        source = region_emission(region, onset)
        assert source["age_s"] == 0
        for key in ("event_id", "duration_s", "energy_j"):
            assert event[key] == source[key]
        dt = 0.25
        angle = dt * event["rotation_rad_day"]
        _, negative, positive, *_ = region_polarity_dirs(region, onset + dt)
        for pole, expected in (("negative", negative), ("positive", positive)):
            x, y, z = event[pole]
            rotated = (
                x * math.cos(angle) - y * math.sin(angle),
                x * math.sin(angle) + y * math.cos(angle),
                z,
            )
            assert rotated == pytest.approx(expected, abs=1e-11)


def test_inclusive_onset_and_actual_cooling_cutoff(monkeypatch):
    region = build_active_regions()[0]
    monkeypatch.setattr(windows, "build_active_regions", lambda: (region,))
    onset = J2000_JD + region_lifetime(region, J2000_JD)[2] / 2
    first = onset - 2
    assert not windows.eruption_window(math.nextafter(first, -math.inf))["events"]
    event, = windows.eruption_window(first)["events"]
    last = onset + event["samples"][-1]["age_s"] / 86_400 + 2
    assert windows.eruption_window(last)["events"] == [event]
    assert not windows.eruption_window(math.nextafter(last, math.inf))["events"]


def test_cache_reuses_only_the_same_emergence_and_isolates_mutations(monkeypatch):
    region = build_active_regions()[0]
    monkeypatch.setattr(windows, "build_active_regions", lambda: (region,))
    recurrence = 45 + 30 * region.strength
    onset = J2000_JD + 0.65 * recurrence / 2
    windows._event.cache_clear()
    original, = windows.eruption_window(onset)["events"]
    later, = windows.eruption_window(onset + recurrence)["events"]
    assert original["event_id"] != later["event_id"]
    replay, = windows.eruption_window(onset + 0.1)["events"]
    assert windows._event.cache_info().misses == 2
    assert windows._event.cache_info().hits == 1
    assert replay == original
    replay["negative"][0] = 99
    replay["samples"][0]["temperature_k"] = 0
    assert windows.eruption_window(onset)["events"] == [original]
