# Refuelling two loaded ships in low Earth orbit

**At 100 t of cargo each, budget 16 tanker flights** if both ships reach orbit with empty tanks and each tanker adds 100 t retained at departure. If the ships already have enough propellant, skip the fills. Verify entry mass separately before carrying excess fuel.

For cargo x in tonnes, the [rocket equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/ideal-rocket-equation/) gives required propellant `P = ((125+x) exp(1200/(350g)) + 10) exp(4000/(370g)) − 120 − x`, with g = 9.80665 m/s². Assume 120 t dry, 5 t trapped, 10 t cruise consumption and 4 km/s for departure and corrections.

| Cargo per ship (t) | P per ship (t) | Tankers per ship | Days from first to last tanker for pair |
|---|---|---|---|
| 25 | 525.9 | 6 | 77 |
| 40 | 574.9 | 6 | 77 |
| 100 | 771.2 | 8 | 105 |
| 150 | 934.8 | 10 | 133 |
| 200 | 1,098.4 | 11 | 147 |

Assume one shared weekly launch slot, rounding up per ship. Filling both hypothetical 1,200 t tanks completely takes 24 flights over 161 days. Raising descent from 1.2 to 1.8 km/s pushes the 200 t case to 1,364 t per ship, beyond tank capacity.

At 100 t cargo, 50 or 150 t net per tanker means 32 or 12 flights for the pair. Eight fills per ship must average 96.41 t retained. Suppose instead each transfers 100 t before [storage losses](https://www.nasa.gov/glenn/glenn-expertise-space-exploration/physical-sciences-program/fluid-science/zero-boil-off-tank-zbot/). Alternate ships and depart after the final transfer. For daily fractional loss f, sum `100(1−f)^d` over ages d of 7, 21, …, 105 days and 0, 14, …, 98 days respectively. At an illustrative 0.1% daily, only 756.8 and 762.1 t remain. Allow nine slots each over 119 days, or transfer every four days for 60 days (774.9 and 778.0 t).

[NASA documented an internal oxygen transfer](https://ntrs.nasa.gov/citations/20250003325). Require repeated ship-to-ship oxygen and methane transfers, measuring usable mixture after the full hold and restart readiness. Defer departure if short.
