"""The eruption curve and the radiation inspector share one emission model."""
import math

import pytest

from sim.solar_active_regions import build_active_regions, region_lifetime
from sim.solar_loop_energy import BACKGROUND_K
from sim.solar_physics import synthetic_activity_index
from sim.solar_radiation import emission_at_age, radiation_state, region_emission
from sim.solar_region_energy import region_budget
from sim.solar_spectrum import band_powers


# The emergence used in test_solar_radiation's Earth/Mars light-time test.
REGION = build_active_regions()[36]
START = 2460584.884262587


def test_curve_uses_exact_seconds_and_does_not_mutate_the_event():
    budget = region_budget(REGION, START, synthetic_activity_index(START)[0])
    assert budget is not None
    original = budget.copy()
    # A microsecond after onset still rounds to the same double-precision JD.
    assert START + 1e-6 / 86_400 == START
    early = emission_at_age(REGION, budget, START, 1e-6)
    assert early["age_s"] == 1e-6
    assert early["injected_j"] == pytest.approx(budget["energy_j"] * 1e-6 / 200)

    peak = emission_at_age(REGION, budget, START, 200)
    cooled = emission_at_age(REGION, budget, START, 86_400)
    before = emission_at_age(REGION, budget, START, -86_400)
    assert before["injected_j"] == before["thermal_excess_j"] == 0
    assert peak["injected_j"] == cooled["injected_j"] == budget["energy_j"]
    assert peak["temperature_k"] > cooled["temperature_k"] > before["temperature_k"] == BACKGROUND_K
    assert peak["thermal_excess_j"] > cooled["thermal_excess_j"] > 0
    assert peak["xray_w"] > cooled["xray_w"] > before["xray_w"] > 0
    assert before == region_emission(REGION, START - 1)
    assert cooled == region_emission(REGION, START + 1)
    assert emission_at_age(REGION, budget, START, 200) == peak
    assert budget == original


def test_only_equilibrium_power_follows_the_emergence_envelope():
    _, birth, lifetime = region_lifetime(REGION, START)
    assert region_emission(REGION, birth) is None
    assert region_emission(REGION, birth + lifetime) is None
    onset = region_emission(REGION, START)
    assert onset is not None and onset["event_id"] == f"ar-036@{birth}"
    for jd in (birth + lifetime / 4, START, START + 1):
        state = region_emission(REGION, jd)
        assert state is not None
        envelope = region_lifetime(REGION, jd)[0]
        power = state["free_free_w"] - (1 - envelope) * onset["free_free_w"]
        expected = band_powers(state["temperature_k"], power)
        assert state["xray_w"] == pytest.approx(expected["xray_w"], rel=1e-13)
        assert state["euv_w"] == pytest.approx(expected["euv_w"], rel=1e-13)


@pytest.mark.parametrize("seconds", [-60, 200, 3600])
def test_region_totals_reproduce_the_inspector_at_emission_time(seconds):
    jd = START + seconds / 86_400
    source = radiation_state(jd)["source"]
    states = [state for region in build_active_regions()
              if (state := region_emission(region, jd)) is not None]
    assert source["active_regions"] == len(states) == len({s["event_id"] for s in states})
    assert source["temperature_k"] == max(s["temperature_k"] for s in states)
    for field in ("magnetic_j", "injected_j", "thermal_excess_j", "radiated_j",
                  "conducted_j", "xray_w", "euv_w"):
        assert source[field] == pytest.approx(math.fsum(s[field] for s in states), rel=1e-13)
