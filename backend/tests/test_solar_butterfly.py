"""Synthetic emergence belts in the common PFSS and coronal seed model."""
from dataclasses import replace
import math
from statistics import mean, stdev

import numpy as np
import pytest

from sim.pfss_magnetogram import synthetic_magnetogram
from sim.solar_active_regions import (
    ActiveRegionSeed,
    CYCLE_25_START_JD,
    CYCLE_DAYS,
    J2000_JD,
    build_active_regions,
    region_lifetime,
    region_polarity_dirs,
)


@pytest.mark.parametrize(
    "month, centroid_deg, width_deg",
    # Hathaway (2011) Eq. 4 and Jiang et al. (2011) Eq. 5, before truncation.
    [(3, 27.082051, 4.426852), (63, 13.904389, 6.444138), (129, 6.678352, 2.812842)],
)
def test_each_hemisphere_has_the_expected_centroid_and_width(month, centroid_deg, width_deg):
    # At the midpoint of a six-month bin even the oldest birth is in that bin.
    jd = CYCLE_25_START_JD + month * 30.44
    regions = build_active_regions(base_tube_count=8192)
    for sign in (-1, 1):
        angles = [
            math.asin(region_polarity_dirs(r, jd)[0][2])
            for r in regions if r.hemisphere_sign == sign
        ]
        deviations = [(sign * math.degrees(a) - centroid_deg) / width_deg for a in angles]
        # Unit normal truncated at ±2σ has standard deviation 0.879626.
        assert max(map(abs, deviations)) <= 2.0
        assert abs(mean(deviations)) < 4 / math.sqrt(len(deviations))
        assert stdev(deviations) == pytest.approx(0.879626, abs=0.08)


@pytest.mark.parametrize("cycle", [24, 25, 26])
def test_bipoles_keep_joy_residual_and_rotate_at_their_birth_latitude(cycle):
    start = CYCLE_25_START_JD + (cycle - 25) * CYCLE_DAYS
    for r in build_active_regions():
        for phase in (0.1, 0.5, 0.9):
            _, birth, lifetime = region_lifetime(r, start + phase * CYCLE_DAYS)
            jd = birth + lifetime / 2
            center, _, _, axis, sign = region_polarity_dirs(r, jd)
            assert sign == (r.hemisphere_sign if cycle == 25 else -r.hemisphere_sign)
            lat = math.asin(center[2])
            tilt = -math.asin(axis[2] / math.cos(lat))
            assert tilt - 0.5 * lat == pytest.approx(r.tilt_rad - 0.5 * r.center_lat_rad)
            # Persistent Carrington longitude at birth, local sidereal rotation thereafter.
            birth_lon = r.center_lon_rad + math.radians(14.1844) * (birth - J2000_JD)
            rate = 14.713 - 2.396 * center[2]**2 - 1.787 * center[2]**4
            expected = birth_lon + math.radians(rate) * (jd - birth)
            lon = math.atan2(center[1], center[0])
            assert math.remainder(lon - expected, math.tau) == pytest.approx(0, abs=2e-12)


def test_exact_reported_birth_belongs_to_new_generation_and_death_is_quiet():
    for r in build_active_regions():
        for jd in (J2000_JD - 120, 2460000.0):
            _, birth, lifetime = region_lifetime(r, jd)
            previous = region_lifetime(r, math.nextafter(birth, -math.inf))
            following = region_lifetime(r, math.nextafter(birth, math.inf))
            assert previous[1] < birth and previous[0] == 0
            assert region_lifetime(r, birth) == (0.0, birth, lifetime)
            assert following[1] == birth and 0 < following[0] < 1e-12
            assert region_lifetime(r, birth + lifetime) == (0.0, birth, lifetime)


def test_explicit_latitude_and_tilt_preserve_fixed_seed_geometry():
    explicit = ActiveRegionSeed(0, 0.4, 1.1, 0.12, 0.15, 0.8, 1, 1, 0)
    overridden = replace(build_active_regions()[0], center_lat_rad=0.4, tilt_rad=0.12)
    for r in (explicit, overridden):
        for jd in (J2000_JD, CYCLE_25_START_JD + 300):
            center, _, _, axis, _ = region_polarity_dirs(r, jd)
            assert math.asin(center[2]) == pytest.approx(0.4)
            assert -math.asin(axis[2] / math.cos(0.4)) == pytest.approx(0.12)
            rate = 14.713 - 2.396 * math.sin(0.4)**2 - 1.787 * math.sin(0.4)**4
            expected = r.center_lon_rad + math.radians(rate) * (jd - J2000_JD)
            lon = math.atan2(center[1], center[0])
            assert math.remainder(lon - expected, math.tau) == pytest.approx(0, abs=1e-12)


@pytest.mark.parametrize("month", [0, 6, 66, 132])
def test_magnetic_map_is_continuous_when_the_birth_belt_changes(month):
    boundary = CYCLE_25_START_JD + month * 30.44
    before = synthetic_magnetogram(0.8, boundary - 1e-6, n_lat=36, n_lon=72)
    after = synthetic_magnetogram(0.8, boundary + 1e-6, n_lat=36, n_lon=72)
    assert np.linalg.norm(after - before) / np.linalg.norm(before) < 1e-4
