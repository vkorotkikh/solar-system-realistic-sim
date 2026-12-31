# Hyperion · Martian battlecruiser Heavy V3

Open [index.html](index.html) locally in a WebGL 2 browser. The viewer, inspector and plans work offline. Keep the directory together so their links resolve.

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
- [Bow](index.html#bow) looks into the six ports on the upper trapezoidal face. [Forecastle](index.html#forecastle) shows their depth, the sheltered sensor trunk and lower section.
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

The extra 10 m are in the upper forecastle ahead of the shorter recovery lip. The solid sensor trunk carries three axial and two transverse coolant vessels, their return lines and the instrument spars. Only the downward-facing service area is exposed. The paired battery housings have recessed pivot faces and finned cooling bands. These parts are fixed in the flight model. The [flight manifest](flight.json) places the dry centre of mass 212.95 m forward of the nozzle plane and 6.4 mm from the drive axis.

Moving aft from the octagonal belt, the hull grows from 63 m across the flats to 67.5 m at the reactor trunk. A short 78.75 m section steps out to meet the 92.25 m hangar shell. These dimensions apply to both height and width and exclude surface fittings. Compare the longitudinal cutaway [before](views/trunk-before.png) and [after](views/trunk-after.png) at the same scale.

In the supplied three-view drawing the nozzle-to-mast distance spans about 1,150 pixels. The central strip between the nacelles spans about 116 pixels, or about 54 m at the original 538 m scale. The model has **54 m wide flats** and **54.45 m between the inner edges of the nacelle shells** along their straight run. Extending the four drives 15 m aft places the central stern face **45 m** forward of the nozzle plane. The railguns and lower bow retain their positions relative to that face.

The hull finish uses keyed joints, recessed fasteners, removable service covers and edge wear. The four nacelles carry radiator headers with feed and return lines, isolation fittings and 24 lateral jet throats in eight opposing banks. The shoulders protect CO₂ transfer lines. The ventral hatch has fixed jamb seals, access covers and approach markings. Two HYPERION stencils identify the ship from either flank. The simulation tracks total steering torque, propellant use and heat for these systems. Individual valves and latches are fixed fittings.

Each [nacelle](views/nacelle.png) has two layers. The tapered inner casing closes all the way around the engine. The V-shaped outer armour rolls past both shoulders and wraps most of the way around the casing. It leaves the nozzle exposed aft. At the other end, the arm passes through a stepped collar with two white lights on each side. The bulkhead behind the lights closes the recess.

Two radiator fins rise from the outer ridge. Staggered cheek plates and separate orange vent covers follow the taper. The thermal model counts the projected radiator area once. The enclosure adds no tank capacity.

The [stern](views/stern-coast.png) has a continuous titanium hoop around the octagonal plate, with diagonal anchors, paired straps and eight probes. The armour, hoop and supports contribute to the flight inertia. The [314 exterior lights](views/ports-night.png) and their fittings are visual details in the GLB, yard and range. Flight and the yard also render a glow that the hull can block.

The [Donnager end-view diagram](views/donnager-launch-layout.svg) shows the likely launch openings in the reference. Six face forward above the bow split. Eight face aft in four pairs around the centre cover. The exterior views do not establish the magazine layout. On Hyperion the six bow cells are modelled and the four aft pairs remain service sockets.

The supplied views, [Gautam Singh’s Season 1 model](https://gautamsingh.artstation.com/projects/ZyEXR) and [SYFY’s concept gallery](https://www.syfy.com/the-expanse/season-1/blogs/the-expanse-concept-art-gallery) informed the layered profile. Dimensions and lighting placement are estimates fitted to Hyperion.

The octagonal pressure vessel measures 44 m between opposite inner flats. Its 30 mm skin encloses 32 decks between 296 m and 408 m above the nozzle plane. Deck 01 is forward and Deck 32 aft. The floors run perpendicular to the thrust axis at 3.5 m spacing. The offline drawings give the base of each 0.16 m slab. The flight display gives the height of its walking surface.

An octagonal perimeter walk connects eight sectors on each of the 29 regular decks. The central lift trunk stops on either side of the armoured command block. Decks 14–16 have a 30.8 m square plan with a lift at each end of the lobby. Sector A opens into the shared hall and sectors B–H occupy the seven adjoining rooms. Each of the ten quarters decks has 68 triple bunks, giving 2,040 berths including Marines and reconnaissance personnel.

| Decks | Use |
| --- | --- |
| 01–03 | Sensors and navigation |
| 04–07 | Flight operations |
| 08–11 | Crew quarters |
| 12–13 | Galley and mess |
| [14](plans/deck-14.svg) | Intelligence gallery |
| [15](plans/deck-15.svg) | Gunnery and GNC (guidance, navigation and control) |
| [16](plans/deck-16.svg) | Combat information center (CIC) |
| [17](plans/deck-17.svg) | Medical and triage |
| 18–23 | Crew quarters |
| 24–26 | Life support |
| 27–29 | Fabrication and repair |
| 30–32 | Hangar support |

## Command hall

Open [Command block](index.html#command) to see the three protected levels together. Select Deck 15 and then 16 to lift away the crossings. [CIC](index.html#cic) isolates the room with its roof removed. Selecting any other level from this view returns to the deck plan.

The belt runs from 352 to 362.5 m above the nozzles. It has a continuous liner and backing, four replaceable plates on each of eight flats per deck and a frame at each end. The plates measure 46.2 m across opposite faces. Transverse webs bridge the service spaces between the hull and the square command rooms. The Deck 16 CIC has a second set of cheek plates and two reinforced hatches with 2 m clear openings. The layout is a Hyperion design choice.

Run `npm run dev:full` from the repository root and [board Deck 16](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=16). You start on the grated bridge just inside the hall. Drag to look up at the two crossings overhead. Press **W** to enter the 9.2 m wide CIC, pass the tactical plot and leave through the rear hatch. Follow either side catwalk back to the entrance.

[![Deck 16 hatch from the grated approach](views/cic-axis.jpg)](views/cic-axis.jpg)

Both crossings span the 23.3 m wide hall on [Deck 15](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=15). From the CIC approach, Gunnery is overhead on the right and GNC is farther away on the left. From the Deck 15 entrance, turn right at the first crossing for Gunnery or continue to the second and turn right for GNC. Each door opens on your left as you cross. You can also select **Gunnery hatch** or **GNC hatch** to start at the door.

On [Deck 14](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=14), follow the bridge to the Intelligence balcony and turn left to look down into the hall. The [live deck stack](http://127.0.0.1:5173/?flight=hyperion&aboard=stack&deck=15) uses a stepped cutaway through the gallery, both upper rooms and the CIC aisle. Switch to **Deck plan** to see their positions from above.

[Bridge approach](views/cic-entry.jpg) · [View down from Deck 15](views/cic-atrium.jpg) · [Inside the CIC](views/cic-watch.jpg)

[Deck 17](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=17) returns to the eight-sector layout with triage in sector A. The service floor sits 0.5 m below the Deck 16 grating. Its 0.16 m slab leaves 2.84 m of headroom on Deck 17. The offline models simplify the grating and furnishings. The walk view adds detailed consoles, seats and handrails.

## Rear hangar

The [ventral elevation](index.html#ventral) places the **67 m** outer frame between stations 114 and 181 m, measured from the new nozzle plane. Each numbered leaf has six sections. [Night](index.html#hangar-night) dims the work lights for a [ventral approach check](views/hangar-night.png). The two groups of four white bars split with the doors. The eight lamps across each threshold, the long triplets and the small side markers stay fixed. The [reactor cutaway](index.html#reactor) opens the compartment between this bay and the circular stern cover. Select **Vessel** to see the 48 m spherical casing at station 81 m or **Core** to see the internal ribs and 23 m core. These are layout assumptions for Hyperion.

In the [offline hangar](index.html#hangar), choose **Show interior** for a docked view or **Preview launch** to watch the turn and departure. The preview skips pump-down, uses Mars gravity and stops around 145 m out. **Reset bay** restores the docked view. In [Kite](index.html#kite), click a compartment or select a deck to place the central lift. For manual launch, retrieval and continued orbital flight, use the [simulator](#rear-hangar-operations).

The chamber spans stations **111.5 to 183.5 m** and measures 72 × 40.5 × 86.4 m. Four keyed clamps hold Kite parallel to the drive axis. Under thrust the crew stands with feet toward the engines. The 12 perimeter galleries repeat every 6 m. [Gallery 08](http://127.0.0.1:5173/?flight=hyperion&aboard=catwalk) and Kite’s Deck 03 airlock meet at station 156.5 m across a nine-section boarding bridge.

Kite is 65 m long. The **38.25 × 63 m** opening requires a turn inside the bay. The hull sweeps about 32.96 m about its pitch axis, leaving just over 3 m to the floor and overhead before fittings. Once aligned, each side of the 24.2 m beam clears the frame by 7.025 m. The [clearance test](../../../../src/frontend/features/flight/doorClearance.test.ts) checks the exported meshes and retracted fittings. Door storage pockets and latch strength are approximate.

### Kite’s scale and interior

The **65 m** length includes the antenna tips and engine feet. On the supplied orthographic sheet a 1,679-pixel length gives about 24.2 m across the mounts (625 pixels) and 17.5 m across the midbody (451 pixels). The model spans 24.2 m including six mounts. Its estimated 2,500 t carried mass over roughly 5,953 m³ of enclosed hull implies a mean bulk density of 420 kg/m³. The mass distribution assumes uniform density inside the faceted hull and excludes the open bell and thin fittings from displacement.

The illustrated airlock deck spans roughly 50 pixels of a 1,030-pixel overall height in the smaller cutaway. That suggests about 3.2 m per deck at 65 m, against 2.2 m at 46 m. The implemented ten decks use **3.25 m floor spacing**, 3.03 m below the slab and about 2.83 m under lights. Scaling the same layout to 46 m while retaining a 0.22 m slab would leave only about 2.08 m before fixtures. These are checks on proportions. The stills have perspective and the kneeling figure provides no precise scale.

The [live section](http://127.0.0.1:5173/?flight=hyperion&aboard=kite) exposes the forepeak, bridge, navigation and servers, airlock and stores, medbay, galley, quarters, bunks, suit lockers, engineering, cargo and reactor. Selecting a deck previews the single central lift at that landing. Kite has no stairs. The lift preview does not simulate travel time.

## Point defence layout

The [bow projection](index.html#forward) shows **67 mounts** across the ship. The two violet markers are the [bow pair](index.html#bow-pair) on the cheeks beside the launch cells. The six green markers show the [shoulder mounts](index.html#shoulder). Above each railgun, one PDC sits on each of the two 450 mm plates flanking the slotted strip. Their centres are 20.8 m apart along the same 45° slope. Each side retains one ventral mount. Short tapered bases lift all six mounts clear of the bow rim. They stay fixed to the hull when the main batteries turn, holding fire if a rail crosses their line of sight. Each socket has an armoured rim, folded hatch leaves, cooling fins and power and coolant lines. A covered feed runs below the plate. The interior magazine layout remains unspecified.

Tap a marker or open [Inspect PDC](index.html#pdc-close). Select a station and choose **Muzzle**, **Profile**, **Rear vent** or **Wide**. **Fire burst** spins the six 40 mm barrels, lighting the muzzle and the small vent behind the receiver. **¼×** slows the animation. The close-up adds individual grille slats, bearings and the rotating barrel cluster to one mount. The flight model and physical exports retain fixed mount poses. The [three-angle clip](views/pdc-burst.webm) shows both pulses.

The [layout sheet](views/pdc-layout.png) keeps the original colour key. Cyan marks 44 stations in four matching quadrants, pink marks 12 aft stations, red marks the port and starboard pair and yellow marks the single ventral station. Clear **Bow and shield mounts** to see the 59-mount arrangement. Clear **Single ventral mount** as well for the 58-mount arrangement. These switches affect the shipyard preview. All 67 are included in the GLB, OBJ and parts inspector.

The supplied close-up guided the shape of the angled louvred pods, sensor and six-barrel cluster. A [frame study of the Donnager battle](https://weaponsoftheexpanse.com/2020/12/27/the-weapons-of-the-expanse-s1-e4/) shows the vent flash on Donnager and a clearer view of the related Tachi turret. A [Rocinante fan model by momarineprepper](https://makerworld.com/en/models/1537085-a-pdc-lightbox-off-the-rocinante-from-the-expanse) shows a matching two-view illustration. Hyperion uses its own generated geometry and a 40 mm designation.

### Point defence exercise

Open [Point defence](range.html#defence), choose **Missile + small ship**, **Head-on missile** or **Crossing skiff**, and press **Start exercise**. Use **¼×** to read **Rail hold** and **Hull hold** while the contacts approach. **Follow target** follows the incoming contact. **Bow view** brings the ship back into frame.

Automatic defence starts enabled. The exercise checks all 67 stations and assigns up to two clear mounts per contact, giving the incoming missile priority. Each burst can pause as the rotating railgun or hull gets in the way. A blocked station can rejoin as soon as its line clears. Switch automatic defence off before starting to see the missile strike the bow after nine seconds and the skiff escape after fourteen.

This is a short visual drill with scripted traffic, four-shot bursts, a 430 m limit and slowed 410 m/s tracers. These values make the approach and interruptions visible. They do not describe measured 40 mm performance. Both exercises run independently of orbital flight.

[![Mixed exercise showing a missile and a crossing skiff over the bow](views/range-defence.png)](range.html#defence)

## Thrust gravity

The four fictional Budker–Tsander drives accelerate the ship toward the bow. Under power, the crew feels down toward the drives. Coasting removes this effect. After an unpowered half-turn, firing the same engines slows the ship while keeping the floors underfoot.

Hyperion expels **CO₂ collected from the Martian atmosphere** as reaction mass. Each of the four cylindrical tanks has a radius of 14.2 m and a length of 64 m. The tanks extend from 69 m to 133 m forward of the nozzle plane. Together they hold 162,168.510 t at an assumed effective loading of 1,000 kg/m³. The fusion reactor uses deuterium extracted from water. The model tracks the CO₂ supply and omits reactor fuel consumption.

The shipyard adds full tanks to **270,000 metric tonnes dry**, giving 432,168.510 t. Live flight and the burn calculator include 204 t of crew at 100 kg per person and 2,500 t for Kite, giving **434,872.510 t** at departure. The centre of mass sits 170.94 m forward of the nozzle plane with full tanks alone and 170.88 m forward with crew and Kite aboard. Stores and ammunition have no separate mass model.

### Propellant use

The main drives, shoulder brakes and reaction control system (RCS) share a fictional **10× propellant economy**. Every 320 million N·s of impulse uses 1 kg of CO₂. The model divides total nozzle thrust in newtons by 320 million to get flow in kg/s. The factor applies only to propellant consumption. Power and heat calculations use the physical jet speed of **32,000 km/s**.

| Starting condition | Acceleration | Total nozzle thrust | CO₂ flow |
| --- | ---: | ---: | ---: |
| Shipyard, full tanks | 0.38 g | 1.610 GN | 5.03 kg/s |
| Flight or burn calculator, full tanks with crew and Kite | 0.38 g | 1.621 GN | 5.06 kg/s |
| Flight, shoulder brakes at departure mass | 2 g toward the stern | 8.79 GN | 27.47 kg/s |
| Flight or burn calculator, full tanks with crew and Kite | 15 g | 63.97 GN | 199.91 kg/s |

These figures exclude steering. The brake calculation counts all four nozzles’ thrust, including the lateral components that cancel. The main drives can deliver 64 GN together. As the ship loses mass, thrust and flow fall together to maintain constant deck gravity.

Select **Refill** next to **CO₂ propellant** to fill all four tanks instantly. This simulation shortcut preserves position, velocity and spin. If the tanks ran dry, choose a thrust setting to resume the burn. The extra mass increases the thrust and flow needed for the same acceleration.

### Shoulder brake design

The fictional **38 T refit** doubles braking from 1 g to **2 g** with full
tanks, crew and Kite aboard. The four nozzles, shutters and exterior are
unchanged. Each engine must now deliver 2.198 GN.

The manifest's `brakes.maxG` is the **departure rating**. Flight sets the bank's
fixed thrust from that mass. At the 14° cant, 8.790 GN total nozzle thrust gives
8.529 GN along the hull. At departure this draws 148.05 PW, or 13.46% of the
modeled 1.10 EW reactor. Heat retained in the two loops totals 350.5 MW
including the ship's 10 MW auxiliary load. A simultaneous main burn also draws
on that shared budget.

For the 0.935 m throat radius, the idealized thrust coefficient is 1.53946. Applying
that coefficient to the throat area and magnetic pressure B²/(2μ₀) gives
2.429 GN per nozzle at 38 T. That corresponds to an ideal 2.211 g at departure.
The installed rating leaves a margin below that limit. Raising reactor output
alone does not change the field or the structural limit.

The [interactive brake study](../../../../docs/plans/flight-controls/shoulder-brakes.html)
compares winding current density, hoop stress and stopping distance across
four designs, including the earlier 26 T bank. The modeled 10× propellant
economy and extremely low heat retention are fictional.

The original shipyard renders below show the 26 T hardware. The 38 T refit keeps the same exterior and nozzle angles.

![Original 1 g installation with four shoulder brakes firing past the bow](views/shoulder-brakes-ship.png)

![Three of the four open brakes at the forward ends of the shoulders](views/shoulder-brakes-positions.png)

![The exhaust leaves 14° off straight ahead and clears the railguns and bow](views/shoulder-brakes-angle.png)

![The earlier 3.1 m nozzle and the new 4.2 m nozzle from the same angles](views/shoulder-brakes-comparison.png)

![Section through one shoulder showing the nozzle, shield, magnet, hoop and thrust frame](views/shoulder-brakes-section.png)

The exhaust is drawn at a 3° spread.

| Item | Design | Compared with today |
| --- | --- | --- |
| Throat field | 38 T in a 3.7 m bore gives 575 MPa magnetic pressure. 2 g needs 36.1 T | [SPARC’s test coil](https://arxiv.org/abs/2308.12301) reached 20 T |
| Throat winding | 132.5 MA-turns at 223.1 A/mm², assuming a 240 A/mm² limit | The same coil ran at 153 A/mm² |
| Hoop structure | 0.54 m thick, stressed to 2.16 GPa, assuming a 2.4 GPa limit | The same coil reached about 1 GPa |
| Shield | 0.85 m between the plasma and the winding | About the depth in the [ARC reactor study](https://arxiv.org/abs/1409.3540) |
| Bell cooling | 51.8 MW per engine, about 2.7 MW/m², assuming 60 MW capacity per bell | ITER’s divertor is built for 10 MW/m² |

The simulation omits plasma radiation. Even the earlier 26 T design had a rough estimate of 0.8 GW of X-rays per engine. Absorbing that much heat from four engines would exceed the ship’s radiator capacity.

The firing angle follows from clearance. Two rules set it:

- **Direct exhaust.** With 95% of the jet inside a 3° half-angle, the hull must stay 8.4° outside each lip to receive less than 10 kW/m². Bare armour can radiate that away at about 400 °C. At 14° the nearest hull is 15.5° away, the railguns 14.4° at full sweep and the point defence barrels 15°. The limit still holds if the jet spreads to 5°, which needs 14.0°.
- **Steering jets.** The waist jets fire outwards just ahead of the brakes. At 14° their 18 m plumes pass 0.2 m inboard of the brake exhaust with both at full power. A smaller angle would cross them.

The cant costs 3.0% of the thrust, against 4.2% at the earlier 16.7°. The armoured sockets are 0.5 m wider on each side at the last strut coupling, which still encloses them, and 1.1 m wider at the tip. The diagonal beams keep their full section up to the brakes and step in by up to 8% beside the wells.

The model leaves out the power feed from the main reactor, a separate brake cooling circuit, the link from the shoulder coolant runs aft to the nacelle radiators, the stray field of the four magnets, the loss of one engine and the structural loads of braking. Autopilot still flips the ship and uses the main drives.

## Simulator flight

See [Flight physics and engineering](flight-physics.html) for the offline burn calculator, thermal trial, motion equations, orbit map, worked return and corvette launch calculations.

Run `npm run dev:full` from the repository root and [launch Hyperion](http://127.0.0.1:5173/?flight=hyperion) or choose **Solar System → Spacecraft flight → Fly Hyperion**. The ship starts at full mass in a 1,000 km circular Mars orbit. **Follow ship** shows the actual GLB. **Orbit map** marks the ship in orange and traces its recent motion relative to the active reference body, initially Mars.

Select a destination in the flight display. **Auto turn** initiates immediate braking. **Autopilot** steers and controls the main drives through departure, transfer, braking and orbit insertion. The map follows the selected body. **Take control** cuts thrust and holds the current attitude. Use the cruise selector or any positive thrust setting to adjust acceleration without leaving autopilot. The controller replans the flip and may brake harder if you lower cruise late. Steering, **Coast** and **X** return manual control. **Resume autopilot** starts a fresh calculation. The controller hands back control on insertion and the ship then coasts. See [turn distance and orbit selection](flight-physics.html#autopilot) for the assumptions and limits.

Choose **Shoulder brakes** to hold the current attitude and request 2 g of reverse thrust. Use **+** to increase braking as mass falls. With Kite docked the limit reaches 2.45 g at half tanks and 3.01 g at 10% fuel. Empty tanks cut thrust.

With **Thrust assist** on, the main drives and shoulder brakes can work together during a manual turn in either burn direction. The controller increases thrust on one bank to offset the opposing bank’s contribution along the hull. Unequal braking can also push the ship sideways. Both banks draw power, consume CO₂ and produce heat. The RCS handles roll, any remaining torque and turns on coast.

Each shoulder houses a nozzle with a 4.2 m opening, recessed about a metre below the sloping armour. The two shutters slide 2.45 m each into covered pockets within the shoulder. All four engines fire after 1.2 simulated seconds of opening. Select **Real time** to watch the full stroke. Each points forward and outward at 10° in profile, about 14° from the keel in three dimensions. Equal thrust cancels the side forces. Press **X** to stop the burn before reversing direction. The hangar coast lock also disables the brakes. To preview, open [Shoulders](index.html#shoulders) and select **Brakes** or see the [open shutters](views/shoulder-brakes-positions.png). See [Shoulder brake design](#shoulder-brake-design) for the assumptions behind the rating and the firing angle.

Select **Aft view** to look directly into the drives. The camera follows changes in heading and lets you see the hull roll. The white cores and blue halos brighten as you look down the exhaust and fade off axis. They respond to delivered thrust and go dark on coast.

Focus the scene and use **Q/E** to roll left/right, **A/D** to yaw left/right and **W/S** to pitch up/down. On touch screens, select **Steering → Manual control** for the same six buttons. Pitch and yaw change the target by 1° per tap or 5° with **Shift**. Roll changes it by 5°. After a roll, subsequent yaw and pitch follow the new orientation. You can set the target while paused. On resume the ship takes the shortest turn to that orientation. Choose an automatic heading to leave manual control.

Request deck gravity from zero to 15 g. **X** cuts the main drives. Coast during a flip to avoid thrusting sideways. At full load a half-turn settles in about 200 simulated seconds. The angular rate depends on the current inertia. Flight starts at 60× and shares the simulator's pause control. **Jump to now** preserves local position and velocity relative to Mars or, on final approach and in orbit, the selected destination. It refreshes gravity and replans active guidance. It skips the intervening dates without consuming propellant or advancing either craft.

[**Hold flight & explore Sun**](../../../../docs/flight-timing.md) freezes the ship and Kite at the current flight date and restores the solar speed slider. You can run the solar model forwards or backwards and jump to other dates. **Return to Hyperion** restores the flight date, controls and previous pause setting. No time elapses aboard during inspection. A burn that was running resumes when you return. The held flight lives in this browser tab and ends if you reload it.

**Board Hyperion · Decks & hangar** opens the live interior. Select a floor in **Deck stack**, inspect its eight furnished sectors in **Deck plan** and enter a sector to **Walk**. Drag to look around. WASD moves the crew member, Space jumps or pulls up, and C pulls down. Release the controls during free fall to drift. Apply reverse input to brake. The walk view runs at real time, with an eye height of 1.65 m when standing. Choose **Recenter** to return to the current entry point. The deck selector moves you between floors instantly. The lifts, ladders and display artwork are static.

### Rear hangar operations

Open the [exterior launch view](http://127.0.0.1:5173/?flight=hyperion&view=bay) or choose **Rear hangar** in flight. The [interior hangar](http://127.0.0.1:5173/?flight=hyperion&aboard=hangar) controls the same machinery. In the exterior view, Auto runs pumps at 60×, doors at 4× and other operations at 10×. You can also set the speed manually.

1. Coast, finish the turn and resume if paused. **Recover air** takes about 303 simulated seconds to reduce pressure from 101.325 kPa to 10 Pa. Pumps draw 7,500 m³/s and store recovered air in a 3,000 m³ bank.
2. **Open doors** takes 12 s and vents about 29 kg of residual air. **Turn Kite** retracts the boarding bridge and releases the clamps over 16 s. Kite turns 90° in 40 s, pointing its bow through the ventral opening.
3. **Retrieve Kite** reverses the turn and locks the clamps. Alternatively **Launch Kite** fires the corvette’s own manoeuvring jets at 250 kN for 30 s. It accelerates to 3 m/s and then coasts. **Follow Kite** tracks the corvette. **Orbit map** shows both paths.
4. Once Kite clears the hull, choose **Rear hangar → Close doors**. Closing the doors releases the coast interlock. **Refill bay** takes about 303 s when empty and uses about 7.2 t of make-up air after launch. **Follow ship** restores the previous speed.

Kite flies independently after departure. Steering and thrust controls remain with Hyperion. The model omits post-launch capture, manual corvette controls and collisions between the two spacecraft. **Reset orbit** restores the initial docked configuration.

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
npx vitest run src/frontend/features/flight
node backend/shipyard/Martian/battlecruiser-heavy-v3/previews.mjs
node backend/shipyard/Martian/battlecruiser-heavy-v3/kite-previews.mjs
```

The build writes both GLBs, the OBJ, deck sheets, the viewer, parts inspector, practice range and [flight.json](flight.json). The simulator reads the dry mass and inertia, tank geometry, propulsion data, nozzle locations and deck schedule from this file. The fitted interiors are built at runtime from the [flight modules](../../../../src/frontend/features/flight). The two preview scripts use Playwright Chromium. Set `CHROME_BINARY` to use a local Chromium executable. Use `shipyard.Martian.arsia.vehicle()` for the flight body and `burn(g, propellant_fraction=1.0)` for a steady acceleration calculation with full tanks.
