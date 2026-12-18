"""Shared deterministic, synthetic active-region evolution in z-up inertial axes.

The recurrence and lifetime are visualization parameters. Rotation uses
Snodgrass & Ulrich (1990). Hathaway (2015) describes the tilt and Hale
conventions in https://arxiv.org/html/1502.07020, sections 3.6 and 4.13.
"""
from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
import math
from random import Random
from statistics import NormalDist

from .solar_time import CARRINGTON_SIDEREAL_ROTATION_RATE_DEG_PER_DAY

J2000_JD = 2451545.0
CYCLE_25_START_JD = 2458849.5
CYCLE_MONTHS = 132.0
CYCLE_DAYS = CYCLE_MONTHS * 30.44
REGION_MODEL_VERSION = "persistent-bipoles-v4"
# Nominal peak amplitude shared by the synthetic map and the heating model.
BIPOLE_FIELD_GAUSS = 80.0
# Adopted deg/day approximation to Table 1 Doppler residuals (1967-1987):
# (2.972, -0.484, -0.361) microrad/s; DOI 10.1086/168467.
# This is a feature-tracking fit, not a calibration of all plasma/spot motion.
DIFFERENTIAL_ROTATION_COEFFICIENTS_DEG_DAY = (14.713, -2.396, -1.787)
DIFFERENTIAL_ROTATION_REFERENCE = "10.1086/168467"
_CARRINGTON_RAD_DAY = math.radians(CARRINGTON_SIDEREAL_ROTATION_RATE_DEG_PER_DAY)
_BELT_BIN_MONTHS = 6.0
_FINAL_BIN_CENTER = CYCLE_MONTHS - _BELT_BIN_MONTHS / 2
_NORMAL = NormalDist()
_JOY_SLOPE = 0.5


def _belt_latitude_rad(month: float, offset_sigma: float) -> float:
    """Absolute latitude of a nest in the synthetic butterfly diagram.

    Use the model's cycle clock in place of a fitted start for each cycle.
    The centroid follows Hathaway (2011), Eq. 4, in months since that start.
    https://arxiv.org/pdf/1108.1722#page=8
    Relative width and ±2σ truncation follow Jiang et al. (2011), Eq. 5.
    https://arxiv.org/pdf/1102.1266#page=3
    """
    phase = month / CYCLE_MONTHS
    centroid = math.radians(28.0) * math.exp(-month / 90.0)
    relative_width = 0.14 + 1.05 * phase - 0.78 * phase**2
    return centroid * (1.0 + offset_sigma * relative_width)


@dataclass(frozen=True)
class ActiveRegionSeed:
    """A fixed bipole by default, or a recurring nest for generated seeds.

    Generated latitudes and tilts refer to the final six-month bin of a
    cycle. The nest keeps its offset within the belt and its Joy residual.
    """

    idx: int
    center_lat_rad: float
    center_lon_rad: float
    tilt_rad: float
    separation_rad: float
    strength: float
    hemisphere_sign: float
    hale_cycle25_leading_polarity: float
    flux_imbalance: float
    belt_offset_sigma: float | None = None


