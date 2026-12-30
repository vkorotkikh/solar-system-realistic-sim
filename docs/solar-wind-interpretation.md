# What are the dots streaming away from the Sun?

Each dot samples the **solar wind**, a continuous outflow of plasma even
between flares. Amber marks slower wind. Faster wind looks bluer and tends
to be brighter. Denser streams get more dots and typically larger ones.
Viewed side-on, dots have short tails. When a parcel moves almost straight
toward or away from you, it can travel a long distance while staying on the
same pixel. These dots fade so they do not resemble stationary stars.
Changing your viewing angle can reveal them again.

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
2. **Realistic scale** starts on. Turning it off hides the inner flow behind the enlarged Sun.
   Scale and zoom leave distances and speeds intact.
3. For close-ups choose **Time → Speed in hours per second** and **+1 h/s**.
   At **+4 d/s** a dot can cross the view in a few frames. Pause freezes
   the dots. Reverse runs them inward. Reduced motion shows a still frame
   between solar updates.
4. Turn **Solar wind tracers** off again. The **Solar magnetic field** switch,
   faint spiral lines, surface speckles and [eruption effects](solar-eruption-modeling.md)
   remain independent.

During a flight, **Solar System** shows the wind at the [flight rate](flight-timing.md).
At 1× a dot traveling at 400 km/s covers just 400 km per second of playback.
Choose **Hold flight & explore Sun** to use the solar speed slider again.
**Pilot view** hides both the tracers and the faint Parker spiral lines
without changing your display settings. These synthetic samples have no
effect on the ship and cannot predict a wind arrival.

## Why straight paths form a spiral

Each dot flies straight outward at constant speed. Successive launches point
in different directions as the Sun turns. Together they illustrate how the
wind carries the magnetic field into a [Parker spiral](https://science.nasa.gov/reference/the-heliopedia/).
A spiral line shows the field pattern at one instant.

The simulator extends the nearly radial flow seen near Earth back to launch.
It omits acceleration, interactions between streams and the rotation
[Parker Solar Probe measured close to the Sun](https://www.nasa.gov/solar-system/nasas-parker-solar-probe-sheds-new-light-on-the-sun/).

## How long to reach Earth’s orbit?

The model starts at [2.5 solar radii](adr/0003-pfss-source-surface-boundary.md)
from the center, about 0.01163 astronomical units (AU). Reaching a radius
of 1 AU does not imply hitting Earth.

| Example speed | AU per simulated day | Time over a full AU | Launch to 1 AU |
| --- | ---: | ---: | ---: |
| 400 km/s | 0.231 | 4.33 days | 4.28 days |
| 800 km/s | 0.462 | 2.16 days | 2.14 days |

At **+4 d/s**, the 400 km/s example takes **1.07 seconds** of playback
from launch to 1 AU. To check the table, use [JPL’s constants](https://ssd.jpl.nasa.gov/astro_par.html).
Multiply km/s by 86,400 seconds per day and divide by 149,597,870.7 km per AU.
Then divide distance in AU by that rate.

## Flares and energetic particles

- [Flare light](https://www.spaceweather.gov/phenomena/solar-flares-radio-blackouts)
  takes about 499 seconds per AU. The radiation panel estimates synthetic
  X-ray and extreme ultraviolet emission independently of wind visibility.
- [Solar energetic particles](https://science.nasa.gov/reference/the-heliopedia/)
  include electrons and protons accelerated during flares or at shocks ahead
  of fast coronal mass ejections. Some protons reach Earth in [tens of minutes](https://www.spaceweather.gov/phenomena/solar-radiation-storm).
  Neither display predicts a particle storm or personal exposure.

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

Five synthetic dates produced the following populations with high fidelity,
180 features and synthetic forcing. Each of the 14,337 initial launches
matched the speed of its source cell when traced back from the rendered
position. Counts describe this sample of dates only.

| JD TDB | Supported cells out of 288 | Tracers | Source speed (km/s) |
| ---: | ---: | ---: | ---: |
| 2451552 | 278 | 2,830 | 282–614 |
| 2458849.5 | 281 | 2,178 | 316–601 |
| 2460584.89 | 246 | 3,363 | 284–606 |
| 2461390.5 | 267 | 3,205 | 295–618 |
| 2469807.5 | 270 | 2,761 | 303–605 |

The [controller](../src/sunController.ts) passes the simulation date to the
[renderer](../src/frontend/features/solar/sunVisuals.ts), which tracks flights
out to 3 AU. New speeds apply at launch. Large time jumps can rebuild flights
from the available snapshot, so replay across updates can differ. At 3 AU each
parcel retires and its slot gets a new launch. The camera controls the
opacity of nearly stationary dots without changing their lifetime or the
active count. Only the
older call without a date uses a 14-second animation at 400 km/s.
The [standalone wind helpers](../src/frontend/features/solar/solarWind.ts)
do not drive the dots.
