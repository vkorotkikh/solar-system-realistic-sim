"""Check surface irradiance against the input columns and optical cross sections."""

import math
import sys

import pytest

from sim.solar_transmission import surface_flux


@pytest.mark.parametrize("body", ("earth", "mars", "moon"))
@pytest.mark.parametrize("band", ("xray", "euv"))
@pytest.mark.parametrize("mu", (-1.0, 0.0, 0.5, 1.0))
def test_incidence_is_separate_from_attenuation(body, band, mu):
    normal = 2.5e-4
    report = surface_flux(body, band, normal, mu)
    zenith = surface_flux(body, band, normal)
    assert set(report) == {"kind", "transmission_upper", "upper_w_m2"}
    assert report["kind"] == ("airless" if body == "moon" else "upper_bound")
    assert report["transmission_upper"] == zenith["transmission_upper"]
    if body == "moon":
        assert report["transmission_upper"] == 1.0
    else:
        assert 0.0 < report["transmission_upper"] < 1.0
    assert report["upper_w_m2"] == normal * max(0.0, mu) * report["transmission_upper"]
    assert (report["upper_w_m2"] > 0.0) == (mu > 0.0)


def test_xray_bounds_cover_the_more_penetrating_15_kev_reference():
    # NASA fact sheets give pressure and mean gravity. Convert P/g to g/cm²,
    # then use NIST mass attenuation and convert CO₂ volume to mass fraction.
    air = 0.1 * 101_400 / 9.82
    co2 = 0.1 * 400 / 3.73 * 0.951 * (44 / 43.49)
    co2_opacity = (12 * 0.8071 + 32 * 1.836) / 44
    earth = surface_flux("earth", "xray", 1.0)["transmission_upper"]
    mars = surface_flux("mars", "xray", 1.0)["transmission_upper"]
    # Compare in log space so Earth's reference does not underflow.
    assert -math.log(earth) < air * 1.614
    assert -math.log(mars) < co2 * co2_opacity
    assert earth == 1e-30
    assert mars == 1e-6


@pytest.mark.parametrize("body, pressure, g, molar_mass, o2", (
    ("earth", 101_400, 9.82, 28.97, 0.2095),
    ("mars", 400, 3.73, 43.49, 0.0016),
))
def test_euv_ceiling_is_supported_by_oxygen_alone(body, pressure, g, molar_mass, o2):
    # Pandya & Haider Table A1, smallest O₂ absorption in 10–92.5 nm.
    molecules_cm2 = 0.1 * pressure / g / molar_mass * o2 * 6.02214076e23
    optical_depth = molecules_cm2 * 1.4e-18
    limit = surface_flux(body, "euv", 1.0)["transmission_upper"]
    assert -math.log(limit) < optical_depth
    assert limit == 1e-30


@pytest.mark.parametrize("body", ("earth", "moon", "mars"))
def test_underflow_is_distinguishable_from_zero_source_and_night(body):
    tiny = math.ulp(0.0)
    assert surface_flux(body, "euv", 0.0)["upper_w_m2"] == 0.0
    assert surface_flux(body, "euv", tiny, -0.5)["upper_w_m2"] == 0.0
    assert surface_flux(body, "euv", tiny, 0.25)["upper_w_m2"] == tiny
    assert surface_flux(body, "euv", 0.25, tiny)["upper_w_m2"] == tiny
    assert math.isfinite(surface_flux(body, "xray", sys.float_info.max)["upper_w_m2"])


@pytest.mark.parametrize("value", (-math.inf, math.inf, math.nan, -1.01, 1.01, True, None, "1", 10**500))
def test_invalid_incidence_rejected_even_without_irradiance(value):
    with pytest.raises(ValueError, match="mu"):
        surface_flux("moon", "euv", 0.0, value)


@pytest.mark.parametrize("value", (-math.inf, math.inf, math.nan, -0.1, True, None, "1", 10**500))
def test_invalid_irradiance_rejected_even_at_night(value):
    with pytest.raises(ValueError, match="normal_w_m2"):
        surface_flux("mars", "xray", value, -1.0)


@pytest.mark.parametrize("body, band", (("venus", "euv"), ("moon", "uv"), ("Earth", "xray")))
def test_unsupported_body_or_band_has_no_fallback(body, band):
    with pytest.raises(ValueError):
        surface_flux(body, band, 1.0)
