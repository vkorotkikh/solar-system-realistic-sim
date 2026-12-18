"""Integrated photospheric flux of individual synthetic bipolar sources."""
import math

import numpy as np
import pytest

from sim import pfss_magnetogram as pfss
from sim.magnetogram_grid import equal_area_sine_latitude_grid, uniform_colatitude_grid
from sim.solar_active_regions import ActiveRegionSeed, J2000_JD, region_lifetime


@pytest.mark.parametrize("grid", [
    equal_area_sine_latitude_grid(36, 72),
    uniform_colatitude_grid(36, 72, "south_to_north"),
    equal_area_sine_latitude_grid(180, 360),
])
@pytest.mark.parametrize("latitude", [28, -77])
def test_rotating_bipole_adds_no_signed_flux_to_the_background(grid, latitude):
    hemisphere = math.copysign(1, latitude)
    region = ActiveRegionSeed(
        idx=0, center_lat_rad=math.radians(latitude), center_lon_rad=0.01,
        tilt_rad=hemisphere * 0.45, separation_rad=math.radians(2.7),
        strength=0.8, hemisphere_sign=hemisphere,
        hale_cycle25_leading_polarity=hemisphere, flux_imbalance=0.13,
    )
    _, birth, lifetime = region_lifetime(region, J2000_JD)
    cell_area_sr = grid.area_weights[:, None] * (math.tau / grid.phi_rad.size)
    for phase in (0.23, 0.5, 0.79):
        jd = birth + phase * lifetime
        background = pfss.synthetic_magnetogram(0.8, jd, grid=grid, active_regions=())
        field = pfss.synthetic_magnetogram(0.8, jd, grid=grid, active_regions=(region,))
        # Sampling the background quadrupole at these pixel centers leaves
        # a small residual of its own. Only the bipole should balance.
        assert abs(np.sum(background * cell_area_sr)) > 1e-6
        flux = (field - background) * cell_area_sr
        unsigned = np.abs(flux).sum()
        assert unsigned > 0.01
        assert abs(flux.sum()) < 1e-13 * unsigned


@pytest.mark.parametrize("grid", [
    equal_area_sine_latitude_grid(1, 1),
    equal_area_sine_latitude_grid(24, 48),
    uniform_colatitude_grid(27, 59),
])
def test_each_spot_preserves_its_continuum_integral_before_overlap(grid):
    # A 2-degree spot integrates to pi * width^2 sr to double precision.
    # At the antipode a direct exponential underflows on the one-cell grid.
    width = math.radians(2)
    mu, phi = np.meshgrid(grid.mu, grid.phi_rad, indexing="ij")
    radius = np.sqrt(1 - mu**2)
    vectors = np.stack((radius * np.cos(phi), radius * np.sin(phi), mu), axis=-1)
    area_sr = grid.area_weights * (math.tau / grid.phi_rad.size)
    for longitude in (0.0, 0.07, math.pi):
        direction = (math.cos(longitude), math.sin(longitude), 0.0)
        spot = pfss._synthetic_spot(vectors, direction, width, area_sr)
        assert np.all(spot >= 0)
        assert np.sum(spot * area_sr[:, None]) == pytest.approx(
            math.pi * width**2, rel=1e-14, abs=0.0,
        )
