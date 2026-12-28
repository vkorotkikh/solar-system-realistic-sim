"""Replayable thermal pulses at the Sun's emission time, in JDTDB."""
from __future__ import annotations

from functools import lru_cache
import math

from .epoch_contract import SUPPORTED_JD_MAX_TDB, SUPPORTED_JD_MIN_TDB
from .solar_active_regions import (
    ActiveRegionSeed,
    build_active_regions,
    differential_rotation_rad_day,
    region_lifetime,
    region_polarity_dirs,
)
from .solar_eruption_curve import MAX_AGE_S, sample_curve
from .solar_physics import synthetic_activity_index
from .solar_region_energy import region_budget

_HALF_WINDOW_DAYS = 2.0


@lru_cache(maxsize=128)
def _event(region: ActiveRegionSeed, start_jd_tdb: float) -> dict | None:
    """Share an emergence across overlapping windows without rounding its epoch."""
    budget = region_budget(region, start_jd_tdb, synthetic_activity_index(start_jd_tdb)[0])
    if budget is None:
        return None
    center, negative, positive, *_ = region_polarity_dirs(region, start_jd_tdb)
    return {
        "event_id": budget["event_id"],
        "start_jd_tdb": start_jd_tdb,
        "duration_s": budget["duration_s"],
        "energy_j": budget["energy_j"],
        "negative": negative,
        "positive": positive,
        "rotation_rad_day": differential_rotation_rad_day(math.asin(center[2])),
        "samples": sample_curve(region, budget, start_jd_tdb),
    }


def eruption_window(jd_tdb: float) -> dict:
    """Include whole curves intersecting the closed, clipped four-day interval."""
    if not (
        isinstance(jd_tdb, (int, float))
        and SUPPORTED_JD_MIN_TDB <= jd_tdb <= SUPPORTED_JD_MAX_TDB
    ):
        raise ValueError("Emission epoch outside the TDB simulation interval")
    start = max(SUPPORTED_JD_MIN_TDB, jd_tdb - _HALF_WINDOW_DAYS)
    end = min(SUPPORTED_JD_MAX_TDB, jd_tdb + _HALF_WINDOW_DAYS)
    events = []
    # The shortest lifetime is 0.65 * 45 days. Any midlife pulse within
    # two days plus a cooling tail belongs to the emergence at jd_tdb.
    for region in build_active_regions():
        _, birth, lifetime = region_lifetime(region, jd_tdb)
        onset = birth + lifetime / 2
        if onset > end or onset + MAX_AGE_S / 86_400 < start:
            continue
        event = _event(region, onset)
        if event is not None and onset + event["samples"][-1]["age_s"] / 86_400 >= start:
            # Return fresh containers so callers cannot mutate the cache.
            events.append({
                **event,
                "negative": list(event["negative"]),
                "positive": list(event["positive"]),
                "samples": [sample.copy() for sample in event["samples"]],
            })
    events.sort(key=lambda event: (event["start_jd_tdb"], event["event_id"]))
    return {
        "model": "synthetic-thermal-eruptions-v1",
        "start_jd_tdb": start,
        "end_jd_tdb": end,
        "events": events,
    }
