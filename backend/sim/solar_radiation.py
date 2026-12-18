"""Synthetic active-region continuum at emission and at three receiving worlds.

Source history is a pure function of TDB. It does not depend on rendering
fidelity, a camera, the last HTTP poll or the number of drawn flux tubes.
The direct beam uses a point Sun and simultaneous geometric ranges at
reception. No occultations, spectral lines, diffuse radiation or dosimetry.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from functools import lru_cache
import math

from .epoch_contract import SUPPORTED_JD_MIN_TDB, SUPPORTED_JD_MAX_TDB
from .solar_active_regions import ActiveRegionSeed, build_active_regions, region_lifetime
from .solar_loop_energy import BACKGROUND_K, evolve_loop
from .solar_physics import AU_KM, synthetic_activity_index
from .solar_receiver import receiver_distance_au
from .solar_region_energy import RegionBudget, region_budget
from .solar_spectrum import band_powers
from .solar_transmission import surface_flux

_C_M_S = 299_792_458.0


@dataclass(frozen=True)
class _Source:
    active_regions: int
    temperature_k: float
    magnetic_j: float
    injected_j: float
    thermal_excess_j: float
    radiated_j: float
    conducted_j: float
    xray_w: float
    euv_w: float


def _activity(jd: float) -> float:
    return synthetic_activity_index(jd)[0]


def _emission(region: ActiveRegionSeed, budget: RegionBudget, jd_tdb: float) -> dict:
    state = evolve_loop(
        age_s=budget["age_s"], energy_j=budget["energy_j"], volume_m3=budget["volume_m3"],
        half_length_m=budget["half_length_m"], duration_s=budget["duration_s"],
        density_m3=budget["density_m3"],
    )
    # Turn the equilibrium emission on and off smoothly at emergence
    # boundaries. Free-free power scales as sqrt(T), so keep all excess
    # power while weighting only the externally heated 1 MK background.
    temperature = state["temperature_k"]
    envelope = region_lifetime(region, jd_tdb)[0]
    quiet_fraction = math.sqrt(BACKGROUND_K / temperature)
    weight = (1 - quiet_fraction) + envelope * quiet_fraction
    bands = band_powers(temperature, state["free_free_w"] * weight)
    return {**budget, **state, **bands}


def region_emission(region: ActiveRegionSeed, jd_tdb: float) -> dict | None:
    """Return one living region's budget, loop state and weighted band powers."""
    budget = region_budget(region, jd_tdb, _activity)
    return None if budget is None else _emission(region, budget, jd_tdb)


def emission_at_age(
    region: ActiveRegionSeed, budget: RegionBudget, start_jd_tdb: float, age_s: float,
) -> dict:
    """Sample a known emergence at a signed age from the onset of heating.

    Keep the exact seconds for the thermal solver, especially at shutoff.
    Only the slow emergence envelope needs a Julian date.
    """
    return _emission(region, {**budget, "age_s": age_s}, start_jd_tdb + age_s / 86_400)


@lru_cache(maxsize=64)
def _source(jd: float) -> _Source:
    """Integrate each living region once, including during pre-heating.

    Energy sums cover the histories of the currently living regions only.
    Surface angle changes can reuse immutable results at exactly the same JD.
    """
    count = 0
    hottest = magnetic = injected = thermal = radiated = conducted = xray = euv = 0.0
    for region in build_active_regions():
        state = region_emission(region, jd)
        if state is None:
            continue
        count += 1
        magnetic += state["magnetic_j"]
        injected += state["injected_j"]
        thermal += state["thermal_excess_j"]
        radiated += state["radiated_j"]
        conducted += state["conducted_j"]
        hottest = max(hottest, state["temperature_k"])
        xray += state["xray_w"]
        euv += state["euv_w"]
    return _Source(count, hottest, magnetic, injected, thermal, radiated, conducted, xray, euv)


def radiation_state(jd_tdb: float, mu: float = 1.0) -> dict:
    """Use one local solar zenith cosine on each world for a matched comparison."""
    if not SUPPORTED_JD_MIN_TDB <= jd_tdb <= SUPPORTED_JD_MAX_TDB:
        raise ValueError("Reception epoch outside the TDB simulation interval")
    if isinstance(mu, bool) or not -1 <= mu <= 1:
        raise ValueError("Solar zenith cosine must be in [-1, 1]")
    # Separate empirical estimate of the full-disk daily background, 10–91.2
    # nm, W/m² at 1 AU. Fit at UTC noon on 1997–2019 FISM2 daily spectra
    # (docs/solar-euv-reference.md). Evaluate the slow cycle proxy at the
    # requested epoch for all three worlds. It has no flare or sub-day timing.
    # Never add this to the active-region component or charge it to loop heat.
    reference_1au = 0.0019496647651309968 + 0.0017408914083465203 * _activity(jd_tdb)
    receivers = []
    for body in ("earth", "moon", "mars"):
        distance_au = receiver_distance_au(body, jd_tdb)
        distance_m = distance_au * AU_KM * 1000
        delay = distance_m / _C_M_S
        # Internal emission times can precede the first valid reception.
        emission = jd_tdb - delay / 86_400
        source = _source(emission)
        area = 4 * math.pi * distance_m**2
        receiver = {
            "body": body, "distance_au": distance_au,
            "light_time_s": delay, "emission_jd_tdb": emission,
        }
        for band, power in (("xray", source.xray_w), ("euv", source.euv_w)):
            normal = power / area
            receiver[band] = {"normal_w_m2": normal, **surface_flux(body, band, normal, mu)}
        daily = reference_1au / distance_au**2
        receiver["daily_euv"] = {"normal_w_m2": daily, **surface_flux(body, "euv", daily, mu)}
        receivers.append(receiver)
    return {
        "model": "synthetic-thermal-continuum-v1", "epoch_jd_tdb": jd_tdb,
        "mu": mu, "source": asdict(_source(jd_tdb)), "receivers": receivers,
    }
