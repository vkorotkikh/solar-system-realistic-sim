"""Cross-model tests, from one heat pulse to three different receive times."""
import json
import math

import pytest

from sim.solar_radiation import radiation_state
from sim.epoch_contract import SUPPORTED_JD_MIN_TDB, SUPPORTED_JD_MAX_TDB


@pytest.mark.parametrize("jd", [SUPPORTED_JD_MIN_TDB, 2461390.5, SUPPORTED_JD_MAX_TDB])
def test_reception_boundaries_and_synthetic_energy_ledger(jd):
    snapshot = radiation_state(jd)
    json.dumps(snapshot, allow_nan=False)
    source = snapshot["source"]
    assert 0 < source["active_regions"] <= 105
    assert 0 < source["injected_j"] < source["magnetic_j"]
    assert source["injected_j"] == pytest.approx(
        sum(source[key] for key in ("thermal_excess_j", "radiated_j", "conducted_j")), rel=1e-12)
    assert source["temperature_k"] >= 1e6
    assert source["euv_w"] > source["xray_w"] > 0
    for target in snapshot["receivers"]:
        assert target["emission_jd_tdb"] < jd
        assert target["light_time_s"] == pytest.approx(target["distance_au"] * 499.004783836, rel=1e-10)
        if jd == SUPPORTED_JD_MIN_TDB:
            assert target["emission_jd_tdb"] < SUPPORTED_JD_MIN_TDB


def test_heat_pulse_arrives_at_earth_before_mars():
    # A real event from the deterministic synthetic catalogue. Earth receives
    # the 200 s heating maximum while Mars still receives the pre-pulse state.
    epoch = 2460584.8923593797
    state = radiation_state(epoch)
    earth, moon, mars = state["receivers"]
    assert [x["body"] for x in (earth, moon, mars)] == ["earth", "moon", "mars"]
    assert mars["emission_jd_tdb"] < 2460584.884262587 < earth["emission_jd_tdb"]
    assert earth["xray"]["normal_w_m2"] > 10 * mars["xray"]["normal_w_m2"]
    for world in state["receivers"]:
        emitted = radiation_state(world["emission_jd_tdb"])["source"]
        area = 4 * math.pi * (world["distance_au"] * 149597870700)**2
        for band in ("xray", "euv"):
            assert world[band]["normal_w_m2"] * area == pytest.approx(emitted[band + "_w"], rel=1e-12)


def test_night_is_dark_but_solar_output_is_independent_of_viewer():
    jd = 2461390.5
    day, night = radiation_state(jd, 0.5), radiation_state(jd, -0.5)
    assert day["source"] == night["source"]
    for a, b in zip(day["receivers"], night["receivers"], strict=True):
        for band in ("xray", "euv"):
            assert a[band]["normal_w_m2"] == b[band]["normal_w_m2"] > 0
            assert b[band]["upper_w_m2"] == 0
            fraction = a[band]["upper_w_m2"] / a[band]["normal_w_m2"]
            if a["body"] == "moon":
                assert fraction == pytest.approx(0.5)
            else:
                assert 0 < fraction < 1e-5
    day["source"]["euv_w"] = 0
    assert radiation_state(jd)["source"]["euv_w"] > 0


@pytest.mark.parametrize("jd,mu", [(0,1), (math.nan,1), (2451545,False), (2451545,-1.1), (2451545,math.inf)])
def test_reject_invalid_scenario(jd, mu):
    with pytest.raises(ValueError):
        radiation_state(jd, mu)


@pytest.mark.parametrize("jd,expected", [
    (2455994.0007660356, 0.0032806236656012784),
    (2458850.0008007395, 0.0021765575916569198),
])
def test_daily_reference_is_distinct_from_the_loop_continuum(jd, expected):
    # Independent OLS calculation on the 1997–2019 FISM2 training partition.
    snapshot = radiation_state(jd, 0.25)
    for receiver in snapshot["receivers"]:
        reference = receiver["daily_euv"]
        assert reference["normal_w_m2"] * receiver["distance_au"]**2 == pytest.approx(expected, rel=1e-11)
        assert reference["normal_w_m2"] > 100 * receiver["euv"]["normal_w_m2"]
        assert reference["transmission_upper"] == receiver["euv"]["transmission_upper"]
        assert reference["upper_w_m2"] == reference["normal_w_m2"] * 0.25 * reference["transmission_upper"]
    assert "daily_euv" not in snapshot["source"]  # Outside the loop heat budget.
