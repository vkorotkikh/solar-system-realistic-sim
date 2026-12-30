# Two one-way carriers from low Earth orbit

The [current freight plan](../freight/bigmanifest.md) supersedes the lighter shipment sizes below. Retain these cases for comparison.

**A 40 t cargo comparison requires a full refuelling campaign and a 234 t Mars entry per ship** under the assumptions below. Neither capability is established by this calculation.

Use [NASA’s sample trajectory table, slide 17](https://ntrs.nasa.gov/api/citations/20120016901/downloads/20120016901.pdf#page=17) for scale. The December 2030 example takes 283 Earth days, with Earth departure characteristic energy C₃ = 10.794 km²/s² and Mars approach speed at infinity of 3.48 km/s. From a suitably aligned circular 400 km Earth orbit, the ideal departure burn is √(2μ/r + C₃) − √(μ/r) = 3.66 km/s. At 125 km above Mars, inertial entry speed would be about 6.04 km/s using [JPL gravity constants](https://ssd.jpl.nasa.gov/astro_par.html) and [planetary radii](https://ssd.jpl.nasa.gov/planets/phys_par.html). Solve separate arrival corridors before departure. Direct entry gives neither ship a holding orbit.

Assume an integrated oxygen–methane vehicle with 120 t dry including fixed unloading and thermal systems, 40 t manifested capacity and 5 t trapped propellant, giving 165 t at touchdown. Budget 3.90 km/s including departure losses and 0.10 km/s for corrections, both at 370 s specific impulse, then 10 t cruise loss and 1.20 km/s powered descent at 350 s including gravity and divert. The [rocket equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/ideal-rocket-equation/) gives departure mass in tonnes as `(165 × exp(1200/(350g₀)) + 10) × exp(4000/(370g₀))`, with g₀ = 9.80665 m/s².

| Per ship | Departure mass | Propellant aboard | Entry mass | Tanker flights for pair at 100 t net |
|---|---:|---:|---:|---:|
| 32 t cargo | 701 t | 549 t | 223 t | 12 |
| 40 t cargo | 735 t | 575 t | 234 t | 12 |
| 40 t, 20 t cruise loss | 765 t | 605 t | 234 t | 14 |
| 40 t, 150 t dry, 1.80 km/s descent | 1,022 t | 832 t | 329 t | 18 |

Credit zero ascent surplus. Round up separately per ship after transfer and orbital losses. At 50/100/150 t net per tanker, the 40 t case takes 24/12/8 tanker flights plus both carriers, excluding any depot, scouts and retries. Six fills each require at least 95.83 t net on average. A weekly launch slot would spread 14 launches over 91 days before delays. [Starship’s 2024 internal oxygen transfer](https://ntrs.nasa.gov/citations/20250003325) cannot establish this throughput. Require repeated ship-to-ship transfers, full-duration storage with ≤10 t loss of usable mixture over 283 days, engine restart and representative Mars landing tests. If short, defer a window. Cutting cargo to 32 t saves no flights at 100 t net.

[Opportunities recur roughly every 26 months](https://science.nasa.gov/planetary-science/programs/mars-exploration/mission-timeline/). A separate minimum-energy return could entail [about 454 days waiting plus 259 days flying](https://pwg.gsfc.nasa.gov/stargaze/Smars3.htm). Neither carrier budgets ascent or return.
