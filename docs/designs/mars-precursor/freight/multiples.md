# Splitting 200 t across independent landings

**Two 100 t loads minimize launches among these options.** If each site needs a full pilot team, four equal loads preserve the most additional freight after losing any one ship. Each alternative keeps the same 120 t dry carrier.

Use the [transfer assumptions](../notes/transfer.md) and [NASA rocket equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/ideal-rocket-equation/). For `n` ships, cargo `x = 200/n` tonnes, entry mass `E = (125+x) exp(1200/(350g₀))` and departure mass `M = (E+10) exp(4000/(370g₀))` with g₀ = 9.80665 m/s². Each loaded carrier reaches orbit with zero usable surplus and needs `ceil((M−120−x)/100)` net 100 t tanker deliveries. Exclude orbital depots, pathfinders and retries.

| Ships × cargo (t) | Entry each (t) | Fleet departure (t) | Tankers | Total launches | Cargo after one loss (t) | Extra after worst loss (t) |
|---|---:|---:|---:|---:|---:|---:|
| 2 × 100 | 319 | 1,982 | 16 | 18 | 100 | 86.38 |
| 3 × 66⅔ | 272 | 2,547 | 21 | 24 | 133⅓ | 107.09 |
| 4 × 50 | 248 | 3,111 | 28 | 32 | 150 | 111.14 |
| 5 × 40 | 234 | 3,675 | 30 | 35 | 160 | 108.52 |
| 8 × 25 | 213 | 5,367 | 48 | 56 | 175 | 85.66 |

Reserve [12.62 t and 36 robots per site](../notes/masscheck.md), plus one 1 t trial on one ship. If survivors unload fully, minimum extra freight is `(n−1)(200/n−12.62)−1` tonnes after one loss, peaking near `√(200/12.62) = 3.98` ships. Losing the trial cancels that experiment. Four ships require 144 robots, double the pilot fleet, for just 4.05 t more surviving freight than three.

Keep the pair if limited to 72 robots and both heavy landings qualify. The [16 × 3 t rack](../notes/carrierdeck.md) leaves four slots beside the utility pilot with split spares, capping that ship at 13.62 + 12 = 25.62 t without repacking. Prove full unloading, power and disabled robot retrieval at each isolated site. Count no cross-site hauling. A [shared design fault](https://ntrs.nasa.gov/citations/20190027319) could disable every site.
