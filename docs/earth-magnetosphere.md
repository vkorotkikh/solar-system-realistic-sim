# Earth's magnetosphere

Choose **Earth magnetosphere** in the sidebar or open the simulator with
`?view=magnetosphere`. The camera follows Earth at realistic scale. If the
clock is running fast, the view slows it to one simulated hour per second.

- In **Overview**, switch from **Quiet** to **Storm**. Watch the gold solar
  wind flow around the blue boundary, called the magnetopause. Its Sun-facing
  edge moves closer to Earth as wind pressure rises and the interplanetary
  magnetic field turns southward.
- Click **Field on** to disable Earth's field, then turn it back on to
  compare the same incoming protons. Try **10 MeV**, then **1 GeV** (1,000 MeV).
  Greater momentum makes the coral paths bend less in the same transverse field.
- With the field on, choose **Belt view**. Watch particles bounce between
  hemispheres. The Van Allen belts are populations of trapped particles.
  Earth's magnetic field both deflects incoming charged particles and confines
  some particles near Earth.

Use **Visible layers** to isolate a feature. Hiding a layer leaves the
[underlying calculation](../src/frontend/features/magnetosphere/magnetosphere.ts)
unchanged. Turning the field off removes the boundary and trapped belts and
straightens the incident paths. Choose **Back to solar system** to exit.

