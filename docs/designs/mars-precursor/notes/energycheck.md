# When can a landing site support a full shift?

**Make winter work conditional.** The [first 72 hours](firstsol.md) leave 24.7 kWh without sunlight after planned tasks, just 0.7 kWh above the two protected 12 kWh reserves. Require measured solar surplus before extending unloading.

After commissioning, count two deployed 400 m² microgrids at one ship. Give no credit for its startup wings or the other ship. The [solar assumptions](powerplant.md) yield 272 kWh on a work sol and 68 kWh on a winter sol.

| Allocation at one ship | kWh per sol |
|---|---:|
| Ship including network, two grid controllers and one locker at 0.80 kW combined for 24.66 h | 19.73 |
| Recharge four movers, four service robots and eight scouts | 30.63 |
| Hold for recovery by three service robots | 7.50 |
| Remaining on a work sol | 214.14 |
| Remaining on a winter sol | 10.14 |

A cold start can exhaust that winter margin. Heating 32 battery modules in four movers and four service robots by 90 K costs 32 × 18 kg × 0.9 kJ/(kg K) × 90 K ÷ 3,600 = **12.96 kWh** before losses, scout heating or recovery equipment. One surviving grid leaves just 16.74 kWh after fixed loads. Suspend full shifts and warm machines sequentially. Budget later inspection robots separately. Even 1 W continuous per unit costs 1.18 kWh per sol for 48.

## Check the clock and cables

Four hours of work plus five hours of mover charging leave about ten minutes of winter daylight at [Arcadia](siting.md). The 15.49 h night alone needs 12.39 kWh for fixed loads. Check each circuit’s hourly balance, preserve emergency storage and split charging across sols as needed. At 165 shifts per 40 m foundation, mover charging alone costs 3.30 MWh. Repeating the full pilot shift costs 5.05 MWh for robots before heat, recovery or surfacing.

At 120 V, each 6.25 kW feeder carries 52.1 A. Limiting drop to 6 V over 50 m each way requires about 15 mm² of [annealed copper at 20 °C](https://nvlpubs.nist.gov/nistpubs/Legacy/circ/nbscircular31e2.pdf#page=34). Four feeders need 53 kg per grid before insulation. Doubling distance raises this to 213 kg. Test cable heating and keep chargers close.

## Restart after dust

With one failed feeder, 3% of winter production gives 0.765 kWh per grid against 0.740 kWh survival demand. Another 3.3% loss erases that margin. [InSight never recovered after dust accumulation](https://www.nasa.gov/missions/insight/nasa-mars-orbiter-spots-retired-insight-lander-to-study-dust-movement/). Require a protected starter array and [direct solar preheating](https://ntrs.nasa.gov/citations/20240004406) before connecting batteries. Test repeated dim dawns after 120 dark sols, with cleaning robots unavailable. Warming one 50 kg pack by 90 K takes 1.125 kWh even without losses. Wait for brighter conditions.
