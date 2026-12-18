# Full-disk daily EUV reference

The inspector’s `daily_euv` estimates the scale of the Sun’s daily 10–91.2 nm irradiance. It uses a fit to an empirical model of the entire solar disk. **Keep this estimate separate from the [active-region continuum](solar-emission-validation.md).** The full disk already includes active regions. Adding both would count some emission twice. The reference has no role in the loop energy budget.

## Source and reduction

The target is CU/LASP’s [FISM2 Daily v2.0](https://lasp.colorado.edu/lisird/data/fism_daily_hr/), normalized to 1 AU. It models daily solar-cycle and rotational variation from proxies calibrated against instruments including SDO/EVE. The separate flare product has different time sampling. [Chamberlin et al. (2020)](https://doi.org/10.1029/2020SW002588) describe the normalization, proxy smoothing and uncertainties. The [FISM2 README, pp. 2–3](https://lasp.colorado.edu/eve/data_access/eve_data/fism/FISM2_ReadMe.pdf) makes results available to all, asks for acknowledgement and recommends early contact with the principal investigator for scientific analyses. The simulator ships the fit coefficients only.

We used every UTC day from 1997-01-01 through 2025-12-31. The [daily archive](https://lasp.colorado.edu/eve/data_access/eve_data/fism/daily_hr_data/daily_data.nc) contains 10,592 distinct dates in this interval with no gaps. For each day, sum the 812 spectral densities centered at 10.05 through 91.15 nm and multiply by 0.1 nm to convert W/m²/nm to W/m². Both band edges coincide with bin edges.

The file supplies a relative uncertainty per bin and no separate quality flag. All selected irradiances and uncertainties are finite and positive. Three bins centered at 32.95, 33.05 and 33.15 nm have over 100% relative uncertainty every day. We retained them to cover the full band. The errors can be correlated, so we do not assign an absolute measurement uncertainty to the integral.

## Fit and use

For each date, convert UTC noon to JD TDB and take `a = synthetic_activity_index(jd_tdb)[0]` from [the simulation](../backend/sim/solar_physics.py). Unweighted ordinary least squares over 1997–2019 gives the following positive relation in W/m².

```text
F_1au = 0.0019496647651309968 + 0.0017408914083465203 × a
normal_w_m2 = F_1au / distance_au²
```

[The receiver calculation](../backend/sim/solar_radiation.py) evaluates the same activity at the requested epoch for all worlds. The signal varies smoothly between days without resolving flare timing or different views of the Sun. Only distance changes the normal irradiance between receivers. Surface estimates use the same nominal EUV transmission bounds as the continuum. Dates outside 1997–2025 extrapolate the synthetic cycle.

## Held-out dates

We compared each fit with the constant mean of its training dates. The earlier split tests transfer across an additional solar cycle. The simulator uses the second fit. All errors are in mW/m² at 1 AU, with bias defined as estimate minus FISM2.

| Train | Test | Days tested | Estimate | Mean absolute error | Root mean square error | Bias | 95th percentile absolute error |
| --- | --- | ---: | --- | ---: | ---: | ---: | ---: |
| 1997–2008 | 2009–2019 | 4,017 | Constant | 0.598 | 0.691 | +0.390 | 1.066 |
| 1997–2008 | 2009–2019 | 4,017 | Cycle fit | 0.460 | 0.514 | +0.438 | 0.833 |
| 1997–2019 | 2020–2025 | 2,192 | Constant | 0.647 | 0.738 | −0.211 | 1.268 |
| 1997–2019 | 2020–2025 | 2,192 | Cycle fit | **0.278** | 0.354 | −0.075 | 0.690 |

The comparison measures agreement with a retrospective model. Nearby days share solar conditions and smoothed proxy data. The 0.278 mW/m² result cannot establish forecast skill, bound the error on a particular day or validate conditions at another planet.

## Offline reproduction

Run [the reference script](../scripts/solar-euv-reference.py) in the backend Python environment. With no file it checks three UTC dates and the inverse-square normalization on all worlds. Supplying a local archive enables both fits and requires the optional Python package `h5py`. Neither command contacts a server.

```sh
python scripts/solar-euv-reference.py
python scripts/solar-euv-reference.py /path/to/daily_data.nc
```

The snapshot retrieved on 2026-12-18 ends on 2026 day 350. Its SHA-256 is `1f7048cdc90472951b02e74f163c83a8d4f3d498122f1e593fc1707e8003a06d`. The archive grows. The script accepts new snapshots only when the selected dates, wavelengths, irradiances and uncertainties still match SHA-256 `938537bac26a5d1591c1a35262ebb70ecb6bc45de44d48b568c99652e1c0b990`. It hashes those arrays in order, using little-endian 32-bit YYYYDDD integers followed by little-endian 32-bit floats in row-major order.
