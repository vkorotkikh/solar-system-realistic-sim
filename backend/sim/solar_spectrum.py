"""Optically thin, nonrelativistic thermal bremsstrahlung from one solar loop.

For Maxwellian electrons, approximate the Gaunt factor as independent of
frequency. It then cancels in the bolometric normalization, leaving the
power fraction exp(−u) du with u = hν/(kT) = hc/(λkT). See Itoh et al.
(2002), equations 8–12, https://doi.org/10.1051/0004-6361:20011664
These bands exclude line emission, recombination and instrument response.
"""

import math
import sys

# Exact SI definitions at https://www.bipm.org/en/measurement-units/si-defining-constants
_PLANCK_J_S = 6.62607015e-34
_LIGHT_M_S = 299_792_458.0
_BOLTZMANN_J_K = 1.380649e-23
_HC_OVER_K_M_K = _PLANCK_J_S * _LIGHT_M_S / _BOLTZMANN_J_K


def _finite_scalar(value: float) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and abs(value) <= sys.float_info.max
    )


def _band_w(temperature_k: float, free_free_w: float, short_m: float, long_m: float) -> float:
    u_min = _HC_OVER_K_M_K / long_m / temperature_k
    delta_u = u_min * (long_m / short_m - 1.0)
    # Integrate exp(−u) from u_min to u_min + delta_u. expm1 preserves
    # narrow intervals at high T. Split the exponential so a cold tail
    # can still yield representable watts even if its fraction underflows.
    half = math.exp(-0.5 * u_min)
    return free_free_w * half * half * -math.expm1(-delta_u)


def band_powers(temperature_k: float, free_free_w: float) -> dict[str, float]:
    """Integrate one loop's instantaneous bolometric free-free power, including background."""
    if not _finite_scalar(temperature_k) or temperature_k <= 0:
        raise ValueError("temperature_k must be finite and positive")
    if not _finite_scalar(free_free_w) or free_free_w < 0:
        raise ValueError("free_free_w must be finite and nonnegative")
    return {
        "xray_w": _band_w(temperature_k, free_free_w, 0.1e-9, 0.8e-9),
        "euv_w": _band_w(temperature_k, free_free_w, 10e-9, 91.2e-9),
    }
