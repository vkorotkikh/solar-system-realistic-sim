"""Check the thermal continuum against an independent wavelength integral."""

import math
import sys

import numpy as np
import pytest
from astropy.constants import c, h, k_B

from sim.solar_spectrum import band_powers


@pytest.mark.parametrize("temperature_k", (1e5, 1e6, 1e7, 3e7))
def test_band_powers_match_wavelength_quadrature(temperature_k):
    free_free_w = 4.25e16
    result = band_powers(temperature_k=temperature_k, free_free_w=free_free_w)
    x, weights = np.polynomial.legendre.leggauss(64)
    thermal_hz = k_B.value * temperature_k / h.value
    for band, short_m, long_m in (("xray_w", 1e-10, 8e-10), ("euv_w", 1e-8, 9.12e-8)):
        half_width = (long_m - short_m) / 2
        wavelength = short_m + half_width * (x + 1)
        frequency = c.value / wavelength
        power_per_hz = free_free_w / thermal_hz * np.exp(-frequency / thermal_hz)
        power_per_m = power_per_hz * c.value / wavelength**2
        expected = half_width * np.dot(weights, power_per_m)
        assert result[band] == pytest.approx(expected, rel=2e-12, abs=0)


def test_disjoint_bands_fit_inside_the_bolometric_budget():
    for exponent in range(30, 111):
        temperature_k = 10.0 ** (exponent / 10)
        result = band_powers(temperature_k, sys.float_info.max)
        assert set(result) == {"xray_w", "euv_w"}
        assert min(result.values()) >= 0
        in_bands = sum(result.values()) / sys.float_info.max
        assert in_bands <= 1.0
        # Include photons below EUV, in the wavelength gap and above the X-ray band.
        a = h.value * c.value / (k_B.value * temperature_k)
        outside = (
            1 - math.exp(-a / 9.12e-8)
            + math.exp(-a / 1e-8) - math.exp(-a / 8e-10)
            + math.exp(-a / 1e-10)
        )
        assert in_bands + outside == pytest.approx(1.0, rel=2e-15)


def test_no_emission_and_vanishing_temperature():
    zero = {"xray_w": 0.0, "euv_w": 0.0}
    assert band_powers(1e6, 0) == zero
    assert band_powers(math.ulp(0.0), sys.float_info.max) == zero


def test_cold_tail_can_have_representable_power_when_the_fraction_underflows():
    # At 22000 K the low-energy X-ray edge is 817.49 kT. Evaluate in log space.
    u = h.value * c.value / (8e-10 * k_B.value * 22000)
    expected = math.exp(math.log(1e300) - u)
    assert band_powers(22000, 1e300)["xray_w"] == pytest.approx(expected, rel=1e-12, abs=0)


def test_hot_limit_retains_the_finite_bandwidth():
    # For hν << kT the spectrum per Hz tends to a constant across both bands.
    result = band_powers(sys.float_info.max, sys.float_info.max)
    hc_over_k = h.value * c.value / k_B.value
    assert result["xray_w"] == pytest.approx(hc_over_k * (1 / 1e-10 - 1 / 8e-10), rel=1e-14)
    assert result["euv_w"] == pytest.approx(hc_over_k * (1 / 1e-8 - 1 / 9.12e-8), rel=1e-14)


@pytest.mark.parametrize("bad", (0, -1, math.nan, math.inf, -math.inf, True, None, "3", 10**500))
def test_temperature_must_be_valid_even_without_power(bad):
    with pytest.raises(ValueError, match="temperature_k"):
        band_powers(bad, 0.0)


@pytest.mark.parametrize("bad", (-1, math.nan, math.inf, -math.inf, True, None, "3", 10**500))
def test_reject_invalid_power(bad):
    with pytest.raises(ValueError, match="free_free_w"):
        band_powers(1e6, bad)
