# Scirocco · Martian assault ship and troop carrier

[Fly from Mars](http://127.0.0.1:5173/?flight=scirocco) with the simulator running, or download
[index.html](index.html) and open it in a WebGL 2 browser. The inspector works offline.
Drag to orbit, scroll or pinch to zoom, and tap an assembly to see its name.
**Wireframe** shows the triangles that form each visible surface.

![Scirocco from below and forward of the port beam](views/overview.jpg)

## A tour from bow to stern

- [Bow](views/bow.jpg) shows five large hatches and five smaller cells beneath the armored brow.
  The dorsal spine carries the ship's markings and two point-defense mounts.
- [Pods](index.html#pods) follows the row of six breaching pods on the port flank.
  The same arrangement runs down the starboard side.
- [Dropships](index.html#bay) looks up into the numbered cradles below the troop decks.
  Choose **Separate dropships** to move all three craft clear of the collars.
  **Return to bay** brings them home. [See the separated craft](views/bay.jpg).
- [Cutaway](index.html#section) opens a [longitudinal section](views/section.jpg).
  Slide the plane through the hull or choose **Troop decks** to see a
  [transverse section](views/troops.jpg) with 48 couches around the central passage.
  The other presets show the propellant tanks, crew quarters and bridge.
- [Stern](views/stern.jpg) looks along the four drive axes. The [wireframe](views/wireframe.jpg)
  helps trace the thrust frame into the main hull.

## Flight model

![Scirocco burning at 0.38 g above Mars in the flight simulator](views/flight.jpg)

The simulation uses a fictional 200 m ship, 71.1 m wide and 70.0 m high with its craft docked.
[layout.json](layout.json) defines the stations used by the viewer and flight model.
Distances are in metres from the stern, with +Z toward the bow, +X starboard and +Y dorsal.
The [flight GLB](scirocco.glb) rotates the bow to +Y for the renderer.
Flight loads the exterior only. The inspector builds the interior on the first cut.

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
The dropships and pods remain docked in flight. Separation is an inspection feature.
The railguns, launchers and point defenses are visual fittings.

The exterior is a procedural model built from the supplied MCRN Scirocco 32 references,
including North Front Studio's concept and turnaround drawings for Alcon Entertainment
and Paul Kiesling's renders. The inspector and screenshots are rendered from the model.

## Rebuild and check

Install the root npm dependencies and Playwright Chromium. Run these commands from this directory.

```sh
node build.mjs
node --test export.test.mjs
node previews.mjs --write
node ../battlecruiser-precursor/profiles.mjs scirocco
```

Omit `--write` to exercise the inspector without replacing the stills.
From the repository root, run `npm test -- src/frontend/features/flight` for the flight model
and `npm run test:browser -- tests/browser/fleet.spec.ts --project=chromium` for the fleet picker.
