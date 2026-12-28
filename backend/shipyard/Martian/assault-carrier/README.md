# Scirocco · Martian assault ship and troop carrier

[Fly over Mars](http://127.0.0.1:5173/?flight=scirocco) with the simulator running.
Open the [3D explorer](index.html) and [flight physics guide](flight-physics.html)
offline in a WebGL 2 browser. The [screenshot gallery](gallery.html) needs the
adjacent `views/` directory. Open a picture to save the full-size JPG or jump into the simulator.
Drag to orbit, scroll or pinch to zoom, and tap an assembly to see its name.
**Wireframe** shows the triangles that form each visible surface.

![Scirocco from below and forward of the port beam](views/carrier.jpg)

## Aboard and in flight

Choose **Board Scirocco** or start on the [bridge](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=2).
The consoles show deck gravity, propellant and which boats are still docked.
In [Deck stack](http://127.0.0.1:5173/?flight=scirocco&aboard=stack&deck=11),
select one of 20 floors, then choose **Deck plan** or **Walk**.
In **Walk**, jump between **Air**, **Water** and **Controls** on D08.
D05, D07 and D10 also have multiple starting points. **Recenter** returns you to the selected station.
Use WASD to move, drag to look, and use Space and C to move up and down in free fall.
Try a 0.38 g burn. You’ll settle toward the stern. **Return to flight** or Esc closes
the interior and restores the exterior clock rate.

| [Bridge](views/aboard.jpg) | [Troop deck](views/aboard-troops.jpg) |
| --- | --- |
| ![Bridge console under thrust](views/aboard.jpg) | ![Row of troop couches](views/aboard-troops.jpg) |

### Who is aboard?

**430 crew and 132 marines** sail on this flight. Green Ronin’s
[Ships of the Expanse](https://greenroninstore.com/products/ships-of-the-expanse-pdf-format)
lists 430 as the standard crew and describes 120 regular marines plus a Force Recon
detachment of unspecified size (Scirocco, pp. 110–113). The simulator assigns **12 Force Recon
marines** based on the capacity of one Troika dropship (p. 114). That gives us 562 people aboard.
The 20-deck interior is our interpretation for the flight simulator.

### Twenty decks under thrust

The bow is overhead. The lift runs aft from D01 to D20. Each deck number below follows the lift order.

| Decks | Spaces and equipment |
| --- | --- |
| D01–02 | Twelve avionics stacks sit above the [bridge](views/bridge.jpg). Two plotting tables and 36 flight consoles fit below the watch galleries. |
| D03–04 | [Crew quarters](views/quarters.jpg) house 96 people in 24 twin cabins per deck, each with a desk, lockers and a private washroom. |
| D05 | The [R&R lounge](views/lounge.jpg) has a cinema, table tennis, magnetic chess, a reading area and six video booths. |
| D06 | Two serving lines and 30 eight-seat tables in the [chow hall](views/chow.jpg) feed the ship in three sittings. |
| D07 | In the [infirmary](views/medical.jpg), stretcher lanes connect triage to two scanners, two operating rooms and a 16-bed ward with isolation bays. |
| D08 | Two [life support](views/life-support.jpg) equipment lines supply air and water across all 20 decks. |
| D09 | Two [briefing rooms](views/briefing.jpg) share a deck with paired pilot and loadmaster simulators. |
| D10 | The [training deck](views/training.jpg) has six treadmills, six flywheel presses and two padded drill courts. In free fall a runner clips a harness to the side rails. Spare harnesses hang on the racks. |
| D11–12 | Each [marine barracks deck](views/plan.jpg) houses 48 marines in four sections of 12. They sleep in bunks and strap into separate crash couches for hard burns. Kit lockers line the inner wall. |
| D13 | [Force Recon quarters](index.html#plan/D13) share the barracks with 24 regular marines. Twelve of the 48 places remain spare. |
| D14–18 | [Watch quarters](views/watch.jpg) house 334 crew in triple cabins. Each deck has 72 bunks, with 67 occupied on each of D14–17 and 66 on D18. |
| D19 | The [stores](views/stores.jpg) deck has cold lockers, a cargo crane, roller tracks, workbenches and machine tools. |
| D20 | [Engineering control](views/engineering.jpg) sits above the propellant system. Six crew stations monitor the plant. Guarded walkways lead to four automatic feed pumps. |

### How life support reaches the ship

[D08](index.html#plan/D08) houses two sets of machinery, one on either side of the lift.
| [Air treatment](views/life-support.jpg) | [Water recovery](views/water.jpg) | [Process diagram](views/controls.jpg) |
| --- | --- | --- |
| ![Paired scrubbers](views/life-support.jpg) | ![Recovery and electrolysis](views/water.jpg) | ![Air and water paths](views/controls.jpg) |

The layout draws on [NASA’s space station life support systems](https://www.nasa.gov/reference/environmental-control-and-life-support-systems-eclss/).

- **Air.** Return ducts bring cabin air back for filtration and moisture removal. Alternating
  molecular sieve beds capture CO₂. Follow the teal supply ducts overhead toward the distribution shafts.
- **Water.** The treatment racks filter condensate and distillate. Blue lines route clean water
  to storage and to the electrolyzers, which split water to supply oxygen. The greywater and brine
  return is separate. Emergency gas bottles have independent regulators.

[NASA’s baseline metabolic rates, table 1](https://ntrs.nasa.gov/api/citations/20100036823/downloads/20100036823.pdf#page=3)
assume each person consumes 0.84 kg of oxygen and exhales 1.00 kg of CO₂ per day.
For this complement that is **about 472 kg of oxygen and 562 kg of CO₂ per day**.
These are planning estimates. Flight does not track breathing gas or water consumption.

### Engineering watch

In [D20 Walk](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=20), choose a console and
**Strap in**. The six [harnessed seats](views/seats.jpg) cover fusion power, main drives, CO₂ supply,
coolant, steering jets and flight state. Drag to look around during a burn or coast.
**Release** returns you to the selected walking position.

| [Control room](views/engineering.jpg) | [Plant monitor](views/readouts.jpg) | [Fusion console](views/console.jpg) |
| --- | --- | --- |
| ![The two plots flank the aisle](views/engineering.jpg) | ![Tank mass, feed, thrust, temperatures and drive state](views/readouts.jpg) | ![Watchkeeper’s view at the fusion station](views/console.jpg) |

The rotating [3D projections](views/projectors.jpg) show the four drives around the reactor and the
four CO₂ tanks with their feed lines. Switch between **Burn 0.38 g** and **Cut thrust** to compare
the readouts. The plant monitor includes steering consumption in total CO₂ draw. The side panel
lists the main drive alone.

The [deck plan](views/engineering-plan.jpg) shows the compartment, two side doors and six open
inspection wells. Follow either [catwalk](views/catwalk.jpg) to the pumps or turn toward the lift
to reach the central bridge over the [machinery](views/machinery.jpg). Each pump has a local
display and a [guarded emergency isolation wheel](views/backup.jpg). The simulator draws CO₂
automatically. The emergency wheels are visual equipment and cannot isolate a tank in flight.

### Fuel and propulsion

Scirocco has **one fusion reactor**. The [reactor cutaway](index.html#reactor) shows it in the
thrust frame 30 m from the stern, 56 m aft of engineering. The [tank cutaway](index.html#section/tanks)
shows four large blue CO₂ propellant tanks around the power trunk. Each connects to one of the
four feed stations on D20. The smaller outboard vessels with orange bands store deuterium for
the reactor. The ship’s fixed mass includes that fuel. Only CO₂ draw changes tank mass and balance in flight.

| [D05 · Cinema](views/lounge.jpg) | [D10 · Training](views/training.jpg) |
| --- | --- |
| ![Off-duty cinema on the lounge deck](views/lounge.jpg) | ![Slatted treadmills and flywheel presses on the training deck](views/training.jpg) |

### Deploying dropships

Open **Dropships** in the flight strip or [start at the three bays](http://127.0.0.1:5173/?flight=scirocco&view=dropships).
Disengage autopilot, coast and hold steady. Pick a bay, launch, then use **Follow dropship**
to track the departing boat. **View bays** returns to the cradles. **Follow ship**
returns to the carrier. Use **Reset orbit** to start again with three boats.

![Dropship 2 departing the ventral hangar](views/bays.jpg)

## A tour from bow to stern

| Area | Still images |
| --- | --- |
| Full hull | [Overview](views/overview.jpg) · [Profile](views/profile.jpg) · [Dorsal](views/dorsal.jpg) · [Ventral](views/ventral.jpg) · [Port](views/port.jpg) · [Night](views/night.jpg) |
| Forward | [Bow](views/bow.jpg) · [Forecastle](views/forecastle.jpg) · [Underbow](views/underbow.jpg) · [Sensors](views/sensors.jpg) · [Launch cells](views/cells.jpg) |
| Amidships and aft | [Shoulders](views/shoulders.jpg) · [Breaching pods](views/pods.jpg) · [Ventral hangar](views/docked.jpg) · [Reactor](views/reactor.jpg) · [Stern](views/stern.jpg) |
| Systems and decks | [Deck stack](views/stack.jpg) · [Deck plan](views/plan.jpg) · [Propulsion](views/propulsion.jpg) · [PDC layout](views/pdc.jpg) · [Flight physics](views/physics.jpg) |

- [Bow](views/bow.jpg) shows five large hatches and five smaller cells beneath the armored brow.
  The main hull tapers from a 62 m beam at the chine to 33 m beneath the command spine.
  The sloping sides of the spine continue that taper to a 15.8 m roof.
- [Pods](index.html#pods) follows the row of six breaching pods on the port flank.
  A matching row runs along the starboard side. Both banks sit in 1.45 m deep wells.
  The hatches face 34.6° above horizontal, aligned with the boarding locks behind them.
  Open the [troop section](index.html#section/troops) to see the slope across the ship.
- [Dropships](index.html#bay) looks up into the numbered cradles below the troop decks.
  Choose **Separate dropships** to move all three craft clear of the collars.
  **Return to bay** brings them home. [See the separated craft](views/bay.jpg).
- [Cutaway](index.html#section) opens a [longitudinal section](views/section.jpg).
  Slide the plane through the hull or choose **Troop decks** to see a
  [transverse section](views/troops.jpg) with 48 couches around the central passage.
  The other presets show the propellant tanks, crew quarters and bridge.
- [Stern](views/stern.jpg) looks along the four drive axes. The [wireframe](views/wireframe.jpg)
  helps trace the thrust frame into the main hull.
- [Propulsion](index.html#propulsion) shows the four exhaust plumes from coast to 8 g.
  [PDC layout](index.html#pdc) locates all 12 point-defense cannons. Select a marker to inspect its mount.

## Flight model

![Scirocco burning at 0.38 g above Mars in the flight simulator](views/flight.jpg)

The simulation uses a fictional 200 m ship, 72.0 m wide and 69.9 m high with its craft docked.
The full-height railgun turrets sit on recessed shoulder bearings aligned with the sloping upper flanks.
Both barrels run parallel to the spine.
[layout.json](layout.json) defines the stations used by the viewer and flight model.
Distances are in metres from the stern, with +Z toward the bow, +X starboard and +Y dorsal.
The [flight GLB](scirocco.glb) rotates the bow to +Y for the renderer.
Flight loads the interior on boarding. The inspector builds it on the first interior view.

In flight, use **W/S** for pitch, **A/D** for yaw and **Q/E** for roll.

| Component | Modeled load or rating |
| --- | --- |
| Dry ship | 26,000 t including three 300 t dropships and twelve 40 t pods |
| People | 430 crew, 120 regular marines and 12 Force Recon add 56.2 t at 100 kg per person including kit |
| Chilled CO₂ | Four cylindrical tanks, each 28 m long with a 6.25 m radius, about 13,744 t total |
| Departure mass | 39,800.7 t with full tanks, all personnel and all three dropships aboard |
| Propulsion | Four 800 MN drives, 7 m nozzle radius, 8 g command limit |

The [flight model](../../../../src/frontend/features/flight/vehicles.ts) estimates dry mass
from the individual assemblies. Full tanks add 13,744.47 t at an assumed bulk density
of 1,000 kg/m³. The [balance calculation](../../../../src/frontend/features/flight/massProperties.ts)
places the occupants of each deck one metre above its floor and excludes spare berths.
Propellant use shifts the center of mass and inertia during flight. The model uses the
fleet’s shared propellant efficiency setting.
Each release removes 300 t from the carrier and updates its balance and inertia.
The boat inherits the velocity and spin of its berth. Its jets provide an estimated
300 kN for six seconds, then it coasts under gravity. Steering and main thrust
stay locked for at least ten seconds and until the boat clears the hull.
All personnel stay aboard. Lander fuel use, troop transfer and recovery are unmodeled.
The pods, railguns, launchers and point defenses are visual fittings.

Use the [burn calculator](flight-physics.html#burn) to compare loads after releasing
any combination of boats. It estimates a straight burn from idle, excluding orbital
gravity and steering fuel. The calculator has its own controls and leaves the live flight alone.

### Steering exhaust

Open **Engineering telemetry** during a turn, or try the [steering pulse calculator](flight-physics.html#steering)
for any of the five ships. The readings use the same torque commands as the flight integrator.
The ideal opposed banks cancel linear thrust. Their magnitudes add for propellant and power accounting.
The model omits the extra effort needed to compensate for angled outlets.

At full pitch Scirocco commands two 1 MN banks across 150 m, producing 150 MN·m.
Roll uses a 55.5 m separation. At the fictional exhaust speed of 32,000 km/s, a one-second
pulse puts 32 TJ into directed exhaust and implies 62.5 g of baseline flow over that second.
The game's 10× economy deducts 6.25 g from the tanks. A counter-pulse costs additional propellant.
The estimate uses [NASA’s thrust relation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/rocket-thrust-equation/)
without a pressure term and [JPL’s nonrelativistic jet power equation](https://descanso.jpl.nasa.gov/SciTechBook/series4/Electric_Propulsion_2nd_edition.pdf#page=44).
Steering input power assumes 95% efficiency. It does not drive the main thermal loop.

The [flight view](views/turn.jpg) shows faint emission near the active outlets. Exhaust kinetic
power alone cannot predict visible brightness. A thin expanding gas with density proportional
to radius⁻² and emission proportional to density² gives a side-on brightness proportional to
radius⁻³. The 8° half-angle, blue tint, camera exposure and fade by six exit diameters are
display assumptions. The [JPL plume measurements](https://ntrs.nasa.gov/citations/19750006754)
illustrate why emission depends on the species and wavelength. They concern mercury ions.

The exterior is a procedural model built from the supplied MCRN Scirocco 32 references,
including North Front Studio's turnaround drawings for Alcon Entertainment and
[Paul Kiesling’s reconstruction](https://www.artstation.com/artwork/Qn3oN8).
[Ryan Dening’s concept art](https://deningart.artstation.com/projects/RyJwRm) covers the ship and dropship.
The bridge’s raised galleries and red lights on the lower level draw on
[Lee Fitzgerald’s Scirocco Command study for season two](https://leefitzgerald.artstation.com/projects/Z5Lg41).
The supplied drawings place the three berths below the keel. This layout has no separate rear hangar.
All screenshots come from the simulator and the procedural 3D model.

## Rebuild and check

Install the root npm dependencies and Playwright Chromium. Run these commands from this directory.

```sh
node build.mjs
node --test export.test.mjs physics.test.mjs
node flightPreviews.mjs --write
node previews.mjs --write
node ../battlecruiser-precursor/profiles.mjs scirocco
```

Run `npm run dev` at the repository root before `flightPreviews.mjs` or point
`SIM_URL` at a running preview. Omit `--write` to test without replacing stills.
From the repository root, run `npm test -- src/frontend/features/flight` for the flight model
and `npm run test:browser -- tests/browser/{fleet,scirocco}.spec.ts --project=chromium`
for the fleet picker and live carrier controls.
