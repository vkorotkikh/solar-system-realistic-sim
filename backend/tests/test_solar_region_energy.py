"""Independent SI and timing checks for the synthetic bipole heat pulses."""

from dataclasses import replace
import math

import pytest

from sim.solar_active_regions import (
    CYCLE_25_START_JD,
    J2000_JD,
    build_active_regions,
    region_lifetime,
    region_polarity_dirs,
)
from sim.solar_physics import SolarCoronaPhysicsModel
from sim.solar_loop_energy import evolve_loop
from sim.solar_region_energy import region_budget


# Index 0 is born at J2000. A unit-strength seed recurs every 75 days.
STRONG = replace(build_active_regions()[0], strength=1.0, separation_rad=math.radians(10))
PEAK = J2000_JD + 0.65 * 75 / 2


def test_single_bipole_semicircle_and_si_budget():
    event = region_budget(STRONG, PEAK, 1.0)
    assert event is not None
    assert event["age_s"] == 0
    assert event["duration_s"] == 200
    # A 10° chord on the IAU nominal photosphere is the semicircle diameter.
    chord_m = 2 * 695_700_000 * math.sin(math.radians(5))
    length_m = math.pi * chord_m / 2
    volume_m3 = math.pi * (0.05 * length_m) ** 2 * length_m
    assert event["half_length_m"] == pytest.approx(length_m / 2)
    assert event["volume_m3"] == pytest.approx(volume_m3)
    assert event["density_m3"] == pytest.approx(2.958e15)

    # CGS magnetic energy in erg from one field, converted to joules.
    energy_j = 80**2 / (8 * math.pi) * (volume_m3 * 1e6) * 1e-7
    assert event["magnetic_j"] == pytest.approx(energy_j)
    assert event["energy_j"] == pytest.approx(energy_j / 16)
    assert 0 < event["energy_j"] < event["magnetic_j"]


@pytest.mark.parametrize("separation", [0.006, 0.04, 0.12])
def test_half_length_matches_the_actual_footpoint_chord(separation):
    region = replace(STRONG, separation_rad=separation)
    event = region_budget(region, PEAK, 0.8)
    assert event is not None
    _, negative, positive, *_ = region_polarity_dirs(region, PEAK)
    chord_m = math.dist(negative, positive) * 695_700_000
    assert event["half_length_m"] == pytest.approx(math.pi * chord_m / 4, rel=1e-12)


def test_energy_follows_strength_and_peak_activity_squared():
    strong = region_budget(STRONG, PEAK, 1.0)
    weak = region_budget(replace(STRONG, strength=0.5), PEAK, 0.25)
    assert strong is not None and weak is not None
    for key in ("magnetic_j", "energy_j"):
        assert weak[key] == pytest.approx(strong[key] / 64)
    assert region_budget(STRONG, PEAK, 1.2) == strong
    assert region_budget(STRONG, PEAK, 0.0) is None
    assert region_budget(replace(STRONG, strength=0), PEAK, 1.0) is None


@pytest.mark.parametrize("strength", [0.01, 0.1, 0.5, 1.0])
@pytest.mark.parametrize("activity", [0.05, 0.4, 1.0])
def test_pressure_bound_preserves_heat_even_for_weak_fields(strength, activity):
    event = region_budget(replace(STRONG, strength=strength), PEAK, activity)
    assert event is not None
    field_gauss = 80 * strength * activity
    magnetic_pa = field_gauss**2 / (8 * math.pi) * 0.1  # dyn/cm² to Pa
    n = event["density_m3"]
    volume = event["volume_m3"]
    heat = event["energy_j"]
    assert heat == pytest.approx(magnetic_pa * volume / 16)
    # Reconstruct the hottest possible loop without conduction or radiation.
    lossless_pa = 2 * n * 1.380649e-23 * 1e6 + (2 / 3) * heat / volume
    assert lossless_pa <= magnetic_pa * (1 + 1e-8)
    if strength == 0.01:
        assert lossless_pa == pytest.approx(magnetic_pa)
    result = evolve_loop(age_s=200, duration_s=200, energy_j=heat, volume_m3=volume,
                         half_length_m=event["half_length_m"], density_m3=n)
    assert 2 * n * 1.380649e-23 * result["temperature_k"] < magnetic_pa
    assert heat == pytest.approx(sum(result[k] for k in (
        "thermal_excess_j", "radiated_j", "conducted_j")), rel=1e-12)


def test_one_peak_per_living_region_even_across_cycle_change_and_rewind():
    model = SolarCoronaPhysicsModel()
    epoch = CYCLE_25_START_JD
    events = []
    for region in model.active_regions:
        envelope, birth, lifetime = region_lifetime(region, epoch)
        if not envelope:
            assert region_budget(region, epoch, 1.0) is None
            continue
        peak = birth + lifetime / 2
        peak_activity = model._activity_index(peak)[0]
        expected = region_budget(region, peak, peak_activity)
        assert expected is not None
        events.append(expected["event_id"])
        for jd in (epoch, birth + 0.9 * lifetime, peak + 60 / 86400, birth + 0.1 * lifetime):
            event = region_budget(region, jd, lambda t: model._activity_index(t)[0])
            assert event == {**expected, "age_s": (jd - peak) * 86400}
    assert len(set(events)) == len(events) > 1


def test_event_boundaries_and_recurrence():
    first = region_budget(STRONG, PEAK, 0.5)
    later = region_budget(STRONG, PEAK + 75, 0.5)
    assert first is not None and later is not None
    assert first["event_id"] != later["event_id"]
    assert first["age_s"] == later["age_s"] == 0
    for offset_days in (0, 48.75, 60, 75):
        assert region_budget(STRONG, J2000_JD + offset_days, 0.5) is None
    for seconds in (-1.0, 100.0, 201.0):
        event = region_budget(STRONG, PEAK + seconds / 86400, 0.5)
        assert event is not None
        assert event["age_s"] == pytest.approx(seconds, abs=3e-5)


@pytest.mark.parametrize("invalid", [math.nan, math.inf, -math.inf])
def test_reject_nonfinite_inputs(invalid):
    with pytest.raises(ValueError):
        region_budget(STRONG, invalid, 0.5)
    with pytest.raises(ValueError):
        region_budget(STRONG, PEAK, lambda _: invalid)
    with pytest.raises(ValueError):
        region_budget(replace(STRONG, separation_rad=invalid), PEAK, 0.5)
    with pytest.raises(ValueError):
        region_budget(replace(STRONG, strength=invalid), PEAK, 0.5)
