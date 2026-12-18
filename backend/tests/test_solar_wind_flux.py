"""Bulk wind number flux, separate from the energetic particle population."""
from __future__ import annotations

import math

import pytest

from sim.solar_physics import SolarCoronaPhysicsModel

JD = 2_451_545.0


def test_equatorial_proton_number_flux_at_one_au() -> None:
    # At J2000 with zero activity the first fallback sector has v = 400 km/s.
    # Le Chat et al. (2012) §3.2 proton-only Wind mean at the 2007–09 minimum.
    model = SolarCoronaPhysicsModel(base_tube_count=64)
    line = model._build_parker_spiral(JD, 0.0, point_count=2)["lines"][0]
    assert line["wind_speed_kms"] == 400.0
    assert line["proton_flux_1au_m2_s"] == pytest.approx(2.34057166e12, rel=1e-8)
    assert line["proton_density_1au_cm3"] == pytest.approx(5.85142915, rel=1e-8)


@pytest.mark.parametrize(("activity", "energy_flux"), [
    (0.0, 1.06e-3), (0.5, 1.21e-3), (1.0, 1.36e-3)
])
def test_arms_close_the_proton_energy_and_number_flux(activity: float, energy_flux: float) -> None:
    model = SolarCoronaPhysicsModel(base_tube_count=64)
    spiral = model._build_parker_spiral(JD, activity, point_count=2)
    assert spiral == model._build_parker_spiral(JD, activity, point_count=2)
    lines = sorted(spiral["lines"], key=lambda line: line["wind_speed_kms"])
    assert lines[0]["proton_density_1au_cm3"] > lines[-1]["proton_density_1au_cm3"]
    assert lines[0]["proton_flux_1au_m2_s"] > lines[-1]["proton_flux_1au_m2_s"]
    for line in lines:
        speed = line["wind_speed_kms"] * 1000
        number_flux = line["proton_flux_1au_m2_s"]
        assert math.isfinite(number_flux) and number_flux > 0
        assert number_flux == pytest.approx(line["proton_density_1au_cm3"] * 1e6 * speed, rel=1e-12)
        # IAU 2015 B3 nominal GM and R, CODATA 2018 proton mass.
        joules_per_proton = 1.67262192369e-27 * (speed**2 / 2 + 1.3271244e20 / 695_700_000)
        assert number_flux * joules_per_proton == pytest.approx(energy_flux, rel=1e-12)


def test_activity_scales_flux_at_fixed_wsa_speed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("sim.pfss_magnetogram.wsa_velocity_at_source_surface", lambda *a, **kw: 750.0)
    model = SolarCoronaPhysicsModel(base_tube_count=64)
    low, high = [
        model._build_parker_spiral(JD, activity, point_count=2, wsa_result={})["lines"][0]
        for activity in (0.0, 1.0)
    ]
    assert high["wind_speed_source"] == "wsa_inspired_v1"
    assert low["proton_density_1au_cm3"] == pytest.approx(1.79017, rel=1e-5)
    assert high["proton_flux_1au_m2_s"] / low["proton_flux_1au_m2_s"] == pytest.approx(1.36 / 1.06)


def test_grid_retains_field_gaps_and_matches_proton_density(monkeypatch) -> None:
    from sim import pfss_magnetogram as pfss

    model = SolarCoronaPhysicsModel(base_tube_count=64)
    samples = [400.0, None, 750.0] * 96
    monkeypatch.setattr(pfss, "wsa_source_grid", lambda result, rows, columns: samples)
    result = model._build_parker_spiral(JD, 0.0, point_count=2, wsa_result={})
    grid = result["wind_grid"]
    assert grid["rows"] * grid["columns"] == len(samples) == len(grid["cells"])
    assert grid["cells"][0][0] == 400
    assert grid["cells"][0][1] == pytest.approx(5.85143, rel=1e-5)
    assert grid["cells"][1] is None
    assert grid["cells"][2][1] == pytest.approx(1.79017, rel=1e-5)
    # No full-sphere speed estimate can be manufactured from an empty map.
    assert "wind_grid" not in model._build_parker_spiral(JD, 0.0, point_count=2)
