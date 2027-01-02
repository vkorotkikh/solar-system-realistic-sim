# Scirocco · Martian assault ship and troop carrier

This [265 m reconstruction](#flight-model) carries 550 people, three launch-ready Chariots,
one [stowed spare](index.html#section/spare) and twelve Mosquito breaching pods.
Its 88,000 t dry mass includes all four landers.

The [interior study](interior-review.md) traces 4,134 m² of added floor space,
the [power budget](power-budget.md) explains the two independent feeds,
and the [clearance study](reserve-fit.md) shows how to remove the spare in a yard.

[Fly over Mars](http://127.0.0.1:5173/?flight=scirocco) with the simulator running.
Open the [3D explorer](index.html) and [flight physics guide](flight-physics.html)
offline in a WebGL 2 browser. The [screenshot gallery](gallery.html) needs the
adjacent `views/` directory. Open a picture to save the full-size JPG or jump into the simulator.
Drag to orbit, scroll or pinch to zoom, and tap an assembly to see its name.
**Wireframe** shows the triangles that form each visible surface.

To identify a compartment, open the [labeled cutaway](index.html#section).
Choose **Overview**, **Services** or **Decks** above the model. Hover over or focus a
label for its purpose. Select a link for a closer view. On small screens, pick
one landmark at a time in the second menu. For review, select **Draw** and use
red or blue ink. **Save PNG** includes the visible labels and your marks. Save
before moving the camera or changing views, which clears the ink.
The [interior review](interior-review.md) separates the current layout from proposed changes.

### Damage drill

In the [shipyard drill](index.html#damage), choose a target and press **Fire**, or click
the hull to fire through that point along the camera ray. Select **Focus hit** to see
the track from an angle. **X-ray** shows travel through the ship and compartment
intersections. Turn on **Section** to expose the decks behind the port armor.
The amber ring marks entry, the broken red ring marks exit, and the
expanding sphere marks a blast. Try **Axial** with the railgun for a stern-to-bow
shot through all 25 decks. The strip under the controls scrolls through the hits.
**Reset** reframes the view. **Repair** clears the drill.

Choose **Isolation** in a [deck plan](index.html#plan/D19) to see the sector boundaries.
The side cut shows eight pressure zones spanning three or four decks each.
Each deck has three sectors. Four dorsal annexes and three embarkation halls
add seven independently isolatable compartments for **82 sectors** in all.
In the drill, **Auto-seal** contains leaks. Use the sector controls to close or
reopen an individual seal. Air mixes by room volume. Walk shows the shutters
retracted even when the drill has closed a sector.

For consequences in orbit, open **Damage drill** in [flight](http://127.0.0.1:5173/?flight=scirocco).
Hits impart linear and angular momentum. Leaks drain CO₂ even while coasting.
On D09 the command plot shows pressure by deck. D20 reports damaged tanks, venting
and lost thrust. Total drive loss cuts the burn and disengages guidance. Repair
restores the systems and seals breaches. The changed trajectory and fuel loss remain.
The shipyard and flight keep separate damage histories.

Try **Railgun**, **Dropship**, **Armor plate** or **Superstructure**. Fire three
full-strength rail shots at the same preset to see it break apart. Two full-strength
blasts also destroy those targets. Turn off reduced motion to watch the fragments
tumble. Damage remains visible after the 16 most recent hits leave the log.
**Repair** restores missing parts. A launched boat leaves its berth open to hits.

Both viewers trace the shot against the displayed hull and docked boats. Rails lose
energy at barriers and in occupied volumes. Blasts spread locally with distance.
A breached deck loses air independently behind closed pressure doors. The model
removes groups of triangles from damaged components and simulates up to 48 loose
fragments at once. Structural support, fragment inertia and pressure loss are
approximations. The headless fallback uses a simplified hull envelope.

![Scirocco from below and forward of the port beam](views/carrier.jpg)

## Aboard and in flight

Choose **Board Scirocco** or start in the [command capsule on D09](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=9).
The command plot stays centered on Mars. **Helm** shows flight controls,
[Navigator](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=9&station=navigator)
shows the orbit and relative motion ([seated view](views/navigator.jpg)), and **Director** shows flight and vehicle status.
Choose **Take seat** to inspect a live display, then **Release** to stand.
The physical keypads and switches are modeled details.

In [Deck stack](http://127.0.0.1:5173/?flight=scirocco&aboard=stack&deck=11),
select one of 25 floors, then choose **Deck plan** or **Walk**.
In **Walk**, visit the [helm on D09](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=9&station=helm),
inspect a [bunk on D11](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=11&station=bunks)
or stand beside a [Goliath on D13](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=13&station=goliath).
**Recenter** returns you to the selected station.
If paused, choose **Resume**. Move with WASD and turn with the mouse or arrow keys.
Click the walk view to capture the pointer. Esc releases it. Lean with **Q** or **E**,
crouch with **X** and press **F** near a seat to sit or get up. Crew mag boots start on,
so you can walk down the Watch stairs to Command even while coasting. Press **B**
or tap **Mag boots** to release them. Use Space and C to move up and down in free fall.
Reengage the boots to settle back onto the deck. **Return to flight** or Esc with the cursor free closes
the interior and restores the exterior clock rate.

| [Bridge / CIC](views/aboard.jpg) | [Marine quarters](views/aboard-troops.jpg) |
| --- | --- |
| ![Command table under thrust](views/aboard.jpg) | ![Inside the Marine quarters](views/aboard-troops.jpg) |

### Who is aboard?

The [simulator manifest](layout.json) puts **550 people** aboard Scirocco.
The 430 crew share the ship with **120 Marines**, including 108 regular Marines and 12 in Force Recon.

- The [official TV breakdown](https://www.youtube.com/watch?v=w6X2deuBi4w&t=46s)
  lists 430 crew and a standard contingent of 120 Marines. Its
  [specification card](https://www.projectrho.com/public_html/rocket/images/spacewarship/expanseScirocco.jpg)
  gives no split between regular and Force Recon Marines. In season two, four Marines
  make up [one Force Recon team in Goliath powered armor](https://propstoreauction.com/lot-details/index/catalog/377/lot/115469/Lot-66-Richard-Travis-Mpho-Koaho-Light-up-Goliath-Suit-and-Powersuit-Body-Torso-with-Cuthbert-s-Helmet).
- Green Ronin’s [*Ships of the Expanse*](https://greenroninstore.com/products/ships-of-the-expanse-pdf-format)
  describes 120 Marines **plus** a Force Recon detachment of unspecified size on pp. 110–113.
  The roleplaying game gives the carrier three 32 m Troika dropships. The Troika entry
  on pp. 113–114 allows 12 armored Recon Marines per craft alongside an unspecified number of regular Marines.

We use the TV total and assign one four-person Recon team to each of the three
[Chariots](index.html#boat). That makes the 12 Recon Marines an estimate within the 120.
The 25-deck layout and assignments below are our reconstruction.

### Twenty-five decks under thrust

The bow is overhead. A 2 m crew door on the port side and a 3 m freight door on the
starboard side open to lifts outside the pressure room. Both serve D01 through D25.
In **Walk**, select **Port lift** or **Freight lift** and use **Page Up** toward the bow
or **Page Down** toward the stern. The deck selector also works. Transfers are
instantaneous. Typical floor spacing is 4 m, including a 0.24 m slab. D01 and D09
have 7 m spacing.

[Production designer Tony Ianni](https://www.inverse.com/article/27137-the-expanse-ships-design-season-2)
describes Scirocco’s combined operations and flight space. The deck key in
[*Ships of the Expanse*](https://greenroninstore.com/products/ships-of-the-expanse-pdf-format)
puts flight on deck 1, operations on 2–3 and combat information on 4. Our model
places flight control beside the armored combat information center (CIC) on D09,
158 m forward of the stern. The forwardmost deck houses uncrewed avionics.

| Decks | Spaces and equipment |
| --- | --- |
| D01 | Two banks on the [avionics deck](index.html#plan/D01) filter bow sensor returns and send contact positions and velocities to D09. Each bank has six receiver racks, six processor cabinets, breakers, cooling and a diagnostic bench. |
| D02 | Two [briefing rooms](views/briefing.jpg) share a deck with paired pilot and loadmaster simulators. |
| D03–04 | [Crew quarters](views/quarters.jpg) house 96 people in 24 twin cabins per deck, each with a desk, lockers and a private washroom. |
| D05 | The [R&R lounge](views/lounge.jpg) has a cinema, table tennis, magnetic chess, a reading area and six video booths. |
| D06 | Two serving lines and 30 eight-seat tables in the [chow hall](views/chow.jpg) feed the ship in three sittings. |
| D07 | The [infirmary](views/medical-plan.jpg) has 30 intensive care beds, including four isolation bays, and six long-term recovery beds. Four waiting rooms face two intake rooms and two labs. The deck also has an imaging scanner and two operating rooms. |
| D08 | The [life support deck](views/life-plan.jpg) has two air treatment rooms, two water recovery rooms and a glazed control booth on each side. Twelve decks also have local backup stations. |
| D09 | The [Bridge / CIC](index.html#plan/D09) has a raised watch above operations, [flight control](index.html#section/flight) behind the port bulkhead and an isolated transit passage to Chariot 03. Communications, damage control and backup air and water for D08–10 occupy 443 m² around the CIC. |
| D10 | The [training deck](views/training.jpg) has six treadmills, six flywheel presses and two padded drill courts. In free fall a runner clips a harness to the side rails. Spare harnesses hang on the racks. |
| D11–12 | The [Marine quarters](views/plan.jpg) house 48 regular Marines on each deck. Each squad shares three cabins, two worktables and equipment lockers. |
| D13 | Twelve regular Marines and 12 [Force Recon Marines](index.html#plan/D13) share the deck with the [Goliath shop](index.html#section/recon), [Marine prep](index.html#section/prep) and the [embarkation hall for Chariot 02](index.html#section/ready). |
| D14–18 | [Watch quarters](views/watch.jpg) house 334 crew in triple cabins. Each deck has 72 bunks, with 67 occupied on each of D14–17 and 66 on D18. The [boarding hall on D17](index.html#section/ready1) serves Chariot 01. |
| D19 | Two cranes and roller tracks serve [48 pallets and 108 hand cases](index.html#plan/D19). A six-bed [aid station](views/aid-station.jpg) sits on the port side between the crew lift and cold lockers. |
| D20 | [Engineering control](views/engineering.jpg) sits above the propellant system. Six crew stations monitor the plant. Guarded walkways lead to four automatic feed pumps. |
| D21 | [Repair stores](index.html#plan/D21) carry 42 hull patches and 20 shoring jacks. |
| D22 | [Filter stores](index.html#plan/D22) hold water cartridges and air filter drawers. |
| D23 | [Power switching](index.html#plan/D23) houses the transfer breakers and feeder disconnects. |
| D24 | [Pump service](index.html#plan/D24) has two test stands and six spare impellers. |
| D25 | [Recovery](index.html#plan/D25) has six sealed drums and six washdown sinks. |

[Stores on D19](index.html#plan/D19) extend into the spine, as do D14, D15 and D18.
Each extension adds a workbench and 18 sealed cases. In the aft cross-shaped
rooms, the two lifts sit at opposite ends of the passage between the tanks. D21 has 3.52 m clear
height. D22–25 each have 3.76 m.

On D11–13 each deck has 12 four-person cabins. Every bunk has shoulder and lap belts
so Marines can ride out a hard burn in bed. The three decks have 144 berths in all,
with 24 spare on D13.

### Command on D09 and Marine embarkation

The [bridge section](index.html#section/bridge) shows a two-level capsule within the
7 m deck spacing. Four consoles surround the lower operations area. Take the stairs
to the [raised watch](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=9&station=watch)
for the helm and navigation stations 2.65 m above the main floor. The passage to port
leads to the separate three-seat flight compartment.

The two enclosed approaches form a loop. From the freight landing, follow the starboard
passage through the CIC, cross to the bridge through the port hatch and return
through the aft bridge hatch. An isolated passage leads to the Chariot 03 hall without crossing the command capsule.

Take either lift to D13 and follow the chevrons to [Marine prep](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=13&station=prep).
Two lanes hold six kits and two Goliath service frames each, near the Chariot 02
[boarding hatch](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=13&station=boarding).
The [D13 workshop](views/armor.jpg) holds the ship’s twelve Goliaths in two facing rows of six.
Use **Test bench** to inspect the helmet seal rig. Magnetic boot testing is across the lane.

In the flight bay select a Chariot and choose **Walk to bay**. From **Boarding**, hold
**W** to cross the hall, ramp and open airlock into the Marine cabin. **Hall**,
**Exercises** and **Chariot** jump to individual stops.
A departed or destroyed craft leaves the gate sealed and the cabin button disabled.

Keep your magnetic boots on and follow the center aisle to the ladder. Press **F** or
tap **Climb to flight deck** to open the hatch and climb behind the two pilots.
From the upper landing, press **F** again or tap **Descend to cabin**. The hatch
closes behind you. Hold **W** to walk back through the boarding lock. Try it from the
[Chariot 02 cabin](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=13&station=chariot).

[See the upper landing behind both pilot seats](views/chariot-flight-deck.jpg).

| Deck | Full route | Activity beside the lane | Cabin |
| --- | --- | --- | --- |
| D17 | [Chariot 01](index.html#section/board1) | [Stretcher and pallet drills](views/exercises-17.jpg) | [Aft cabin](views/chariot-17.jpg) |
| D13 | [Chariot 02](index.html#section/board2) | [Goliath service](views/exercises-13.jpg) | [Middle cabin](views/chariot-13.jpg) |
| D09 | [Chariot 03](index.html#section/board3) | [Belay training](views/exercises-9.jpg) | [Forward cabin](views/chariot-9.jpg) |

The exercise equipment is static. The [interior study](interior-review.md) gives
the clearances and pressure boundaries for each route.

The raised watch, linked consoles and lit stair follow
[Lee Fitzgerald’s Scirocco command study](https://leefitzgerald.artstation.com/projects/Z5Lg41).
The [set designers’ discussion of Martian interiors](https://www.inverse.com/article/27137-the-expanse-ships-design-season-2)
informed the restraint frames, work lights and gray and red finishes. Deck assignments,
room dimensions and access routes are reconstruction choices. The Recon cabins
open behind the racks, and engineering access skirts the plant wells.

### Casualty reception

The ship has **42 patient beds** shared by 430 sailors and 120 Marines. The
[30 ICU beds](views/icu.jpg) on D07 can take the equivalent of a quarter of
the Marine complement. That count includes the [four filtered isolation bays](views/ward.jpg).
The six [long-term beds](views/recovery.jpg) occupy the old port scanner bay.
The [starboard scanner](views/imaging.jpg) and both [operating tables](views/medical.jpg)
remain available for procedures and are excluded from the bed count.

On [D07](index.html#plan/D07), select [Crossing](views/crossing.jpg) to look toward the freight lift.
The passage measures 2.04 m between walls and 1.74 m at the frames. Doors lead to [waiting rooms](views/waiting.jpg), [triage](views/triage.jpg) and pathology.
At the middle pair of doors, turn dorsal for intensive care or ventral for the operating rooms, imaging, [sterile supply](views/sterile-supply.jpg) and recovery. On [D19](index.html#plan/D19),
choose **Aid station** in Walk to enter the backup clinic near engineering.
It has its own gas bottles and battery reserve. The ten cold lockers now
share one bank. Each is 1.24 m wide, down from 2.5 m.

These are modeled treatment spaces. The bedside displays show test traces.
The simulation does not assign patients, staff the rooms or predict outcomes.

| Deck | Views |
| --- | --- |
| D01 | [Receivers](views/avionics.jpg) · [Tracking](views/tracking.jpg) · [Diagnostics](views/diagnostics.jpg) · [Deck plan](views/flight-plan.jpg) |
| D07 | [Plan](views/medical-plan.jpg) · [ICU](views/icu.jpg) · [Recovery](views/recovery.jpg) · [Surgery](views/medical.jpg) |
| D09 command | [Armored capsule](views/capsule.jpg) · [Operations](views/operations.jpg) · [Raised watch](views/gallery-watch.jpg) |
| D09 flight | [Port compartment](views/flight-control.jpg) · [Flight stations](views/pilot.jpg) · [Helm](views/helm.jpg) · [Director](views/director.jpg) |
| D13 boarding | [Prep area](views/prep-plan.jpg) · [Equipment](views/prep.jpg) · [Boarding hatch](views/boarding.jpg) |
| D11–13 | [Bunks](views/bunks.jpg) · [Recon deck plan](views/recon-plan.jpg) · [Goliath](views/goliath.jpg) |

### Wearing the Goliath Mk II

[Open the D13 rack](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=13&station=goliath)
and press **F** or select **Equip Goliath**. The selected frame empties when you step out.
Press **V** to switch between the visor and the chase camera. Turn with the mouse or drag on a touchscreen.
The chase camera moves inside the helmet when a bulkhead blocks its view.

Use **WASD** to walk and **B** to toggle the magnetic boots. Tap **Space** or press **J** on deck for
one assisted jump. Hold **Space** for jet thrust. With gravity the suit limits ascent to leave helmet clearance.
In free fall, use **Space**
to lift off, **C** to descend and **WASD** to thrust across the deck. Apply opposite
thrust to brake. Away from the Chariot ladder, **F** doffs the suit and returns it to its rack. Jet propellant
persists through deck changes and equipment swaps until **Return to flight**.

The simulator estimates 140 kg of armor, 100 kg for the operator and 10 kg of propellant.
The jets supply up to 4 kN with a modeled exhaust velocity of 2,400 m/s. A governor limits
powered motion to 3 m/s in the commanded direction. Gravity and existing drift still act
on the wearer. The boots provide up to 1.5 kN of magnetic adhesion. These values and the
2.24 m standing height are modeling choices.

In the [motion study](goliath.html#motion), select **Landing** and scrub through
the approach, jet braking and knee compression. The suit starts braking when
it predicts a touchdown above 4 m/s and has fuel available. In a simulated 5 m
drop at 0.38 g the assist spends about 0.41 kg to reach 2.5 m/s at contact.
With an empty pack the same fall reaches 6.1 m/s. Watch the hands open to brace
and the elbows spread as the legs take the load. The [Spine close-up](goliath.html#spine) replays that same landing at quarter
speed. The readout measures the change in total spacing between the three
lumbar pivots relative to their resting position. [Mark up the loaded plates](goliath-review.html#spine) at 20.16 s.
The landing limits are simulator settings.

The [cinematic viewer](goliath.html) runs offline. Pause on a detail and select **Orbit**
to inspect it. The film and the wearable suit share an articulated model, with a lighter
version for the racks and Chariot clamps. The closed faceplate follows the supplied
four-view turnaround. The layered shells and finishes draw on
[Ryan Dening’s Martian power armor study](https://deningart.artstation.com/projects/qeBm5e).

[![Goliath Mk II from the front, left, back and right](views/goliath-turnaround.jpg)](views/goliath-turnaround.jpg)

[Inspect the helmet](goliath.html#helmet) · [Inspect the backpack](goliath.html#pack) · [Inspect the right gauntlet](goliath.html#wrist)

Open [Armor markup](goliath-review.html) or the [thruster close-up](goliath-review.html#thrusters)
to draw on the model renders. Choose the pen, arrow or ellipse, then drag with a mouse,
stylus or finger. Zoom with the wheel or +/− and use the hand tool to pan.
**Save PNG** exports the entire view at its original resolution. **Original** downloads
a clean copy. The browser keeps marks separately for each view on this device.
Clear removes the current view’s marks and can be undone before reloading.

The helmet and backpack carry the **NOMAD** callsign. The helmet close-up
shows the engraved brow plate, smoked visor and recessed cheek lights.
The smoked faceplate is 85% opaque. The Marine's face is faintly visible
behind the reflections. Opaque red goggles cover both eyes. A continuous inner liner
backs the shell and overlaps the collar as the head turns. The empty suit at
the rack has no occupant. Compare the [worn visor](goliath-review.html#wearer)
with the [helmet shell](goliath-review.html#helmet).

The [fabric chest rig](goliath.html#vest) fits over the breastplate and fastens
at the waist. Each of the six spare magazines has a separate pocket that folds
down as the Marine draws a replacement. Watch the [reload](goliath.html#reload)
or inspect the [rifle](goliath.html#rifle) and [kneeling stance](goliath.html#kneel)
in the motion study. Each shot has a matching **Mark up** view.

The left shoulder pod shows one round through its inspection slot. On the range
the slot clears after launch and shows the next of four rounds as it feeds.
The raised neck guard and longer pod follow the rear close-up and
[Legacy Effects’ fabrication photos](https://www.legacyefx.com/expanse).
Of the eight fittings in the backpack manifold, the lower center and two outboard
jets fire during boost. The recessed outer pair points about 60° downward. Two calf jets
share the same propellant budget. The belt carries the lower spine and hip plates.
The [right wrist cannon](views/goliath-wrist.jpg) has a six-barrel cluster that
rotates one position per shot. The player, boarding team, Chariot crews and
empty suits share its silhouette. The 86.8 mm outer diameter and 96 mm exposed
length are model dimensions estimated from the supplied artwork.

[Cinematic still](views/goliath-film.jpg) · [Wearing the suit aboard Scirocco](views/goliath-worn.jpg)

### Goliath firing range

[Preview the mission interiors](gallery.html#interiors) from the Marine’s perspective.
Choose **Range** on D13 to open a separate exercise in the Goliath visor. Weapons
stay safe during the carrier walkthrough. The range uses the same suit, magnetic boots, jets
and movement solver as the carrier.

- [**Earth**](goliath-range.html#earth) starts inside the Chariot at 1 g. Look around
  while the craft descends. Follow Goliath 2 down the ramp when the lights turn green.
  Cross the plaza and press **F** near the center of the Directorate gate. Enter the
  building and clear all eight defenders. The site spans 40 × 96 m.
- [**Chariot ladder**](goliath-range.html#chariot) starts the same mission facing
  the aft ladder. Wait for the landing, then press **F** or tap the hatch prompt.
  On the flight deck, look around and press **F** to descend facing the ramp.
- [**Drill**](goliath-range.html#trainer) opens on the walkway in
  [Scirocco’s training bay](index.html#trainer). Walk into Mosquito 01 with **W**.
  Press **F** inside or tap **Seal & start drill**. The aft doors close, the pod
  clamps onto the training wall and a simulated blast opens the way into Hull Watch.
  Clear the deck with three Goliaths. Press **F** at the marked lift to reach
  Sickbay. Clear Sickbay and return to the same lift for Command.
  [Show the bay in the hull](index.html#trainer/hull) or
  [review the compartment layout](mission-review.md#boarding-drill).
- [**Ship**](goliath-range.html#ship) starts inside a boarding pod at 0.38 g.
  The Mosquito has a 2.76 m cabin ceiling and 2.50 m clearance through the collar.
  Look to either side to see six seated Marines under overhead grab rails.
  Two unstrap to join you and Goliath 2. The Mosquito clamps to the target
  and blasts through the hull. The inner doors retract after the seal check.
  Move through the opening without pressing an interaction key.
  Four guards cover a 33.6 m passage running along the hull. Turn left or right
  and follow the lift markings through Maintenance or Planning. A three-person
  reserve can fall back to defend the lift. Clear Command Support and press
  **F** at the lift. Continue through Habitation & Medical to the
  Combat Information Center. Each of those decks has six defenders. All three
  measure 34 × 58 m. Each one-way lift replaces the player's armor plates and
  preserves Marine health and squad losses plus player ammunition, weapon selection and jet fuel.

The blast alerts the first watch aboard ship. On Earth, move, lean, fire or select
**Diagnostics** after deployment to begin combat. Goliath 2 carries a separate rifle,
follows you and can be injured or lost. A kill by any squad member counts toward
clearing the area. Listen for friendly reports and intercepted
UNN radio calls. Click or use a gameplay key to enable browser audio. Captions
identify the speaker by uniform number. **Controls** pauses the exercise.

Press **F2** in any of the five exercises to open Diagnostics. Press it again
to return to play or the results screen. During missions, the **Role** column names the assignment.
**Cover** indicates whether a nearby surface shields the chest from the tracked threat.
**Sees** shows which Marine a defender can see. The exercise continues while this view
is open. [Read the gameplay checks and development skill report](mission-review.md).

The original [squad planner](goliath/teamPlan.mjs) draws on the distinction
between holding, moving and searching in [OpenJK](https://github.com/JACoders/OpenJK/blob/master/code/game/AI_Stormtrooper.cpp#L1744)
and the way [Quake III Arena](https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/ai_team.c#L802)
assigns and announces orders when team objectives change.

A soft mosaic follows each defender's face through movement and falls.
Hits interrupt their stance. A fatal hit sends the body and rifle tumbling
independently. The simulation approximates standing hit zones and limb motion.
Fallen bodies do not obstruct the player.

Armored partitions and quilted aramid panels stop shots and shield occupants
from blasts. Impact marks show where rounds stopped. Cover stays intact.
The operator starts with 100 armor and 100 Marine health. The HUD tracks them separately. Defenders have
30 points of chest protection. These are game values. The simulation does
not predict penetration of real materials.

| Action | Controls |
| --- | --- |
| Walk, strafe or back up | **WASD** or the on-screen stick. Hold **Shift + W** to sprint with the rifle lowered. Speed rises from 8 to 12 mph over roughly 3.5 seconds. |
| Look and aim | Move the mouse to turn the suit. Hold right click for the rifle sight. Click to fire and capture the mouse. **Esc** releases it and pauses play. Touch drag and the arrow keys also turn. |
| Peek around cover | Hold **Q** to lean left or **E** to lean right. Release to center. The visor and weapon shift while the feet stay in place. Walls limit the lean. |
| Interact | Press **F** at the Chariot ladder, flight deck, Earth gate or ship lift, or tap the prompt. |
| Crouch or stand | **X** toggles crouch. Hold **Shift + W** past 3 m/s and tap **X** or **Slide** to slide. You stay crouched when you slow down or reach cover. The Marine lowers the visor by 68 cm, kneels at rest and takes shorter steps when moving. |
| Switch between chase and helmet | **V** or the camera button. The visor takes over near obstructions. |
| Fire at the reticle | Click the view, press **Enter** or hold **Fire** for sustained fire. |
| Reload | **R** or **Reload**. Each weapon keeps its own ammunition and reload timer. |
| Missile lock | Select **3** and hold the reticle over a target until the brackets close. Press **L** or tap **Lock** to toggle automatic tracking. |
| Jump | Tap **Space** or **Jump** from the deck. **J** also jumps. Missions limit boosts to 4.65 m. |
| Lift off or descend | Hold **Space** or **Jump** for thrust. Hold **C** or the down button to descend. |
| Toggle magnetic boots | **B** or **Mag boots** under **Controls**. |
| Pause or start over | Press **Esc** or **P**, or choose **Controls** to pause and open settings. **Reset** restores the operator, ammunition and opposition. |

Earth, Ship, CQB and Lanes share sensitivity, vertical inversion, graphics quality
and reduced motion settings in the same browser. The default sensitivity of 3.91
halves the previous turn rate. At 1.0 the scale is [0.022° per input unit](https://counterstrikego.com/guides/cs2-sensitivity-calculator/).
Browser mouse acceleration can change the physical distance needed for a turn.
On the carrier, **P** pauses the walkthrough. **F2** diagnostics are specific to combat exercises.

Select **2** for the rifle. Hold right click to raise its holographic sight in any exercise.
The green aiming mark stays lit with the rifle lowered. The single barrel feeds from behind the trigger. Fire a shot, then press **R**
to see the support hand remove the magazine, take a spare from the chest rig, insert it and
return to the grip. The vest holds six spares and two inert flash canisters.
The rifle fires 10 rounds per second (600 per minute). Seven 50-round magazines give
you up to 350 shots. An empty rifle reloads automatically while spares remain.
Reloading early discards any rounds left in the magazine. Check the visor for a full
magazine or an empty vest if **R** has no effect. **Reset** replenishes the vest.

Switch to **1** or **3** to stow the rifle muzzle-down on a magnetic mount clear
of the backpack jets. Switching during the two-second reload pauses the exchange
until the rifle is selected again.

For [CQB](goliath-range.html#house), disable five drones in a single-deck
plywood course with four connected sectors. Watch the carbines as the drones
plant their feet before a burst. Crouch behind an orange rail
to break sight. Watch the separate armor and health readings as you take hits. Select **Mouse look** to capture the pointer without firing.

For practice without return fire, select [Lanes](goliath-range.html#lanes).
One target sits 18 m straight ahead and four others move across the lanes.
Each starts at 100 health and returns three seconds after destruction. House drones
stay down until the next run.

In all exercises, the wrist gun
and rifle stop at the first hit on the sight line. Missile lock takes about 0.32 s.
On touchscreens, drag to center a target and tap **Fire** after lock.
A locked shot follows its target even after a weapon switch. Without a lock the
round aims at the point selected at launch. It clears the left shoulder in 0.2 s,
then accelerates from 11 to 38 m/s. The exercise checks the full path between
updates at 120 Hz. These speeds and timings are gameplay choices.

| Select | Range loadout | Rounds per reload | Base damage per hit |
| --- | --- | ---: | --- |
| **1** | Right wrist rotary gun | 90 | 18 |
| **2** | Two-handed MCRN rifle | 50 | 42 |
| **3** | Shoulder missile pack | 4 | 100 on contact, tapering to zero at 5 m from the blast |

These are exercise settings. The model draws on the [screen-used right gauntlet](https://propstoreauction.com/lot-details/index/catalog/377/lot/115412),
[the Donnager rifle](https://propstoreauction.com/lot-details/index/catalog/412/lot/131922/Lot-62-The-Expanse-2015-2022-MCRN-Assault-Rifle-with-MMC-Pistol)
and [the series' shoulder launch sequence](https://weaponsoftheexpanse.com/2021/02/20/the-weapons-of-the-goliath/).
The rifle has a support grip and room for armored gloves. The exercise does not assume
a specific television weapon caliber. Mk II is the simulator's designation.

The visor map covers an 18 m radius, with your heading at the top. A green
marker tracks your partner. Red contacts require a clear line from your visor.
A gold diamond points toward the active entry or lift and stays on the rim
when it is beyond map range. The top bar tracks armor. The ammunition display
shows loaded rounds and remaining magazines separately.

The [practice helmet view](goliath-range.html#lanes-visor) combines the low curved scale and suit
outline seen in [Prime Video's footage](https://www.youtube.com/watch?v=A0jfki89EpE&t=225s)
with live simulation data. The vertical strip beside the suit shows jet propellant.
Highlighted soles indicate magnetic boots. The scale reads zero along the range,
or toward local −Y aboard Scirocco. Drone tags show distance and remaining health.
The segmented sight flashes when damage registers. See also [motion designer Rhys Yorke's account of the show's interfaces](https://www.hudsandguis.com/home/2021/theexpanse).

[![Approach to the UNN Directorate](views/goliath-range.jpg)](goliath-range.html#earth)
[![Cutaway of the four-storey training bay](views/boarding-trainer.jpg)](index.html#trainer)
[![Board Mosquito 01 by the gangway](views/trainer-gangway.jpg)](goliath-range.html#trainer)
[![Inside the breach pod](views/goliath-visor.jpg)](goliath-range.html#ship)
[![Mosquito jump seats and Goliath restraints](views/mosquito-seats.jpg)](goliath-range.html#ship)

### How life support reaches the ship

On [D08](index.html#plan/D08), choose [Crossing](views/life-crossing.jpg) in **Walk**.
The passage runs from the port crew lift to the starboard freight lift.
Teal signs lead to air treatment. Blue signs lead to water recovery.

- On the air side, choose [Controls](views/controls.jpg) to read the process diagram.
  Both boards show design loads for the whole ship. Turn around to see the
  [sampling bench](views/life-samples.jpg). The [filter aisle](views/life-filters.jpg)
  runs behind the booths, with [reserve gas](views/life-reserve.jpg) along the hull.
- On the water side, follow the [service aisle](views/life-service.jpg) to the spill kit.
  Take the first side door for [respirators and test supplies](views/life-supplies.jpg)
  or the second for [water recovery](views/water.jpg).

Select [Fresh water](index.html#section/water) to see four separate reserves
in the armored shoulders outside the spine. The teal cylinders stack two high and two wide.
Select a bank to see its baffles, gauge and shutoff. Two banks feed each main.

| Bank | Adjacent deck and side | Distance from stern |
| --- | --- | --- |
| [W01](index.html#section/water1) | D20 engineering, starboard | 117 m |
| [W02](index.html#section/water2) | D13 Marines, port | 144 m |
| [W03](index.html#section/water3) | D09 command, starboard | 161 m |
| [W04](index.html#section/water4) | D04 crew quarters, port | 183 m |

The 16 straight bores measure 2.16 m across and 9 m long. They hold about
132,000 L per bank or **528,000 L total** before counting the curved ends.
The fixed 88,000 t estimate includes this allowance. The valves are visual details.
Paired stations on D03–04, D06–07 and D11–18 carry smaller water buffers, oxygen
and local air filters.

| [Air treatment](views/life-support.jpg) | [Water recovery](views/water.jpg) | [Process diagram](views/controls.jpg) |
| --- | --- | --- |
| ![Paired scrubbers](views/life-support.jpg) | ![Recovery and electrolysis](views/water.jpg) | ![Air and water paths](views/controls.jpg) |

The layout draws on [NASA’s space station life support systems](https://www.nasa.gov/reference/environmental-control-and-life-support-systems-eclss/).

- **Air.** The [air treatment section](index.html#section/filters) shows 20 pleated prefilter elements,
  ten in each [bank](views/filters.jpg). They trap dust in returning cabin air. A separator removes condensate
  and alternating molecular sieve beds capture CO₂. Follow the teal supply ducts overhead
  toward the distribution shafts.
- **Water.** The treatment racks filter condensate and distillate. Blue lines route clean water
  to storage and to the electrolyzers, which split water to supply oxygen. The greywater and brine
  return is separate. Emergency gas bottles have independent regulators.

[NASA’s baseline metabolic rates, table 1](https://ntrs.nasa.gov/api/citations/20100036823/downloads/20100036823.pdf#page=3)
assume each person consumes 0.84 kg of oxygen and exhales 1.00 kg of CO₂ per day.
For 550 people that is **462 kg of oxygen and 550 kg of CO₂ per day**.
These are planning estimates. Flight does not track breathing gas or water consumption.

### Engineering watch

In [D20 Walk](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=20), choose a console and
**Strap in**. The six [harnessed seats](views/seats.jpg) cover fusion power, main drives, CO₂ supply,
coolant, steering jets and flight state. Drag to look around during a burn or coast.
**Release** returns you to the selected walking position.

| [Control room](views/engineering.jpg) | [Plant monitor](views/readouts.jpg) | [Fusion console](views/console.jpg) |
| --- | --- | --- |
| ![The two plots flank the aisle](views/engineering.jpg) | ![Tank mass, feed, thrust, temperatures and drive state](views/readouts.jpg) | ![Watchkeeper’s view at the fusion station](views/console.jpg) |

The rotating [3D projections](views/projectors.jpg) show the four drives around the two reactors and the
four main CO₂ tanks with their four nacelle buffers. Switch between **Burn 0.38 g** and **Cut thrust** to compare
the readouts. The plant monitor includes steering consumption in total CO₂ draw. The side panel
lists the main drive alone.

The [deck plan](views/engineering-plan.jpg) shows the compartment, two side doors and six open
inspection wells. Two [service benches](views/service.jpg) flank the control room entrance. Follow either
[catwalk](views/catwalk.jpg) to the pumps or take the center bridge over the [machinery](views/machinery.jpg). Each pump has a local
display and a [guarded emergency isolation wheel](views/backup.jpg). The simulator draws CO₂
automatically. The emergency wheels are visual equipment and cannot isolate a tank in flight.

### Fuel and propulsion

The [two ring reactors](index.html#reactor) sit 30.475 and 49.025 m from the stern.
Each supplies 82.5 PW. The [power view](index.html#section/power) follows the
separate feeds from both rings to each of the four drives, two railguns and
the D20 switchgear. Branches serve the dorsal runs and D23. The model uses
aggregate ratings. It does not simulate electrical losses or thermal limits.

In the [tank cutaway](index.html#section/tanks), four blue CO₂ tanks span
72.875–104.675 m from the stern, 6.625 m closer to the drives. Paired shoes connect
each hoop to the hull. D22–25 lie between the tanks and D21 between the feed lines. Four [nacelle buffers](index.html#section/buffers)
span 21.2–42.4 m and together carry one seventh of the same propellant load. D20 monitors all eight
vessels through the four existing feed stations. Each tank loses its own share of the total flow when
punctured. A hit on Drive 1 can also puncture N01. The smaller outboard vessels with orange bands store deuterium for
the two reactors. The ship’s fixed mass includes that fuel. The drives and steering jets draw CO₂ in flight.
The [propellant study](propellant-study.md) compares the full 31,972.42 t load
with shorter mains and smaller initial loads for different mission durations.

| [D05 · Cinema](views/lounge.jpg) | [D10 · Training](views/training.jpg) |
| --- | --- |
| ![Off-duty cinema on the lounge deck](views/lounge.jpg) | ![Slatted treadmills and flywheel presses on the training deck](views/training.jpg) |

### Inspect the carrier layout

Open [Cutaway](index.html#section) and select **Systems** to jump to a cross section.
The layout and round sizes below are design choices for this model. The decks,
drill and flight simulation share the same 265 m hull.

[![Longitudinal cut showing the trainer beside the Chariots](views/section.jpg)](index.html#section)

| Area | What to look for |
| --- | --- |
| [Bow launchers](index.html#section/tubes) | Each of five large covers protects a 2 × 2 bank. The five smaller cells each serve one light round. Main rounds measure 6.63 m × 1.46 m in diameter and light rounds measure 3.45 m × 0.74 m. |
| [Magazines](index.html#section/ammo) | Three racks hold 60 main reloads. Ten light rounds wait at the breeches and 48 more occupy two sections of the [spine](index.html#section/spine). An armored hoist connects them through the truss. |
| [Hull cables](index.html#section/cables) | Two slim covered runs follow the dorsal liner between the [water reserves](index.html#section/water). Four occupied rooms extend between them. |
| [Backup power](index.html#section/reserve) | Emergency batteries sit on D01, D08, D13 and D20. |
| [Reserve Chariot](index.html#section/spare) | A fourth lander sits on skids below the trainer and repair depot. A crane and removal of the lower guard are required to get it out. |
| [Embarkation halls](index.html#section/ready) | Each hall has two six-seat benches beside a level ramp. Kit lockers, suit checks and supply lifts occupy the space between the berths and the pressure hull. |
| [Boarding trainer](index.html#trainer/hull) | At 165–181 m from the stern, the trainer fits just forward of Chariot 03. The service pit aligns with D08. Three exercise floors line up with D07–D05. Walk mode on D10–D13 offers a shortcut to the separate drill. The D07 side lock stays shut. |
| [Flank galleries](index.html#section/flanks) | Spaced liners, filter spares and cable trunks sit outboard of crew spaces. The passages clear the boarding locks. The [overhead ducts](index.html#section/air) connect to the air treatment risers through eight divided bays. |
| [Repair depot](index.html#section/repairs) | Staged hull patches and telescoping shores separate the trainer from the [forward stores](index.html#section/stores). Cases and inspection drones fill the former bow training space, below the launch plant. |
| [Keel cooling](index.html#section/cooling) | Four pairs of pump and exchanger banks sit along the keel. The two pipes link the banks below the tanks, berths and forward stores. |

These service spaces are cutaway models. The launchers, hoists and handling equipment are static.
The damage drill tracks hits on the magazines, feed, trainer and individual tanks. The flight model
uses the revised tank positions for mass distribution, inertia and leaks.

### Inside a Chariot

The [TV specification card](https://www.projectrho.com/public_html/rocket/images/spacewarship/expanseScirocco.jpg)
names the three craft **Chariot-type attack dropships**. Each modeled Chariot is
22 m long and 17.6 m wide. In the [ventral bay](index.html#bay), 12 m of the hull sits
inside the cradle and the aft 10 m projects beyond its lip. The closed ramp faces
inward toward the carrier’s embarkation hall. It lies flat for boarding in the cutaway and Walk.

Follow the [boarding route](views/skiff-marine-cabin.jpg) from the ramp to the ladder.
When deployed, the sliding extension gives the ramp a 4.80 m walking surface and a
4.25 m horizontal reach at 27.7°. The [profile overlay](views/skiff-overlay.jpg)
shows the cabin and deployed ramp in the same projection as the external hull.
The [cutaway](index.html#boat) shows the 3.50 m airlock measured between door
centers and both 2.94 m door openings. Behind the inner door, the [Marine cabin](index.html#cabin)
widens to 6 m across the pressure shell, with 3.62 m clear between the suit racks.
The ladder bay narrows again beside the aft lift engines. These dimensions are
reconstruction choices.

The [kit view](index.html#kit) shows six cases for reconnaissance gear, ammunition,
ordnance, restraints, medical supplies and suit service. Twelve packs sit beneath
the folding seats. The [landing squad](index.html#squad) uses the Mk II helmet and
field vest on a lighter body mesh for the group view.

The [Chariot walkthrough](goliath-range.html#chariot) uses that same geometry.
The cabin follows the supplied side section and [Ryan Dening’s production art](https://deningart.artstation.com/projects/RyJwRm).
The brushed surfaces, tread strips, padding and instrument graphics are generated
locally. The two halves of the pressure hatch drop off the seal, separate into
deck pockets and close again once the Marine is clear on the lower deck.
See the [first-person climb](views/chariot-ladder.jpg) and [flight deck from the landing](views/chariot-cockpit.jpg).

The [airframe](index.html#airframe) carries two smaller guns on opposite corners and
a remote 40 mm grenade launcher on the starboard bow, across the ramp from the port gun.
Both forward mounts use a 1.80 m base. The launcher is an added visual model with no firing controls.
I found no skiff grenade caliber in the [production drawings](https://deningart.artstation.com/projects/RyJwRm)
or the [opening chapter of *Caliban’s War*](https://worldswithoutend.com/novel.asp?ID=3888).
The 40 mm size follows a [real remote mount](https://www.army.mil/article/238963/vng_soldiers_train_on_crows_remote_weapons_system)
as a visual reference. The novel’s 2 mm figure describes a suit gun.

Two pilots sit side by side above the cabin. The [flight deck plan](views/skiff-flight-deck.jpg)
shows 2.06 m between seat centers and 4.42 m between wall panels. Compare the
[longitudinal section](views/skiff-section.jpg), [profile](views/skiff-profile.jpg)
and [top and front projections](views/skiff-beam.jpg). The sensor tower rises at
70° from the deck.

The [four-view drawing](views/skiff-turnaround.jpg) follows North Front’s *MCRN Scirocco
03 B Turnarounds* for Alcon (11 December 2015). At 22 m hull length, the 368 by 460 pixel
plan gives a 17.6 m beam. The landing view exposes four lift jets behind folding shields.
The entry view closes the shields and ramp. The three pairs of rocket tubes at the stern
lean 12° toward the bow. That angle and the interpretation of the aft instrument as
optics are estimates from the side view.

Select [Top](index.html#skiff-plan) for a stern-up view of the closed hatch, or
[PDC](index.html#skiff-mount) for a close-up. Use **Deploy PDC** and **Stow PDC** to
cycle the two covers and the 3.41 m lift above the airlock. The gun spans about 63 pixels
in front view and 83 pixels in profile on the drawing, suggesting a head roughly 3 m wide
and 4 m long. The model measures **3.02 m across the armored housings** and **4.01 m
from rear to muzzle** at its displayed elevation. It retains Hyperion’s six 40 mm bores
with a longer barrel cluster and wider side housings. The docked skiff is 8.83 m high.

In flight, each PDC stays stowed until that boat clears the carrier’s launch
interlock. Deployment takes 1.8 simulated seconds. The mount is visual only.
Its motion does not change flight inertia, and it cannot fire.

[Ryan Dening’s season two cutaway](https://deningart.artstation.com/projects/RyJwRm) shows
one cabin wall with five seats down, one folded and two powered suits. We mirrored that wall
to give each boat **12 folding seats for regular Marines and four Goliath clamps for Force Recon**.
With all seats down, the three boats could move **48 Marines** in one trip, 36 regular Marines
and 12 in Force Recon, with six pilots flying the boats. The dimensions, pilot count and
mirrored seating are modeling choices.

The [landing scene](index.html#landing) shows Marines on the lowered ramp and a Goliath in the doorway, inspired by
[North Front Studio’s landing concept](https://images.squarespace-cdn.com/content/v1/52d733b4e4b0c692d7416d9a/1708977474126-MY0XNO0NW4VAYUSBF5GN/NF_scirocco_dropship_03_ext_HR.jpg).
The armor shop, loaded Chariot and landing scene show the same equipment at different stages of a mission.
The landing is a static 3D scene. You can orbit the craft and inspect it from below.

| [Airframe](views/airframe.jpg) | [Chariot cutaway](views/boat.jpg) | [Troop cabin](views/cabin.jpg) | [Landing](views/landing.jpg) |
| --- | --- | --- | --- |
| ![Ramp and shoulder guns](views/airframe.jpg) | ![Two-level cabin with a forward airlock and ramp](views/boat.jpg) | ![Seats and armor clamps along the aisle](views/cabin.jpg) | ![Marines disembarking under lift thrust](views/landing.jpg) |

### Testing a launch in flight

Open **Dropships** in the flight strip or [start at the three bays](http://127.0.0.1:5173/?flight=scirocco&view=dropships).
The live launch is an **uncrewed test**. All 550 people stay on Scirocco.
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
| Amidships and aft | [Shoulders](views/shoulders.jpg) · [Railgun](views/railgun.jpg) · [Breaching pods](views/pods.jpg) · [Ventral hangar](views/docked.jpg) · [Reactor](views/reactor.jpg) · [Stern](views/stern.jpg) |
| Systems and decks | [Deck stack](views/stack.jpg) · [Deck plan](views/plan.jpg) · [Propulsion](views/propulsion.jpg) · [PDC layout](views/pdc.jpg) · [Flight physics](views/physics.jpg) |

- [Bow](views/bow.jpg) shows five large hatches and five smaller cells beneath the armored brow.
  The main hull tapers from 82.2 m at the chine to about 44 m beneath the command spine.
  The sloping sides of the spine continue that taper to a 20.9 m roof.
- The [starboard railgun](index.html#railgun) sits on the sloping shoulder. The bearing
  stands 14.7075 m above the shoulder measured perpendicular to its surface. Raising the
  bearing by 3.58 m gives the turret clearance over the armor.
- [Pods](index.html#pods) follows the row of six Mosquito breaching pods on the port flank.
  A matching row runs along the starboard side. Both banks sit in wells 1.92 m deep.
  The hatches face 34.6° above horizontal, aligned with the boarding locks behind them.
  The [TV breakdown](https://www.youtube.com/watch?v=w6X2deuBi4w&t=46s) lists twelve pods.
  The simulator leaves their passenger capacity unspecified.
  Open the [troop section](index.html#section/troops) to see the slope across the ship.
- [Dropships](index.html#bay) looks up into the numbered cradles 128.58, 144.58 and 160.58 m from the stern.
  Choose **Separate dropships** to move all three craft clear of the collars.
  **Return to bay** brings them home. [Inspect the separated craft](index.html#bay/separated)
  or [open the still](views/bay.jpg).
- [Cutaway](index.html#section) opens a [longitudinal section](views/section.jpg).
  Use the centerline labels to locate the decks. Slide the plane through the hull
  or choose **Quarters** for a [transverse section](views/troops.jpg) through the Marine quarters on D11.
  The dorsal truss protects the light magazine and the deck extensions. Other presets show the tanks, Recon workshop, [crew quarters](index.html#section/crew),
  air prefilters and the three areas on D09.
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
For the [265 m model](model.mjs), we scaled the carrier exterior and breaching pods by 1.325
and sized the Chariots separately. This reconstruction has two railgun turrets on the
sloping shoulders, both barrels parallel to the spine, and an overall beam of 100.64 m.

[layout.json](layout.json) stores the reference dimensions. The [hull scale](scale.mjs)
applies to the tanks, reactors and docking positions. D01–20 keep their original
spacing and move 28 m toward the bow. The [deck directory](deckTour.mjs) gives D20 a
position of 114 m from the stern. D25 is at 91 m and D01 at 193 m.
The model uses +Z toward the bow, +X starboard and +Y dorsal.
The [flight GLB](scirocco.glb) rotates the bow to +Y for the renderer.
Flight loads the interior on boarding. The inspector builds it on the first interior view.

In flight, use **W/S** for pitch, **A/D** for yaw and **Q/E** for roll.

| Component | Modeled load or rating |
| --- | --- |
| Dry ship | 88,000 t including three active dropships and one yard spare at 300 t each, and twelve breaching pods of about 138.8 t each |
| People | 430 crew and 120 Marines add 55 t at 100 kg per person including kit |
| Chilled CO₂ | Four main tanks (31.8 m long, radius 8.28125 m) and four nacelle buffers (21.2 m long, radius 4.140625 m) hold 31,972.424 t total |
| Departure mass | 120,027.424 t with full tanks, all personnel and all four dropships aboard |
| Propulsion | Four 2.4 GN drives, 9.6 GN total, 9.275 m nozzle radius, 8 g command limit |
| Power and cooling | Two 82.5 PW fusion reactors and 4,494.4 m² of radiator area |

At departure mass, an 8 g command needs 9.41654 GN of thrust and 158.594 PW in the
[flight model](../../../../src/frontend/features/flight/vehicles.ts).
The tank estimate assumes a bulk density of 1,000 kg/m³.
The [balance calculation](../../../../src/frontend/features/flight/massProperties.ts)
places the occupants of each deck one metre above its floor and excludes spare berths.
Propellant use shifts the center of mass and inertia during flight. With the fleet’s
fictional 10× propellant economy, a straight 24-hour burn at 8 g consumes 2,515.73 t of CO₂.

Each [test launch](../../../../src/frontend/features/flight/dropshipDynamics.ts) removes
300 t from the carrier and updates its balance and inertia. The boat inherits the velocity
and spin of its berth. A mechanical ejector applies 450 kN for four seconds, accelerating
the boat stern-first at 1.5 m/s² along 12 m of guide. The carrier recoils. The boat
leaves the guide at 6 m/s with its engines off. Seven more seconds of coasting cover
another 42 m, for a nominal 54 m of travel in 11 seconds.
During normal departure, steering, main thrust and the next launch stay locked for at least 11 seconds.
The boat must also be moving outward with a full boat length of clearance beyond the guides.
A surface impact ends the launch sequence and freezes the PDC.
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

Each nacelle carries two opposed rows of three recessed jets, 10.6 m forward of the stern.
For pitch and yaw these jets work with the bow banks across 209.35 m. A full 1 MN
per side produces 209.35 MN·m. For roll the jets on opposite nacelles act across
49.025 m. At the fictional exhaust speed of 32,000 km/s, a one-second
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
node --test *.test.mjs goliath/*.test.mjs
node goliath/turnaround.mjs --write
node goliath/review.mjs
node goliath/checkReview.mjs
node flightPreviews.mjs --write
node skiffPlans.mjs --write
node previews.mjs --write
node ../battlecruiser-precursor/profiles.mjs scirocco
```

Run `npm run dev` at the repository root before `flightPreviews.mjs` or point
`SIM_URL` at a running preview. Omit `--write` to test without replacing stills.
Visit `/artifacts/goliath/index.html` on the development server for the markup tool.
For local files, open the self-contained `artifacts/goliath/index.html` created by
`node goliath/review.mjs` so the browser can export PNGs offline.
From the repository root, run `npm test -- src/frontend/features/flight` for the flight model
and `npm run test:browser -- tests/browser/{fleet,scirocco,scirocco-damage,scirocco-inspection,goliath,goliath-range,goliath-house,goliath-missions}.spec.ts --project=chromium`
for the fleet picker and live carrier controls.
