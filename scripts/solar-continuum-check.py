#!/usr/bin/env python3
"""Reproduce the simulated intervals in docs/solar-emission-validation.md offline.

The four reference scalars below are reductions of the linked archive files.
They provide context for the synthetic continuum, never calibration targets.
"""

import argparse
import sys
from math import fsum
from pathlib import Path

from astropy.time import Time, TimeDelta
from astropy.utils import iers

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from sim.solar_active_regions import REGION_MODEL_VERSION  # noqa: E402
from sim.solar_radiation import radiation_state  # noqa: E402


def mean_flux(
    start_utc: str, seconds: int, step_s: int, body: str, band: str, *, at_one_au: bool = False,
) -> float:
    """Time-average the retarded, beam-normal receiver values by midpoint rule."""
    if seconds <= 0 or step_s <= 0 or seconds % step_s:
        raise ValueError("step_s must divide the interval into equal positive durations")
    offsets = range(0, seconds, step_s)
    elapsed = TimeDelta([t + step_s / 2 for t in offsets], format="sec")
    epochs = (Time(start_utc, scale="utc") + elapsed).tdb.jd
    values = []
    for jd in epochs:
        state = radiation_state(float(jd))
        receiver = next(r for r in state["receivers"] if r["body"] == body)
        flux = receiver[band]["normal_w_m2"]
        if at_one_au:
            flux *= receiver["distance_au"] ** 2
        values.append(flux)
    return fsum(values) / len(values)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--day-step-s", type=int, choices=(15, 30, 60, 300), default=30,
        help="Midpoint interval for the two EUV days (default 30 s)",
    )
    args = parser.parse_args()
    iers.conf.auto_download = False
    start = "2012-03-07T00:24:00"
    model = radiation_state(float(Time(start, scale="utc").tdb.jd))["model"]
    print(f"{model}, {REGION_MODEL_VERSION}. Synthetic events are unrelated to archival events.")

    print(f"Earth X-ray, {start} UTC, 60 × 1 s. GOES-15 XRS-B v2.2.1 peak minute 7.792e-4 W/m².")
    xray = mean_flux(start, 60, 1, "earth", "xray")
    print(f"Simulated Earth X-ray mean {xray:.6g} W/m²", flush=True)

    # Both reference days span 86,400 SI seconds, with no leap second.
    print(f"Daily EUV means use {86_400 // args.day_step_s} × {args.day_step_s} s per UTC day.")
    print("2012-03-07 at 1 AU. SDO/EVE L3 v8 3.118e-3 W/m², TIMED/SEE L3 v12 flare-filtered 3.612e-3 W/m².",
          flush=True)
    euv = mean_flux("2012-03-07", 86_400, args.day_step_s, "earth", "euv", at_one_au=True)
    print(f"Simulated EUV mean at 1 AU {euv:.6g} W/m²")
    print("2017-09-10 at Mars. MAVEN EUVM L3 v18 r01 daily model 1.034e-3 W/m².", flush=True)
    mars = mean_flux("2017-09-10", 86_400, args.day_step_s, "mars", "euv")
    print(f"Simulated EUV mean at Mars {mars:.6g} W/m²")


if __name__ == "__main__":
    main()
