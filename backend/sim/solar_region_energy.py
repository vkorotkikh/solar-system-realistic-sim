"""One effective coronal loop and one heat pulse per synthetic bipole.

The map's nominal peak field approximates a uniform field along the loop.
Its magnetic energy is a reference scale. Potential-field extrapolation
alone cannot measure the free energy of a stressed coronal field.
Density is limited by the pressure of the fixed reference field. This
consistency condition alone cannot establish magnetic confinement.
"""
from __future__ import annotations

from collections.abc import Callable
import math
from typing import TypedDict

from .solar_active_regions import BIPOLE_FIELD_GAUSS, ActiveRegionSeed, region_lifetime
from .solar_loop_energy import BACKGROUND_K, BOLTZMANN_J_K
from .solar_physics import MU0_SI, SOLAR_RADIUS_KM


# Assume a transverse field of 0.25 B, adapting the stress prescription
# in Mondal et al. (2023), eq. 6 and Fig. 7a, https://arxiv.org/pdf/2301.02519
_STRESS_RATIO = 0.25
# Use the duration of Cargill et al. (2022), Fig. 7, with a rectangular pulse.
# https://academic.oup.com/mnras/article/509/3/4420/6414539
_DURATION_S = 200.0
# Use the constant diameter / full length convention in Favata et al.
# (2001), adopting 0.1 as an effective aspect ratio for a loop bundle.
# https://www.aanda.org/articles/aa/pdf/2001/32/aah2644.pdf#page=3
_ASPECT_RATIO = 0.1


class RegionBudget(TypedDict):
    event_id: str
    age_s: float
    duration_s: float
    energy_j: float
    magnetic_j: float
    volume_m3: float
    half_length_m: float
    density_m3: float


def region_budget(
    region: ActiveRegionSeed,
    jd_tdb: float,
    activity: float | Callable[[float], float],
) -> RegionBudget | None:
    """Return the event for a living, magnetized region at a TDB snapshot.

    Pass a synthetic activity function of JD or its value at the region's
    midlife peak. At that instant the envelope is unity and heating begins.
    Only age_s varies during the emergence, including negative ages before
    onset. magnetic_j describes the whole event, even before injection.
    """
    if not math.isfinite(jd_tdb):
        raise ValueError("jd_tdb must be finite")
    if not 0 <= region.strength <= 1 or not 0 < region.separation_rad <= math.pi:
        raise ValueError("Invalid bipole strength or angular separation")
    envelope, birth, lifetime = region_lifetime(region, jd_tdb)
    if envelope <= 0 or region.strength == 0:
        return None

    peak = birth + lifetime / 2
    peak_activity = activity(peak) if callable(activity) else activity
    if not math.isfinite(peak_activity):
        raise ValueError("Peak activity must be finite")
    if peak_activity <= 0:
        return None
    peak_activity = min(peak_activity, 1.0)

    # The footpoint chord is the diameter of the semicircular loop. Match
    # the lower bound on the angular half-separation in region_polarity_dirs.
    half_angle = max(0.005, region.separation_rad / 2)
    arc_radius_m = SOLAR_RADIUS_KM * 1_000 * math.sin(half_angle)
    half_length_m = math.pi * arc_radius_m / 2
    volume_m3 = 2 * half_length_m * math.pi * (_ASPECT_RATIO * half_length_m) ** 2

    field_t = BIPOLE_FIELD_GAUSS * 1e-4 * region.strength * peak_activity
    magnetic_j = field_t**2 * volume_m3 / (2 * MU0_SI)
    energy_j = _STRESS_RATIO**2 * magnetic_j
    if energy_j == 0:
        return None
    # SolarCoronaPhysicsModel._thermodynamic_state for a fully emerged loop.
    density_m3 = (5.4e14 + 8.2e14 * peak_activity) * (0.75 + 0.75 * region.strength) * 1.45
    # For fully ionized hydrogen p = 2 n k T and pV = (2/3) U. Require
    # beta <= 1 even if the entire pulse stays thermal. Choose n once at
    # emergence so no mass or heat disappears when the temperature changes.
    pressure_limit_m3 = (magnetic_j - (2 / 3) * energy_j) / (
        2 * BOLTZMANN_J_K * BACKGROUND_K * volume_m3
    )

    return {
        "event_id": f"ar-{region.idx:03d}@{birth}",
        "age_s": (jd_tdb - peak) * 86_400,
        "duration_s": _DURATION_S,
        "energy_j": energy_j,
        "magnetic_j": magnetic_j,
        "volume_m3": volume_m3,
        "half_length_m": half_length_m,
        "density_m3": min(density_m3, pressure_limit_m3),
    }
