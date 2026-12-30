# Mars Precursor · Shipyard

Open the [3D explorer](index.html) in a WebGL 2 browser, or choose **Mars precursor explorer** in the simulator’s Fleet menu. The standalone HTML works offline. The [mission plan](../../../../docs/designs/mars-precursor/README.md) explains the flight sequence and mass allocations.

![T1 and the two communications sites at Arcadia Planitia](views/arcadia.jpg)

## Walk the site

1. Select **Show touchdown**, **Open lander**, then **Set up stations**. These are three assembly states. The first shift shows representative machines from a 26-robot manifest.
2. Select hardware on the surface or use the category menus. Drag to orbit, scroll or pinch to zoom. On individual models, right-drag to pan and rotate underneath to inspect the engines. Home resets the camera. Escape returns to the last surface view.
3. Inspect either chemical ship’s bay, fold the lander, unhitch the hauler or spin the aerial scout’s rotors. Use the download button for a binary glTF of the current assembly. Each export preserves named parts, materials and textures. It omits the landscape, lights and interface. The rotors export at rest.
4. Visit the [construction site](index.html#works). The 3 × 3 m paving trial tests a small area. A full landing field would need further design and testing.

![Robot workshop, unoccupied room and paving trial](views/works.jpg)

## Hardware

| Phase | Models |
| --- | --- |
| Survey | [O1 mapping orbiter](views/orbiter.jpg), [six-wheel rover](views/survey.jpg) |
| First transport | [T1 stowed](views/lander-alternate.jpg) and [deployed](views/lander.jpg), [aerial scout](views/flyer.jpg), [biped](views/biped.jpg), [micro rover](views/micro.jpg), [service hauler](views/hauler.jpg) |
| Power and communications | [UHF relay](views/primary.jpg), [X-band terminal](views/backup.jpg), [solar blankets](views/solar.jpg) |
| Chemical freight | [U-01 utility ship](views/utility.jpg), [D-01 drone carrier](views/carrier.jpg) |
| Construction | [Drum excavator](views/excavator.jpg), [grading roller](views/roller.jpg), [ranging beacon](views/beacon.jpg), [depot](views/depot.jpg), [expandable room](views/room.jpg), [paving trial](views/pad.jpg) |
| Later orbital service | [Thermal](views/thermal.jpg) and [electric](views/electric.jpg) nuclear pusher concepts |

![D-01 open freight bay](views/carrier-bay.jpg)

The viewer uses metres and positive Y up. Geography, packaging and deployment are illustrative. Masses and capacities come from the planning study. These models have no flight, plume, construction or autonomy simulation. The later pushers stay in orbit.

## Development

From this directory with repository dependencies installed, run `node --test model.test.mjs` and `node build.mjs`. Commit the rebuilt `index.html` with source changes. The production build copies that standalone file to `shipyard/precursor/`. The repository’s Chromium tests in `tests/browser/fleet.spec.ts` cover Fleet access, deployment and cargo controls.
