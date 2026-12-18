# From a magnetic region to a sunlit surface

Open **Solar radiation** in the controls with the Python backend running. Pause the clock and move **Sun elevation**. Compare the incoming beam with what a flat surface receives at that elevation on Earth, the Moon and Mars. The same angle on all three worlds isolates the atmosphere’s effect. It does not locate a particular city, rover or landing site.

The [offline experiment](articles/solar-wind-and-radiation/index.html) includes two wind videos, a 25-minute soft X-ray replay and a daily extreme ultraviolet (EUV) comparison. It works directly from disk. At 700 seconds Earth receives about 1.89 × 10⁻⁷ W/m² of incoming soft X-rays. Mars is still near its background. In this example the peak reaches Mars 250 seconds later.

## How to interpret the two estimates

| Output | What it estimates | Main limitation |
| --- | --- | --- |
| Soft X-ray (0.1–0.8 nm) and EUV (10–91.2 nm) | Thermal continuum of a collection of evolving hydrogen loops | No spectral lines, recombination, quiet solar disk or nonthermal particles |
| Daily EUV (10–91.2 nm) | Full-disk irradiance from a synthetic cycle fit to [FISM2 daily spectra](https://lasp.colorado.edu/lisird/data/fism_daily_hr/) | No individual eruptions or sub-day structure |

**Do not add these estimates.** The daily model already includes contributions from active regions. The loop model lets you study timing and energy. Comparing its EUV alone with daily full-disk measurements gives discrepancies of several orders of magnitude. The [archive comparisons](solar-emission-validation.md) show why, including the missing helium line near 30.4 nm. The [daily reference](solar-euv-reference.md) documents the independent fit and held-out dates.

## From magnetic flux to heat

1. [Synthetic bipoles](../backend/sim/solar_active_regions.py) emerge at progressively lower latitudes over a repeating 132-month cycle. Each emergence retains its birth latitude, tilt residual and polarity. [Magnetogram construction](../backend/sim/pfss_magnetogram.py) balances the signed flux of the two polarities before the potential-field calculation. The optional GONG overlay supplies no heating input.
2. [One semicircular loop](../backend/sim/solar_region_energy.py) spans each living bipole. Its footpoint chord sets the diameter of the semicircle. The effective tube diameter is one tenth of the full loop length. The nominal peak field B and volume V give a reference energy B²V/(2μ₀). A transverse field of 0.25 B would store 1/16 of that energy. We prescribe that fraction as heat delivered over 200 seconds starting at midlife. The potential field alone cannot determine when reconnection will occur.
3. [The thermal solver](../backend/sim/solar_loop_energy.py) holds density and volume fixed. For fully ionized hydrogen the gas pressure is 2 n k T and the thermal energy is 3 n k T V, with n the electron density ([Klimchuk et al., equations 4 and 8](https://arxiv.org/pdf/0710.0185#page=6)). At emergence we lower the density if retaining the entire heat pulse would push gas pressure above the fixed peak magnetic pressure. This leaves a finite heat budget even for weak fields. It cannot establish confinement as a real field evolves.
4. Background heating maintains 1 MK. The solver evolves the additional thermal energy with radiative losses and flux-limited conduction along the loop. At each age **injected heat = excess thermal energy + excess radiation + excess conducted energy**. The energy totals sum currently living regions. Energy carried out by conduction leaves the modeled volume. There is no evaporation, mass transport or magnetohydrodynamic evolution.
5. [The spectral model](../backend/sim/solar_spectrum.py) integrates the free-free continuum in each band at each loop’s temperature before summing. Instantaneous power includes a smoothly weighted background. The cumulative energy balance covers the pulse alone. The [thermal arcades and footpoints](solar-thermal-eruptions.md) follow that same calculation at solar emission time. The surrounding illustrative coronal flow and mass ejections retain their own animation clock.

## The trip to Earth, the Moon and Mars

[Geometric ranges](../backend/sim/solar_receiver.py) come from offline ERFA routines at reception. For each world, [the model](../backend/sim/solar_radiation.py) evaluates the loops at the reception time minus distance divided by the speed of light. Isotropic power divided by 4π times the squared distance gives the incoming beam-normal irradiance. The point-source assumption ignores solar occultation and eclipses. The daily reference instead uses the slow cycle at the request epoch and scales with inverse distance squared.

[Direct transmission](../backend/sim/solar_transmission.py) uses reference vertical columns and conservative absorption coefficients. The upper bound on a horizontal surface equals the incoming beam multiplied by the positive part of the solar zenith cosine and the transmission ceiling. At or below the horizon the direct component is zero.

| World | Soft X-ray transmission | EUV transmission |
| --- | ---: | ---: |
| Earth | ≤ 10⁻³⁰ | ≤ 10⁻³⁰ |
| Moon | 1 | 1 |
| Mars | ≤ 10⁻⁶ | ≤ 10⁻³⁰ |

The 10⁻³⁰ ceiling is a numerical reporting limit for very opaque columns. The Mars bounds assume the reference atmospheric column and may fail at high elevations. The Moon is treated as airless. No terrain, secondary particles, diffuse light, detector response or absorbed dose is included. [Solar wind tracers](solar-wind-interpretation.md) describe a different process entirely.

## Inspect or reproduce a result

Request the example near the Earth peak with the Sun overhead. The endpoint accepts reception JD TDB and an optional dimensionless `mu` in [−1, 1], defaulting to 1.

```sh
curl 'http://127.0.0.1:8042/solar/radiation?jd_tdb=2460584.892364439&mu=1'
python scripts/solar-pulse-replay.py
python scripts/solar-continuum-check.py
python scripts/solar-euv-reference.py
```

The `source` object reports the present solar state. Each `receivers` entry has its own light time and emission epoch. Values ending in `_w_m2` use W/m² even when the display converts them to mW/m². Each band supplies `normal_w_m2`, `upper_w_m2`, `transmission_upper` and a `kind` distinguishing atmospheric bounds from the airless calculation. The inspector fetches only while open and visible. A missing or invalid response clears the readings.

These calculations are reproducible synthetic scenarios. They cannot predict flares, classify a GOES event or issue a radiation warning. The [space weather research priorities](space-weather-priorities.md) describe the independent measurements needed for operational comparisons.
