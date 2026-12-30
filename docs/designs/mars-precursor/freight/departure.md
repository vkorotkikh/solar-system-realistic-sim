# Docking a hydrogen departure stage

**Keep propulsion on the ship for 100 t of freight.** A disposable stage saves 19 t in low Earth orbit, equivalent to just 4.5 t extra cargo at fixed departure mass if launch, packing and landing allow it. At unchanged cargo both options reach Mars entry at 319 t.

For cargo x in tonnes, use 120 t dry, 5 t trapped, 10 t cruise loss and g = 9.80665 m/s². Including 1.2 km/s descent and 0.1 km/s corrections, the ship after separation weighs `S = ((125+x) exp(1200/(350g))+10) exp(100/(370g))`. For a 3.9 km/s departure at 450 s specific impulse, `R = exp(3900/(450g))`. Loaded stage mass `W = S(R−1)/(1−fR)` assumes inert fraction f = 10% including the adapter and residuals. Integrated departure requires `S exp(3900/(370g))`.

| Cargo (t) | Loaded stage (t) | Docked total (t) | Integrated total (t) |
|---|---|---|---|
| 25 | 429 | 658 | 671 |
| 40 | 470 | 721 | 735 |
| 100 | 634 | 972 | 991 |
| 150 | 770 | 1,182 | 1,205 |
| 200 | 907 | 1,391 | 1,418 |

At 100 t cargo and 1.8 km/s descent, totals rise to 1,152 and 1,175 t. The saving vanishes at **10.91% inert**. [ULA’s much smaller Centaur](https://www.ulalaunch.com/docs/default-source/rockets/atlasvusersguide2010a.pdf#page=26) lists 450.5 s, 2.247 t inert and 20.83 t propellant.

For 100 t with nominal descent and no ascent surplus, allow 63.4 t for the separately launched stage including residuals. Even granting 100 t net per tanker, 570.5 t oxygen/hydrogen takes six fills and 118.4 t oxygen/methane takes two. Integrated propulsion needs eight fills for 771.2 t with no stage launch.

Assuming six parts oxygen per part hydrogen by mass, the stage liquids occupy [about 1,580 m³](https://ntrs.nasa.gov/api/citations/19700033105/downloads/19700033105.pdf#page=10). Losing 5% of delivered hydrogen to [boiloff](https://www.nasa.gov/directorates/stmd/tech-demo-missions-program/cryogenic-fluid-management-cfm/stay-cool-nasa-tests-innovative-technique-for-super-cold-fuel-storage/) requires 4.3 t extra. Demonstrate orbital storage, transfer, thrust transmission through the dock and clean separation with the discarded stage safely missing Mars. A ten-minute burn alone demands 4.2 MN average thrust. Verify trajectory losses before committing.
