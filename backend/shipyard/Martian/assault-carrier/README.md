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
Use WASD to move, drag to look, and use Space and C to move up and down in free fall.
Try a 0.38 g burn. You’ll settle toward the stern. **Return to flight** or Esc closes
the interior and restores the exterior clock rate.

| [Bridge](views/aboard.jpg) | [Troop deck](views/aboard-troops.jpg) |
| --- | --- |
| ![Bridge console under thrust](views/aboard.jpg) | ![Row of troop couches](views/aboard-troops.jpg) |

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

The simulation uses a fictional 200 m ship, 71.8 m wide and 69.9 m high with its craft docked.
Both railgun bearings sit square to the sloping upper flanks, with the barrels parallel to the spine.
[layout.json](layout.json) defines the stations used by the viewer and flight model.
Distances are in metres from the stern, with +Z toward the bow, +X starboard and +Y dorsal.
The [flight GLB](scirocco.glb) rotates the bow to +Y for the renderer.
Flight loads the interior on boarding. The inspector builds it on the first interior view.

In flight, use **W/S** for pitch, **A/D** for yaw and **Q/E** for roll.
Watch the angled bow outlets and drive housings as the steering jets start and brake each turn.

| Component | Modeled load or rating |
| --- | --- |
| Dry ship | 26,000 t including three 300 t dropships and twelve 40 t pods |
| People | 96 crew on two decks and 384 marines on eight decks, 100 kg per person including kit |
| Chilled CO₂ | Four cylindrical tanks, each 28 m long with a 6.25 m radius, about 13,744 t total |
| Departure mass | About 39,792 t with full tanks and all personnel aboard |
| Propulsion | Four 800 MN drives, 7 m nozzle radius, 8 g command limit |

These dimensions, masses, deck plans and ratings are simulation estimates. The model uses
the fleet's shared propellant efficiency setting. A dry mass estimate for each major assembly
sets the center of mass and inertia. Propellant use shifts both during flight.
Each release removes 300 t from the carrier and updates its balance and inertia.
The boat inherits the velocity and spin of its berth. Its jets provide an estimated
300 kN for six seconds, then it coasts under gravity. Steering and main thrust
stay locked for at least ten seconds and until the boat clears the hull.
All personnel stay aboard. Lander fuel use, troop transfer and recovery are unmodeled.
The pods, railguns, launchers and point defenses are visual fittings.

Use the [burn calculator](flight-physics.html#burn) to compare loads after releasing
any combination of boats. It estimates a straight burn from idle, excluding orbital
gravity and steering fuel. The calculator has its own controls and leaves the live flight alone.

The exterior is a procedural model built from the supplied MCRN Scirocco 32 references,
including North Front Studio's turnaround drawings for Alcon Entertainment and
[Paul Kiesling’s reconstruction](https://www.artstation.com/artwork/Qn3oN8).
[Ryan Dening’s concept art](https://deningart.artstation.com/projects/RyJwRm) covers the ship and dropship.
The bridge lighting draws on [Lee Fitzgerald’s command-deck notes](https://leefitzgerald.artstation.com/projects/Z5Lg41).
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
