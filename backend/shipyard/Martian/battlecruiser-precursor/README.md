# Pavonis

Pavonis is a working name for a Martian battlecruiser designed 20 years before
[Arsia](../battlecruiser-heavy-v3/README.md). At 463 m from exhaust rims to bow,
it is 100 m shorter. Four drives retain the X layout around the keel. A pair
of fixed rails sit in channels under the bow armor, with the muzzles set
back over 12 m from the nose.

![Pavonis with four short drive pods and an armored forebody](views/quarter.jpg)

## Fly Pavonis

Run `npm run dev:full` from the repository root and open
[Pavonis in Mars orbit](http://127.0.0.1:5173/?flight=pavonis) or choose
**Solar System → Spacecraft flight → Fly Pavonis**. Select **0.38 g** to start
a burn and **Aft view** to see all four drives. **Reset orbit** keeps Pavonis
selected. **End flight** returns to the ship selector.

![Pavonis firing its four drives over Mars at 0.38 g](views/flight.jpg)

The flight model uses the hull length and four nozzle positions from the
shipyard. The other ratings are fictional estimates. At equal average density,
scaling Arsia’s dry mass and water capacity by (463/563)³ gives about 150,169 t
dry and 84,933 t of water. The model assumes 1,224 crew and 20% less thrust
and reactor power per tonne of dry mass, with a 12 g command limit.
Boarding and the Kite hangar are exclusive to Arsia.

## Inspect the ship

Choose **Inspect Pavonis in 3D** during either flight or open the local
[index.html](index.html) directly in a WebGL 2 browser. The file works offline.

Drag to orbit, scroll to zoom, or click an assembly to identify it. **Reset**
returns to the selected view. **Rail bays** looks down into the two channels,
and **Stern** shows the four exhausts. **Compare Arsia** displays both models
in orthographic projection at one scale, aligned at the exhaust rims.

![Pavonis and Arsia at the same scale](views/comparison.jpg)

[Rail recesses](views/rails.jpg) · [Stern](views/stern.jpg) · [Downloadable model](pavonis.glb)

The GLB stores the named assemblies, material colors and armor UVs in metres
with the bow along +Y. The viewer adds procedural plating, lights and shadows.
In the source model +Z points to the bow and Z = 0 runs through the nozzle rims.

## Regenerate and check

Run these commands from the repository root. The comparison renderer reads
the checked-in Arsia GLB and the current Pavonis geometry. Rebuild the page
after generating the comparison so it embeds the updated image.

```sh
npm ci
npx playwright install chromium
cd backend/shipyard/Martian/battlecruiser-precursor
node compare.mjs
node build.mjs
node --test export.test.mjs
node previews.mjs
```

The last command exercises the local page offline, checks navigation and
part selection, and captures the overview, rail bays and stern.
