# Replaying a synthetic solar eruption

Run `npm run dev:full` and append `?view=thermal` to the app URL. The clock starts paused at peak heat on the realistic scale. In **Solar radiation**, choose **Replay pulse** to center the region and play from heating onset at **+20 s/s**. Watch the two bright footpoints and the arches between them. Heating ends after ten seconds of playback. Pause or choose **−20 s/s** to retrace the cooling. Closing the panel leaves the thermal layer running.

**Synthetic heat pulses** shows the hottest loop and combined power of regions heating or cooling at the Sun. Totals can jump as a region’s background enters or leaves that group. The [radiation calculation](solar-radiation.md) includes *all* living regions. It delays the signal by each receiver’s light travel time and ignores occultation. Even a hidden loop contributes.

## Check one emergence

Heating begins at 2024-10-01 09:12:11 UTC. The demo opens 200 seconds later. In `GET /solar/eruptions?jd_tdb=2460584.884262587`, find `ar-036@2460560.618778007`. These values apply to that region alone.

| Age (s) | Temperature (MK) | Excess heat (J) | Soft X-rays (W) | EUV (W) |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 1.00 | 0 | 1.17 × 10⁹ | 4.68 × 10¹⁶ |
| 200 | 11.45 | 6.24 × 10²² | 5.34 × 10¹⁶ | 2.68 × 10¹⁶ |
| 400 | 8.67 | 4.58 × 10²² | 2.81 × 10¹⁶ | 3.01 × 10¹⁶ |

Two cooling regions bring the panel’s EUV power at heating onset to **9.98 × 10¹⁶ W**. In this loop, EUV briefly rises, then drops below its starting value as the [continuum model](../backend/sim/solar_spectrum.py) shifts power toward shorter wavelengths.

With a constant Gaunt factor, the fraction in wavelengths a to b is `exp(−hc/(bk_B T)) − exp(−hc/(ak_B T))` for a < b ([Itoh et al., equations 8–12](https://arxiv.org/pdf/astro-ph/0011044#page=5)). Soft X-rays (0.1–0.8 nm) and EUV (10–91.2 nm) include a weighted background and omit [line emission and detector response](solar-emission-validation.md). The [component tests](../backend/tests/test_solar_region_emission.py) compare the sum over living regions with source power before heating, at shutoff and during cooling.

## Why polling can miss a whole pulse

The [geometry feed](solar-render-delivery.md) alone misses heating for two reasons.

- Geometry epochs lie 0.01 day (864 seconds) apart. Only **9,178 of 38,439** heating intervals starting within the supported time range contain a grid point. For a start Julian date `t`, count a hit when `(ceil(100 t) / 100 − t) × 86400 ≤ 200`.
- Even without rounding, a 30-second poll interval spans a full pulse at 200/30 ≈ 6.67× real time. Delays and seeks increase the gap. At four days per second a single 60 Hz frame spans 5,760 simulated seconds.

The [event service](../backend/sim/solar_eruption_window.py) returns ±2 days clipped to JD TDB 2447892.5–2469807.5, including ongoing cooling. Each `ar-NNN@birth` identifies one emergence. The [sampler](../src/frontend/features/solar/solarThermalSampling.ts) interpolates linearly at `age_s = (JD − start_jd_tdb) × 86400`, so pause, reverse and seek reproduce the same state at a given date.

The [stream](../src/frontend/features/solar/solarThermalStream.ts) prefetches in the direction of travel and keeps three windows. Fast playback or connection gaps can leave dates uncovered. The live layer then clears. Only known pulses can be replayed.

[Curves](../backend/sim/solar_eruption_curve.py) contain at most 128 samples from onset through shutoff and cooling, capped at three days. Adaptive spacing targets midpoint errors below 0.1% of each quantity’s shutoff value. Relative errors at low power can be larger. At JD 2452181.4935043477 plus 34 seconds, the X-ray error is 7.2% of instantaneous power, or 0.014% of shutoff power.

## From magnetic energy to visible arches

The [radiation catalogue](../backend/sim/solar_active_regions.py) uses the first 105 of the production corona’s 135 synthetic regions. [One effective loop](../backend/sim/solar_region_energy.py) per region spans its magnetic poles. Their separation sets the diameter of a semicircle. The tube diameter is 0.1 times the arc length.

At midlife, a uniform peak field B in tesla and volume V in m³ give prescribed heat `Q = (0.25 B)² V / (2 μ₀)` joules. The assumed transverse field adapts [Mondal et al., equation 6](https://arxiv.org/pdf/2301.02519#page=9). A rectangular pulse supplies `Q / (200 s)` for 200 seconds. [Cargill et al., figure 7](https://academic.oup.com/mnras/article/509/3/4420/6414539) used that duration with a triangular profile.

For fully ionized hydrogen at fixed electron density n, excess heat is `U = 3 n k_B V (T − 10⁶ K)`. The [solver](../backend/sim/solar_loop_energy.py) divides injected heat between U, excess free-free radiation and heat conducted out of the loop. It borrows the flux limiter from [Klimchuk et al., equations 18–22](https://arxiv.org/pdf/0710.0185) and omits evaporation and mass flows.

The [arches](../src/frontend/features/solar/solarThermalLayer.ts) follow the region’s differential rotation about solar +Z and share one heat budget. Opacity tracks U/Q and reaches zero at 0.03%. False color runs from violet to cyan-white with increasing temperature. The radiation solver continues beyond the display cutoff. During a close-up replay the app hides the separate illustrative flashes and ejecta so they cannot be mistaken for the selected pulse.

The [controller](../src/sunController.ts) smooths interrupted coronal line transitions and fades between synthetic magnetic field solutions. These visual transitions supply no heat. Observed maps remain separate. Prescribed heating cannot predict reconnection or a coronal mass ejection’s direction, mass or speed.
