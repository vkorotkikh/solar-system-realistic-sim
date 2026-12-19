# Earth's magnetosphere

Choose **Earth magnetosphere** in the sidebar or open the simulator with
`?view=magnetosphere`. The camera follows Earth at realistic scale.
Use **Earth–Moon** to see how far the Moon is from the belts. The
links `?view=magnetosphere&camera=lunar` and
`?view=magnetosphere&camera=belts` open those presets directly. About
30 Earth diameters fit between the two centers. The dots and line widths
are enlarged for visibility.

You can still zoom out or select other bodies. The overlay fades at
interplanetary distances. Use any of the three camera buttons to return
to Earth. Choose **Turn off overlay** or click **Earth magnetosphere**
again to remove it and restore your previous scale.

## Reading the colors

| What you see | What it represents |
| --- | --- |
| Blue envelope | The magnetopause, the estimated boundary between Earth's magnetic environment and the surrounding plasma |
| Cyan loops | Magnetic field lines, tangent to the modeled field at each point |
| Orange-gold streaks passing Earth | The collective flow of the solar wind, mostly diverted around the boundary |
| Pink paths and moving dots | Individual test protons with much higher energies than the bulk wind |
| Gold cloud close to Earth | The inner Van Allen belt, rich in energetic protons and also containing electrons |
| Violet cloud farther out | The outer Van Allen belt, dominated by energetic electrons |

In **Belt view**, hide **Proton paths**. The gold and violet dots keep
moving because the simulator generates those trapped particles separately.
Pink paths never accumulate in either belt. To distinguish
the gold points from [optional satellite markers](../src/frontend/features/planetary/satelliteSystem.ts),
hide **Van Allen belts**. Geostationary satellites can also appear amber
when **Earth satellites** is enabled.

Try two comparisons in **Overview**.

1. Switch from **Quiet** to **Storm**. The solar wind pressure rises, the
   interplanetary field turns southward and the blue dayside edge moves
   closer to Earth. The outer belt dims where full orbits no longer fit.
2. Pause and click **Field on**. The control removes the magnetic boundary
   and belts and straightens the same incoming paths. Switch the field back
   on and compare **10 MeV** with **1 GeV**. In the same transverse field,
   higher momentum gives a wider turn.

The [layer checkboxes](../src/frontend/features/magnetosphere/magnetosphere.ts)
only change visibility. The **Field** button changes the calculation.

## How fast should the dots move?

Leave **Particle timing** on **Realistic**, the default. In **Overview**,
choose **Quiet**, **10 MeV** and **Field off**. At **Real time** a pink
dot covers one Earth diameter in 0.29 seconds. An orange streak takes
36.4 seconds to cover the same distance. Try **+20 s/s** to follow the
wind, then return to **Real time** to follow a proton. You can also
[compare playback speeds](articles/particle-motion/index.html) offline.

The table gives the distance a particle would travel in one second of
playback if the path continued that far. Multiply the speed by the
simulated seconds elapsed and divide by 6,371.2 km per Earth radius
(Rₑ). Looking along a path shortens its apparent motion.

| Field off | Speed (km/s) | Real time (Rₑ) | +20 s/s (Rₑ) |
| --- | ---: | ---: | ---: |
| Quiet wind | 350 | 0.0549 | 1.10 |
| Model fallback wind | 400 | 0.0628 | 1.26 |
| Storm wind | 700 | 0.110 | 2.20 |
| 10 MeV proton | 43,423 | 6.82 | 136 |
| 100 MeV proton | 128,370 | 20.1 | 403 |
| 1 GeV proton | 262,326 | 41.2 | 823 |

