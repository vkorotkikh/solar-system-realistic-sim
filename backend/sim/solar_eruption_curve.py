"""Bounded, piecewise-linear samples of one synthetic thermal eruption."""
from __future__ import annotations

from .solar_active_regions import ActiveRegionSeed
from .solar_radiation import emission_at_age
from .solar_region_energy import RegionBudget

MAX_AGE_S = 3 * 86_400.0
_MAX_SAMPLES = 128
_FIELDS = ("temperature_k", "thermal_excess_j", "xray_w", "euv_w")
_TAIL_FRACTION = 1.0e-4
_SHUTOFF_TOLERANCE = 0.00095
_LOCAL_TOLERANCE = 0.07


def sample_curve(
    region: ActiveRegionSeed, budget: RegionBudget, start_jd_tdb: float,
) -> list[dict[str, float]]:
    """Include exact onset, heating shutoff and the resolved cooling tail.

    Compare a linear interpolant with the source at each interval midpoint.
    Target <0.1% of the value at shutoff in each channel. Also limit local
    relative error for the faint X-ray rise and late thermal decay, which
    span orders of magnitude. The final knot is an actual emission sample.
    """
    def sample(age_s: float) -> dict[str, float]:
        state = emission_at_age(region, budget, start_jd_tdb, age_s)
        return {key: state[key] for key in ("age_s", *_FIELDS)}

    shutoff = sample(budget["duration_s"])
    tolerance = {key: _SHUTOFF_TOLERANCE * shutoff[key] for key in _FIELDS}
    tail = _TAIL_FRACTION * shutoff["thermal_excess_j"]

    # Doubling in age brackets the long decay without integrating every
    # short-lived loop all the way to the three-day delivery horizon.
    curve = [sample(0.0)]
    pending = [shutoff]
    while pending[-1]["age_s"] < MAX_AGE_S and pending[-1]["thermal_excess_j"] > tail:
        pending.append(sample(min(2 * pending[-1]["age_s"], MAX_AGE_S)))
    pending.reverse()

    # Split left to right, reserving one slot for every pending endpoint.
    while pending:
        left = curve[-1]
        right = pending.pop()
        if len(curve) + len(pending) + 1 < _MAX_SAMPLES:
            mid = sample((left["age_s"] + right["age_s"]) / 2)
            if any(
                abs((left[key] + right[key]) / 2 - mid[key]) > min(tolerance[key], _LOCAL_TOLERANCE * mid[key])
                for key in _FIELDS
            ):
                pending.extend((right, mid))
                continue
        curve.append(right)
        if right["age_s"] > shutoff["age_s"] and right["thermal_excess_j"] <= tail:
            break
    return curve
