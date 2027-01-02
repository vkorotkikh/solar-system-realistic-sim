# Scirocco CO₂ capacity and endurance

**Keep the four 31.8 m mains and move them 6.625 m aft.** The move preserves **31,972.42 t** of modeled CO₂. With all boats aboard, that supports 103.52 powered days at 1 g while leaving 10% for contingencies. Shortening the mains by a quarter costs 19.35 of those days. For shorter missions the ship can carry less CO₂ and keep the option of a full load.

## How much fits?

The [layout](layout.json) uses a [scale](scale.mjs) of 265 / 200 = 1.325 metres per drawing unit for the exterior. The main cylinders now start at station 55 × 1.325 = 72.875 m from the stern. The cylinders originally started at 79.5 m. The drives each contain a smaller buffer.

| Bank | Count | Stations from stern (m) | Radius (m) | Length (m) | Each (m³) | Bank (m³) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Main tanks](index.html#section/tanks) | 4 | 72.875–104.675 | 8.28125 | 31.8 | 6,851.234 | 27,404.935 |
| [Nacelle buffers](index.html#section/buffers) | 4 | 21.2–42.4 | 4.140625 | 21.2 | 1,141.872 | 4,567.489 |
| **Total** | **8** | | | | | **31,972.424** |

Each volume is πr²L using the blue liner dimensions. The eight cylinders enclose about 31.97 million litres. Totals use unrounded values. The [flight model](../../../../src/frontend/features/flight/vehicles.ts) assumes **1,000 kg of chilled CO₂ per gross cubic metre**, including headspace. It counts the cylinders once, excludes the external jackets and plumbing and makes no separate deductions for internal pipes or baffles. Exact usable volume would require the internal construction and operating conditions. The orange-banded deuterium vessels supply the reactors and belong to the fixed mass budget.

### Liquid and vapor

For a scale check, [Table D1 in *Introduction to Engineering Thermodynamics*](https://pressbooks.bccampus.ca/thermo1/back-matter/thermodynamic-properties-of-co2/) gives saturated CO₂ specific volumes of 0.000896 m³/kg for liquid and 0.038284 m³/kg for vapor at −40 °C and 1.00450 MPa absolute. At those conditions, vapor alone would fill the eight cylinders with just **835.14 t**. The whole modeled load as vapor would occupy about **1,224,032 m³**.

Taking the reciprocals gives approximately 1,116 and 26.1 kg/m³. In an unobstructed cylinder, a mixture occupying **89.35% of the volume as liquid** and the remaining 10.65% as vapor gives the modeled average density. This example illustrates the loading assumption. The simulator does not solve for storage temperature, pressure, phase changes or boil-off.

## What does a burn cost?

The 88,000 t dry mass includes the three docked Chariots and the stowed spare. The 430 crew and 120 Marines add 55 t, giving 88,055 t without CO₂ and **120,027.42 t** at full departure. The [mass model](../../../../src/frontend/features/flight/massProperties.ts) drains all eight vessels at the same fractional rate. The buffers hold one seventh of the load and feed the drives throughout the burn.

| Acceleration | Initial draw (kg/s) | First 24 h (t) | Days to empty | Days to 10% remaining |
| ---: | ---: | ---: | ---: | ---: |
| 0.38 g | 1.398 | 120.71 | 307.86 | 272.41 |
| 1 g | 3.678 | 317.39 | 116.99 | 103.52 |
| 4 g | 14.713 | 1,264.52 | 29.25 | 25.88 |
| 8 g | 29.427 | 2,515.73 | 14.62 | 12.94 |

The [burn calculator](flight-physics.html#burn) holds acceleration constant. As the ship gets lighter it requires less thrust, so flow falls. The [equations](physicsBurn.ts) use acceleration **a** in m/s² (1 g = 9.80665 m/s²), initial mass **M** in kg and impulse per kilogram **I** = 320,000,000 N·s/kg.

- Initial draw is M × a / I in kg/s.
- CO₂ spent after t powered seconds is M × (1 − exp(−a × t / I)).
- Time to a chosen final mass F, including any reserve, is (I / a) × ln(M / F) seconds.

The 10% reserve is an example planning allowance of 3,197.24 t at full departure. The game permits running to empty. For equal acceleration and braking legs at 1 g, split the 103.52 days into **51.76 days each**. Coasting adds elapsed time. Steering draws from the same inventory at up to 6.25 g/s for an opposed jet pair. These straight runs omit steering, leaks, external gravity and launch events.

The game's fictional 10× propellant economy multiplies the 32,000,000 m/s exhaust setting for depletion only. Removing that multiplier would reduce 1 g endurance to 11.70 days. The [power calculation](power-budget.md) uses the unmultiplied setting. Endurance measures simulated propulsion time, with no allowance for crew tolerance or life support.

## When would smaller mains work?

Removing one metre from each main saves 4 × π × 8.28125² ≈ 861.79 m³ of cylinder volume and costs 861.79 t of CO₂. These comparisons keep all four buffers, the main radii and dry mass fixed. They assume no weight savings from shorter shells. The 10% reserve scales with each departure load.

| Main length (m) | Total CO₂ (t) | 1 g days to empty | 1 g days to 10% | 8 g days to empty |
| ---: | ---: | ---: | ---: | ---: |
| 31.80 | 31,972.42 | 116.99 | 103.52 | 14.62 |
| 23.85 | 25,121.19 | 94.79 | 84.17 | 11.85 |
| 15.90 | 18,269.96 | 71.21 | 63.45 | 8.90 |
| 7.95 | 11,418.72 | 46.05 | 41.18 | 5.76 |

To size a load for a particular mission, set R = exp(a × t / I). Starting with P tonnes of CO₂ and finishing with 10% of P gives R = (88,055 + P) / (88,055 + 0.1P). Solving for P gives 88,055 × (R − 1) / (1 − 0.1R).

- **60 powered days at 1 g** need 17,174.76 t. Round up to 53.8% on the calculator. The 15.90 m option would suffice.
- **90 powered days at 1 g** need 27,139.09 t. Round up to 84.9% on the calculator. Even the 23.85 m option falls short.

A partial load in the installed tanks reproduces the same straight-burn duration at the same mass. A physical redesign would also change balance, inertia, supports and pipe routing.

## Reproduce the results

In the [calculator](flight-physics.html#burn), set starting CO₂ to 100% and leave all three boats docked. At zero hours read the initial flow and divide remaining hours by 24. Subtract the endurance of a 10% starting load to find the days before reaching that reserve. At 24 hours and 100% starting load, read CO₂ used. Run `node --test propellantStudy.test.mjs` in this directory for [checks](propellantStudy.test.mjs) against the cutaway and live flight equations.