Pink markers repeat every 32 Rₑ. At **+20 s/s** and 30 frames per second,
a 1 GeV marker moves about 27.4 Rₑ between frames. The next marker can
look like the previous one moving 4.6 Rₑ backward. This is **aliasing**.
At **+1 h/s**, whole flights can pass between frames. To watch the turns
at that setting, switch to [**Illustrative** timing](#playback-and-checks).

## How much of the way to the Moon is inside?

The [distance calculation](../src/frontend/features/magnetosphere/lunarTransect.ts)
takes a snapshot along the straight line joining the two centers. It starts
on the Earth reference sphere and ends on the near lunar surface.
If the fitted lunar orbit is unavailable, the panel flags an approximate
orbit or leaves the distance blank when the Moon cannot be located. At
[NASA's average center distance](https://science.nasa.gov/moon/by-the-numbers/)
of 384,400 km (60.33 Earth radii), the gap is
`384,400 − 6,371.2 − 1,737.4 = 376,291.4 km`. The Moon's orbit changes
both this gap and the direction of the line.

In **Earth–Moon**, the [dashed ruler](../src/frontend/features/magnetosphere/lunarGuide.ts)
is cyan inside the blue envelope and pale gray outside. One dash plus its
gap spans one Earth radius. **Inside boundary** gives the cyan length and
its percentage of the surface gap. The Moon's status uses its center, so
the near surface can cross first. **Inner · outer belt** shows how much
of that same segment crosses each belt. Both lengths already count toward
the distance inside. Turning the field off leaves only the surface gap.

These examples use the [fitted lunar orbit](../src/sim/loadMoonEphemerides.ts)
at 00:00 UTC with **Quiet** wind and the field on. Values are rounded to
the nearest kilometer for comparison. If the lunar data fail to load,
the simulator may use mean orbital elements, changing the distances.
If the position is unavailable, check **Moons** and the date.

| Date | Surface gap (km) | Inside (km and %) | Inner belt (km) | Outer belt (km) | Lunar center |
| --- | ---: | ---: | ---: | ---: | --- |
| 2026-12-09 | 396,562 | 66,492 · 17% | 3,793 | 18,106 | Outside |
| 2026-12-18 | 377,439 | 111,594 · 30% | 6,494 | 22,772 | Outside |
| 2026-12-24 | 348,636 | 348,636 · 100% | 3,837 | 18,182 | In the tail |

Near full moon, the Moon can move through the magnetotail extending away
from the Sun. The [ordinary solar wind can subside](https://science.nasa.gov/moon/solar-wind/).
During two solar events [ARTEMIS and Wind](https://doi.org/10.1029/2023GL103990)
still saw similar energetic ion signatures above about 100 keV near the
Moon and upstream of Earth. [LRO's CRaTER](https://doi.org/10.1029/2010GL045118)
found no measurable reduction in its cosmic ray observations in the tail,
even in its lowest proton energy channel (14–30 MeV).

**These distances cannot tell you how much radiation a traveler receives.**
The belts themselves are radiation hazards. A spacecraft follows a curved
trajectory through a changing particle environment. Dose depends on time
spent there, particle types, energies and shielding. During proton belt
passes on [Artemis I](https://www.nature.com/articles/s41586-024-07927-7),
dose rates differed by a factor of four between locations inside Orion.

## Why the field turns

The [local frame](../src/frontend/features/magnetosphere/frame.ts) follows
Earth. +X points toward the Sun, +Z follows the projection of geomagnetic
north perpendicular to +X and +Y completes the right-handed frame.
The [IGRF reference radius](https://www.ncei.noaa.gov/products/international-geomagnetic-reference-field)
is `1 Rₑ = 6,371.2 km`. Distances like **Dayside edge** start at Earth's
center. Subtract 1 Rₑ for height above the reference sphere.

[The dipole](../src/frontend/features/magnetosphere/field.ts) uses the
[first three IGRF-14 coefficients at 2025.0](https://www.ngdc.noaa.gov/IAGA/vmod/coeffs/igrf14coeffs.txt).
In axes pointing toward Greenwich, 90° E and geographic north,
`(g₁¹, h₁¹, g₁⁰) = (−1410.3, 4545.5, −29350.0) nT` points along the
dipole moment. Its opposite unit vector **n** points toward geomagnetic
north (80.79° N geocentric, 72.76° W), 9.21° from the spin axis.

The tilted dipole turns with the globe once per [sidereal rotation](../src/frontend/features/planetary/planetRotation.test.ts)
(about 23 h 56 min). Its angle to the Sun also changes with Earth's orbit.
The simulator holds the coefficients fixed at every date. In nature,
[core flow slowly changes the main field](https://www.ncei.noaa.gov/products/geomagnetism-frequently-asked-questions)
and external currents produce much faster variations. This model omits
those currents, higher harmonics and long-term pole drift.

```text
B = B₀ [n − 3(n · r̂)r̂] / r³      B₀ = 29,733.365 nT
r = L cos² λ                      λ = magnetic latitude
```

Here `r` is in Rₑ, `r̂` points radially outward and `L` is the radius
where the field line crosses the magnetic equator. At that equator the
field points north. At the northern pole it points inward with twice the
equatorial strength at equal radius. The [cyan curves](../src/frontend/features/magnetosphere/fieldLayer.ts)
trace shells from L = 1.55 to 31. They fade beyond 10 Rₑ and near the
boundary because a dipole misses field stretching, draping and reconnection
in the real tail.

## Wind and magnetopause

The [local wind driver](../src/frontend/features/magnetosphere/windDriver.ts)
uses the mean speed across the [Sun model's synthetic Parker spiral arms](../backend/sim/solar_physics.py)
when the [Sun controller](../src/sunController.ts) accepts a fresh snapshot.
**Sun model** sets the density to 5 protons/cm³ and the north–south
component of the interplanetary magnetic field (`Bz`) to 0 nT. If the
snapshot is stale or unavailable, speed defaults to 400 km/s. This
synthetic mean includes no Sun-to-Earth travel delay or sampling of an
individual stream at Earth. Quiet and Storm are illustrative presets.

| Wind | Speed (km/s) | Bulk energy per proton (keV) | Density (cm⁻³) | Bz (nT) | Pressure (nPa) | Dayside edge (Rₑ) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Quiet | 350 | 0.64 | 5 | +3 | 1.024 | 11.426 |
| Model fallback | 400 | 0.84 | 5 | 0 | 1.338 | 10.896 |
| Storm | 700 | 2.56 | 20 | −15 | 16.392 | 5.971 |

The bulk energy is `½ mₚ v²` at the common flow speed. The
[boundary model](../src/frontend/features/magnetosphere/boundary.ts)
accepts 280–900 km/s, 1–30 protons/cm³ and −20 to +15 nT (positive
northward). It uses proton momentum flux `P = mₚ nₚ v²`, omitting the
helium contribution in [NASA OMNI's pressure convention](https://omniweb.gsfc.nasa.gov/omniweb/html/ow_data.html).
The [Shue et al. (1998) fit, NOAA equation 3](https://www.ngdc.noaa.gov/stp/space-weather/online-publications/stp_sii/spades/algorithm-theoretic-basis-documents/atbds_mag/atbd_mag10_magnetopause-crossing_v1-0.pdf#page=25)
gives the radius at angle θ from +X using the table's units. Incoming
wind points along −X. We omit the [shift in apparent direction due to
Earth's orbit](https://ntrs.nasa.gov/api/citations/20000032964/downloads/20000032964.pdf#page=3),
about `arctan(30/400) = 4.3°` for a radial 400 km/s wind.

```text
P  = 1.67262192595 × 10⁻⁶ nₚ v²
r₀ = [10.22 + 1.29 tanh(0.184 (Bz + 8.14))] P^(−1/6.6)
α  = (0.58 − 0.007 Bz) (1 + 0.024 ln P)
R  = r₀ [2 / (1 + cos θ)]^α
```

At θ = 0, `r₀` is the dayside edge. For 10.53 nPa and −15.8 nT this gives
6.353 Rₑ, matching the 6.35 Rₑ model result in a
[March 2015 storm study](https://repository.library.noaa.gov/view/noaa/15212/noaa_15212_DS1.pdf#page=7).
The study also shows how the actual boundary can differ. At lunar distance
the blue surface is an extrapolation. [ARTEMIS measurements](https://angeo.copernicus.org/articles/37/163/2019/)
found substantial variation in crossing positions relative to the earlier
1997 version of this model.

The [wind streams](../src/frontend/features/magnetosphere/windLayer.ts)
fade in from +96 to +56 Rₑ, with more tracers at higher density. They
follow a schematic flow around the boundary with about 0.18 Rₑ of
drawing clearance. The speed in the panel is the upstream speed. With
the field on, the flow slows near the sunward nose and can exceed the
upstream speed on the flanks. [THEMIS observations](https://arxiv.org/pdf/2012.09532#page=11)
also show faster flow on the flanks. The simulated speeds there depend
on a simplified, incompressible flow without a bow shock, turbulence or
self-consistent plasma currents.
With the field off, tracers travel straight along −X until they reach Earth
or leave the display. Both the wind and the blue surface fade from
−32 to −120 Rₑ down the tail. The fade sets a drawing limit only.

## Energetic protons

[Solar eruptions can accelerate protons](https://www.spaceweather.gov/phenomena/solar-radiation-storm)
far above the bulk wind speed. The [sample generator](../src/frontend/features/magnetosphere/protonSpectrum.ts)
runs independently of the simulated Sun's flares and wind. **Mixed**
chooses 11 kinetic energies from 0.1 MeV (100 keV) to 1,000 MeV (1 GeV),
one from each of 11 equal intervals on a logarithmic scale. The range
includes [STEREO/IMPACT proton channels](https://stereo-ssc.nascom.nasa.gov/publications/stereo_pdmp.pdf#page=21)
and exceptional [GeV events measured by PAMELA](https://doi.org/10.1088/0004-637X/742/2/102).
This synthetic sample emphasizes rare high energies and carries no flux
weights. The **10 MeV**, **100 MeV** and **1 GeV** settings give all
11 paths the same energy. The **Mixed** speed range covers the 11
current launches and changes as they are replaced.

The [paths](../src/frontend/features/magnetosphere/protonLayer.ts) start on
the sunward plane X = 96 Rₑ. The generator aims them within 3.65° of −X
to compare nearby encounters with Earth. Each transverse slope has
magnitude at most 0.045, giving a tilt of at most `arctan(√2 × 0.045)`.
[Real arrival directions](solar-wind-interpretation.md#flares-and-energetic-particles)
depend on the eruption and the interplanetary magnetic field.

Each of the 11 test paths gets a new launch direction and offset every
four simulated hours in **Realistic**, or every 24 simulated minutes in
**Cinematic**. The replacements are staggered and fade through zero.
In **Mixed** the replacement also samples a new energy. A path can bend
between replacements as the magnetic field changes. Repeated dots along
one path illustrate flight time and count as one trial.

**100 km crossings** counts paths that reach 100 km above the reference
sphere. Five cross by design in the field-off control. The count gives
no shielding percentage. A field can steer a proton toward Earth as well
as away from it. The solver stops at the 100 km shell regardless of energy, or
at a radius of 112 Rₑ, which can still be inside the tail. Unresolved paths
reached the integration limit of 4,096 segments. Their fate is unknown.

The [solver](../src/frontend/features/magnetosphere/protons.ts) traces
each proton through the current field held fixed for that calculation.
For kinetic energy K and [proton rest energy](https://physics.nist.gov/cuu/pdf/RevModPhys.97.025002.pdf#page=47)
`mₚc² ≈ 938.272 MeV`, it uses

```text
γ = 1 + K/(mₚc²)        v = c √(1 − γ⁻²)
d(γ mₚ v)/dt = e v × B
```

The [Boris-A rotation](https://arxiv.org/pdf/1809.04378#page=2) preserves
speed using the midpoint field. Interior steps are at most 0.8% of local
radius. The solver halves steps straddling the boundary. It sets the
field to zero outside, making grazing paths especially sensitive to the
cutoff. Bz changes only the boundary. Electric forces and collisions are
omitted.

The [solver tests](../src/frontend/features/magnetosphere/protons.test.ts)
point geomagnetic north along +Z, aim from (96, 0, 0) Rₑ toward the
origin and use the 400 km/s model fallback. The first turn is toward +Y.
Times are flight seconds, independent of playback speed.

| K (MeV) | Speed / c | Field off, time to 100 km (s) | Field on, analytic closest radius (Rₑ) |
| ---: | ---: | ---: | ---: |
| 0.1 | 0.0146 | 138.273 | 10.6002 |
| 1 | 0.0461 | 43.757 | 10.0551 |
| 10 | 0.1448 | 13.936 | 8.8375 |
| 100 | 0.4282 | 4.714 | 6.8700 |
| 1,000 | 0.8750 | 2.307 | 4.4505 |

Another test tilts north 25° toward +X and sends a 1 GeV proton from
(96, −1.5, 2.5) Rₑ along −X. Its straight path misses Earth. With the
field on it reaches the 100 km shell.

Photons carry no electric charge. Visible light, UV and X-rays pass through
the field. The [atmosphere absorbs X-rays and filters UV](https://science.nasa.gov/ems/).
Collisions of incoming particles can [produce secondaries](https://www.nasa.gov/science-research/heliophysics/nasa-studies-cosmic-radiation-to-protect-high-altitude-travelers/).
This simulation stops before atmospheric transport.

## What keeps the belts moving?

In nature, cosmic rays striking the atmosphere produce neutrons.
Some travel upward and decay, supplying many of the
[inner belt's highest-energy protons](https://www.nature.com/articles/nature24642).
In the outer belt, [electrons transported inward](https://www.nasa.gov/missions/van-allen-probes/nasas-van-allen-probes-catch-rare-glimpse-of-supercharged-radiation-belt/)
can gain energy through [interactions with plasma waves](https://www.nature.com/articles/nature12889).
Disturbances can even [create temporary belts](https://doi.org/10.1029/2024JA033504).

The [belt layer](../src/frontend/features/magnetosphere/belts.ts) models
two smooth populations. The inner spans L = 1.08–2.2 and peaks at 1.5.
The outer spans L = 2.7–6.5 and peaks at 4.5. The Earth–Moon calculation
projects these intervals onto the line using `r = L cos² λ`. Both layers
exclude radii below 1.05 Rₑ and magnetic latitudes beyond ±0.65 rad
(about 37°). They cap L at the dayside edge so an entire shell fits.
Brightness fades from two thirds of that edge to the cutoff. This
simplifies [the loss of trapped particles](https://doi.org/10.1002/2017JA024487)
and cannot predict flux or a storm's recovery.

Bright tracers represent 10 MeV inner protons drifting west and 2.6 MeV
outer electrons drifting east. As they enter stronger fields, more of
their motion goes into gyration and they slow along the field. At the
mirror point their velocity along the field reverses. The
[dipole approximation](https://doi.org/10.1029/2020JA027827) uses
`v∥² / v² = 1 − B/Bmirror`, with selected mirror latitudes from
10° to 34°. The diffuse clouds drift at representative rates.

For a 22° mirror latitude at the peak of each band, the model gives a
full bounce every 0.770 s for a 10 MeV proton at L = 1.5 and every
0.339 s for a 2.6 MeV electron at L = 4.5. One full drift around Earth
takes about 185 s westward and 405 s eastward, respectively. At **+20 s/s**
the electron makes about 59 bounces per second of playback, so even at
60 frames per second it can appear almost stationary.

## Playback and checks

At rates faster than one simulated hour per second, opening **Overview**
or **Belt view** temporarily selects **Real time** (or **−20 s/s** in
reverse). Opening directly in **Earth–Moon** selects **+1 h/s** or
**−1 h/s** instead. Once open, changing cameras leaves the speed alone.
Closing restores the previous speed unless you changed it.

**Realistic** follows the simulation clock. **Cinematic** uses independent
[display rates](../src/frontend/features/magnetosphere/particleTiming.ts)
for the Earth overlay. Open it directly with
`?view=magnetosphere&timing=cinematic` or add `&camera=belts` for a close-up.
The current mode appears above the pressure reading.

| Local motion | Realistic | Cinematic |
| --- | ---: | ---: |
| Yellow wind streaks | 1× | 3× |
| Pink proton markers | 1× | ½× |
| Amber inner belt, bounce and drift | 1× | ½× |
| Violet outer belt, bounce and drift | 1× | ¼× |
| New proton launch conditions | 1× | 10× |

At **Real time**, try **Quiet** and **10 MeV**. In **Cinematic** an
unobstructed wind streak travels 1,050 km per second of playback and a
pink marker travels about 21,712 km. The speed readouts still give the
physical 350 km/s and 43,423 km/s. Switch to **+1 h/s** to see the curved
paths change. All 11 renew in 0.4 seconds, compared with 4 seconds in
**Realistic**. At that speed individual markers can skip across the view.

**Illustrative** retains the earlier slow display for **+1 h/s**. Per
simulated hour the wind advances 72 s, pink dots 0.25 s, belt bounces
0.1 s and belt drift 4 s. New paths follow the Realistic cadence.

Changing modes preserves the current markers and launch sequence. The
sequence starts at the simulation date. After spending time in Cinematic,
the next launches can differ from a fresh Realistic run at the same date.
The clock used for orbits, magnetic orientation, upstream conditions and
[interplanetary wind](solar-wind-interpretation.md) stays unchanged.

Pause to compare the same instant. Reverse playback rewinds the motion.
Reduced motion freezes the local markers and restores the normal cadence
for launch changes.

Run the [distance checks](../src/frontend/features/magnetosphere/lunarTransect.test.ts)
and the other model and rendering tests with

```sh
npm test -- --maxWorkers=1 --no-cache src/frontend/features/magnetosphere
```
