"""A uniform, optically thin, fully ionized hydrogen loop in SI units.

Constant density and a shared electron/ion temperature give heat capacity
3 n_e k_B V. Steady external heating balances both losses at 1 MK. Only
the incremental losses count against the finite magnetic heat pulse.
Conduction exits into an unmodelled reservoir. There is no evaporation,
enthalpy return, atomic line emission or radiative transfer.
"""
from __future__ import annotations

import math
import sys

BACKGROUND_K = 1.0e6
BOLTZMANN_J_K = 1.380649e-23  # J/K
_M_E = 9.1093837e-31  # kg

# H free-free coefficient in W m^3 K^-1/2. Convert 1.426e-27 erg cm^3/s
# from https://arxiv.org/pdf/astro-ph/0303587 eq. 3. Approximate the
# integrated Gaunt factor by 1.3 over the model's few MK temperatures
# (Z=1, gamma^2 = Ry/kT, https://arxiv.org/pdf/1407.5048 Table 4).
_FREE_FREE = 1.426e-40 * 1.3

# Klimchuk et al. https://arxiv.org/pdf/0710.0185 eqs. 16, 18–22.
# Use their heat flux approximation alone with apex temperature T / 0.87,
# kappa_0 = 1e-11 W m^-1 K^-7/2 and saturation factor beta = 1/6.
_CLASSICAL = (2.0 / 7.0) * 1.0e-11 * (BACKGROUND_K / 0.87) ** 3.5
_SATURATED = 0.25 * BOLTZMANN_J_K * BACKGROUND_K * math.sqrt(BOLTZMANN_J_K * BACKGROUND_K / _M_E)

_STEP_FRACTION = 0.1
_LINEAR_LIMIT = 1.0e-6


def _integrate(
    heating_s: float, cooling_s: float, heat_rate: float,
    radiation: float, classical: float, saturated: float,
) -> tuple[float, float, float]:
    """Integrate excess energy x = (T - T_bg)/T_bg and both loss channels.

    Rates are per unit background thermal energy. The flux limiter joins
    classical and saturated fluxes as Fc Fs / hypot(Fc, Fs). Its logarithmic
    slope lies between 3/2 and 7/2, so all excess losses are nonnegative.
    """
    if not all(0 < rate < math.inf for rate in (heat_rate, radiation, classical, saturated)):
        raise ValueError("Loop energy rates are out of range")
    limiter = math.hypot(classical, saturated)
    background = classical * (saturated / limiter)
    weight = (classical / limiter) ** 2
    conduction_slope = background * (3.5 - 2.0 * weight)
    decay = conduction_slope + 0.5 * radiation

    def losses(x: float) -> tuple[float, float]:
        # For t = 1 + x, F/F_bg = t^3.5 / sqrt(1 + weight (t^4 - 1)).
        # Compute increments directly to resolve very weak, steady heating.
        log_t = math.log1p(x)
        try:
            log_limit = 0.5 * math.log1p(weight * math.expm1(4.0 * log_t))
        except OverflowError as exc:
            raise ValueError("Loop temperature is out of range") from exc
        return (
            radiation * math.expm1(0.5 * log_t),
            background * math.expm1(3.5 * log_t - log_limit),
        )

    excess = radiated = conducted = 0.0
    # Split exactly at pulse shutoff. Limit RK4 steps by both the heating
    # and cooling timescales, integrating the two losses at the same stages.
    for remaining, power in ((heating_s, heat_rate), (cooling_s, 0.0)):
        # Normal loops need a few hundred steps at most. Bound work even
        # for unrepresentable timescales where dt cannot advance the clock.
        for _ in range(4096):
            if remaining <= 0.0:
                break
            if power == 0.0 and excess <= _LINEAR_LIMIT:
                # The last kelvin relaxes exponentially, even over many days.
                lost = -excess * math.expm1(-decay * remaining)
                radiated += lost * (0.5 * radiation / decay)
                conducted += lost * (conduction_slope / decay)
                excess -= lost
                break

            r1, c1 = losses(excess)
            if power and abs(power - r1 - c1) <= power * 1.0e-12:
                # A long pulse can reach its driven equilibrium.
                radiated += power * remaining * (r1 / (r1 + c1))
                conducted += power * remaining * (c1 / (r1 + c1))
                break

            rate = (r1 + c1) / excess if excess else decay
            dt = min(remaining, _STEP_FRACTION / max(rate, power / (1.0 + excess)))
            r2, c2 = losses(excess + 0.5 * dt * (power - r1 - c1))
            r3, c3 = losses(excess + 0.5 * dt * (power - r2 - c2))
            r4, c4 = losses(excess + dt * (power - r3 - c3))
            dr = dt * (r1 + 2.0 * (r2 + r3) + r4) / 6.0
            dc = dt * (c1 + 2.0 * (c2 + c3) + c4) / 6.0
            radiated += dr
            conducted += dc
            excess += dt * power - dr - dc
            remaining -= dt
        else:
            raise ValueError("Loop timescales exceed the integration budget")

    return excess, radiated, conducted


def evolve_loop(
    *, age_s: float, energy_j: float, volume_m3: float, half_length_m: float,
    density_m3: float, duration_s: float,
) -> dict[str, float]:
    """Sample a rectangular heat pulse at a signed age since onset.

    density_m3 is n_e = n_p, volume_m3 covers both legs. Joules measure
    excess above equilibrium. Both instantaneous powers include equilibrium
    and coincide because the only photons here are free-free continuum.
    """
    inputs = (age_s, energy_j, volume_m3, half_length_m, density_m3, duration_s)
    if not all(
        isinstance(x, (int, float)) and not isinstance(x, bool) and abs(x) <= sys.float_info.max
        for x in inputs
    ):
        raise ValueError("Loop inputs must be finite")
    if energy_j < 0.0 or min(volume_m3, half_length_m, density_m3, duration_s) <= 0.0:
        raise ValueError("Loop heat must be nonnegative and geometry, density and duration positive")

    quiet_j_m3 = 3.0 * BOLTZMANN_J_K * BACKGROUND_K * density_m3
    quiet_j = quiet_j_m3 * volume_m3
    if not 0.0 < quiet_j < math.inf:
        raise ValueError("Loop background energy is out of range")
    free_free_w_m3 = _FREE_FREE * density_m3 * density_m3 * math.sqrt(BACKGROUND_K)
    heating_s = min(max(age_s, 0.0), duration_s)
    injected_j = energy_j * (heating_s / duration_s)
    excess = radiated = conducted = 0.0
    if injected_j:
        # Each leg has area V/(2L), hence both ends remove F V/L watts.
        excess, radiated, conducted = _integrate(
            heating_s, max(0.0, age_s - duration_s), energy_j / quiet_j / duration_s,
            free_free_w_m3 / quiet_j_m3,
            _CLASSICAL / half_length_m / half_length_m / quiet_j_m3,
            _SATURATED * density_m3 / half_length_m / quiet_j_m3,
        )

    free_free_w = free_free_w_m3 * volume_m3 * math.sqrt(1.0 + excess)
    state = {
        "temperature_k": BACKGROUND_K * (1.0 + excess),
        "thermal_excess_j": quiet_j * excess,
        "radiated_j": quiet_j * radiated,
        "conducted_j": quiet_j * conducted,
        "injected_j": injected_j,
        "radiative_power_w": free_free_w,
        "free_free_w": free_free_w,
    }
    if not all(0.0 <= value < math.inf for value in state.values()):
        raise ValueError("Loop state is out of range")
    return state
