# Drover Heavy flight review · staged landers

**Dispatch remains blocked.** The ascent stage carries all 16 people including both pilots, with enough propellant for one modeled return. The freight design carries 20 t of useful goods. Neither operation has cleared the entry, landing and recovery gates. The crew base and both atmospheric entry systems are expended. Both [protective enclosures](protection.md) remain with the carrier. Their [impact resistance](impact.md) needs qualification. No surface fuel production is credited.

Run from `backend` with the review dependencies installed.

```sh
python -m shipyard.heavy_flight
python -m pytest -q tests/test_heavy_flight.py tests/test_heavy_dispatch.py
```

The review bundle saves the first command's output as `flight.json`. The [independent dispatch checks](flightaudit.md) cover the launch window, close approach, shield separation, propellant retention, alternate fills and the two-fluid depot.

## What departs

| Item | t | Basis |
|---|---:|---|
| Reviewed main | 1,251.792 | Sum of every original Part including 771.8 t hydrogen |
| Removed | −38.214 | Cones, displaced interiors, redundant figures, obsolete equipment and machined openings |
| Permanent additions | +62.496 | New assemblies and full clean packs, empty waste bins |
| Retained enclosures | +16.122 | Sides, aft rings, nose doors, guides and allocated drives on both berths |
| Unassigned engine and tank budgets | +43.199 | Retain original engine, shield and tank allowances wherever larger than installed masses |
| Unmodeled systems | +33.409 | Estimates below |
| Residents staying aboard | +2.080 | 16 × 130 kg including suit, other 16 in the return manifest |
| Crew vehicle | +102.512 | Includes 44 t ascent and 34 t descent propellant |
| Freight vehicle | +61.826 | Includes 22 t descent propellant |
| **Combined departure** | **1,535.22** | **+283.43 t over main Parts, exceeding the +140 t trade target** |

Unmodeled systems are assumptions. Cabin air adds 8.29 t at 101.3 kPa and 295 K in the two barrels plus 1,000 m³ for shared spaces. Life support machinery adds 250 kg per person. Radiators for 180 kW require 424 m² of emitting surface at 335 K with emissivity 0.85 and 70% utilization, charged at 10 kg/m². Wiring and avionics add 2.5% of the installed carrier mass excluding the drive train, tanks and propellant. This includes 0.403 t on the enclosures. Together the hardware and its wiring add 16.525 t at departure and consume another 8.63 t of hydrogen through capture at 500 km. Attitude fluids add 2 t. All require physical integration. Service supplies and haven reserves are already installed.

## Common circular Mars rendezvous

Select **500 km** for the greater carrier margin. Relative to 200 km, it saves roughly 4 t of hydrogen and costs about 66 m/s more deorbit impulse and 150 m/s additional ascent. The latter fits the carried return budget.

| Case | Hydrogen at 200 km, t | Hydrogen at 500 km, t |
|---|---:|---:|
| Both, three engines | 11.65 | 15.63 |
| Both, two engines | −12.38 | −8.02 |
| Crew only | 44.07 | 47.86 |
| Crew only, two engines | 22.01 | 26.16 |
| Freight only | 64.23 | 67.90 |
| Freight only, two engines | 43.36 | 47.38 |
| Crew only, empty ascent tanks for depot trade | 67.05 | 70.70 |
| Both, 600 m/s external boost | 61.11 | 65.43 |
| Both, 600 m/s boost and two engines | 38.39 | 43.15 |
| Both, 800 m/s external boost | 72.54 | 76.94 |
| Both, 800 m/s boost and two engines | 50.33 | 55.19 |

Negative denotes a shortfall before the reserve. A **43.54 t** provisional holdback covers this screening allocation of 1.5% trapped, 0.005% of original load lost per transit day, 300 kg cooldown per start and 120 m/s corrections. For 500 km, unassisted maximum wet mass is 1,481.70 t nominal and 1,441.79 t with an engine lost.

The combined flight exceeds the nominal limit by **53.52 t**. Removing all useful goods still leaves 33.52 t to shed. Splitting the deliveries lets both nominal flights reach reserve. A crew-only flight would still need to lose 31.61 t with a carrier engine unavailable. The dedicated freight flight then clears reserve by 3.84 t at 500 km. Each flight carries the full complement of 32, stores and both enclosures.

The external alternative requires delivery of a **separate tug** to the 400 km Earth parking orbit. Assume 30 t dry, 450 s specific impulse and 500 kN, reaching 0.319 m/s² before release. The 600 m/s boost uses 227.96 t in 2,012 s and falls 388 kg below reserve with one carrier engine unavailable at 500 km. Raising that boost to 800 m/s uses 311.09 t in 2,746 s and leaves 11.65 t above reserve in the same case. The tug, attachment, plume clearance, disposal and separation hardware remain unverified.

The older +140 and +160 t screening points supplied in the brief leave 53.48 and 43.00 t. Their full transfer assumptions are unavailable. At those same net additions to the measured Part sum, the present coplanar transfer gives 114.51 and 105.07 t impulsive, then 90.14 and 79.81 t finite. The model uses neither historical point as a calibration.

## Transfer method

