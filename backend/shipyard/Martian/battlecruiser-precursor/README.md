# Pavonis and Ascraeus

These two Martian designs predate [Arsia](../battlecruiser-heavy-v3/README.md)
by 20 years. Both measure 463 m from exhaust rims to bow, 100 m shorter than
Arsia. Four drives form an X around the keel. Two struts on each shoulder
carry a long armored [side pod](views/pods.jpg) clear of the hull. The pods
have no launchers.

## Pavonis

The battlecruiser keeps its original forebody. A pair of fixed rails sit
in channels under the bow armor, with the muzzles set back over 12 m from
the nose.

![Pavonis with two armored side pods and recessed rails](views/quarter.jpg)

[Rail recesses](views/rails.jpg) · [Stern](views/stern.jpg) · [Pavonis GLB](pavonis.glb)

## Ascraeus

The battleship shares the keel, drive layout and pods. Eight recessed
missile tubes occupy the gap between a broad upper bow and a narrower
lower jaw. Three triple light railgun turrets step up toward the bridge,
each 20 m higher than the one ahead. A fourth triple mount covers the
underside. A 30 × 16 m section of deck behind the upper battery stays
clear for future changes. The weapons are modeled for inspection only.

![Ascraeus showing the stepped battery, bow and side pods](views/ascraeus.jpg)

[Dorsal battery](views/battery.jpg) · [Ascraeus GLB](ascraeus.glb)

## Fly either ship

Run `npm run dev:full` from the repository root. Open the
[Martian fleet](http://127.0.0.1:5173/?flight=fleet) to search, or launch
[Pavonis](http://127.0.0.1:5173/?flight=pavonis) or
[Ascraeus](http://127.0.0.1:5173/?flight=ascraeus) directly. Choose **0.38 g**
to start a burn and **Aft view** to see all four drives.
**Switch ship** opens the fleet while you fly. Selecting a different hull
starts a fresh Mars orbit. **End flight** returns to the full list.

![Ascraeus in flight with the ship selector open](views/fleet.jpg)

[Pavonis over Mars at 0.38 g](views/flight.jpg)

### Flight assumptions

The flight model uses the hull length and nozzle positions from the shipyard.
Other ratings are fictional estimates. Pavonis scales Arsia’s dry mass and
water capacity by (463/563)³, with 20% less thrust and reactor power per
tonne of dry mass. Ascraeus retains the same plant and tankage as Pavonis.
Its extra armor and turrets add an estimated 20% to dry mass and inertia,
with unchanged balance.

| Ship | Dry mass | Water propellant | Crew | Command limit |
| --- | ---: | ---: | ---: | ---: |
| Pavonis | 150,169 t | 84,933 t | 1,224 | 12 g |
| Ascraeus | 180,203 t | 84,933 t | 1,224 | 10 g |

The drives and steering jets consume water as reaction mass. Reactor
power is modeled separately. Boarding, the Kite hangar and the firing
range are exclusive to Arsia.

## Inspect the ships

Open the matching **Inspect in 3D** link from the fleet or open
[index.html](index.html) directly in a WebGL 2 browser. The page works
offline. Switch hulls at the top, drag to orbit, scroll to zoom or
click an assembly to identify it. **Reset** restores the selected view.

On Pavonis, choose **Rail bays** to look down the channels or **Compare
Arsia** for a same-scale view aligned at the exhaust rims. On Ascraeus,
choose **Battery**, **Ventral turret** or **Bow** to inspect the armament.

![Pavonis and Arsia at the same scale](views/comparison.jpg)

The GLBs store the named assemblies, material colors and armor UVs in metres
with the bow along +Y. The viewer adds procedural plating, lights and shadows.
In the source model +Z points to the bow and Z = 0 runs through the nozzle rims.

## Regenerate and check

Run these commands from the repository root. Build the comparison before
the page so it embeds the current image.

```sh
npm ci
npx playwright install chromium
cd backend/shipyard/Martian/battlecruiser-precursor
node compare.mjs
node build.mjs
node --test export.test.mjs
node profiles.mjs
node previews.mjs
```

The last two commands render the flight cards and shipyard views and check
offline navigation and part selection. The flight screenshots come from
the running simulation.
