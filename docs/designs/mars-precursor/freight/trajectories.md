# Would a faster flight help heavy freight?

**Prefer the December departure for 100 t of cargo per ship if storage tests pass.** In two published studies of the same Mars opportunity, the faster option spends 89 fewer days in space but departs 70 days later. Freight arrives just 19 days earlier for one extra tanker flight delivering 100 t net per ship.

| Earth departure | Mars arrival | Days | C₃ (km²/s²) | Ideal burn (km/s) | Entry (km/s) | Propellant (t) |
|---|---|---|---|---|---|---|
| [24 Dec 2030](https://ntrs.nasa.gov/api/citations/20120016901/downloads/20120016901.pdf#page=17) | 3 Oct 2031 | 283 | 10.794 | 3.663 | 6.04 | 771.2 |
| [4 Mar 2031](https://ntrs.nasa.gov/api/citations/20000094214/downloads/20000094214.pdf#page=110) | 14 Sep 2031 | 194 | 19.8 | 4.054 | 6.29 | 883.9 |

Use only the studies’ transfer geometry. For aligned circular orbits 400 km above Earth, ideal departure burn is `b(C₃) = √(2μ/r + C₃) − √(μ/r)`. For December, combine the 3.480 km/s approach speed at infinity with escape speed at 125 km altitude in quadrature using [JPL gravity](https://ssd.jpl.nasa.gov/astro_par.html) and [radii](https://ssd.jpl.nasa.gov/planets/phys_par.html). March entry comes from table 3.2.1.

Hold departure losses fixed. Budget `D = 3.90 + b(C₃) − b(10.794) + 0.10` km/s including corrections. With 120 t dry, 5 t trapped, 10 t cruise loss and g₀ = 9.80665 m/s², orbital propellant for x tonnes of cargo is `((125+x) exp(1200/(350g₀)) + 10) exp(1000D/(370g₀)) − 120 − x`.

Eight 100 t fills from empty limit March cargo to **77.7 t** by propulsion alone. Doubling corrections to 0.20 km/s at 100 t cargo raises December and March requirements to 799 and 915 t. Even scaling March cruise loss by 194/283 still requires 873 t at nominal corrections.

Both 100 t cases reach Mars at 319 t. March adds 8.4% inertial kinetic energy. A discarded booster cannot dissipate that energy. Test 283-day storage and simulate finite burns and navigation errors through independent direct-entry corridors. Defer if heating or powered descent exceeds limits.
