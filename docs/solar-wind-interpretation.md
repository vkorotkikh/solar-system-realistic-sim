# What are the dots streaming away from the Sun?

Each dot samples the **solar wind**, a continuous outflow of plasma even
between flares. Amber marks slower wind. Faster wind looks bluer and tends
to be brighter. Denser streams get more dots and typically larger ones.
Viewed side-on, dots have short tails. Viewed along the flow, they look round.

The [real wind](https://www.spaceweather.gov/phenomena/solar-wind) consists
mostly of protons and electrons. [ESA’s SoloHI camera](https://www.esa.int/ESA_Multimedia/Videos/2021/05/Solar_eruption_glimpsed_by_SoloHI)
detects faint sunlight scattered by electrons. You would not see individual
glowing particles.

## Try it in the simulator

1. Turn on **Display → Solar wind tracers**. It starts off at both scales.
   If no dots appear, check the Sun status. They need a valid synthetic
   Parker spiral from the [backend](solar-render-delivery.md). The number
   under the switch counts active samples across all directions. Zooming,
   looking away or hiding samples behind the enlarged Sun does not change it.
   The [offline comparison](articles/solar-wind-and-radiation/index.html)
   plays the same snapshot at two scales.
2. **Realistic scale** reveals the inner flight hidden by the enlarged Sun.
   Scale and zoom leave distances and speeds intact.
3. For close-ups, focus on the Sun and choose **Time → Speed in hours per second**
   and **+1 h/s**. At **+4.0 d/s** a dot can cross the view in a few frames.
   Pause freezes the dots. Reverse runs them inward. Reduced motion holds
   a still frame between solar updates or scale changes.
4. Turn **Solar wind tracers** off again. The **Solar magnetic field** switch,
   faint spiral lines, surface speckles and [eruption effects](solar-eruption-modeling.md)
   remain independent.

## Why does the wind look still at real time?

At 400 km/s a dot covers 8,000 km in a second of playback at **+20 s/s**.
That is more than an Earth radius, yet only 0.0000535 astronomical units
(AU). This layer always uses simulation time, even when the
[Earth overlay](earth-magnetosphere.md#playback-and-checks) uses
**Illustrative** timing.

For a side-on path at the Sun's distance from the camera, these are
approximate displacements in one second of playback.

| Playback | Distance (km) | Enlarged Sun focus (pixels) | Realistic scale focus (pixels) |
| --- | ---: | ---: | ---: |
| Real time | 400 | 0.000835 | 0.0155 |
| +20 s/s | 8,000 | 0.0167 | 0.310 |
| +1 h/s | 1,440,000 | 3.01 | 55.8 |

The [interactive comparison](articles/particle-motion/index.html) assumes
a view 900 CSS pixels high, a [58° vertical field of view](../src/frontend/app/sceneSetup.ts)
and [Sun focus distances](../src/main.ts) of 2.6 and 0.14 AU.
Divide the distance traveled in km by the height of the view at that
depth, `2 × camera distance in km × tan(29°)`, then multiply by 900.
Zoom, depth and viewing angle all change the result.

## Why straight paths form a spiral

Each dot flies straight outward at constant speed. Successive launches point
in different directions as the Sun turns. Together they illustrate how the
wind carries the magnetic field into a [Parker spiral](https://science.nasa.gov/reference/the-heliopedia/).
A spiral line shows the field pattern at one instant.

The simulator extends the [nearly radial flow seen near Earth](https://ntrs.nasa.gov/citations/19960021445)
back to launch. It omits interactions between streams, acceleration and
the [rotational flow measured by Parker Solar Probe](https://www.nature.com/articles/s41586-019-1813-z).
In [February 2022](https://arxiv.org/pdf/2409.00267#page=4), Parker and
Solar Orbiter sampled the same stream at 13.3 and 127.7 solar radii.
Their measured speeds averaged 386 ± 26 and 512 ± 15 km/s, respectively.

## Does the wind stay near the planets' orbital plane?

**Wind flows over the Sun's poles as well as its equator.** Hot plasma
[escapes the Sun's gravity in all directions](https://science.nasa.gov/learn/basics-of-space-flight/chapter1-1/).
The ecliptic is Earth's orbital plane. It tilts about 7.25° from the
solar equator. During its [1994–95 scan](https://doi.org/10.1029/95GL03094),
Ulysses traveled from 80.2° south to 80.2° north in solar latitude.
It found faster, thinner wind at high latitudes and a much smaller
change in median mass flux. Near solar maximum in [July 2000](https://doi.org/10.1029/2001GL013940),
Ulysses saw speeds from about 280 to 730 km/s near 62° south.

Here **radial** means outward at the observer's location. A spacecraft
over a pole can see almost radial wind traveling far out of the ecliptic.
Across 7,711 hours of valid data in the first scan, the median angle
between the wind and the local radial direction was just 1.9°.

| Median speed (km/s) | Within 19.47° of the solar equator | At least 56.44° from the solar equator |
| --- | ---: | ---: |
| Ulysses, 1994–95 | 422 | 771 |
| Ulysses, 2000–01 | 414 | 473 |
| Ulysses, 2007–08 | 410 | 754 |
| Simulation, JD 2458849.5 | 380 | 595 |
| Simulation, JD 2460584.89 | 363 | 458 |

The three Ulysses rows sample time along a spacecraft orbit. The simulation
rows sample equal areas on a synthetic source sphere at low and high activity.
The simulations do not reconstruct the Ulysses passes. The
[grid speed formula](adr/0004-wsa-inspired-semantics.md)
has an upper bound of `267.5 + 410 = 677.5 km/s`, so it misses the fastest
observed polar streams. The separate fallback sources can exceed that bound.

To reproduce the spacecraft rows, download [NASA's hourly Ulysses files](https://spdf.gsfc.nasa.gov/pub/data/ulysses/merged/)
for the six years in the table. Run
`python docs/articles/particle-motion/scan_medians.py <directory>`.
The [script](articles/particle-motion/scan_medians.py) takes the median
speed in [column 12](https://spdf.gsfc.nasa.gov/pub/data/ulysses/merged/ulymgd.txt) for each latitude band in column 5.
The angle from radial is `arccos(cos θ × cos φ)` using columns 13 and 14
in degrees. For the [simulated grids below](#how-the-simulator-chooses-the-dot-count),
use supported cells in rows 4–7 and rows 0 and 11, counting from zero.

## How long to reach Earth’s orbit?

The model starts at [2.5 solar radii](adr/0003-pfss-source-surface-boundary.md)
from the center, about 0.01163 AU. Reaching a radius
of 1 AU does not imply hitting Earth.

| Example speed | AU per simulated day | Time over a full AU | Launch to 1 AU |
| --- | ---: | ---: | ---: |
| 400 km/s | 0.231 | 4.33 days | 4.28 days |
| 800 km/s | 0.462 | 2.16 days | 2.14 days |

At **+4.0 d/s**, the 400 km/s example takes **1.07 seconds** of playback
from launch to 1 AU. To check the table, use [JPL’s constants](https://ssd.jpl.nasa.gov/astro_par.html).
Multiply km/s by 86,400 seconds per day and divide by 149,597,870.7 km per AU.
Then divide distance in AU by that rate.

## Flares and energetic particles

- [Flare light](https://www.spaceweather.gov/phenomena/solar-flares-radio-blackouts)
  takes about 499 seconds per AU. The radiation panel estimates synthetic
  X-ray and extreme ultraviolet emission independently of wind visibility.
- [Solar energetic particles](https://science.nasa.gov/reference/the-heliopedia/)
  include electrons and protons accelerated during flares or at shocks ahead
  of fast coronal mass ejections. A [10 MeV proton](earth-magnetosphere.md#energetic-protons)
  at 43,423 km/s would cover a straight AU in 57 minutes. Magnetic
  connections and scattering change the path and the arrival time.

Energetic protons also reach high latitudes. [Ulysses detected events](https://angeo.copernicus.org/articles/21/1367/2003/angeo-21-1367-2003.pdf#page=2)
at 79.3° south on 8 November 2000 and 78.2° north on 24 September 2001.
Those angles describe the spacecraft's position. Which direction the
particles arrive from is a separate measurement. On [17 April 2021](https://ntrs.nasa.gov/api/citations/20240008188/downloads/aa45938-23.pdf#page=20),
Parker's Sun-facing detector registered the earliest and strongest
10 and 25 MeV proton signals on that spacecraft. Solar Orbiter's
sunward-looking telescope also measured a higher flux of roughly
8 MeV protons than its other telescopes for about seven hours.
The event was weaker and later near Earth.
The simulator starts its pink test protons close to Earth. It does not
transport them from a flare or predict a particle storm.

## How the simulator chooses the dot count

Proton flux counts protons crossing a square meter each second. Divide by
speed to get number density. At equal flux, halving speed doubles density.

The [field solver](../backend/sim/pfss_magnetogram.py) samples wind speed
on a 12 × 24 grid at the source surface. Longitude and the sine of latitude
have equal spacing, so every cell covers the same solid angle. The speed
estimate uses the expansion of a nearby open magnetic flux tube. It is a
synthetic approximation to the Wang–Sheeley–Arge relation. Cells with no
nearby supported trace stay empty. A missing cell indicates a gap in the
estimate. It tells us nothing about whether wind exists there.

To estimate density at 1 AU, the [backend](../backend/sim/solar_physics.py)
interpolates between two Wind spacecraft proton energy flux
averages (1.06 and 1.36 mW/m²) by simulated activity. The interpolation is
a model choice. [Le Chat et al., sections 3.2 and 4](https://arxiv.org/pdf/1203.1316#page=4)
give the averages and the speed–density relation. The estimate omits helium
and is less representative above 700 km/s.

The [sampler](../src/frontend/features/solar/solarWindSource.ts) scales the
population with mean density at 1 AU. The 8,192 slots are a display
budget, filled at 16 protons/cm³. Unsupported cells keep their share of the
budget unused. The count updates with the solar snapshot. Within each cell
launches sample different directions as the source rotates. Sizes of 4–7 CSS
pixels, apparent tails, color and brightness help reveal the flow.
If the backend omits the grid, the fallback samples rotating cones with a
10° half-angle around the six Parker sources. Invalid grids fail closed.

To reproduce these five snapshots, use
`SolarCoronaPhysicsModel(seed=17, base_tube_count=540)` and
`sample_state(jd, 'high', 180, 'synthetic')`. Each of the 14,337 initial
launches matched the speed of its source cell when traced back from the
rendered position. Counts describe this sample of dates only.

| JD TDB | Supported cells out of 288 | Tracers | Source speed (km/s) |
| ---: | ---: | ---: | ---: |
| 2451552 | 278 | 2,830 | 282–614 |
| 2458849.5 | 281 | 2,178 | 316–601 |
| 2460584.89 | 246 | 3,363 | 284–606 |
| 2461390.5 | 267 | 3,205 | 295–618 |
| 2469807.5 | 270 | 2,761 | 303–605 |

Of these dots, **2,974 (20.7%) were within 10° of the ecliptic** and
6,297 (43.9%) were more than 30° away. A uniform distribution in solid
angle would give `sin(10°) = 17.4%` and `1 − sin(30°) = 50%`.
To check, [rotate](../src/frontend/features/solar/solarFrame.ts) the
initial Sun-relative positions from `SOLAR_EQUATORIAL_J2000` into the
J2000 ecliptic frame and bin by `|arcsin(z / radius)|`. These counts
include dots outside the camera view and reflect density weighting.
They cannot tell you what fraction of the Sun's particles cross a
detector each second.

The [controller](../src/sunController.ts) passes the simulation date to the
[renderer](../src/frontend/features/solar/sunVisuals.ts), which tracks flights
out to 3 AU. New speeds apply at launch. Large time jumps can rebuild flights
from the available snapshot, so replay across updates can differ. Only the
older call without a date uses a 14-second animation at 400 km/s.
The [standalone wind helpers](../src/frontend/features/solar/solarWind.ts)
do not drive the dots.
