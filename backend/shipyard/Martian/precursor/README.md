# Mars Precursor · Shipyard

[3D explorer](index.html) · [Deployment demo](deployment.mp4) · [Screenshot gallery](gallery.html) · [Mission report](../../../../docs/designs/mars-precursor/Mars-precursor.pdf) · [Freight workbook](../../../../docs/designs/mars-precursor/Mars-freight.xlsx)

## Open in Microsoft Edge

Use the local files from this directory. In Edge, press **Ctrl+O** and open **index.html**. In the Windows bundle, extract the entire folder and open **Mars-Precursor.html**. The 3D model runs offline with WebGL 2. No extension or server is required. GitHub’s source preview and the **viewer.html** build template do not launch the explorer.

Keep **gallery.html**, **views** and **deployment.mp4** together with the explorer. Use the picture icon for all 50 views. Select a picture for the full-size JPEG or choose **Open in 3D** for the pictured configuration. The gallery and movie also work without WebGL. In the simulator, choose **Mars precursor explorer** in the Fleet menu.

**Play demo** runs a 38-second sequence in the same 3D environment. Drag the timeline to inspect a step, use the arrow keys for one-second steps, and press Escape to return. In the explorer, drag to orbit, pinch or scroll to zoom, and select a model for an isolated view. Right-drag to pan, press Home to reset, or download the current state as GLB.

![The first working shift at Arcadia Planitia](views/arcadia.jpg)

## Landing and terrain

**Terrain** opens six daylight viewpoints with no equipment in frame. The 2560 × 1440 landscape images show wind ripples, dark rock fragments, low ridges and haze. One lighting setup keeps the sky, hardware, terrain and shadows consistent. These are generated scenes at a candidate landing site. The rocks are stationary. There is no pebble collision or soil simulation.

![Wheel-height view of sand and gravel](views/wheel.jpg)

The [Mars 2020 descent stage](https://www.jpl.nasa.gov/images/pia23886-perseverance-rover-gets-in-launch-shape/) informed T1’s exposed struts, foil blankets, engine plumbing and bell openings. In [NASA’s landing footage](https://science.nasa.gov/resource/perseverance-rovers-descent-and-touchdown-on-mars-onboard-camera-views/), moving dust is a strong cue for thrust. At four seconds in our demo, eight engines brake T1. The exhaust fades at touchdown and the dust settles. T1 keeps its own legs and cargo lifts. The animation leaves the gear more visible for inspection and uses no fluid or thrust solver.

![The T1 descent over the plain](views/demo-2.jpg)

## Which robots can reach Earth?

Each R1 has its own UHF antenna for the two O1 orbiters and a steerable X-band antenna for scheduled direct Earth contact. A low-gain X-band antenna can receive recovery commands. All ten R2 micro rovers and the other 16 T1 robots use local links to either T1-P or T1-B. The latter can send short emergency reports directly to Earth. Heavy work sites use their own gateways. The [communications plan](../../../../docs/designs/mars-precursor/transport/rover-links.md) describes contact limits and outages. The explorer shows the hardware and routes without simulating traffic.

![R1-B survey rover with the sensor mast and communications hardware](views/survey-alternate.jpg)

## What flies first

1. Two O1 survey orbiters map the candidate sites and test both relay paths.
2. Separate deliveries put one roughly one-tonne R1 rover at each of two approaches. Wheel current, odometry and camera motion help identify lost traction. If one vehicle bogs down, stop it, record the suspect ground and send its partner **around** that patch. [Spirit’s drive failure and entrapment](https://science.nasa.gov/mission/mer-spirit/) illustrate two distinct failure modes.
3. **T1 is the first equipment lander.** The two lift trays are independent. The second carries a direct Earth radio in place of the first tray’s orbiter relay.

| Removable payload | Per tray | T1 total | Total mass |
| --- | ---: | ---: | ---: |
| Biped technicians with cradles | 2 | 4 | 600 kg |
| Service haulers | 2 | 4 | 400 kg |
| Micro rovers for ground checks | 5 | 10 | 200 kg |
| Helicopters for aerial scouting | 4 | 8 | 160 kg |
| Sheltered radio stations | 1 | 2 | 340 kg |
| Solar kits with frames and storage | 2 | 4 | 500 kg |
| Tool cases and spares | 1 | 2 | 60 kg |
| **Total** | **1,130 kg** | **26 robots** | **2,260 kg** |

This leaves **240 kg** of the 2,500 kg removable allowance. The separate 460 kg estimate covers startup batteries, solar wings and handling equipment. T1's working allocation including those items is 2,720 kg. Later chemical flights deliver another 240 machines. The [campaign](../../../../docs/designs/mars-precursor/transport/campaign.md) totals **268 surface robots** across 12 Mars-bound spacecraft. The thermal and electric pushers are separate later orbital concepts.

## The first shift

Only the working team is outside. The deployed view shows two technicians with the other pair stowed. One helicopter flies at a time. The full-size reconnaissance rovers return after landing. Both radio stations can start without a biped. Each gets two raised 20 m² blankets and 10 kWh of nominal storage.

![Array supports, anchors and protected battery sleds](views/solar.jpg)

The technician’s shell, visor and hands draw on Tesla’s [Optimus body](https://ir.tesla.com/_flysystem/s3/sec/000162828024032603/tsla-20240723-gen.pdf#page=21) and [hand](https://ir.tesla.com/_flysystem/s3/sec/000162828024043432/tsla-20241023-gen.pdf#page=21) photographs. Choose **Equip rock pick** on the technician or **Unhitch sled** and **Deploy rock tool** on the hauler. The pick and guarded hammer are modeled in their working positions. Paired carrying requires load-sharing tests. The study retains a 2 kg individual trial limit.

![Biped technician with a geology pick](views/biped-alternate.jpg)

## Construction and storm protection

At the second site, select **Seal depot** to close both ends. The skirt, guided curtains and latches are intended to limit windblown dust in an unpressurized bay. The paving sequence illustrates a removable placement rail setting rows of six tiles on three compacted layers. The 3 × 3 m trial is too small for a landing.

![The closed service depot beside the paving trial](views/works-alternate.jpg)

## What the viewer represents

The models use metres and positive Y up. GLBs retain named parts, finishes and textures, with the rotors at rest. The landscape and lights belong to the viewer. The procedural terrain represents a candidate site. Distances are compressed for viewing. The timeline cuts between phases and uses illustrative motion. The lander, rover autonomy, lifting clearances, frame mass, power production and storm seals still need engineering tests. See [study limits](../../../../docs/designs/mars-precursor/README.md).

## Development

From this directory with repository dependencies installed, run `node --test *.test.mjs` and `node build.mjs`. Commit the regenerated `index.html` with source changes. Vite copies the viewer, gallery, screenshots and movie to `shipyard/precursor/`. Chromium tests in `tests/browser/fleet.spec.ts` and `tests/browser/precursor-gallery.spec.ts` exercise Fleet access, mobile controls, tool changes, deployment playback and seeking. Use `index.html?demo=14&paused` to inspect the micro rover rollout.
