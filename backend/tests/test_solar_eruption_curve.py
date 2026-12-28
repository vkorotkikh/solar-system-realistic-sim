"""Compare the delivered linear curves with the instantaneous region model."""
import math

import pytest

from sim.solar_active_regions import build_active_regions
from sim.solar_eruption_curve import MAX_AGE_S, sample_curve
from sim.solar_physics import synthetic_activity_index
from sim.solar_radiation import emission_at_age, region_emission
from sim.solar_region_energy import region_budget


_FIELDS = ("temperature_k", "thermal_excess_j", "xray_w", "euv_w")


@pytest.fixture(params=[
    (78, 2459038.5387274674),  # faint, rapid cooling
    (42, 2459675.0337641193),
    (36, 2460584.884262587),  # light-time case in test_solar_radiation
    (36, 2464616.6878543044),  # hottest long tail
])
def eruption(request):
    idx, start = request.param
    region = build_active_regions()[idx]
    budget = region_budget(region, start, synthetic_activity_index(start)[0])
    assert budget is not None and budget["age_s"] == 0.0
    return region, start, budget, sample_curve(region, budget, start)


def test_exact_knots_preserve_heating_boundaries_and_real_cooling_tail(eruption):
    region, start, budget, samples = eruption
    assert 3 <= len(samples) <= 128
    assert samples[0]["age_s"] == samples[0]["thermal_excess_j"] == 0
    assert samples[0]["temperature_k"] == 1e6
    assert samples[0]["xray_w"] > 0 and samples[0]["euv_w"] > 0
    assert all(a["age_s"] < b["age_s"] for a, b in zip(samples, samples[1:]))
    for row in samples:
        exact = emission_at_age(region, budget, start, row["age_s"])
        assert row == {key: exact[key] for key in ("age_s", *_FIELDS)}
        assert all(math.isfinite(x) and x >= 0 for x in row.values())

    peak = max(samples, key=lambda s: s["thermal_excess_j"])
    assert peak["age_s"] == budget["duration_s"] == 200.0
    assert peak["thermal_excess_j"] < budget["energy_j"]
    tail = samples[-1]
    assert 0 < tail["thermal_excess_j"] < 0.0003 * budget["energy_j"]
    assert 200.0 < tail["age_s"] <= MAX_AGE_S == 259_200.0
    if region.idx == 36:
        assert tail["age_s"] == MAX_AGE_S
        assert peak["euv_w"] < samples[0]["euv_w"]
    else:
        assert tail["age_s"] < MAX_AGE_S
        assert tail["thermal_excess_j"] <= 1e-4 * peak["thermal_excess_j"]


def test_linear_interpolation_across_heating_and_cooling_matches_radiation(eruption):
    region, start, _, samples = eruption
    shutoff = next(s for s in samples if s["age_s"] == 200.0)
    for left, right in zip(samples, samples[1:]):
        dt = right["age_s"] - left["age_s"]
        for fraction in (0.25, 0.5, 0.75):
            jd = start + (left["age_s"] + dt * fraction) / 86_400
            exact = region_emission(region, jd)
            assert exact is not None
            # Compare at the represented TDB age, including JD rounding.
            f = (exact["age_s"] - left["age_s"]) / dt
            for key in _FIELDS:
                predicted = left[key] + f * (right[key] - left[key])
                error = abs(predicted - exact[key])
                assert error < 0.001 * shutoff[key]
                # Check faint signals that the absolute bound can miss.
                assert error < 0.08 * exact[key]
