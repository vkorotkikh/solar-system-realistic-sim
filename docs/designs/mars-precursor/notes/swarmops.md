# Dispatching a work site on Mars

Give each ship its own work zone. Earth approves boundaries, objectives, forbidden terrain and energy limits. Only mission control can expand a zone. Flight and power controllers retain independent vetoes. [JPL tested CADRE planning](https://ai.jpl.nasa.gov/public/documents/papers/rabideau-aamas2025-cadre.pdf) on hardware for three rovers and a base station. Coordinating 240 delivered machines across multiple work sites remains unproven.

## One shift after commissioning

Of 36 robots per first-wave site, dispatch four earthmovers and four service machines for four hours, plus six scout rovers and two flyers on successive sorties. Reserve two haulers and a rigger for recovery. Park 17. Schedule charging and retreat before departure. Require **30.63 kWh** for mission recharge (20 + 10 + 0.63) and allow another 7.5 kWh for a four-hour recovery at ordinary service loads. Budget towing overloads, heating and standby separately. Cancel work before drawing on survival reserves.

A single-occupancy haul lane limits expansion. At 0.25 m/s, 24 loads × 120 m round trip consume 192 of 240 minutes. That leaves only one minute per crossing for handoffs and delays, assuming all digging and unloading occur off-lane. At half speed even perfect handoffs cap delivery at 15 loads, or 1.15 t accepted at 90 kg and 85% yield. Prove separate lanes and dump bays before multiplying output.

## Who can move

Each site replans at shift start and after faults. One local dispatcher reserves the route, destination, tool clearance and charging slot together. Robots check versioned map tiles against onboard observations and veto motion on stale positioning, obstacles or changed ground. Resurvey disturbed tiles before reopening a lane. Renew ground movement permits at 5 Hz. On local link loss, a separate watchdog must initiate braking within 1 s. At 0.25 m/s with assumed net deceleration 0.25 m/s², stopping takes 0.375 m including delay. Add localization error, tool sweep and safety margin. Test loaded downhill. Flyers land in reserved clearings.

Expiry stops motion but leaves the lane blocked. Require independent clearance inspection before reuse. Isolate a failed dispatcher before switching to its backup, reconcile occupancy and reject old permits.

## Prove recovery

Preload stationary monitoring for conjunction, following [Perseverance’s precedent](https://science.nasa.gov/blog/hunkering-down-for-solar-conjunction/). On unexpected Earth silence, park before the approved work plan expires. Rehearse 21 sols without Earth commands, then stress-test total isolation for the longer of 30 sols or predicted outage plus reacquisition. [NASA’s X-band example](https://ntrs.nasa.gov/api/citations/20220000589/downloads/MarsSAC21SurfaceOps_2022-Jan_Version%201%20FINAL_update.pdf#page=47) reaches about 24 Earth days. Reconcile logs before release. Separately inject local partitions, stale maps, clock jumps and dispatcher resets during 100 loaded trials. Require zero conflicting permits, boundary violations or stopping overruns. Count no production during isolation. Any failure suspends shared traffic until corrected and retested.