Photons carry no electric charge, so Earth's magnetic field does not deflect
visible light, UV or X-rays. The atmosphere
[absorbs X-rays and filters ultraviolet light](https://science.nasa.gov/ems/01_intro/).
It also slows or stops many incident particles, and collisions can
[produce secondary particles](https://www.nasa.gov/science-research/heliophysics/nasa-studies-cosmic-radiation-to-protect-high-altitude-travelers/).
This view omits atmospheric transport and radiation dose.

## Coordinates and field

Distances use Earth's center as the origin and the
[IGRF reference radius](https://www.ncei.noaa.gov/products/international-geomagnetic-reference-field)
`1 Re = 6,371.2 km`. In the [local frame](../src/frontend/features/magnetosphere/frame.ts),
+X points to the Sun (left in the initial view). The projection of geomagnetic
north perpendicular to X defines +Z. The cross product `Z × X` gives +Y,
toward the initial observer.

[`field.ts`](../src/frontend/features/magnetosphere/field.ts) uses the
[2025.0 degree-one coefficients of IGRF-14](https://www.ngdc.noaa.gov/IAGA/vmod/coeffs/igrf14coeffs.txt).
With geographic axes pointing toward Greenwich, 90° E and geographic north,
the coefficient vector `(g₁¹, h₁¹, g₁⁰) = (−1410.3, 4545.5, −29350.0) nT`
points along the dipole moment. The opposite unit vector **n** points to the
northern geomagnetic pole (80.79° N geocentric, 72.76° W). This fixed axis
tilts 9.21° from Earth's spin axis and rotates with the globe. Higher
harmonics and secular variation are omitted.

```text
B = B₀ [n − 3(n · r̂)r̂] / r³      B₀ = 29,733.365 nT
r = L cos² λ                      λ = magnetic latitude
```

Here `r` is in Re and `r̂` points radially outward. At the magnetic equator
the field points north. At the northern pole it points inward with twice
the equatorial magnitude at equal radius. The
[field lines](../src/frontend/features/magnetosphere/fieldLayer.ts)
follow [dipole shells](https://www.spenvis.eu/help/background/magfield/rlambda.html)
with equatorial radius `L`. Clipping them at the boundary leaves out field
draping, magnetotail stretching and reconnection.

## Wind and magnetopause

The [wind driver](../src/frontend/features/magnetosphere/windDriver.ts) uses
the mean speed across the [Sun model's synthetic Parker spiral arms](../backend/sim/solar_physics.py)
when the [Sun controller](../src/sunController.ts) accepts a fresh snapshot.
**Sun model** assumes a density of 5 protons/cm³ and a northward interplanetary
field component (`Bz`) of 0 nT. If speed is unavailable, it uses 400 km/s.
There is no travel delay, sampling at Earth or live measurement. Quiet and
Storm are illustrative presets.

| Wind | Speed (km/s) | Proton density (cm⁻³) | Bz (nT) | Pressure (nPa) | Nose (Re) | Flank at 90° (Re) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Quiet | 350 | 5 | +3 | 1.024 | 11.426 | 16.837 |
| Model fallback | 400 | 5 | 0 | 1.338 | 10.896 | 16.333 |
| Storm | 700 | 20 | −15 | 16.392 | 5.971 | 9.910 |

The [boundary calculation](../src/frontend/features/magnetosphere/boundary.ts)
accepts 280–900 km/s, 1–30 protons/cm³ and −20 to +15 nT (positive northward).
It uses proton momentum flux `P = mₚ nₚ v²`, omitting the helium contribution
in [NASA OMNI's pressure convention](https://omniweb.gsfc.nasa.gov/omniweb/html/ow_data.html).
The [Shue et al. (1998) fit, NOAA equation 3](https://www.ngdc.noaa.gov/stp/space-weather/online-publications/stp_sii/spades/algorithm-theoretic-basis-documents/atbds_mag/atbd_mag10_magnetopause-crossing_v1-0.pdf#page=25)
gives the distance to the magnetopause at angle θ from +X, using the table's units.

```text
P  = 1.67262192595 × 10⁻⁶ nₚ v²
r₀ = [10.22 + 1.29 tanh(0.184 (Bz + 8.14))] P^(−1/6.6)
α  = (0.58 − 0.007 Bz) (1 + 0.024 ln P)
R  = r₀ [2 / (1 + cos θ)]^α
```

The nose (**Dayside edge**) is at θ = 0. The tail extends off screen.
For an independent check, the [March 2015 storm study](https://repository.library.noaa.gov/view/noaa/15212/noaa_15212_DS1.pdf#page=7)
reports a Shue nose distance of 6.35 Re for 10.53 nPa and −15.8 nT. These
inputs give 6.353 Re here. The same study illustrates how far the actual
boundary can depart from the fit.

The [solar wind tracers](../src/frontend/features/magnetosphere/windLayer.ts)
depict the collective motion of plasma. Each streamline conserves
`(r² − R²) sin² θ`, using a surface offset outward by about 0.18 Re to keep
the strokes clear of the boundary. Higher density draws more tracers.
With the field off, they travel straight along −X until they hit Earth or
leave the view. This steady flow omits the bow shock, turbulence and
self-consistent plasma currents. For a more detailed treatment of plasma flow
between the bow shock and magnetopause, see
[Narita et al. (2024)](https://angeo.copernicus.org/articles/42/79/2024/).

## Energetic protons

The [trajectory solver](../src/frontend/features/magnetosphere/protons.ts)
advances individual [solar energetic protons](https://www.spaceweather.gov/phenomena/solar-radiation-storm)
in a frozen field. For kinetic energy K from 10 to 1,000 MeV and
[proton rest energy](https://physics.nist.gov/cuu/pdf/RevModPhys.97.025002.pdf#page=47)
`mₚc² ≈ 938.272 MeV`, it uses

```text
γ = 1 + K/(mₚc²)        v = c √(1 − γ⁻²)
d(γ mₚ v)/dt = e v × B
```

Each step samples the field at its midpoint. A
[relativistic Boris-A rotation](https://arxiv.org/pdf/1809.04378#page=2)
changes direction while preserving speed. The solver limits interior steps
to 1% of local radius or less and halves steps that straddle the boundary.

The field is zero outside the magnetopause or everywhere with the field off.
The abrupt cutoff makes grazing paths sensitive to small changes in the inputs.
The interplanetary Bz affects the boundary shape only. The solver omits
electric forces and collisions.

[Eleven paths](../src/frontend/features/magnetosphere/protonLayer.ts) start
at X = 20 Re, aimed along −X. Five intersect the atmosphere in the field-off
control. **The counts describe only these chosen paths.** They cannot estimate
a shielding percentage. `atmosphere` stops the trace 100 km above the reference
surface, a chosen cutoff independent of energy. `escaped` means reaching the
32 Re domain edge. `limit` means the solver exhausted its step budget and the
particle's fate remains unknown.

For a reproducible [trajectory check](../src/frontend/features/magnetosphere/protons.test.ts),
set geomagnetic north to +Z and launch toward Earth's center from (20, 0, 0) Re.
With the model fallback wind, the proton first turns toward +Y. The test
requires the minimum sampled radius to agree with the analytic equatorial
turning radius within 0.001 Re.

| K (MeV) | Speed / c | Field off, time to 100 km (s) | Field on, analytic closest approach (Re) |
| ---: | ---: | ---: | ---: |
| 10 | 0.1448 | 2.785 | 8.8375 |
| 100 | 0.4282 | 0.942 | 6.8700 |
| 1,000 | 0.8750 | 0.461 | 4.4505 |

## Van Allen belts

The [belt layer](../src/frontend/features/magnetosphere/belts.ts) places
the amber inner belt near L = 1.5 and the violet outer belt near L = 4.5.
The truncated Gaussian profiles span 1.08–2.2 and 2.7–6.5 respectively.
Entire shells fade as their equatorial radius approaches the magnetopause
nose distance. This keeps the illustrated orbits inside the model boundary.

The [inner belt contains energetic protons and electrons](https://science.nasa.gov/directorates/smd/heliophysics-division/innovative-instrument-reveals-hidden-features-deep-inside-the-van-allen-radiation-belts/).
Electrons dominate the outer belt. The [slot between the belts can fill during storms](https://www.nasa.gov/missions/van-allen-probes/nasas-van-allen-probes-revolutionize-view-of-radiation-belts/).
Colors and brightness illustrate the two populations without predicting flux.

The representative tracers slow along the field while their total speed stays
constant. They reverse at [magnetic mirror points](https://spenvis.eu/help/background/magfield/bl.html)
between 10° and 34° magnetic latitude in each hemisphere.
Conserving energy and the first adiabatic invariant gives
`v∥² / v² = 1 − B/Bmirror` for the [bounce motion](https://www.ngdc.noaa.gov/stp/space-weather/online-publications/miscellaneous/afrl_publications/handbook_1985/Chptr05.pdf).
The display omits scattering and long-term transport. The belt layer generates
these particles independently of the incident proton paths.

## Playback and checks

The tracers use a display clock independent of the orbital time scale.
Each second of tracer animation advances the solar wind by 72 seconds and
proton markers by a quarter of a second. Belt bounce timing is illustrative.
Pause, a stopped or reversed clock and reduced motion freeze tracer animation.

Run the dedicated model and rendering checks with

```sh
npm test -- --maxWorkers=1 --no-cache src/frontend/features/magnetosphere
```
