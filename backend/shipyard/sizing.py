"""Sizing formulas for ship parts. Each returns SI units and is a textbook relation, named in its docstring."""

from __future__ import annotations

import math


def hoop_wall_m(pressure_pa: float, radius_m: float, strength_pa: float, factor: float) -> float:
    """Wall of a thin cylinder under internal pressure: hoop stress p r / t held to strength / factor."""
    return pressure_pa * radius_m * factor / strength_pa


def dome_wall_m(pressure_pa: float, radius_m: float, height_m: float, strength_pa: float, factor: float) -> float:
    """Wall of a thin ellipsoidal dome, sized at its crown, where the radius of curvature is r^2 / h and the
    membrane stress is p (r^2 / h) / (2 t)."""
    return pressure_pa * radius_m**2 / height_m * factor / (2 * strength_pa)


def throat_area_m2(thrust_n: float, chamber_pa: float, thrust_coefficient: float) -> float:
    """Nozzle throat area from thrust = C_F x chamber pressure x throat area."""
    return thrust_n / (thrust_coefficient * chamber_pa)


def bell_length_m(throat_r_m: float, exit_r_m: float, fraction: float = 0.8, half_angle_deg: float = 15.0) -> float:
    """Length of a bell nozzle as a fraction of the 15-degree cone with the same throat and exit."""
    return fraction * (exit_r_m - throat_r_m) / math.tan(math.radians(half_angle_deg))


def axial_stress_pa(force_n: float, radius_m: float, wall_m: float) -> float:
    """Stress in a thin cylinder that carries an end load: force over the wall's cross-section."""
    return force_n / (2 * math.pi * radius_m * wall_m)


def gamma_transmission(mass_attenuation_cm2_g: float, areal_density_kg_m2: float) -> float:
    """Narrow-beam share of gamma rays that cross a layer uncollided: exp(-mu/rho x areal density). Scattered
    rays that still reach the far side (build-up) are not counted, so the true share is higher."""
    return math.exp(-mass_attenuation_cm2_g * areal_density_kg_m2 / 10.0)
