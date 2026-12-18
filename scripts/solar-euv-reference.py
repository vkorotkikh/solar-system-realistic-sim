#!/usr/bin/env python3
"""Check the daily EUV scenario offline. Supply LASP's FISM2 daily_data.nc to refit it."""

import argparse
import hashlib
import math
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
from astropy.time import Time
from astropy.utils import iers

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from sim.solar_physics import synthetic_activity_index  # noqa: E402
from sim.solar_radiation import radiation_state  # noqa: E402


# The NetCDF archive grows. Pin the exact dates, grid, spectra and uncertainties used here.
ARCHIVE_SHA256 = "1f7048cdc90472951b02e74f163c83a8d4f3d498122f1e593fc1707e8003a06d"
SAMPLE_SHA256 = "938537bac26a5d1591c1a35262ebb70ecb6bc45de44d48b568c99652e1c0b990"


def load_daily(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """Return YYYYDDD and the 10–91.2 nm integral in mW/m² for every 1997–2025 day."""
    try:
        import h5py
    except ImportError as exc:
        raise ValueError("Reading the optional NetCDF4 archive requires h5py") from exc

    with path.open("rb") as stream:
        checksum = hashlib.file_digest(stream, "sha256").hexdigest()
    print(f"Archive SHA-256 {checksum}")
    if checksum != ARCHIVE_SHA256:
        print("Archive differs from the original snapshot. Checking the fixed sample.")

    with h5py.File(path) as data:
        if np.asarray(data.attrs["product_version"]).item() != "2.0":
            raise ValueError("Expected FISM2 Daily v2.0")
        for key, units in (("date", b"YYYYDDD"), ("wavelength", b"nm"), ("irradiance", b"W/m^2/nm")):
            if data[key].attrs["units"] != units:
                raise ValueError(f"Unexpected units for {key}")

        dates = data["date"][:].astype(np.int64)
        if dates.ndim != 1 or np.any(np.diff(dates) <= 0):
            raise ValueError("Daily archive dates must be strictly increasing")
        low, high = np.searchsorted(dates, [1997001, 2026001])
        dates = dates[low:high]
        start = date(1997, 1, 1)
        expected = [int((start + timedelta(days=i)).strftime("%Y%j"))
                    for i in range((date(2026, 1, 1) - start).days)]
        if not np.array_equal(dates, expected):
            raise ValueError("Incomplete 1997–2025 calendar")

        wavelength = data["wavelength"][100:912]
        if not np.allclose(wavelength, 10.05 + 0.1 * np.arange(812), rtol=0, atol=1e-5):
            raise ValueError("Unexpected wavelength grid")
        irradiance = data["irradiance"][low:high, 100:912]
        uncertainty = data["uncertainty"][low:high, 100:912]
        for grid in (irradiance, uncertainty):
            if grid.shape != (len(dates), 812) or not np.all(np.isfinite(grid) & (grid > 0)):
                raise ValueError("Incomplete or invalid daily spectra or uncertainties")

    digest = hashlib.sha256()
    for array, dtype in ((dates, "<i4"), (wavelength, "<f4"), (irradiance, "<f4"), (uncertainty, "<f4")):
        digest.update(array.astype(dtype, copy=False).tobytes(order="C"))
    if digest.hexdigest() != SAMPLE_SHA256:
        raise ValueError("Selected FISM2 data changed. Review provenance before refitting.")
    print(f"Sample SHA-256 {digest.hexdigest()}")
    print(f"{len(dates)} complete days, {np.count_nonzero(uncertainty > 1)} bins above 100% uncertainty")
    return dates, 0.1 * irradiance.sum(axis=1, dtype=np.float64) * 1000


def fit(dates: np.ndarray, flux: np.ndarray, split: int, end: int) -> tuple[float, float]:
    times = [f"{d // 1000}:{d % 1000:03d}:12:00:00" for d in dates]
    jd = Time(times, format="yday", scale="utc").tdb.jd
    activity = np.array([synthetic_activity_index(float(t))[0] for t in jd])
    years = dates // 1000
    train = years < split
    test = (years >= split) & (years <= end)
    intercept, slope = np.polynomial.polynomial.polyfit(activity[train], flux[train], 1)
    baseline = flux[train].mean()
    print(f"Train 1997–{split - 1} ({train.sum()} days), test {split}–{end} ({test.sum()} days)")
    print(f"At 1 AU in W/m², intercept {intercept / 1000:.17g}, slope {slope / 1000:.17g}")
    print(f"Training mean {baseline:.6f} mW/m²")
    for label, predicted in (("mean", baseline), ("fit", intercept + slope * activity[test])):
        error = predicted - flux[test]
        absolute = np.abs(error)
        print(f"{label} in mW/m²   MAE {absolute.mean():.6f}   RMSE {np.sqrt(np.mean(error**2)):.6f}"
              f"   bias {error.mean():.6f}   P95 absolute {np.percentile(absolute, 95):.6f}")
    return intercept / 1000, slope / 1000


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", nargs="?", type=Path, help="Local FISM2 daily_data.nc (requires h5py)")
    args = parser.parse_args()
    iers.conf.auto_download = False
    coefficients = None
    if args.archive:
        try:
            dates, flux = load_daily(args.archive)
        except (OSError, ValueError, KeyError) as exc:
            parser.error(str(exc))
        fit(dates, flux, 2009, 2019)
        coefficients = fit(dates, flux, 2020, 2025)
    else:
        print("Receiver checks only. Supply daily_data.nc to reproduce the fit and validation.")

    for day in ("2012-03-07", "2020-01-01", "2025-12-31"):
        jd = float(Time(day + "T12:00:00", scale="utc").tdb.jd)
        receivers = radiation_state(jd)["receivers"]
        values = [r["daily_euv"]["normal_w_m2"] * r["distance_au"] ** 2 for r in receivers]
        expected = values[0]
        if coefficients:
            expected = coefficients[0] + coefficients[1] * synthetic_activity_index(jd)[0]
        if not all(v > 0 and math.isclose(v, expected, rel_tol=1e-12) for v in values):
            raise ValueError(f"Daily EUV disagrees after normalization on {day}")
        print(f"{day} UTC noon, all receivers at 1 AU {values[0]:.12g} W/m²")


if __name__ == "__main__":
    main()
