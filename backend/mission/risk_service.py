"""Risk service: Monte Carlo mission uncertainty envelopes."""

from __future__ import annotations

import math
import random
from statistics import NormalDist
from typing import Any, Callable, Dict, List

from .schemas import MIN_MISSION_RISK_SAMPLES

DEFAULT_EPHEMERIS_SIGMA_FRACTION = 0.01
DEFAULT_THRUST_SIGMA_FRACTION = 0.04
DEFAULT_EXTRACTION_SIGMA_FRACTION = 0.12


def _quantile(sorted_values: List[float], q: float) -> float:
    if not sorted_values:
        return 0.0
    q = max(0.0, min(1.0, q))
    if len(sorted_values) == 1:
        return sorted_values[0]
    idx = q * (len(sorted_values) - 1)
    lo = int(idx)
    hi = min(len(sorted_values) - 1, lo + 1)
    frac = idx - lo
    return sorted_values[lo] * (1.0 - frac) + sorted_values[hi] * frac


class RiskService:
    """Runs deterministic-seed Monte Carlo sweeps over mission uncertainties."""

    @staticmethod
    def cargo_sizing_delta_v_factor(failure_probability_threshold: float) -> float:
        """Return the one-sided delta-v capacity margin for the risk threshold.

        At zero use the smallest positive probability so the finite margin is
        at least as conservative as every representable positive threshold.
        """
        threshold = float(failure_probability_threshold)
        if not math.isfinite(threshold) or threshold <= 0.0:
            threshold = math.nextafter(0.0, 1.0)
        elif threshold >= 0.5:
            return 1.0
        # Normal symmetry avoids rounding 1 - threshold to exactly one.
        return 1.0 - NormalDist().inv_cdf(threshold) * (
            DEFAULT_EPHEMERIS_SIGMA_FRACTION + DEFAULT_THRUST_SIGMA_FRACTION
        )

    def run_monte_carlo(
        self,
        *,
        base_total_delta_v_km_s: float,
        base_total_time_days: float,
        base_returned_payload_kg: float,
        base_arrival_jd: float,
        reclose: Callable[[float, float], Dict[str, Any]],
        base_departure_cargo_kg: float | None = None,
        departure_stock_kg: float | None = None,
        samples: int = 300,
        seed: int = 7,
        ephemeris_sigma_fraction: float = DEFAULT_EPHEMERIS_SIGMA_FRACTION,
        thrust_sigma_fraction: float = DEFAULT_THRUST_SIGMA_FRACTION,
        extraction_sigma_fraction: float = DEFAULT_EXTRACTION_SIGMA_FRACTION,
    ) -> Dict[str, Any]:
        if base_departure_cargo_kg is not None:
            try:
                base_departure_cargo_kg = float(base_departure_cargo_kg)
                base_returned_payload_kg = float(base_returned_payload_kg)
            except (TypeError, ValueError, OverflowError) as error:
                raise ValueError("Invalid departure cargo or returned payload") from error
            if (not math.isfinite(base_departure_cargo_kg)
                    or not math.isfinite(base_returned_payload_kg)
                    or not 0.0 <= base_returned_payload_kg <= base_departure_cargo_kg):
                raise ValueError("Explicit cargo masses must be finite with 0 <= returned payload <= departure cargo")
            if departure_stock_kg is not None:
                try:
                    departure_stock_kg = float(departure_stock_kg)
                except (TypeError, ValueError, OverflowError) as error:
                    raise ValueError("Invalid departure stock") from error
                if not math.isfinite(departure_stock_kg) or departure_stock_kg < base_departure_cargo_kg:
                    raise ValueError("Departure stock must be finite and at least the departure cargo")
        elif departure_stock_kg is not None:
            raise ValueError("departure_stock_kg requires base_departure_cargo_kg")
        samples = max(MIN_MISSION_RISK_SAMPLES, min(50_000, int(samples)))
        rng = random.Random(int(seed))

        dv_sigma = max(0.0, float(ephemeris_sigma_fraction)) + max(0.0, float(thrust_sigma_fraction))
        time_sigma = max(0.0, float(ephemeris_sigma_fraction)) * 0.6 + max(0.0, float(thrust_sigma_fraction)) * 0.9
        payload_sigma = max(0.0, float(extraction_sigma_fraction)) + max(0.0, float(thrust_sigma_fraction)) * 0.35

        dv_samples: List[float] = []
        time_samples: List[float] = []
        payload_samples: List[float] = []
        arrival_samples: List[float] = []
        margin_samples: List[float] = []

        failure_count = 0
        # The mining draw scales the mined stock; the manifest only caps how much of it flies.
        # Without a stock the manifest is the best estimate of it (the previous behaviour).
        stock_kg = base_departure_cargo_kg if departure_stock_kg is None else departure_stock_kg

        for _ in range(samples):
            dv_factor = max(0.5, 1.0 + rng.gauss(0.0, dv_sigma))
            time_factor = max(0.4, 1.0 + rng.gauss(0.0, time_sigma))
            payload_factor = max(0.0, 1.0 + rng.gauss(0.0, payload_sigma))

            dv = max(0.0, base_total_delta_v_km_s * dv_factor)
            time_days = max(0.0, base_total_time_days * time_factor)
            payload = max(0.0, base_returned_payload_kg * payload_factor)
            arrival_jd = base_arrival_jd + (time_days - base_total_time_days)

            # Re-close the staged rocket equation for this sample: every burn scaled by the
            # sampled delta-v factor, carrying the planned cargo (or less, if less was mined).
            # A plan short of delta-v therefore fails here instead of scoring 0% risk.
            cargo = min(payload, base_returned_payload_kg)
            delivered = cargo
            if base_departure_cargo_kg is not None:
                cargo = min(base_departure_cargo_kg, stock_kg * payload_factor)
                if departure_stock_kg is not None:
                    # Transit survival applies to the stock-limited cargo that
                    # actually flies, rather than a second draw on the manifest.
                    delivered = (cargo * (base_returned_payload_kg / base_departure_cargo_kg)
                                 if base_departure_cargo_kg > 0.0 else 0.0)
            budget = reclose(dv_factor, cargo)
            margin = float(budget.get("propellantMarginKg", 0.0))

            failed = payload <= 0.0 or not budget.get("feasible", False)
            if failed:
                failure_count += 1

            dv_samples.append(dv)
            time_samples.append(time_days)
            # Unconditional returned yield includes failed-delivery zeros and
            # applies nominal transit survival when departure and delivery masses differ.
            payload_samples.append(0.0 if failed else delivered)
            arrival_samples.append(arrival_jd)
            margin_samples.append(margin)

        dv_samples.sort()
        time_samples.sort()
        payload_samples.sort()
        arrival_samples.sort()
        margin_samples.sort()

        return {
            "samples": samples,
            "seed": int(seed),
            "failureProbability": failure_count / samples,
            "envelopes": {
                "deltaV_km_s": {
                    "p05": _quantile(dv_samples, 0.05),
                    "p50": _quantile(dv_samples, 0.50),
                    "p95": _quantile(dv_samples, 0.95),
                },
                "timeDays": {
                    "p05": _quantile(time_samples, 0.05),
                    "p50": _quantile(time_samples, 0.50),
                    "p95": _quantile(time_samples, 0.95),
                },
                "returnedPayloadKg": {
                    "p05": _quantile(payload_samples, 0.05),
                    "p50": _quantile(payload_samples, 0.50),
                    "p95": _quantile(payload_samples, 0.95),
                },
                "arrivalJd": {
                    "p05": _quantile(arrival_samples, 0.05),
                    "p50": _quantile(arrival_samples, 0.50),
                    "p95": _quantile(arrival_samples, 0.95),
                },
                "propellantMarginKg": {
                    "p05": _quantile(margin_samples, 0.05),
                    "p50": _quantile(margin_samples, 0.50),
                    "p95": _quantile(margin_samples, 0.95),
                },
            },
        }


__all__ = ["RiskService"]
