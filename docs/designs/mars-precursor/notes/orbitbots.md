# Two Mars scouts before surface deployment

Launch two independent survey and relay spacecraft at least one opportunity before the first landing. Budget **4.8 t injected toward Mars** outside surface manifests, excluding launch stages. Each 2,400 kg spacecraft allows 1,200 kg dry including 140 kg of instruments, 1,100 kg usable propellant and 100 kg pressurant and residuals. [NASA’s Mars Reconnaissance Orbiter](https://science.nasa.gov/wp-content/uploads/2024/03/44745_mro-arrival.pdf#page=8) launched at 2,180 kg including 139 kg of instruments.

## Choose a slower approach

Assuming a specific impulse of 225 s, 9.80665 × 225 × ln(2400/1300) gives 1,353 m/s ideal. Using [Mars gravity](https://ssd.jpl.nasa.gov/sats/phys_par/) and [mean radius](https://ssd.jpl.nasa.gov/planets/phys_par.html), impulsive capture into a 350 × 45,000 km altitude ellipse costs 1,037 m/s at 3.0 km/s arrival excess speed. At 3.48 km/s it costs 1,306 m/s. Reject that faster case. The remaining 47 m/s falls below [MRO’s roughly 119 m/s of aerobraking adjustments, exit and transition burns](https://ntrs.nasa.gov/api/citations/20080012690/downloads/20080012690.pdf#page=2). Allow months for atmospheric braking and verify finite burns, corrections, collision avoidance and disposal reserves.

Both scouts should map primary and alternate landing ellipses in stereo and track dust and frost. Target 0.35 m pixels at 350 km using [HiRISE as a benchmark](https://pds.nasa.gov/ds-view/pds/viewContext.jsp?identifier=urn:nasa:pds:context:instrument:hirise.mro&version=1.0). Two 5 × 5 km monochrome views at 12 bits/pixel total 4.90 Gbit before compression. Book mapping downlinks separately. Ground probes must verify bearing strength.

## Test coverage before committing cargo

A 30-sol visibility calculation sampled every second at 40°N assumes spherical Mars, circular 350 km orbits, 93° inclination, a 115.713 min period and one rotation per 88,775 s sol relative to the orbital planes. Start over the site meridian at the ascending node with the second craft half an orbit behind. At 10° minimum elevation, gaps between passes lasting ≥8 minutes reached 11.9 h. A 90° separation between ascending nodes reduced this to 7.1 h. Achieve that through arrival targeting and orbital drift if feasible. A 90° plane change at 350 km costs about 4.8 km/s. At 20° minimum elevation, neither arrangement had an eight-minute pass. Relocate antennas or split sessions.

Budget two eight-minute [UHF sessions](https://science.nasa.gov/mars/mars-relay-network/) total per sol at 256 kbit/s, 15.36 MB usable at 50% efficiency. Verify 61.44 Mbit/sol to Earth per orbiter beyond mapping traffic. With one survivor, halve the allowance and postpone further heavy launches until redundancy returns. [X-band conjunction outages](https://ntrs.nasa.gov/api/citations/20220000589/downloads/MarsSAC21SurfaceOps_2022-Jan_Version%201%20FINAL_update.pdf#page=47) can approach 24 Earth days. Stress-test 30 sols offline.

## Later freight handling

Allow one 1 t local servicer at the optional lunar depot and another in high Mars orbit. Deduct the Mars unit from first freight. Each has 111 m/s ideal with 50 kg usable propellant at 220 s specific impulse. Extend [Orbital Express](https://ntrs.nasa.gov/citations/20150014716) demonstrations to autonomous retreat, inspection and docked exchange of 20 kg parts. Heavy modules require separate handling gear.
