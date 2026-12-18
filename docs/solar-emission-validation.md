# Checking solar X-ray and EUV irradiance

`synthetic-thermal-continuum-v1` estimates thermal bremsstrahlung from synthetic hydrogen loops. Its event times have no observed counterparts. Use the following archives to check units, spectral shape and scale. Agreement on one day cannot establish forecast skill or a GOES flare class.

## Archived reference values

Each link identifies the exact input file. Extra digits help reproduce the reductions and do not imply calibration accuracy.

| Product | UTC date and sample | Band | Irradiance (W/m²) |
| --- | --- | --- | ---: |
| [GOES-15 XRS-B science v2.2.1](https://www.ncei.noaa.gov/data/goes-space-environment-monitor/access/science/xrs/goes15/xrsf-l2-avg1m_science/2012/03/sci_xrsf-l2-avg1m_g15_d20120307_v2-2-1.nc) | 2012-03-07, peak one-minute mean starting 00:24, near Earth | 0.1–0.8 nm | 7.792 × 10⁻⁴ |
| [SDO/EVE Level 3 v8](https://lasp.colorado.edu/eve/data_access/eve_data/products/level3/2012/EVE_L3_2012067_008_01.fit) | 2012-03-07, daily spectrum at 1 AU | 10–91.2 nm | 3.118 × 10⁻³ |
| [TIMED/SEE Level 3 v12](https://lasp.colorado.edu/data/timed_see/level3/2012/see__L3_2012067_012_01.ncdf) | 2012-03-07, flare-filtered daily product at 1 AU | 10–91.2 nm | 3.612 × 10⁻³ |
| [MAVEN EUVM Level 3 v18 r01](https://pds-ppi.igpp.ucla.edu/data/maven-euv-modelled/data/daily/2017/09/mvn_euv_l3_daily_20170910_v18_r01.cdf) | 2017-09-10, daily **model** at Mars | 10–91.2 nm | 1.034 × 10⁻³ |

**X-rays.** Maximize `xrsb_flux` over valid records with `xrsb_flag == 0` and positive sample counts. This leaves 1,370 minutes. The peak includes 29 samples. The file already removes the historical 0.7 scaling. XRS-B assumes a flat spectrum when converting its wavelength-dependent response to irradiance. [NOAA’s guide, §§2–3](https://www.ncei.noaa.gov/data/goes-space-environment-monitor/access/science/xrs/GOES_1-15_XRS_Science-Quality_Data_Readme.pdf) reports a GOES-15/16 XRS-B peak ratio of 0.923 during overlap. This illustrates calibration differences between satellites and supplies no correction for this specific flare.

**EUV.** Multiply each spectral density (W/m²/nm) by its bin width **inside** the band (nm), then sum. Reject incomplete coverage. Never count fill values as zero.

- [EVE](https://lasp.colorado.edu/eve/data_access/eve_data/products/level3/EVE_L3_V8_README.pdf) has 4,060 good `SP_IRRADIANCE` bins (`SP_FLAGS == 0`) centered at 10.01 through 91.19 nm, each 0.02 nm wide. The two spectrographs sampled different times. MEGS-A failed in May 2014, leaving later observations without full coverage.
- [SEE](https://lasp.colorado.edu/data/timed_see/level3/README_SEE_L3_012.TXT) uses `SP.FLUX` and [MAVEN](https://pds-ppi.igpp.ucla.edu/data/maven-euv-modelled/data/daily/2017/09/mvn_euv_l3_daily_20170910_v18_r01.xml) uses `y` with `flag == 0`. For both, sum the 81 full bins centered at 10.5 through 90.5 nm and include 0.2 of the 91.5 nm bin, assuming uniform density within that bin. SEE reconstructs the short wavelengths from broadband data. [MAVEN FISM-M](https://lasp.colorado.edu/maven/files/2017/03/The-MAVEN-EUVM-model-of-solar-spectral-irradiancevariability-at-Mars.pdf) uses proxy channels and EVE calibration. Neither offers an independent spectrometer measurement of the entire band.

## How far the simulated flux differs

Run [the offline comparison](../scripts/solar-continuum-check.py) from the repository root with the backend environment. It recomputes the simulated fluxes and prints the archived values above for reference.

```sh
python scripts/solar-continuum-check.py
```

With `persistent-bipoles-v4`, the Earth X-ray mean during the GOES peak minute is **2.595 × 10⁻¹⁰ W/m²** using one-second midpoint samples. The simulated Sun has no corresponding flare. The EUV means for the two dates are **7.587 × 10⁻⁷ W/m²** at 1 AU and **1.955 × 10⁻⁷ W/m²** at Mars. These use all 2,880 thirty-second midpoints per UTC day. Doubling the interval with `--day-step-s 60` leaves the displayed EUV digits unchanged.

The EVE and MAVEN values are roughly **4,100 and 5,300 times higher**, respectively. The simulator covers a limited set of active regions and omits the rest of the solar disk. Event timing, exposure windows, emitting volume, density and the spectrum all affect this comparison. These ratios cannot be used as calibration factors.

The EVE window from 30.2 to 30.6 nm around He II contains **16.9%** of that day's integrated EUV, including blends and continuum. The same fraction is **0.63%** for a 1 MK loop in [the simulator](../backend/sim/solar_spectrum.py). With a constant Gaunt factor, divide `f(30.2, 30.6)` by `f(10, 91.2)`, where `f(a,b) = exp(−hc/(bkT)) − exp(−hc/(akT))` for wavelengths converted to metres ([Itoh et al., equations 8–12](https://arxiv.org/pdf/astro-ph/0011044)). A single multiplier cannot restore missing spectral lines or recombination radiation.

## Comparison protocol

1. Convert reception times from UTC to JD TDB. Read the receiver’s `normal_w_m2` from `/solar/radiation`. It already includes light travel time. The top-level source uses the request epoch. Surface bounds and cumulative energies describe other quantities.
2. For a 1 AU reference, multiply each Earth sample by `distance_au²` before averaging. Compare Mars directly at its local distance. For the airless Moon, check inverse-square scaling at a **shared emission time**. The archives above cannot test surface attenuation.
3. Match exposure windows, gaps and flare filtering. Compare distributions of daily EUV means and one-minute X-ray peaks separately across quiet and active intervals. Report sample counts, medians, upper quantiles and zero fractions. Preserve calibration errors shared across bins when propagating uncertainties such as EVE’s fractional `SP_ACCURACY`.
4. Before attempting event fits, add observed magnetic forcing, disk visibility, quiet-Sun emission, line and recombination losses consistent with the energy budget, and wavelength-dependent detector responses. Reserve separate dates for validation.