Use [JPL gravitational parameters and AU](https://ssd.jpl.nasa.gov/astro_par.html), repository radii and Mars semimajor axis. A circular coplanar Hohmann transfer sets excess speeds near 2.945 and 2.649 km/s. Each [SNRE concept](https://ntrs.nasa.gov/citations/20150021287) uses the inherited 16.7 klbf and 900 s design data. Three engines produce 222.9 kN. Two-engine trials assume one unavailable from the start and a replanned trajectory.

Integrate planar gravity, velocity-aligned thrust and mass flow by fourth-order Runge–Kutta at 20 s maximum steps. Split the outbound climb into 18 equal energy steps to a 48 h staging ellipse plus escape. Calculate arrival backwards from the final circle with increasing mass, 10 steps and one escape, then reverse and iterate until arrival mass matches within 10 g. Coast analytically between arcs using Kepler's equation. The result takes about 270 days with 30 powered arcs. A 5 s convergence check changes the 600 m/s assisted fault balance by less than 0.1 kg. This measures solver error only.

Check the 1,056 kWh usable battery against each burn with stowed arrays. Assume 70% of the Mars-flux surplus recharges batteries during each coast. Start life, cooldown, eclipse timing, deployment cycles, out-of-plane corrections, launch dates, conjunctions and radiation exposure remain open. [NASA describes the radiation belts](https://science.nasa.gov/earth/earth-observatory/probing-the-electric-space-around-earth-78985/) crossed repeatedly during the climb.

## Entry and return

Use a virtual −40 km vacuum periapsis and begin ballistic drag at 125 km. The [Mars fact sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html?level=1) supplies 11 km scale height and 0.016 ± 0.006 kg/m³ surface density. Assume constant drag coefficient 1.5, zero lift and no spin credit. [Sutton–Graves convection](https://ntrs.nasa.gov/api/citations/20080013535/downloads/20080013535.pdf) uses 1.9027 × 10⁻⁴ in SI and a 2 m assumed nose radius. At 500 km departure the crew and freight reference shots reach about 2 Earth g, 64 and 56 kW/m² peak, 14 and 12 MJ/m² integrated. Material response, radiative heating, winds, stability and deformation remain unverified.

Search 20 to 3.5 km release heights. Allow three seconds to separate before ignition. Brake vertically to 2 m/s at 10 m, taper horizontal acceleration to zero over the last 40% of braking, then fly five seconds at hover thrust. Use constant surface gravity and no drag credit after separation. Retain the larger of 8% or 150 m/s diversion plus 1.5% trapped. [NASA's human-scale landing study](https://ntrs.nasa.gov/citations/20200002811) motivates supersonic retropropulsion. The motor sizes, throttle and gimbals are design assumptions.

Nominal late releases near 4.3 km crew and 3.6 km freight **cannot** tolerate sudden paired shutdown. Plan from the earlier fault trajectories near 6.9 and 4.8 km instead. The crew fault case fails at 0.010 kg/m³. Require a verified density corridor, safe abort and successful split-shield separation. The displayed grounded vehicles retain only the reserve floor, so their mass differs from predicted touchdown.

Ascent holds vertical ten seconds, searches linear pitch-over durations, caps thrust acceleration at 2.5 Earth g and includes drag at assumed coefficient 0.6 and diameter 6.6 m. Require ascending cutoff above 85 km. Coast to an orbit 30 km below rendezvous, circularize, phase and raise orbit by two impulses. Include 65 m/s distant approach at derated 300 s, separate terminal nitrogen, 150 m/s diversion and 1.5% inaccessible liquid. The 500 km paired shutdown retains approximately 3.2 t beyond these methalox reserves. Verify surface power, shelter, cryogenic conditioning, consumables, rendezvous and return services before leaving Earth.

## Control and structure

Integrate signed tetrahedra of each Part including its allocated mass, then transform first and second moments through every placement. Settle liquid by actual faceted frustum volumes. Drain the forward hydrogen tank first and reverse lander fill orientation under carrier thrust. Approximate unmodeled systems by the mass distributions of the corresponding tanks, engines, barrels, power truss and attitude pods. Slosh and structural modes remain open.

At full, half, reserved and empty hydrogen, `controls` contains the inertia tensor, thrust, trim, interface reactions and spine moments. The 13 orbital configurations retain the enclosures in every case. During departure a separated vehicle contributes no mounted load. For a crew departure, 16 residents remain aboard. At reserve with both attached, the crew and freight interfaces carry 28.31 and 17.07 kN axial. The enclosures and wiring separately carry 2.57 and 1.99 kN. Opening both sets of nose doors increases roll inertia from 55.42 to 55.67 million kg·m². Open-door thrust cases are static comparisons only. Inhibit carrier burns until both door pairs close and lock. Keep lander thrusters inhibited inside the sleeves. The [plume audit](flightaudit.md) finds direct jet paths to the freight enclosure. Jam recovery, guide reactions in motion and interlocks need demonstration.

Fixed-thrust carrier trim assumes 0.60° available, leaving about 4.8 mm column clearance at the shield bore. Lander trim biases throttles within limits before using gimbal. Lose each motor in turn, isolate its opposite on the landers and find an alternate four-engine hover set. The separate axis moment estimates cannot all be used simultaneously. The 0.25 s assumed response delay can produce several degrees of drift. Restart, recovery dynamics and plume safety are unresolved. Surface checks use the closest edge of the foot polygon, a 5° adverse slope and only loads still supported by the stage.
