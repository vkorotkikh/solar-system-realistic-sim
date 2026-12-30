# When a lunar station earns its place

**Dispatch both chemical ships directly from low Earth orbit (LEO).** The [Moon averages 384,400 km from Earth](https://science.nasa.gov/moon/facts/). What matters for Mars is how much energy the vehicle carries out of Earth's gravity well and in which direction. A short prograde burn gains more orbital energy per unit of velocity change near Earth, where the vehicle moves fastest.

## Splitting the burn

Use [NASA’s illustrative December 2030 departure](https://ntrs.nasa.gov/api/citations/20140013259/downloads/20140013259.pdf#page=22) with Earth departure characteristic energy C₃ = 10.794 km²/s². For a 400 km circular orbit, a two-body calculation using [JPL’s Earth gravity parameter](https://ssd.jpl.nasa.gov/astro_par.html) gives these ideal speeds at geocentric radius 6,778 km.

| Orbit | Speed at perigee | Increment |
|---|---:|---:|
| Circular LEO | 7.669 km/s | — |
| Earth ellipse reaching lunar distance at apogee | 10.751 km/s | 3.082 km/s |
| Mars departure | 11.332 km/s | 0.581 km/s |

Splitting the 3.663 km/s impulse adds one 9.96-day revolution if the second burn waits for the next perigee. This calculation excludes lunar perturbations, capture, plane changes and finite burns. Keep the [mission allowance](transfer.md) of 3.9 km/s for direct departure. The [freighter comparison](nuclearhaul.md) uses a lower idealized escape energy, giving 0.49 km/s for that second burn.

At 370 s specific impulse, multiply final mass by `exp(Δv / 3.62846)` for Δv in km/s. For 250.9 t after injection, the ideal direct start is 688.6 t. Supplying the last burn separately cuts that to 586.7 t but requires 43.6 t of usable propellant delivered into the ellipse. Even a tanker with zero dry mass using the same burn and propulsion would start with the entire 101.9 t difference in LEO.

## Later freight

[JPL studied lunar flybys](https://ntrs.nasa.gov/citations/20140002056) reaching C₃ around 4.5 km²/s² in four to six months. Test the actual departure direction, date and added storage losses before crediting any assist. A flyby needs no station.

A [6.56-day lunar near-rectilinear halo orbit](https://ntrs.nasa.gov/api/citations/20200002143/downloads/20200002143.pdf#page=13) could host robotic inspection, cargo exchange and freighter servicing. Test slow solar-electric deliveries of spare modules and propellant before relying on local production. Budget separate transfers. One [NASA hybrid study](https://ntrs.nasa.gov/api/citations/20190000473/downloads/20190000473.pdf#page=4) allowed six months from that orbit to a high Earth ellipse.

**Proposed gate.** Demonstrate two autonomous transfers after full planned storage, including a failed docking and retry. Require lower campaign cost per tonne at the same destination and deadline across two departure windows, including depot construction, feeders, losses and spares. For the chemical example, deliver 43.6 t to each ship for less than 101.9 t of extra LEO mass each, including allocated infrastructure. Otherwise retain direct flights.
