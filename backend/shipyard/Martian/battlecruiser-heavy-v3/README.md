# Hyperion · Martian battlecruiser Heavy V3

Open [index.html](index.html) locally in a WebGL 2 browser. The viewer, inspector and plans work offline. Keep the directory together so their links resolve.

The [bow view](index.html#bow), [parts inspector](views/shipyard.html) and downloadable models show the **70 m tower** and raised prow. The static exterior renders and layout sheets linked below predate the refit. Use the [current dimensions](#arrangement) for measurements.

- [Gunnery range](range.html) lets you fire both main batteries and inspect armour damage. [Rails](range.html#rails) shows the two-second charge at normal speed.
- [Range and accuracy](range.html#accuracy) compares three speeds and shows the effect of angular scatter. The [2126 study](arsia-2126.html) includes measured benchmarks and the calculations behind the display.
- [Point defence exercise](range.html#defence) sends a missile and a small ship toward the bow. Watch the shield mounts wait for a clear line past the main battery.
- [Stern refit at the same scale](views/drive-refit.png) compares the new drive length, casing taper and hangar placement.
- [Stern and bow at the same scale](views/hyperion-ends.webp) show the four wraparound covers and their sealed arm sockets. Open [Stern on coast](index.html#stern-coast) to see the retaining ring around the reactor cover.
- [Nacelle](index.html#nacelle) shows how the outer cheek plates return over the sealed casing. Select **Coast** to see the bell. Compare the [aft quarter](views/hyperion-quarter.webp) and [ventral quarter](views/hyperion-ventral.webp).
- [Ports at night](index.html#ports-night) frames the docking lights and shoulder banks. **Night** stays on as you change exterior views. Use [Nacelle at night](index.html#nacelle-night) to follow the lights along the orange strips.
- [GLB](models/battlecruiser-heavy-v3.glb) includes materials and named components. Its root turns the keel upright for glTF.
- [OBJ](models/battlecruiser-heavy-v3.obj) has one group per part copy in the simulator's body frame. Coordinates are in metres, with the nozzle plane at zero and the bow at +Z.
- [Parts inspector](views/shipyard.html) shows the solids and mass estimates. Open [Cutaway](views/shipyard.html#stack), choose **Lengthwise** or **Across** and drag the slider to move the section plane. Press P to hide or restore the panels.
- [Deck stack](index.html#stack) shows all 32 levels. Choose a floor in [Deck plan](index.html#plan) and select **Open deck drawing** for its labelled sheet. [Deck 16](plans/deck-16.svg) shows the catwalks around the CIC in the [command hall](#command-hall).
- [Aft view at 1 g](views/flight-exhaust.png) shows all four drives from behind. Open [Stern](index.html#stern) and switch between **Coast** and a burn to compare the exhaust at different settings.
- Compare [one hour at 15 g](views/flight-burn.png) with [190 seconds on coast](views/flight-coast.png). Both views use the flight renderer with fixed inspection lights. The emitter panels cool gradually after cutoff, while the steering jets respond to the direction of the commanded torque.
- [Bow](index.html#bow) looks straight into the six launch cells. [Forecastle](index.html#forecastle) shows how their carrier sits inside the raised rim above the sensor trunk and the lower jaw.
- [Ventral](index.html#ventral) looks up at the closed hangar with the bow to the right. Select **Ventral** again to reset the angle and zoom. [Profile](index.html#side) gives the corresponding side elevation. Compare [both hull lengths](views/profile-comparison.png).
- [Underbow](index.html#underbow) shows both railgun housings and the overhang. [Sensors](index.html#instruments) looks straight up at the [coolant and antenna array](views/bow-underside.png). Click any part to identify it.
- Compare the [sensor rack before and after](views/sensor-comparison.png). The [side view](views/bow-profile.png) shows the 4.86 m lift behind the orange guard. The [underside elevation](views/bow-ventral.png) shows the array between the main batteries.
- [Rear hangar](views/rear-hangar.png) and [interior](views/hangar-interior.png) show the rectangular entrance between the drive nacelles.
- [Kite](views/kite.png) shows the corvette from five directions and in section. In the separate [Kite GLB](models/kite-corvette.glb), hide **Ventral armour** to expose **Ten pressure decks**.
- [Forward point defence](index.html#forward) shows the eight new PDCs from the bow. [Inspect a 40 mm mount](index.html#pdc-close) or watch the [burst preview](views/pdc-burst.webm).
- [Overview](views/overview.png), [deck stack](views/stack.png) and [drive view](views/propulsion.png) show the interactive design.

## Gunnery range

Open **Range** in the shipyard or **Railgun practice range** in the flight panel. The range loads a separate copy of the 563 m model with its own clock. Resetting the exercise leaves the flight session alone.

Open [Range and accuracy](range.html#accuracy) for the **25 km/s** battery. Choose **Compare 2126 scenarios** to vary the assumed scatter for the selected drone. The comparison leaves the active exercise unchanged.

To see the limits in sequence, select **Vega** and use **Move targets farther**. This adds distance to the original track. At **+500 km**, the ship loses the track. At **+240 km**, it can track Vega beyond the ten-second flight window. At **+100 km**, manual fire becomes available once locked. Enable **Automatic fire** here to see **Low confidence**. Return to **+0 km** to let the selected battery fire. It waits for the previous shot at Vega to resolve before repeating. Reset restores manual control.

[![Range display for Echo with the automatic threshold, travel cap and tracking limit](views/range-accuracy.png)](range.html#accuracy)

1. Choose **Starboard** or **Port** and a drone. The cyan corners show its current position. The orange diamond shows the predicted meeting point. Switch off **Predict target motion** to track the current position and see how the drone can move clear before the round arrives.
2. When the display reads **Locked** and **Ready**, press **Fire** or focus the scene and press **Space**. **Target** follows the drone. Three hits disable it. Choose **Replace disabled drone** to continue without resetting the tally or replenishing ammunition.
3. Select **Feed** and **¼×** to inspect the cutaway. The carriage recoils, the sled takes the next round from the rack and the chamber closes. After the twelfth shot a fresh cassette slides in from the ship. The other battery can fire while this one reloads. Changing targets leaves a shot already in progress on its original heading.
4. Choose **Profile** for a bow-up view of the whole mount. [Rails](range.html#rails) selects **1×** and looks along the slot. Choose [Show inner face](range.html#inner-rails) to inspect the reverse side of the same barrel, even mid-charge. Press **Fire** to see the [charge and launch sequence](views/range-discharge.webm). Violet arcs build on both faces for two seconds, then go dark before the jacket moves. The carriage travels 1.5 m aft over the 0.05 s launch stroke and returns over the next second. The lower-left readout tracks its movement. Select **¼×** for slow motion. A separate pale flash marks muzzle exit. **Muzzle** switches to **¼×** and follows a shot as it leaves the ribbed channel. Press **Pause** to inspect the intact jacket or **1×** to restore normal speed.
5. Choose **Kinetic hit** or **Missile blast** to compare two preset strikes on the starboard belt. To pick a different site, tap a fixed surface in **Overview** or **Hull** first. The orange ring marks the site for the next strike. **Repeat at last impact** follows that point as the ship moves. On the starboard belt three kinetic hits buckle, crack and breach the plating. Two missile hits open a wider hole. Thin covers may fail immediately. Tap empty space to clear it. Drag to orbit or scroll to zoom. **Pause** freezes the action while the camera remains usable. **Reset** repairs the hull and drones, refills both batteries and clears the ship’s drift.

[Battery view](views/range-battery.png) · [Feed cutaway](views/range-feed.png) · [Port profile](views/range-profile.png) · [Ribbed channel](views/range-muzzle.png) · [Jacket in flight](views/range-flight.png) · [Hull response](views/range-impact.png) · [Armour failure and subsystem plan](damage-model.md)

Each turret starts with **12 rounds** including the chamber, plus **960 in reserve** for that side. The 406.4 mm dart and its fitted jacket travel together. The [design review](range-design.md) explains the estimate, what the animation represents and how to inspect the transfer.

The exercise uses invented training rounds, a 5.30 s trigger-to-ready cycle and three scripted flight paths. A full cassette exchange adds 4 s. The computer previews those paths on the simulation clock, including the interval between trigger and exit. It checks the mount arc and tracks the aim error. The simulation advances in steps of at most 1/120 s and checks the entire path of each round against moving spherical drone volumes.

The ship uses the dry centre and inertia tensor from [flight.json](flight.json), with the rounds included in translational mass. Firing removes one round and transfers recoil to the ship. Incoming impacts also change linear and angular momentum. The dry tensor and centre stay fixed as the racks empty. The exercise omits orbital gravity, drive thrust and propellant motion. The damage presets illustrate shape and impulse. They do not predict material failure or alter flight systems.

## Arrangement

Hyperion measures **563 m** from the nozzle exits to the highest mast. The supplied elevations informed the split bow, paired broadside mounts, recessed aft hangar and four corner nacelles. The [armoured shoulders](views/shoulders.png) fill the space from each nacelle to the keel. Surface colour, normal and roughness maps give the plates, vents and orange bands their finish. The layout and machinery are design estimates.

The extra 10 m are in the upper forecastle ahead of the shorter recovery lip. The solid sensor trunk carries three axial and two transverse coolant vessels, their return lines and the instrument spars. Only the downward-facing service area is exposed. The paired battery housings have recessed pivot faces and finned cooling bands. These parts are fixed in the flight model. The [flight manifest](flight.json) places the dry centre of mass 219.55 m forward of the nozzle plane and 0.6 mm from the drive axis.

At the railgun pivot, 374.5 m forward of the nozzle plane, the bare armoured tower measures **70 m wide × 70 m high**. Each 45° corner cuts back 9 m along both adjoining sides, leaving **52 m of flat armour** on each of the four main faces.

| Section at the railgun pivot | Width | Height |
| --- | ---: | ---: |
| Pressure vessel, outside skin | 56.06 m | 56.06 m |
| Bare tower armour | 70 m | 70 m |
| With docking trunks, fittings and both guns at rest | 121.07 m | 93.80 m |

The tower keeps its 70 m span from 290.1 m to 415.6 m forward of the nozzles. The 9 m corner cuts run from 326.1 m to the forward taper at 415.6 m. Farther aft, the cuts deepen to clear the [braking exhaust](#shoulder-brake-design). The gun bearings and docking rings stay at their original radii. The wider pressure vessel fits inside the tapered armour. All 32 decks stay at their original heights and the aft hangar retains its original clearances.

In the [bow view](index.html#bow), the upper rim rises **44.01 m above the drive axis**, about 9 m above the tower flat. The ridge on the roof reaches 45.45 m. A separate launch carrier sits inside the rim. It tapers from 37.8 m wide at its base to 25.5 m at its top.

The carrier ends 37.35 m above the axis, **6.66 m below the top of the rim**. A 1.97 m strip of dark backing separates it from two recessed slats under the roof. The six launch cells have **6.2 m bores** in two rows of three. Their centres are 9 m apart across each row and 11.25 m apart vertically.

The aft collar joins the tower to the 67.5 m reactor trunk. A short 78.75 m section steps out to meet the 92.25 m hangar shell. These spans exclude fittings and apply to both height and width. The historical [before](views/trunk-before.png) and [after](views/trunk-after.png) cutaways document the earlier trunk refit.

In the supplied three-view drawing the nozzle-to-mast distance spans about 1,150 pixels. The central strip between the nacelles spans about 116 pixels, or about 54 m at the original 538 m scale. At the stern, the hangar shell has **54 m wide flats**. The inner edges of the nacelle shells are **54.45 m apart** along their straight run. Extending the four drives 15 m aft places the central stern face **45 m** forward of the nozzle plane. The railguns and lower bow retain their positions relative to that face.

The hull finish uses keyed joints, recessed fasteners, removable service covers and edge wear. The four nacelles carry radiator headers with feed and return lines, isolation fittings and 24 lateral jet throats in eight opposing banks. The shoulders protect CO₂ transfer lines. The ventral hatch has fixed jamb seals, access covers and approach markings. Two HYPERION stencils identify the ship from either flank. The simulation tracks total steering torque, propellant use and heat for these systems. Individual valves and latches are fixed fittings.

Each [nacelle](views/nacelle.png) has two layers. The tapered inner casing closes all the way around the engine. The V-shaped outer armour rolls past both shoulders and wraps most of the way around the casing. It leaves the nozzle exposed aft. At the other end, the arm passes through a stepped collar with two white lights on each side. The bulkhead behind the lights closes the recess.

Two radiator fins rise from the outer ridge. Staggered cheek plates and separate orange vent covers follow the taper. The thermal model counts the projected radiator area once. The enclosure adds no tank capacity.

The [stern](views/stern-coast.png) has a continuous titanium hoop around the octagonal plate, with diagonal anchors, paired straps and eight probes. The armour, hoop and supports contribute to the flight inertia. The [314 exterior lights](views/ports-night.png) and their fittings are visual details in the GLB, yard and range. Flight and the yard also render a glow that the hull can block.

The [Donnager end-view diagram](views/donnager-launch-layout.svg) shows the likely launch openings in the reference. Six face forward above the bow split. Eight face aft in four pairs around the centre cover. The exterior views do not establish the magazine layout. On Hyperion the six bow cells are modelled and the four aft pairs remain service sockets.

The supplied views, [Gautam Singh’s Season 1 model](https://gautamsingh.artstation.com/projects/ZyEXR) and [SYFY’s concept gallery](https://www.syfy.com/the-expanse/season-1/blogs/the-expanse-concept-art-gallery) informed the layered profile. Dimensions and lighting placement are estimates fitted to Hyperion.

Each pressure deck spans **56 × 56 m** inside the hull. The four long walls measure 38 m apiece. At each corner a 9 m setback on both axes leaves a short diagonal wall 12.73 m long. This gives a gross area of 2,974 m² per level before subtracting lift wells and other openings. The 30 mm pressure skin encloses 32 decks between 296 m and 408 m above the nozzle plane. Deck 01 is forward and Deck 32 aft. The floors run perpendicular to the thrust axis at 3.5 m spacing. The offline drawings give the base of each 0.16 m slab. The flight display gives the height of its walking surface.

Two lift shafts run through all 32 decks, centred 26.1 m to either side of the thrust axis. Both doors face inwards, 24.5 m from the axis. On the 29 decks with eight sectors, a level aisle connects sectors A and E. On Deck 17 it splits around medical receiving. The six remaining sectors extend inward to two straight rows of three hatches, 8.4 m apart. The perimeter walk passes in front of each lift. On Decks 14–16 each lift opens onto a landing at one end of the protected hall.

Each of the ten quarters decks has 68 triple bunks, giving 2,040 berths including Marines and reconnaissance personnel.

| Decks | Use |
| --- | --- |
| 01–03 | Sensors and navigation |
| 04–07 | Flight operations |
| 08–11 | Crew quarters |
| 12–13 | Galley and mess |
| [14](plans/deck-14.svg) | Intelligence gallery |
| [15](plans/deck-15.svg) | Gunnery and GNC (guidance, navigation and control) |
| [16](plans/deck-16.svg) | Combat information center (CIC) |
| [17](plans/deck-17.svg) | Medical and triage, with receiving below the CIC |
| 18–23 | Crew quarters |
| 24–26 | Life support |
| 27–29 | Fabrication and repair |
| 30–32 | Hangar support |

## Command hall

Run `npm run dev:full` from the repository root and [board Deck 16](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=16). You start on the platform at lift B. Hold **W** to cross the 8.30 m grated bridge. Continue straight across the landing into the three-bay vestibule, the **only entrance to the CIC**. Inside, the aisle between four crash chairs ends at two pale recesses in the sealed rear wall.

[![The grated bridge from lift B leads to the CIC vestibule on Deck 16](views/cic-axis.jpg)](views/cic-axis.jpg)

To reach **lift A**, return through the vestibule and turn either way on the landing. Follow the side catwalk past the CIC, then turn inwards on the far landing. Both lifts are accessible from outside the room. The doors are fixed in the walk view. Use the deck selector to change levels.

[Vestibule entrance](views/cic-entry.jpg) · [Sealed rear wall](views/cic-watch.jpg) · [Looking back towards lift B](views/cic-exit.jpg)

### Above and below the bridge

Look up from the bridge to see [GNC and Gunnery](views/cic-atrium.jpg). On [Deck 15](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=15), turn right at the first crossing. GNC is on your left. Past its door, turn left onto the centre bridge. Turn right onto the short spur for Gunnery, or continue to the far crossing and turn left, then right for lift A. To start at either door, choose **GNC hatch** or **Gunnery hatch**.

On [Deck 14](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=14), follow the bridge to the Intelligence balcony and turn left to look down into the hall.

Look down from the Deck 16 approach for the orange-red lights over [two hatches below the CIC entrance](views/cic-hatches.jpg). On [Deck 17](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=17), choose **Left hatch** or **Right hatch**. Both open into [one medical receiving room](views/cic-receiving.jpg). Walk in through one door and out through the other. The side aisles connect all eight medical sectors, including triage in sector A, and both lifts.

### Plan and section

Open [Command block](index.html#command) to see the three protected levels together. Select Deck 15 and then 16 to lift away the upper walkways. [CIC](index.html#cic) isolates the room with its roof removed. Select Deck 17 to see the medical plan. The [live deck stack](http://127.0.0.1:5173/?flight=hyperion&aboard=stack&deck=15) cuts through the gallery, Gunnery and the CIC aisle, leaving GNC visible beyond the centre bridge.

| Plan | Walking surface above nozzles | Looking from lift B towards lift A |
| --- | ---: | --- |
| [14 · Intelligence](plans/deck-14.svg) | 359.16 m | The balcony overlooks the approach from the right. |
| [15 · GNC and Gunnery](plans/deck-15.svg) | 355.66 m | The GNC entrance on the left is 6 m beyond the CIC’s front wall. Gunnery on the right is another 2.4 m deeper. |
| [16 · CIC](plans/deck-16.svg) | 352.16 m | A 4.15 × 6 m platform at lift B leads to an 8.3 × 2.2 m grated bridge. It meets a transverse landing. A 2.4 m vestibule leads to a single 2 × 2.34 m opening. |
| [17 · Medical](plans/deck-17.svg) | 348.66 m | The 9.9 × 5 m receiving room sits directly under the CIC. Each hatch has a 1.6 × 2.18 m clear opening. |

The armour belt runs from 352 to 362.5 m above the nozzles. A continuous liner and backing sit behind eight replaceable plates on each long wall and two on each diagonal per deck. Across the main faces, the plates span 58.2 m and the end frames span 58.32 m. Transverse webs tie the hull to the 44.4 × 30 m protected hall. Inside, the CIC and each of the two rooms above it measure 9.9 × 9.2 m outside, with 35 mm wall plates.

The service floor sits 0.5 m below the Deck 16 grating. A 7.65 × 5 m opening in its 0.16 m slab gives a view down to the medical hatches. The receiving room has 2.84 m of headroom. The offline models simplify the grating and furnishings. The walk view adds detailed consoles, seats and handrails.

## Rear hangar

The [ventral elevation](index.html#ventral) places the **67 m** outer frame between stations 114 and 181 m, measured from the new nozzle plane. Each numbered leaf has six sections. [Night](index.html#hangar-night) dims the work lights for a [ventral approach check](views/hangar-night.png). The two groups of four white bars split with the doors. The eight lamps across each threshold, the long triplets and the small side markers stay fixed. The [reactor cutaway](index.html#reactor) opens the compartment between this bay and the circular stern cover. Select **Vessel** to see the 48 m spherical casing at station 81 m or **Core** to see the internal ribs and 23 m core. These are layout assumptions for Hyperion.

In the [offline hangar](index.html#hangar), choose **Show interior** for a docked view or **Preview launch** to watch the turn and departure. The preview skips pump-down, uses Mars gravity and stops around 145 m out. **Reset bay** restores the docked view. In [Kite](index.html#kite), click a compartment or select a deck to highlight it. The stair landings run down the ventral side. For manual launch, retrieval and continued orbital flight, use the [simulator](#rear-hangar-operations).

The chamber spans stations **111.5 to 183.5 m** and measures 72 × 40.5 × 86.4 m. Four keyed clamps hold Kite parallel to the drive axis. Under thrust the crew stands with feet toward the engines. The 12 perimeter galleries repeat every 6 m. [Gallery 08](http://127.0.0.1:5173/?flight=hyperion&aboard=catwalk) and Kite’s Deck 03 airlock meet at station 156.5 m across a nine-section boarding bridge.

Kite is 67.5 m long. The **38.25 × 63 m** opening requires a turn inside the bay. The outermost fittings sweep a radius of 34.09 m around the pitch axis, leaving 1.91 m to the floor and overhead. Once aligned, each side of the 24.2 m beam clears the frame by 7.025 m. The [clearance test](../../../../src/frontend/features/flight/doorClearance.test.ts) checks the exported meshes and retracted fittings. Door storage pockets and latch strength are approximate.

### Kite’s scale and interior

The [updated drawing](views/kite.png) shows five exterior views and a cutaway. In the [live exterior](http://127.0.0.1:5173/?flight=hyperion&aboard=kite-hull), choose a camera angle to inspect the sensor masts, ventral railgun, docking fixtures or segmented drive bell. Drag to orbit and scroll to zoom. The view label follows your position around Kite. Select **Draw** to mark the current projection in red or blue. Camera changes and resizing clear the marks.

Use **Dorsal** or **Ventral** to see the short step out to each missile bay. From the neck, each side flares by 2.12 m in the first 0.68 m. The [side profile](http://127.0.0.1:5173/?flight=hyperion&aboard=kite-profile) shows the upper and lower faces sloping over 2.28 m to full depth. The two launch collars sit on the dorsal side. The stern carries the cargo section out to the drive housing. The flat bow ends in a recessed sensor face 2.16 m across. The plated cargo section retains 98.1% of its widest span and 97.9% of its greatest depth from the aft shoulder to the drive housing.

Kite adapts the TV Rocinante’s faceted hull and later paint scheme from [Ryan Dening’s VFX sheet](https://deningart.artstation.com/projects/zQwR6) and [design notes](https://deningart.artstation.com/projects/04DvnY). The [early production elevation](https://www.syfy.com/sites/syfy/files/2015/11/theexpanse_gallery_conceptart_14.jpg) shows the angular bow and drive frame. The [set visit](https://gizmodo.com/our-visit-to-the-mind-blowingly-realistic-spaceship-set-1743284262) informed the ladder from the upper airlock through operations to the pilot.

**Railgun.** Both unequal spars are visible in the [original Tachi elevation](https://sethreedstudio.com/wp-content/uploads/2016/10/expanse_10.jpg). [Abaddon’s Gate, chapter 1](https://www.abebooks.co.uk/9780316129077/Abaddons-Gate-James-Corey-0316129070/plp) describes a keel mount. The [season four TV retrofit](https://www.patreon.com/Spaceshipsporn/posts/art-of-expanse-4-154387140?l=en-GB) adds a separate gun. Kite keeps both aerials. Its split muzzle points forward from the ventral side, 2.18 m to starboard to clear the pitch jets. The 32.41 m channel runs back to the D08 power connection. These dimensions and the deck assignments are specific to Kite.

**Point defence.** [Ryan Dening describes six folding guns](https://magazine.artstation.com/2016/02/scenes-concept-art-expanse/). Select **Stow PDCs** in flight or in the cutaway to lower the mounts and close the shutters. With all six shutters closed, the ship measures 21.28 m across and 17.70 m deep. Extending the mounts increases those dimensions to 24.20 m and 20.36 m. The offline viewer switches directly between the two positions. Kite’s weapons do not fire or consume inventory.

#### Exterior dimensions and set scale

The TV Rocinante measures **46 m overall**. Ryan Dening labels it twice on the [2015 production chart](https://i.imgur.com/GIN0e0U.jpg), [posted by the visual effects team](https://www.reddit.com/r/TheExpanse/comments/3zh437/comment/cynt3vx/). Chris Danelon gives [the same figure](https://www.youtube.com/watch?v=BBkZ5gnPXPo) and defines the endpoints in his [preproduction scale comparison](https://www.youtube.com/watch?v=o6rNBaoVUjw&t=120s). Measure from the tallest aerial to the aft end of the drive, with landing gear folded.

The [2014 Tachi elevation](https://sethreedstudio.com/wp-content/uploads/2016/10/expanse_10.jpg) spans about 368 pixels from antenna to drive, or 8 pixels per metre at the published length. The [later exterior](https://i.ytimg.com/vi/BBkZ5gnPXPo/maxresdefault.jpg) spans roughly 655 pixels between guides. Widths estimated from these two images depend on the armour and gun positions.

| Measurement | TV reference | Kite model |
| --- | ---: | ---: |
| Overall length | 46 m | 67.50 m from tallest aerial to aft feet |
| Nose casing to aft feet, excluding aerials | about 40–41 m | 59.76 m to sensor face |
| Midbody width × depth | about 12.4–12.9 × 10.5 m | 17.38 × 15.10 m before plating |
| Span across gun mounts | about 20.1 × 14.0 m extended in the early elevation | 24.20 × 20.36 m deployed |
| Drive rim diameter | about 8 m | 10.62 m |

**The physical sets used more space.** Danelon [explains the mismatch at Ops](https://www.youtube.com/watch?v=D7d5tEZpGH4). The [production section](https://static2.my-shop.ru/products421/4209135/demo.pdf#page=14) suggests about 9.5 m along the command floor and 2.9 m up to the pilot. The [set photograph](https://www.inverse.com/article/27137-the-expanse-ships-design-season-2) shows a lit aisle roughly 3 m wide. A 46 m exterior leaves roughly 9 × 7 m before structure at this level. The [bridge study](kite-bridge.md) explains the measurement uncertainty and the [plan and section](views/kite-bridge.svg) show the fitted layout.

**Kite uses the larger interior scale.** On the [labelled cutaway](https://i.ytimg.com/vi/4fGZsAR5lLQ/maxresdefault.jpg), the bridge roof to cargo floor occupies about 343–347 of 684 pixels. The artwork has unequal compartments. Using that fraction for Kite’s ten equal floors gives 32.5 m of deck stack divided by 0.50–0.51, or roughly **64–65 m overall**. This is a design choice. The cutaway cannot establish a unique length for the sets.

#### How the 67.5 m hull fits

The 67.5 m refit extends the 65 m baseline by 1.25 m at the bow aerials and 1.25 m at the drive end. The aft clamps move 0.45 m forward. The forward clamps, outer pressure door, boarding sill and all ten deck stations stay in place. Extending the tips preserves the 24.2 m deployed beam. On the supplied 2,135 px elevation that corresponds to 765 px across the gun mounts, compared with 794 px in the drawing.

The upright gap at each end in the 72 m bay is 2.25 m. The [departure test](../../../../src/frontend/features/flight/interior/hangar.test.ts) checks the swept hull against the folded transfer bridge and berth hardware with a 0.50 m allowance. The four departure outlets moved aft with the bell. The widest rendered jet clears the rim by about 22 mm.

| Fit check | Current 67.5 m Kite | Same geometry uniformly scaled to 46 m |
| --- | ---: | ---: |
| Floor spacing | 3.25 m | 2.21 m |
| Clearance beneath slab | 3.03 m | 2.06 m |
| Stair tread width | 0.86 m | 0.59 m |
| D03 outer opening height | 2.46 m | 1.68 m |
| Bunk length | 2.20 m | 1.50 m |

Keeping full-size beds, equipment and 0.22 m slabs in a 46 m design would require a new layout. With the same half-length stack, eight floors would average about 2.88 m each. The D03 boarding threshold and all four clamps would also need new positions. The current 67.5 m hull displaces about 6,650 m³, giving a mean bulk density near 376 kg/m³ at 2,500 t. The mass model assumes uniform density within the faceted shell and excludes the open bell and thin fittings.

#### Interior access

Open the [full cutaway](http://127.0.0.1:5173/?flight=hyperion&aboard=kite) and select a deck to frame it with its neighbours. **Deck detail** isolates the room for inspection. Select the same deck again to return to the full ship.

**Room view** brings the camera down to the [D01 pilot couch](http://127.0.0.1:5173/?flight=kite&aboard=kite-room&deck=1), the [D02 tactical table](http://127.0.0.1:5173/?flight=kite&aboard=kite-room&deck=2) or any other selected deck. On D02, **Pilot ladder** looks from the ventral stairs toward the gallery. **Stairwell** looks down to D03. **Restraint close-up** shows one of the four seats. Choose **Port close-up** or **Starboard close-up** to inspect one side. Try the starboard view in the [D05 mess](http://127.0.0.1:5173/?flight=kite&aboard=kite-room&deck=5) to find the coffee station. Choose **Walk aboard** to enter the selected room or **Inspect** to view the deck you have reached.

The [interior references](kite-interiors.md) show how the filmed rooms informed the furniture, lighting and equipment. The close views, isolated deck and walk mode share the detailed fittings, softened edges, contact shadows and printed panels. The full cutaway and exported model use simplified fittings to keep the cost of drawing the whole ship down. Cabin displays show fixed reference graphics. **Take pilot seat** opens the live instruments.

[Walk aboard](http://127.0.0.1:5173/?flight=kite&aboard=kite-walk&deck=2) and cross to the ventral stairs. Choose a deck from D02 to D10. The walker follows each flight and turns at the intervening landings. Each flight rises 3.25 m over a 1.52 m run, with eleven open treads and a top landing. To reach [D01](http://127.0.0.1:5173/?flight=kite&aboard=kite-detail&deck=1), cross D02 to the inclined ladder. Use WASD or touch arrows to walk and drag to look around.

In [Scale drawings](http://127.0.0.1:5173/?flight=kite&aboard=kite-fit), choose [Flight, Ops and boarding](views/kite-upper-decks.svg), [Lower decks · D04–10](views/kite-lower-decks.svg), [Bridge fit · X and Y](views/kite-bridge-sections.svg), [Bridge plan and stairs](views/kite-bridge.svg) or [Hull elevations](views/kite-hull-fit.svg). Select the image to open the full-size drawing. The [bridge study](kite-bridge.md) holds the rooms fixed while comparing hull sizes. The table above scales the rooms too.

#### Boarding and crew wash

On [D03](http://127.0.0.1:5173/?flight=kite&aboard=kite-room&deck=3), two suit bays face the armoury across a 2.90 m passage. A single chamber with 3.67 m between the pressure doors occupies the dorsal end. Choose **Inside airlock** and **Cycle airlock** for a 12-second demonstration. The inner door slides shut before the outer leaves pivot open. The outer hatch closes before pressure restoration, spray and reopening of the inner door. The pressure stages are visual cues. Changing cameras preserves progress. **Reset cycle** or leaving the inspection restores the closed outer hatch and open inner door.

In [Walk](http://127.0.0.1:5173/?flight=kite&aboard=kite-walk&deck=3), follow the yellow marks between the drains and select **Decontaminate**. The six-second wash runs at cabin pressure with the outer hatch locked. You can turn your head during the wash and walk out once the inner door reopens. Both sequences run in real seconds and respect **Pause**. Boarding from space and EVA remain outside this simulation.

#### Lower decks

[Deck detail](http://127.0.0.1:5173/?flight=kite&aboard=kite-detail&deck=5) lifts the overhead to reveal the furniture and open cross-aisle. D04 separates treatment and diagnostics. D05 has an eight-place table to port and a continuous kitchen with a refrigerator to starboard. D06 has two screened berths and writing desks. D07 has four bunks in two stacks.

Two reserve drums sit behind guards on D08. Six numbered cassettes fit beneath the hoist. Using fictional 50 × 50 × 150 mm packing slots gives 6,144 cassette positions and about 3,936 in the drums. This is a space estimate informed by the [episode’s 10,000-round inventory](https://www.subtitlecat.com/subs/417/The.Expanse.S02E02.BDRip.x265-ION265.html). It assumes compact packing and omits belt feeds.

D09 pairs the coolant pumps with a workbench, drill and service arm. The D10 freight rails lead from the starboard hatch to the secured racks. Six full and four half cases provide 8.55 m³ of gross dry volume. The coolant receiver is plumbed into the bay. The workshop and cargo handling equipment are static.

The [pilot study](https://static2.my-shop.ru/products421/4209135/demo.pdf#page=8), [filmed cockpit](https://www.syfy.com/sites/syfy/files/2018/04/theexpanse_gallery_304recap_02.jpg) and [production section](https://static2.my-shop.ru/products421/4209135/demo.pdf#page=14) informed the single flight seat, instrument panels and ladder. Two operators face each console bank, with four seats in total. The tactical plot stands on the centreline beneath the gallery. D05–D07 house the mess, officer quarters and crew bunks. The [D08 magazine](http://127.0.0.1:5173/?flight=hyperion&aboard=kite-detail&deck=8) stores rounds and equipment above D09 Engineering and shop. Its deck assignment is specific to Kite.

## Point defence layout

The [bow projection](index.html#forward) shows **67 mounts** across the ship. The two violet markers are the [bow pair](index.html#bow-pair) on the cheeks beside the launch cells. The six green markers show the [shoulder mounts](index.html#shoulder). Above each railgun, one PDC sits on each of the two 450 mm plates flanking the slotted strip. On each 45° face the mount centres are now 8.21 m apart. Each side retains one ventral mount. Short tapered bases lift all six mounts clear of the bow rim. They stay fixed to the hull when the main batteries turn, holding fire if a rail crosses their line of sight. Each socket has an armoured rim, folded hatch leaves, cooling fins and power and coolant lines. A covered feed runs below the plate. The interior magazine layout remains unspecified.

Tap a marker or open [Inspect PDC](index.html#pdc-close). Select a station and choose **Muzzle**, **Profile**, **Rear vent** or **Wide**. **Fire burst** spins the six 40 mm barrels, lighting the muzzle and the small vent behind the receiver. **¼×** slows the animation. The close-up adds individual grille slats, bearings and the rotating barrel cluster to one mount. The flight model and physical exports retain fixed mount poses. The [three-angle clip](views/pdc-burst.webm) shows both pulses.

The [earlier layout sheet](views/pdc-layout.png) shows the colour key. Use the [live shoulder view](index.html#shoulder) for current positions. Cyan marks 44 stations in four matching quadrants, pink marks 12 aft stations, red marks the port and starboard pair and yellow marks the single ventral station. Clear **Bow and shield mounts** to see the 59-mount arrangement. Clear **Single ventral mount** as well for the 58-mount arrangement. These switches affect the shipyard preview. All 67 are included in the GLB, OBJ and parts inspector.

The supplied close-up guided the shape of the angled louvred pods, sensor and six-barrel cluster. A [frame study of the Donnager battle](https://weaponsoftheexpanse.com/2020/12/27/the-weapons-of-the-expanse-s1-e4/) shows the vent flash on Donnager and a clearer view of the related Tachi turret. A [Rocinante fan model by momarineprepper](https://makerworld.com/en/models/1537085-a-pdc-lightbox-off-the-rocinante-from-the-expanse) shows a matching two-view illustration. Hyperion uses its own generated geometry and a 40 mm designation.

### Point defence exercise

Open [Point defence](range.html#defence), choose **Missile + small ship**, **Head-on missile** or **Crossing skiff**, and press **Start exercise**. Use **¼×** to read **Rail hold** and **Hull hold** while the contacts approach. **Follow target** follows the incoming contact. **Bow view** brings the ship back into frame.

Automatic defence starts enabled. The exercise checks all 67 stations and assigns up to two clear mounts per contact, giving the incoming missile priority. Each burst can pause as the rotating railgun or hull gets in the way. A blocked station can rejoin as soon as its line clears. Switch automatic defence off before starting to see the missile strike the bow after nine seconds and the skiff escape after fourteen.

This is a short visual drill with scripted traffic, four-shot bursts, a 430 m limit and slowed 410 m/s tracers. These values make the approach and interruptions visible. They do not describe measured 40 mm performance. Both exercises run independently of orbital flight.

[![Mixed exercise showing a missile and a crossing skiff over the bow](views/range-defence.png)](range.html#defence)

## Thrust gravity

The four fictional Budker–Tsander drives accelerate the ship toward the bow. Under power, the crew feels down toward the drives. Coasting removes this effect. After an unpowered half-turn, firing the same engines slows the ship while keeping the floors underfoot.

Hyperion expels **CO₂ collected from the Martian atmosphere** as reaction mass. Each of the four cylindrical tanks has a radius of 14.2 m and a length of 64 m. The tanks extend from 69 m to 133 m forward of the nozzle plane. Together they hold 162,168.510 t at an assumed effective loading of 1,000 kg/m³. The fusion reactor uses deuterium extracted from water. The model tracks the CO₂ supply and omits reactor fuel consumption.

The shipyard adds full tanks to **270,000 metric tonnes dry**, giving 432,168.510 t. Live flight and the burn calculator include 204 t of crew at 100 kg per person and 2,500 t for Kite, giving **434,872.510 t** at departure. The centre of mass sits 178.45 m forward of the nozzle plane with full tanks alone and 178.34 m forward with crew and Kite aboard. Stores and ammunition have no separate mass model.

### Propellant use

The main drives, shoulder brakes and reaction control system (RCS) share a fictional **10× propellant economy**. Every 320 million N·s of impulse uses 1 kg of CO₂. The model divides total nozzle thrust in newtons by 320 million to get flow in kg/s. The factor applies only to propellant consumption. Power and heat calculations use the physical jet speed of **32,000 km/s**.

| Starting condition | Acceleration | Total nozzle thrust | CO₂ flow |
| --- | ---: | ---: | ---: |
| Shipyard, full tanks | 0.38 g | 1.610 GN | 5.03 kg/s |
| Flight or burn calculator, full tanks with crew and Kite | 0.38 g | 1.621 GN | 5.06 kg/s |
| Flight, shoulder brakes at departure mass | 1 g toward the stern | 4.69 GN | 14.67 kg/s |
| Flight or burn calculator, full tanks with crew and Kite | 15 g | 63.97 GN | 199.91 kg/s |

These figures exclude steering. The brake calculation counts all four nozzles’ thrust, including the lateral components that cancel. The main drives can deliver 64 GN together. As the ship loses mass, thrust and flow fall together to maintain constant deck gravity.

Select **Refill** next to **CO₂ propellant** to fill all four tanks instantly. This simulation shortcut preserves position, velocity and spin. If the tanks ran dry, choose a thrust setting to resume the burn. The extra mass increases the thrust and flow needed for the same acceleration.

### Shoulder brake design

Each [brake nozzle](../arsia_brakes.py) sits 44.2 m from the drive axis. To clear the waist steering jets, the nozzles point outwards **18° in both side and top views**, or **24.68° from the keel** in three dimensions. The transverse forces cancel, leaving 90.87% of total thrust along the keel. At departure mass, 1.173 GN from each engine gives 4.26 GN along the keel for 1 g of braking. Each nozzle has a throat radius of 0.96 m and an exit diameter of 4.2 m.

- The [steering clearance check](../../../tests/test_arsia_forward_mounts.py) gives **2.9 m** between the tip of an 18 m waist jet and the expanding brake plume when both fire at full power.
- The [brake tests](../../../tests/test_arsia_brakes.py) sample the fixed armour and point defence mounts, then check the railguns across their ±8° sweep. The closest sampled point is on a point defence mount, 17.9° clear of the nozzle lip. The moving railguns clear it by 22.4°. To keep direct heating below 10 kW/m², the model requires 8.3° clearance with 95% of the jet inside a 3° half-angle, or 13.8° if the jet spreads to 5°.

The manifest’s `brakes.maxG` is the **departure rating**. Flight sets the bank’s
fixed thrust from that mass. At 24.68° from the keel, 4.693 GN of total nozzle
thrust gives 4.265 GN along the hull. At departure this draws 79.05 PW, or 7.19%
of the modelled 1.10 EW reactor. Heat retained in the two loops totals 191.8 MW,
including the ship’s 10 MW auxiliary load. A simultaneous main burn shares that budget.

For the 0.96 m throat radius, the idealised thrust coefficient is 1.53617.
Applying that coefficient to the throat area and magnetic pressure B²/(2μ₀)
gives 1.196 GN per nozzle at 26 T. The ideal limit is 1.020 g at departure,
slightly above the installed rating of 1 g. Raising reactor output alone
leaves the field and the structural limit unchanged.

The [interactive brake study](../../../../docs/plans/flight-controls/shoulder-brakes.html)
compares stronger fields, winding current density, hoop stress and stopping
distance. Only the 26 T design is installed. The modelled 10× propellant
economy and extremely low heat retention are fictional.

<details>
<summary>Historical brake renders with the earlier tower and 14° exhaust angle</summary>

![Hyperion with its four shoulder brakes firing past the bow](views/shoulder-brakes-ship.png)

![Three of the four open brakes at the forward ends of the shoulders](views/shoulder-brakes-positions.png)

![Earlier nozzle pointing 14° from the keel](views/shoulder-brakes-angle.png)

![Comparison of the 3.1 m and 4.2 m nozzles before the tower refit](views/shoulder-brakes-comparison.png)

![Section through one shoulder showing the nozzle, shield, magnet, hoop and thrust frame](views/shoulder-brakes-section.png)

The older model shows the exhaust with a 3° half-angle.

</details>

The current model uses the following engineering assumptions.

| Item | Design | Compared with today |
| --- | --- | --- |
| Throat field | 26 T in a 3.7 m bore, which holds 269 MPa of plasma. 1 g needs 25.7 T | [SPARC’s test coil](https://arxiv.org/abs/2308.12301) reached 20 T |
| Throat winding | About 91 MA-turns at 153 A/mm² | The same coil ran at 153 A/mm² |
| Hoop structure | 0.54 m thick, stressed to about 1 GPa | The same coil reached about 1 GPa |
| Shield | 0.85 m between the plasma and the winding | About the depth in the [ARC reactor study](https://arxiv.org/abs/1409.3540) |
| Bell cooling | 28 MW per engine at the model’s fictional nozzle share, about 1.4 MW/m² | ITER’s divertor is built for 10 MW/m² |

Real plasma would radiate far more than the model’s share. A rough estimate for the earlier nozzle gave 0.8 GW of X-rays per engine and about 75 MW/m² at the throat, seven times ITER’s steady limit. All four engines together would then need everything the ship’s radiators can shed. The design assumes that a future wall or a cleaner plasma solves this.

Each armoured socket fits inside the final coupling of its strut. The diagonal beams keep their full section up to the brakes and step in beside the wells.

The model leaves out the power feed from the main reactor, a separate brake cooling circuit, the link from the shoulder coolant runs aft to the nacelle radiators, the stray field of the four magnets, the loss of one engine and the structural loads of braking. Autopilot still flips the ship and uses the main drives.

## Simulator flight

See [Flight physics and engineering](flight-physics.html) for the offline burn calculator, thermal trial, motion equations, orbit map, worked return and corvette launch calculations.

Run `npm run dev:full` from the repository root and [launch Hyperion](http://127.0.0.1:5173/?flight=hyperion) or choose **Starship → Hyperion → Fly**. The ship starts at full mass in a 1,000 km circular Mars orbit. **Follow ship** shows the actual GLB. **Orbit map** marks the ship in orange and traces its recent motion relative to the active reference body, initially Mars.

Select a destination in the flight display. **Auto turn** initiates immediate braking. **Autopilot** steers and controls the main drives through departure, transfer, braking and orbit insertion. The map follows the selected body. Use the cruise selector or any positive thrust setting to adjust acceleration without leaving autopilot. The controller replans the flip and may brake harder if you lower cruise late. To steer manually, choose **Take control** or press **X**. This cuts thrust and holds the current attitude. **Resume autopilot** starts a fresh calculation. The controller hands back control on insertion and the ship then coasts. See [turn distance and orbit selection](flight-physics.html#autopilot) for the assumptions and limits.

Choose **Shoulder brakes** to request 1 g of reverse thrust. This holds the current attitude and cuts the main drives. Use **+** to increase braking as mass falls. With Kite docked the limit reaches 1.22 g at half tanks and 1.50 g at 10% fuel. Empty tanks cut thrust.

Each shoulder houses a nozzle with a 4.2 m opening, recessed about a metre below the sloping armour. The two shutters slide 2.45 m each into covered pockets within the shoulder. All four engines fire after 1.2 simulated seconds of opening. Select **Real time** to watch the full stroke. Each points forward and outward at 18° in profile, about 24.7° from the keel in three dimensions. The side forces cancel. Press **X** to stop the burn before reversing direction. The hangar coast lock also disables the brakes. To preview, open [Shoulders](index.html#shoulders) and select **Brakes** or see the [earlier shutter layout](views/shoulder-brakes-positions.png). See [Shoulder brake design](#shoulder-brake-design) for the assumptions behind the rating and the firing angle.

Select **Aft view** to look directly into the drives. The camera follows changes in heading and lets you see the hull roll. The white cores and blue halos brighten as you look down the exhaust and fade off axis. They respond to delivered thrust and go dark on coast.

Focus the scene and use **Q/E** to roll left/right, **A/D** to yaw left/right and **W/S** to pitch up/down. On touch screens, select **Steering → Manual control** for the same six buttons. Pitch and yaw change the target by 1° per tap. Hold **Shift** for 5° steps on the keyboard. Roll changes the target by 5°. After a roll, subsequent yaw and pitch follow the new orientation. You can set the target while paused. On resume the jets take the shortest turn to that orientation. Choose an automatic heading to leave manual control.

Request deck gravity from zero to 15 g. **X** cuts the main drives. Coast during a flip to avoid thrusting sideways. At departure mass, allow about 220 simulated seconds for a half-turn in pitch. The angular rate depends on the current inertia. Flight starts at 60× and shares the simulator's pause control. **Jump to now** preserves local position and velocity relative to Mars or, on final approach and in orbit, the selected destination. It refreshes gravity and replans active guidance. It skips the intervening dates without consuming propellant or advancing either craft.

[**Hold flight & explore Sun**](../../../../docs/flight-timing.md) freezes the ship and Kite at the current flight date and restores the solar speed slider. You can run the solar model forwards or backwards and jump to other dates. **Return to Hyperion** restores the flight date, controls and previous pause setting. No time elapses aboard during inspection. A burn that was running resumes when you return. The held flight lives in this browser tab and ends if you reload it.

**Board Hyperion · Decks & hangar** opens the live interior. Select a floor in **Deck stack**, inspect it in **Deck plan** and choose **Walk**. On Decks 15 and 17 you can also start at a specific hatch. Drag to look around. WASD moves the crew member, Space jumps or pulls up, and C pulls down. Release the controls during free fall to drift. Apply reverse input to brake. The walk view runs at real time, with an eye height of 1.65 m when standing. Choose **Recenter** to return to the current entry point. The deck selector moves you between floors instantly. Hyperion’s lifts, ladders and display artwork are static. Kite’s stairs and inclined ladder support travel between decks.

### Rear hangar operations

Open the [exterior launch view](http://127.0.0.1:5173/?flight=hyperion&view=bay) or choose **Rear hangar** in flight. The [interior hangar](http://127.0.0.1:5173/?flight=hyperion&aboard=hangar) controls the same machinery. In the exterior view, Auto runs pumps at 60×, doors at 4× and other operations at 10×. You can also set the speed manually.

1. Coast, finish the turn and resume if paused. **Recover air** takes about 302 simulated seconds to reduce pressure from 101.325 kPa to 10 Pa. Pumps draw 7,500 m³/s and store recovered air in a 3,000 m³ bank.
2. **Open doors** takes 12 s and vents about 29 kg of residual air. **Turn Kite** retracts the boarding bridge and releases the clamps over 16 s. Kite turns 90° in 40 s, pointing its bow through the ventral opening.
3. **Retrieve Kite** reverses the turn and locks the clamps. Alternatively **Launch Kite** fires the corvette’s own manoeuvring jets at 250 kN for 30 s. It accelerates to 3 m/s and then coasts. **Follow Kite** tracks the corvette. **Orbit map** shows both paths.
4. Once Kite clears the hull, choose **Rear hangar → Close doors**. Closing the doors releases the coast interlock. **Refill bay** takes about 303 s when empty and uses about 8.0 t of make-up air after launch. **Follow ship** restores the previous speed.

**Pilot Kite · Leave Hyperion** appears after the stern clears the hull, with Hyperion’s autopilot off. This ends the carrier flight. Kite keeps its position, velocity, attitude, spin, trail and clock. The constant-mass bay model hands over a full tank. Selecting Hyperion again starts a new flight. Post-launch capture and collisions between the ships are outside this model.

Open the [D01 pilot seat](http://127.0.0.1:5173/?flight=kite&view=pilot) for a fresh flight in Mars orbit. The shared [Starship visor](../../../../docs/plans/2026-12-29-starship-instruments.md) shows the ship’s orientation and flight path. Use **Free look** or **L** to look around without steering. **Esc** releases the mouse and holds the angle. Drag or swipe to adjust the view, then double-click or press **F** to face forward. Open **Flight → Stand up · Walk inside Kite** to enter D01. Choose **Take pilot seat** at the chair to return. Flight and guidance continue as you walk.

Kite’s four departure jets are separate from the 18 steering outlets. Guidance budgets turns using Kite’s inertia and steering torque. The thrust model idealises losses at the angled outlets.

### Physics assumptions

- **Translation.** Velocity Verlet advances the combined centre of mass until separation and each spacecraft thereafter. The nonrotating Mars frame includes Mars gravity and differential gravity from the Sun, the other planets and Pluto at the simulator's dates. Steps are at most five seconds, reduced to half a second through larger turns. Surface crossings register impacts. The model omits the moons and atmosphere.
- **Attitude.** A quaternion and Euler's equations evolve the hull about a changing centre of mass. The dry tensor comes from the modelled parts. Four equally fed cylindrical tanks settle aft. Kite’s displacement changes the inertia tensor. Two X-shaped rings of 12 outlets bracket the railgun mounts at 346.2 m and 433.2 m from the stern. They work against 24 aft nacelle outlets during pitch and yaw, with an effective separation of 349.2 m and a 10 MN force budget per side. Roll uses the aft pairs alone with an effective 135 m separation. The paired steering jets can consume up to 0.0625 kg/s of CO₂, even while the main drives coast.
- **Transfer.** Both centres inherit velocity from carrier motion and rotation when the clamps open. The model assumes ideal station keeping during the pitch manoeuvre and holds Kite’s mass constant. Its jets produce no direct impulse on Hyperion. The model omits plume impingement and tracks bay air separately from flight mass.
- **Crew.** The local field includes drive acceleration, the gravity gradient, centrifugal, Coriolis and angular acceleration terms. Walking uses limited traction, with handrail assistance at low apparent weight. A simplified body collides with bulkheads, equipment, lintels, deck plates and the pressure shell.
- **Drive.** The four engines convert 95% of drive input to directed exhaust, up to 1,024 PW of jet power. The fictional 1.10 EW reactor also supplies 10 MW of auxiliary power. The model assigns 0.9 and 1.4 billionths of drive input to the reactor and nozzle coolant circuits respectively. Other losses leave in the exhaust. The circuits split 23,986 m² of effective radiator area at emissivity 0.9, 3 GJ/K of storage and auxiliary heat in a 40/60 ratio. Each circuit has a 1,250 K ceiling. A full-load 24-hour 15 g burn without steering leaves about 145,235 t of CO₂ and peaks at 1,186.9 K and 1,197.7 K respectively. This assumes fictional heat confinement and crew protection. The model omits relativity, RCS heat, sunlight, reactor fuel consumption, tank slosh, structural deformation, human tolerance, detailed life support and combat.

For an independent full-tank impulse budget, select **Hyperion** under **Mission vehicle** or use `"vehicle_id": "battlecruiser-heavy-v3"` with `/mission/plan` or `/planner/vehicle-check`. Include 2,704,000 kg in the planner payload to account for Kite and the crew. The planner uses the same 10× propellant economy for impulsive burns and omits thermal throttling and steering losses. The pilot flies the maneuvers manually.

## Rebuild

The model is in [arsia.py](../arsia.py). With the simulator's Python and npm dependencies installed, run from the repository root.

```sh
python backend/shipyard/Martian/battlecruiser-heavy-v3/build.py
python -m pytest -q backend/tests/test_shipyard_arsia.py backend/tests/test_arsia_exports.py backend/tests/test_arsia_battery.py backend/tests/test_arsia_covers.py
node --test backend/shipyard/Martian/battlecruiser-heavy-v3/range/*.test.mjs
npx playwright test tests/browser/arsia-range.spec.ts --project=chromium
npx playwright test tests/browser/arsia-yard.spec.ts tests/browser/command-hall.spec.ts tests/browser/arsia-flight.spec.ts --project=chromium
npx vitest run src/frontend/features/flight
node backend/shipyard/Martian/battlecruiser-heavy-v3/previews.mjs
node backend/shipyard/Martian/battlecruiser-heavy-v3/kite-previews.mjs
```

The build writes both GLBs, the OBJ, deck sheets, the viewer, parts inspector, practice range and [flight.json](flight.json). The simulator reads the dry mass and inertia, tank geometry, propulsion data, nozzle locations and deck schedule from this file. The fitted interiors are built at runtime from the [flight modules](../../../../src/frontend/features/flight). The two preview scripts use Playwright Chromium. Set `CHROME_BINARY` to use a local Chromium executable. Use `shipyard.Martian.arsia.vehicle()` for the flight body and `burn(g, propellant_fraction=1.0)` for a steady acceleration calculation with full tanks.
