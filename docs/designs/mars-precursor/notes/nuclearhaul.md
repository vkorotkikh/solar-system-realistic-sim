# A reusable freighter for later Moon–Mars service

Keep direct chemical deliveries independent. Study one uncrewed nuclear electric tug for nonurgent cargo once both ends can exchange sealed modules robotically. A lunar depot tender would load and service it away from occupied facilities. Its **40 t delivered to Mars orbit** must include any descent vehicle, fuel and packaging that travel with the freight. The tug stays in space and carries its return propellant from departure.

## Round trip with no return cargo

Test circular orbits 384,400 km from Earth’s center and 20,400 km from Mars’s center. The former approximates lunar distance only. Depot transfers, launch, reserves and losses remain unpriced. Using [JPL gravity parameters](https://ssd.jpl.nasa.gov/astro_par.html), circular coplanar Hohmann excess speeds of 2.95 and 2.65 km/s imply 2.26 km/s departure and 1.90 km/s capture. Test 4.5 km/s each way. For electric thrust test 9 km/s each way against a slow spiral approximation of 1.02 + 5.65 + 1.45 km/s for escape, solar orbit change and capture.

Hold dry mass at 75 t to isolate propulsion. [NASA’s hybrid concept, Table I](https://ntrs.nasa.gov/api/citations/20220004673/downloads/1.9MWe%20Nuclear%20Electric%20Propulsion-Chemical%20Propulsion%20Piloted%20Mars%20Opposition%20Vehicle_NETS38628.pdf#page=5) budgets about 69 t dry for its electric module and xenon tank stage. Tank fit remains open for every option. Given specific impulse Isp in seconds and leg mass ratio `R = exp(Δv/(9.80665 Isp))` with Δv in m/s, departure mass is `R(75R + 40)` tonnes.

| Propulsion | Isp (s) | Round-trip propellant (t) | Departure mass (t) |
|---|---:|---:|---:|
| Methane and oxygen | 360 | 988 | 1,103 |
| [Nuclear thermal](https://ntrs.nasa.gov/citations/20140013259), hydrogen | 900 | 160 | 275 |
| Nuclear electric, xenon | 2,600 | 94 | 209 |

**A lighter tug and different orbit can reverse the ranking.** A 30 t chemical tug burning at 400 km altitude from an ellipse reaching lunar distance needs roughly 0.49 km/s for Earth departure. Allowing 2.5 km/s per leg gives 205 t initially. Both high-thrust options need [multiyear cryogenic storage](https://ntrs.nasa.gov/citations/20230000361).

## Timing and decision

With [1.8 MW feeding thrusters](https://ntrs.nasa.gov/api/citations/20230006422/downloads/MIT%20Gas%20Turbine%20Workshop_Mason_final.pdf#page=25) at 59.4% efficiency, exhaust speed 25.5 km/s gives 84 N and about 14.3 GWh of electrical energy for propulsion. Burning 62.1 t outbound and 31.7 t returning takes 330 powered days or 367 days at 90% duty before additional coasts and alignment waits. Even [ideal impulsive timing](https://pwg.gsfc.nasa.gov/stargaze/Smars3.htm) takes roughly 259 + 454 + 259 days, missing the next 780-day departure.

NASA’s hybrid assumes chemical capture. Verify all-electric capture and safe flyby on thrust loss with dated trajectories. Require remote disposal, [nuclear safety review](https://nodis3.gsfc.nasa.gov/displayDir.cfm?c=8715&s=26A&t=NPR), xenon supply and demonstrated servicing after 7,930 thrust hours. Proceed only if repeated deliveries cost less than direct freight per usable tonne at destination.