@lru_cache(maxsize=16)
def build_active_regions(seed: int = 17, base_tube_count: int = 420) -> tuple[ActiveRegionSeed, ...]:
    rng = Random(seed * 31 + 7)
    regions = []
    for idx in range(max(24, base_tube_count // 4)):
        hemisphere = -1.0 if rng.random() < .5 else 1.0
        offset = _NORMAL.inv_cdf(rng.uniform(_NORMAL.cdf(-2), _NORMAL.cdf(2)))
        # Retire the two remaining v3 latitude draws without reseeding the
        # strengths, event times, separations or longitudes of later regions.
        rng.random()
        rng.random()
        lat = hemisphere * _belt_latitude_rad(_FINAL_BIN_CENTER, offset)
        lon = rng.uniform(0, 360)
        tilt = _JOY_SLOPE * lat + hemisphere * math.radians(rng.uniform(-15, 15))
        strength = min(1, max(.06, rng.betavariate(2.2, 3) * 1.22))
        separation = min(10, max(2, 2 + strength * 7 + rng.uniform(-.9, .9)))
        regions.append(ActiveRegionSeed(
            idx, lat, math.radians(lon), tilt,
            math.radians(separation), strength, hemisphere, hemisphere,
            rng.uniform(-.18, .18), belt_offset_sigma=offset,
        ))
    return tuple(regions)


def differential_rotation_rad_day(lat: float) -> float:
    sin2 = math.sin(lat) ** 2
    a, b, c = DIFFERENTIAL_ROTATION_COEFFICIENTS_DEG_DAY
    return math.radians(a + b * sin2 + c * sin2**2)


def region_lifetime(region: ActiveRegionSeed, jd: float) -> tuple[float, float, float]:
    """Return (smooth envelope, birth JDTDB, lifetime days) without mutable clocks.

    Each persistent longitude has successive finite-lived emergences. A sin^2
    envelope and a quiet interval give zero value and derivative at replacement.
    The birth epoch fixes Hale polarity for the entire life of each emergence.
    """
    recurrence = 45.0 + 30.0 * region.strength
    lifetime = .65 * recurrence
    offset = (region.idx * .6180339887498949 % 1) * recurrence
    generation = math.floor((jd - J2000_JD + offset) / recurrence)
    birth = J2000_JD + generation * recurrence - offset
    # Subtraction of two JDs can round an exact boundary onto either
    # adjacent generation. Compare with the same rounded epochs we report.
    if jd < birth:
        birth = J2000_JD + (generation - 1) * recurrence - offset
    elif jd >= J2000_JD + (generation + 1) * recurrence - offset:
        birth = J2000_JD + (generation + 1) * recurrence - offset
    age = jd - birth
    envelope = math.sin(math.pi * age / lifetime) ** 2 if birth < jd < birth + lifetime else 0.0
    return envelope, birth, lifetime


def _emergence_geometry(region: ActiveRegionSeed, jd: float) -> tuple[float, float, float, float]:
    """Return latitude, current longitude, tilt and leading polarity."""
    _, birth, _ = region_lifetime(region, jd)
    cycles = (birth - CYCLE_25_START_JD) / CYCLE_DAYS
    elapsed_cycles = math.floor(cycles + 1e-12)
    sign = region.hale_cycle25_leading_polarity * (-1 if elapsed_cycles % 2 else 1)
    lat = region.center_lat_rad
    tilt = region.tilt_rad
    offset = region.belt_offset_sigma
    # An explicit latitude, including a dataclasses.replace override of the
    # exact generated value, retains its fixed J2000 geometry.
    if offset is None or lat != region.hemisphere_sign * _belt_latitude_rad(_FINAL_BIN_CENTER, offset):
        lon = (region.center_lon_rad + differential_rotation_rad_day(lat) * (jd - J2000_JD)) % math.tau
        return lat, lon, tilt, sign

    # Evaluate a new belt only at birth using Hathaway's six-month bin
    # centers. Rotate from the nest's Carrington longitude at birth using
    # the local sidereal rate throughout the life of this emergence.
    month = max(0.0, cycles - elapsed_cycles) * CYCLE_MONTHS
    bin_center = (math.floor(month / _BELT_BIN_MONTHS) + 0.5) * _BELT_BIN_MONTHS
    lat = region.hemisphere_sign * _belt_latitude_rad(bin_center, offset)
    tilt += _JOY_SLOPE * (lat - region.center_lat_rad)
    birth_lon = region.center_lon_rad + _CARRINGTON_RAD_DAY * (birth - J2000_JD)
    lon = (birth_lon + differential_rotation_rad_day(lat) * (jd - birth)) % math.tau
    return lat, lon, tilt, sign


def region_polarity_dirs(region: ActiveRegionSeed, jd: float):
    lat, lon, tilt, sign = _emergence_geometry(region, jd)
    center = (math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat))
    east = (-math.sin(lon), math.cos(lon), 0.0)
    north = (-math.sin(lat) * math.cos(lon), -math.sin(lat) * math.sin(lon), math.cos(lat))
    # Leading lies in the direction of rotation, with the trailing spot
    # poleward under Joy's law. Coordinate side is independent of polarity.
    axis = tuple(e * math.cos(tilt) - n * math.sin(tilt) for e, n in zip(east, north))
    half = max(.005, region.separation_rad / 2)
    leading = tuple(c * math.cos(half) + a * math.sin(half) for c, a in zip(center, axis))
    trailing = tuple(c * math.cos(half) - a * math.sin(half) for c, a in zip(center, axis))
    positive, negative = (leading, trailing) if sign > 0 else (trailing, leading)
    return center, negative, positive, axis, sign
