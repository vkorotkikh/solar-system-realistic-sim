# Scirocco · Martian assault ship and troop carrier

This [265 m reconstruction](#flight-model) carries 562 people, three Chariot dropships
and twelve Mosquito breaching pods. Its dry mass is 88,000 t.

[Fly over Mars](http://127.0.0.1:5173/?flight=scirocco) with the simulator running.
Open the [3D explorer](index.html) and [flight physics guide](flight-physics.html)
offline in a WebGL 2 browser. The [screenshot gallery](gallery.html) needs the
adjacent `views/` directory. Open a picture to save the full-size JPG or jump into the simulator.
Drag to orbit, scroll or pinch to zoom, and tap an assembly to see its name.
**Wireframe** shows the triangles that form each visible surface.

![Scirocco from below and forward of the port beam](views/carrier.jpg)

## Aboard and in flight

Choose **Board Scirocco** or start on the [flight deck](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=1).
The pilot, navigator and flight director share a plot centered on the selected body.
One deck aft, the [bridge](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=2)
keeps its plot centered on Mars. Its consoles show deck gravity, propellant and which boats are still docked.
In [Deck stack](http://127.0.0.1:5173/?flight=scirocco&aboard=stack&deck=11),
select one of 20 floors, then choose **Deck plan** or **Walk**.
In **Walk**, visit the [helm on D01](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=1&station=helm),
inspect a [bunk on D11](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=11&station=bunks)
or stand beside a [Goliath on D13](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=13&station=goliath).
**Recenter** returns you to the selected station.
Use WASD to move, drag to look, and use Space and C to move up and down in free fall.
Try a 0.38 g burn. You’ll settle toward the stern. **Return to flight** or Esc closes
the interior and restores the exterior clock rate.

| [Bridge / CIC](views/aboard.jpg) | [Marine quarters](views/aboard-troops.jpg) |
| --- | --- |
| ![Bridge console under thrust](views/aboard.jpg) | ![Inside the Marine quarters](views/aboard-troops.jpg) |

### Who is aboard?

The [simulator manifest](layout.json) puts **562 people** aboard Scirocco.
The 430 crew share the ship with **132 Marines**, including 120 regular Marines and 12 in Force Recon.

- The [official TV breakdown](https://www.youtube.com/watch?v=w6X2deuBi4w&t=46s)
  lists 430 crew and a standard contingent of 120 Marines. Its
  [specification card](https://www.projectrho.com/public_html/rocket/images/spacewarship/expanseScirocco.jpg)
  gives no split between regular and Force Recon Marines. In season two, Bobbie Draper and
  three teammates make up [one Force Recon team in Goliath powered armor](https://propstoreauction.com/lot-details/index/catalog/377/lot/115469/Lot-66-Richard-Travis-Mpho-Koaho-Light-up-Goliath-Suit-and-Powersuit-Body-Torso-with-Cuthbert-s-Helmet).
- Green Ronin’s [*Ships of the Expanse*](https://greenroninstore.com/products/ships-of-the-expanse-pdf-format)
  describes 120 Marines **plus** a Force Recon detachment of unspecified size on pp. 110–113.
  The roleplaying game gives the carrier three 32 m Troika dropships. The Troika entry
  on pp. 113–114 allows 12 armored Recon Marines per craft alongside an unspecified number of regular Marines.

For this model we count Recon separately, as the roleplaying game does. We assign one
four-person team to each of the three [Chariots](index.html#boat), giving Scirocco 12 Recon Marines.
The 20-deck layout and assignments below are our reconstruction.

### Twenty decks under thrust

The bow is overhead. The lift runs aft from D01 to D20.
[Production designer Tony Ianni](https://www.inverse.com/article/27137-the-expanse-ships-design-season-2)
describes Scirocco’s combined operations and flight space. The deck key in
[*Ships of the Expanse*](https://greenroninstore.com/products/ships-of-the-expanse-pdf-format)
puts flight on deck 1, operations on 2–3 and combat information on 4. We group
operations and the CIC in the protected D02 compartment below the flight deck.
The D01 and D02 floor positions of 193 m and 186 m from the stern are our estimates.

| Decks | Spaces and equipment |
| --- | --- |
| D01 | The [flight deck](index.html#plan/D01) has three flight stations, a shared navigation display and eight avionics racks. |
| D02 | The [Bridge / CIC](views/bridge.jpg) houses two plotting tables and 36 consoles below the watch galleries. |
| D03–04 | [Crew quarters](views/quarters.jpg) house 96 people in 24 twin cabins per deck, each with a desk, lockers and a private washroom. |
| D05 | The [R&R lounge](views/lounge.jpg) has a cinema, table tennis, magnetic chess, a reading area and six video booths. |
| D06 | Two serving lines and 30 eight-seat tables in the [chow hall](views/chow.jpg) feed the ship in three sittings. |
| D07 | In the [infirmary](views/medical.jpg), stretcher lanes connect triage to two scanners, two operating rooms and a 16-bed ward with isolation bays. |
| D08 | Two [life support](views/life-support.jpg) equipment lines supply air and water across all 20 decks. |
| D09 | Two [briefing rooms](views/briefing.jpg) share a deck with paired pilot and loadmaster simulators. |
| D10 | The [training deck](views/training.jpg) has six treadmills, six flywheel presses and two padded drill courts. In free fall a runner clips a harness to the side rails. Spare harnesses hang on the racks. |
| D11–12 | The [Marine quarters](views/plan.jpg) house 48 regular Marines on each deck. Each squad shares three cabins, two worktables and equipment lockers. |
| D13 | [Force Recon](index.html#plan/D13) shares the deck with 24 regular Marines. The 12 Recon Marines have an armor shop with two facing rows of six Goliaths. Twelve berths remain spare. |
| D14–18 | [Watch quarters](views/watch.jpg) house 334 crew in triple cabins. Each deck has 72 bunks, with 67 occupied on each of D14–17 and 66 on D18. |
| D19 | The [stores](views/stores.jpg) deck has cold lockers, a cargo crane, roller tracks, workbenches and machine tools. |
| D20 | [Engineering control](views/engineering.jpg) sits above the propellant system. Six crew stations monitor the plant. Guarded walkways lead to four automatic feed pumps. |

On D11–13 each deck has 12 four-person cabins. Every bunk has shoulder and lap belts
so Marines can ride out a hard burn in bed. The three decks have 144 berths in all.

### How life support reaches the ship

[D08](index.html#plan/D08) houses two sets of machinery, one on either side of the lift.
In **Walk**, choose **Air**, **Water** or **Controls** to inspect each stage.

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
thrust frame 39.75 m from the stern, 74.25 m aft of D20. In the [tank cutaway](index.html#section/tanks),
four blue CO₂ tanks extend from 74.2 m to 111.3 m around the power trunk. Each connects to one of the
four feed stations on D20. The smaller outboard vessels with orange bands store deuterium for
the reactor. The ship’s fixed mass includes that fuel. Only CO₂ draw changes tank mass and balance in flight.

| [D05 · Cinema](views/lounge.jpg) | [D10 · Training](views/training.jpg) |
| --- | --- |
| ![Off-duty cinema on the lounge deck](views/lounge.jpg) | ![Slatted treadmills and flywheel presses on the training deck](views/training.jpg) |

### Inside a Chariot

From the [ventral bay](index.html#bay), open the [Chariot cutaway](index.html#boat)
or the [landing scene](index.html#landing). The [TV specification card](https://www.projectrho.com/public_html/rocket/images/spacewarship/expanseScirocco.jpg)
names the three craft **Chariot-type attack dropships**. Each boat in the simulator
measures 20 m from docking seal to nose. In the cutaway, trace the route from the
four flight stations down the ladder and along the troop aisle to the forward airlock.

[Ryan Dening’s season two cutaway](https://deningart.artstation.com/projects/RyJwRm) shows
one cabin wall with five seats down, one folded and two powered suits. We mirrored that wall
to give each boat **12 folding seats for regular Marines and four Goliath clamps for Force Recon**.
With all seats down, three boats could move **48 Marines** in one trip, 36 regular Marines
and 12 in Force Recon. Each boat also has room for four crew.
The length, crew stations and mirrored layout are modeling choices.

The landing scene shows Marines on the lowered ramp and a Goliath in the doorway, inspired by
[North Front Studio’s landing concept](https://images.squarespace-cdn.com/content/v1/52d733b4e4b0c692d7416d9a/1708977474126-MY0XNO0NW4VAYUSBF5GN/NF_scirocco_dropship_03_ext_HR.jpg).
The armor shop, loaded Chariot and landing scene show the same equipment at different stages of a mission.
The landing is a static 3D scene. You can orbit the craft and inspect it from below.

| [Chariot cutaway](index.html#boat) | [Landing](index.html#landing) |
| --- | --- |
| ![Two-level cabin with a forward airlock and ramp](views/boat.jpg) | ![Marines disembarking under lift thrust](views/landing.jpg) |

### Testing a launch in flight

Open **Dropships** in the flight strip or [start at the three bays](http://127.0.0.1:5173/?flight=scirocco&view=dropships).
The live launch is an **uncrewed test**. All 562 people stay on Scirocco.
The panel counts the seats and clamps on the boats still docked.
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
  The main hull tapers from 82.2 m at the chine to about 44 m beneath the command spine.
  The sloping sides of the spine continue that taper to a 20.9 m roof.
- [Pods](index.html#pods) follows the row of six Mosquito breaching pods on the port flank.
  A matching row runs along the starboard side. Both banks sit in wells 1.92 m deep.
  The hatches face 34.6° above horizontal, aligned with the boarding locks behind them.
  The [TV breakdown](https://www.youtube.com/watch?v=w6X2deuBi4w&t=46s) lists twelve pods.
  The simulator leaves their passenger capacity unspecified.
  Open the [troop section](index.html#section/troops) to see the slope across the ship.
- [Dropships](index.html#bay) looks up into the numbered cradles 127.2, 143.1 and 159 m from the stern.
  Choose **Separate dropships** to move all three craft clear of the collars.
  **Return to bay** brings them home. [See the separated craft](views/bay.jpg).
- [Cutaway](index.html#section) opens a [longitudinal section](views/section.jpg).
  Use the centerline labels to locate the decks. Slide the plane through the hull
  or choose **Quarters** for a [transverse section](views/troops.jpg) through the Marine quarters on D11.
  The other presets show the tanks, Recon workshop, crew quarters, bridge and flight deck.
  The annotated centerline cut opens the first row of cabins. Move the slider to cut through their walls.
- [Stern](views/stern.jpg) looks along the four drive axes. The [wireframe](views/wireframe.jpg)
  helps trace the thrust frame into the main hull.
- [Propulsion](index.html#propulsion) shows the four exhaust plumes from coast to 8 g.
  [PDC layout](index.html#pdc) locates all 12 point-defense cannons. Select a marker to inspect its mount.

## Flight model

![Scirocco burning at 0.38 g above Mars in the flight simulator](views/flight.jpg)

The simulator uses **265 m**, the midpoint of the 260–270 m range in the
[alternative ship scales table](https://expanse.fandom.com/wiki/List_of_alternative_ship_scales).
That estimate uses the point-defense cannon frame as a scale reference.
We treat the table’s **88,000 t** estimate as dry mass, including all three boats and twelve pods.

The [TV specification card](https://www.projectrho.com/public_html/rocket/images/spacewarship/expanseScirocco.jpg)
lists 200 × 72 × 70 m and a single railgun on the starboard side of the dorsal hull.
For the [265 m model](model.mjs), we scaled the exterior and breaching pods by 1.325
and kept the Chariots 20 m long. The ship spans 95.4 m across and 96.5 m from the
dorsal cannons to the bay guides. Two railgun turrets sit on the sloping shoulders,
with both barrels parallel to the spine.

[layout.json](layout.json) stores the reference dimensions. The [hull scale](scale.mjs)
applies to the tanks, reactor and docking positions. Occupied decks keep their original
spacing and move 28 m toward the bow. The [deck directory](deckTour.mjs) gives D20 a
position of 114 m from the stern and D01 a position of 193 m.
The model uses +Z toward the bow, +X starboard and +Y dorsal.
The [flight GLB](scirocco.glb) rotates the bow to +Y for the renderer.
Flight loads the interior on boarding. The inspector builds it on the first interior view.

In flight, use **W/S** for pitch, **A/D** for yaw and **Q/E** for roll.

| Component | Modeled load or rating |
| --- | --- |
| Dry ship | 88,000 t including three 300 t dropships and twelve breaching pods of about 138.8 t each |
| People | 430 crew, 120 regular Marines and 12 Force Recon Marines add 56.2 t at 100 kg per person including kit |
| Chilled CO₂ | Four cylindrical tanks, each 37.1 m long with an 8.28125 m radius, hold 31,972.424 t in total |
| Departure mass | 120,028.624 t with full tanks, all personnel and all three dropships aboard |
| Propulsion | Four 2.4 GN drives, 9.6 GN total, 9.275 m nozzle radius, 8 g command limit |
| Power and cooling | One 165 PW fusion reactor and 4,494.4 m² of radiator area |

At departure mass, an 8 g command needs 9.41663 GN of thrust and 158.596 PW in the
[flight model](../../../../src/frontend/features/flight/vehicles.ts).
The tank estimate assumes a bulk density of 1,000 kg/m³.
The [balance calculation](../../../../src/frontend/features/flight/massProperties.ts)
places the occupants of each deck one metre above its floor and excludes spare berths.
Propellant use shifts the center of mass and inertia during flight. The model uses the
fleet’s shared propellant efficiency setting.

Each [test launch](../../../../src/frontend/features/flight/dropshipDynamics.ts) removes
300 t from the carrier and updates its balance and inertia. The boat inherits the velocity
and spin of its berth. Its center starts 39.415 m below the ship’s axis.
Two jets provide 300 kN together for six seconds. If the carrier holds steady,
the boat travels 18 m under thrust and coasts another 30 m in five seconds, covering 48 m in all.
Steering, main thrust and the next launch stay locked for at least 11 seconds.
The boat must also be moving outward and travel more than 46.743 m from its berth.
That leaves room to turn a full boat length clear of the guides.
Flight omits lander fuel use, troop transfer and recovery.
The pods, railguns, launchers and point defenses are visual fittings.

Use the [burn calculator](flight-physics.html#burn) to compare loads after releasing
any combination of boats. It estimates a straight burn from idle, excluding orbital
gravity and steering fuel. The calculator has its own controls and leaves the live flight alone.

### Steering exhaust

Open **Engineering telemetry** during a turn, or try the [steering pulse calculator](flight-physics.html#steering)
for any of the five ships. The readings use the same torque commands as the flight integrator.
The ideal opposed banks cancel linear thrust. Their magnitudes add for propellant and power accounting.
The model omits the extra effort needed to compensate for angled outlets.

At full pitch Scirocco commands two 1 MN banks across 198.75 m, producing 198.75 MN·m.
Roll uses a 73.5375 m separation. At the fictional exhaust speed of 32,000 km/s, a one-second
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
