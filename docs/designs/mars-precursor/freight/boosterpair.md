# Two disposable methane–oxygen boosters per carrier

**Prefer [refueling the carrier](inorbit.md).** With 100 t of cargo already in orbit, two purpose-built pods mounted on opposite sides could supply the entire Earth departure burn without crossfeed. They raise starting mass from 991 to 1,262 t for the same 319 t Mars entry. No extra freight lands.

Assume 120 t dry including reinforced mounts, 5 t trapped, 10 t cruise loss and 10% [inert fraction](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/mass-ratios/) per pod including engines and release hardware. For cargo x tonnes and g = 9.80665 m/s², the [rocket equation](https://www.nasa.gov/aeronautics/aeronautics-stem/bga/ideal-rocket-equation/) gives

- Carrier mass after separation `S=((125+x)exp(1200/(350g))+10)exp(100/(370g))`
- Departure ratio `R=exp(3900/(370g))=2.9295`
- Each wet pod `B=S(R−1)/(2(1−0.10R))`
- Total propellant `S−120−x+1.8B` versus integrated `RS−120−x`

| Cargo t | Each pod wet t | Carrier fill t | Total fill t | Tankers per carrier |
|---|---|---|---|---|
| 25 | 312 | 84 | 646 | 7 |
| 40 | 342 | 91 | 707 | 8 |
| 100 | 462 | 118 | 949 | 10 |
| 150 | 561 | 141 | 1,151 | 12 |
| 200 | 661 | 164 | 1,353 | 14 |

Assume empty tanks, two additional launches for empty pods and 100 t net per tanker shared across recipients. At 100 t cargo each pod needs 46.2 t hardware and 415.5 t propellant. Verify launch volume for each empty pod. Dedicated tanker trips require 5+5+2 flights versus eight integrated.

Pods could bypass a 1,200 t tank limit. At 150 t dry, 150 t cargo and 1,800 m/s descent, internal fill drops from 1,282 to 240 t with two 737 t pods. Entry still reaches 515 t.

At 100 t cargo and 3 MN per pod, simulate the 503 s burn (415.5 × 370g / 3,000). Qualify each mount for nominal axial load at cutoff (3S/(S+0.2B) = 2.36 MN) plus transients. Test asymmetric shutdown and collision-free release. Use a [trajectory that misses Mars](https://www.jpl.nasa.gov/news/press_kits/mars_2020/launch/mission/spacecraft/biological_cleanliness/) until both pods clear. Verify retargeting within 100 m/s total corrections. If either stays attached, forgo entry.
