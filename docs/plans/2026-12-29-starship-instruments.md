# Reading the Starship visor

Open the [paused Mars approach](http://127.0.0.1:5173/?flight=hyperion&view=pilot&approach=mars) with the development server running. The first thing to check is **VEL / MARS**. Earth is available as a destination, but the current readings are relative to Mars. The ship is moving at 3.853 km/s, closing on Mars at 2.206 km/s and moving across it at 3.159 km/s. The nose points at Mars. Momentum carries the ship 55° to the right of the nose.

![Mars fills the visor. A cyan line leads to the right edge while the chart shows the green escape splitting away from the collision.](starship-mars-approach.png)

## Where am I going?

| Cue | What it measures |
| --- | --- |
| Center dot when looking around | Your line of sight. Drag the scene or press **L** for mouse look. **Esc** holds the angle and **F** faces forward. |
| White cross or **BOW** | The actual nose of the ship. During a braking flip the view rotates with the hull. |
| Green diamond or **AIM** | The requested heading. **TO AIM** shows the angle the bow still has to turn in manual flight. Roll has a separate cue. |
| Cyan **VEL** ring or edge pointer | Your velocity relative to the named reference. The short dotted line connects the bow to the travel direction when both are ahead. |
| Amber **RETRO** cross in a ring | The direction opposite travel, visible when looking toward it. A main drive burn along this direction reduces relative speed. |
| Hologram above the sight | The hull, delivered thrust and relative motion along your current line of sight. A dot in the cyan ring means motion toward the observer, a cross means away. |
| Blue track and gates | Predicted positions under the forecast assumptions. These can leave your field of view. The upper-left chart remains available. |
| Dashed green track | An alternative when the collision search finds one. **Fly route** accepts a timed burn. For a coast-only escape use **X** to cut thrust. |

**Drift** measures the angle between bow and relative velocity. **Lateral** is speed perpendicular to the bow. **Across** is speed perpendicular to the line from the reference body. During a straight braking flip drift can reach 180° while lateral speed stays near zero. Turning alone leaves your momentum intact.

Open **Flight → Motion vector** to read forward, starboard and upward speeds in the hull axes. Negative values mean aft, port and down. Momentum magnitude is current ship mass times relative speed. The arrow shows direction, with its length adjusted to fit the hologram. Free look changes neither the components nor the mass.

## Why is drift increasing at +9 g?

If **TO AIM** shrinks while **Drift** grows, the bow can be turning toward the diamond faster than the flight path bends. Matching **Requested** and **Actual** at +9 g means the engines are delivering the requested acceleration along the bow. At 30 km/s, even a full second of 9 g adds only about 0.088 km/s to the velocity vector. The cyan **VEL** ring can still be far to one side.

Each tap of **A/D** or **W/S** adds 1° to the requested turn, or 5° with **Shift**. Repeated inputs add up even while paused. Releasing the key leaves the last heading in place. In manual flight **X** cuts thrust and the maneuvering jets can finish the turn.

- To face the direction you’re already traveling, choose **Flight → Steering → Prograde**.
- To fly toward the diamond, check the forecast and choose **Match course**. The ship turns and burns to change its velocity. An empty **Match speed** targets your current speed relative to the body named beside **VEL**.

## What changes when I visit Solar System?

The [flight clock](../flight-timing.md), burn and requested turn continue. Choose **Flight → Time scale → Real time** for 1×. **Realistic scale** affects the displayed size of the Sun. The amber and blue [solar wind tracers](../solar-wind-interpretation.md) and faint Parker spiral lines are hidden in **Pilot view**. They have no effect on steering. To inspect them at days per second, choose **Hold flight & explore Sun**. Returning to **Starship** restores your flight date and controls.

## Steer under power with Flight closed

![Hyperion in Pilot view during a 0.48 g burn. The illuminated Thrust assist switch and throttle sit below the projected course.](flight-controls/visor.png)

1. In a clear orbit, choose **Burn 0.38 g**. Tap **+** once to request 0.48 g. Check the actual reading before turning. The ship may deliver less while hot. Use **−** to back off. Shift-drag the throttle group to move it.
2. Leave **Thrust assist** on, focus the scene and tap **A** or **D**. The controller shifts some of the burn between engines. The hologram and the exterior view show each engine’s share. Watch **TO AIM** shrink as the bow turns.
3. Use **Cut thrust** or focus the scene and press **X**. The ship keeps its momentum, including any spin. The maneuvering jets finish the turn. **Burn** recalls the last forward setting for this flight.
4. On Hyperion, choose **Brakes** and tap **−** once to reduce the request from −2.00 to −1.90 g. Wait for the shutters to open. Watch your velocity because the braking burn continues past zero.

**Thrust assist** starts on for Hyperion, Pavonis, Acheron and Scirocco. It helps with pitch and yaw during a manual burn. Maneuvering jets handle roll, coasting turns and any steering the engines cannot supply. Kite, autopilot and timed escape routes use the jets for steering. Use **X** to disengage guidance and cut thrust.

## Adjust reverse thrust on Hyperion

**Brakes** holds the current heading and requests 2 g opposite the bow. The number
under the button is the current limit. The bank can push harder per tonne as CO₂
is spent. At half tanks with Kite aboard, press **+** five times to go from
2.00 g to 2.45 g in four 0.10 g steps and a final 0.05 g step.
Refilling clamps an excessive request to the new limit. **X** cuts thrust.

If your velocity is sideways to the hull, the brakes will also change your course.
For a planned stop, use the main drives and a flip. Explore the
[braking and reactor calculator](flight-controls/shoulder-brakes.html) offline.

## Watch Hyperion’s shoulder brakes help with a turn

![Hyperion over Mars with 57.1 degrees left to turn, 52.1 degrees of drift and 2 g of shoulder braking during a net 0.38 g forward burn.](flight-controls/assisted-turn.png)

In the Mars drill above, the main engines deliver 2.38 g and the shoulder brakes deliver 2 g. The throttle shows the resulting 0.38 g forward. The ship still has 57.1° to turn. Its velocity points 52.1° away from the bow. The red warning shows that continuing this burn would hit Mars.

To try a stronger burn away from the drill, follow these steps.

1. Start in [Hyperion’s normal orbit](http://127.0.0.1:5173/?flight=hyperion&view=pilot) with full tanks. Pause, open **Flight**, choose **Real time** and select a forward **5 g** burn. Leave **Thrust assist** on.
2. Focus the scene and tap **Shift+D** 30 times for **150.0° TO AIM**. Press **Space** to resume and watch the assist switch. The shutters take 1.2 simulated seconds to open. Look for **Brakes 2.00 g** on the switch during the next second. The separate **Brakes** button commands reverse thrust.
3. Press **X** to cut thrust. To compare with **9 g**, choose **Reset orbit**, return to **Pilot view** and repeat the exercise with four taps of **+** after selecting **5 g**.

During a forward burn the brakes fire only when they can add turning torque. A small turn may need only the main engines. At 9 g with full tanks, individual main engines can already be at their limits during yaw. In either case the assist switch can stay **On** with no shoulder firing.

At full shoulder output in the 5 g turn with full tanks, the main engines deliver 7 g forward and the brakes deliver 2 g in reverse. **Actual** shows the net 5 g along the bow. Both sets of engines consume CO₂ and produce heat.

## Watch the main drives help while braking

Choose **Reset orbit** and pause in **Pilot view** at **Real time**. Leave **Thrust assist** on. Choose **Brakes**, tap **−** once and check that **Requested** reads −1.90 g. Focus the scene, tap **Shift+D** 18 times for a 90° turn and resume. Once the shutters open, look for **Mains 0.10 g** on the assist switch. The brakes deliver 2.00 g toward the stern and the main drives push 0.10 g toward the bow. **Actual** stays at −1.90 g.

At departure, a full 2 g reverse command leaves no spare braking force to offset the main drives. The maneuvering jets can still turn the ship. Press **X** to coast.

Open the [illustrated flight controls guide](flight-controls/index.html) locally for earlier test results and an explanation of the scripts. The guide and [fleet architecture](flight-controls/fleet.html) diagrams predate default assist and simultaneous use of the main drives and brakes. The [autopilot workflow](flight-controls/autopilot.html) opens separately.

## Compare the hologram with Aft view

Press **F** to face forward. The hologram shows the ship from behind with ecliptic north up, just like the default **Aft view**. The mint triangle marks the top of the hull. The ticks are 15° apart. A roll command moves the triangle as the hull turns, so it stays still while paused.

![Hyperion from behind at the same paused instant. The hologram and exterior view both show the upper pair of engines sloping 18° down to the right.](starship-aft-roll.png)

The cockpit rolls with you. The hologram keeps the external reference, so its velocity arrow can sit at a different angle from the visor’s **VEL** cue. Both show the same motion relative to the named body. When you look sideways or behind you, the hologram shows the side or nose and hides the roll scale.

## Look around from the pilot seat

Select **Free look** or press **L**, then move the mouse. Press **Esc** to keep your angle relative to the ship. You can also drag with a mouse or one finger. Choose a direction in **Flight** for an instant side, aft, overhead or downward view. **F** returns you to the bow.

![Free look on the Mars approach. The center dot points 48° left and 53° down. Mars has moved to the right, and the hologram shows the ship’s bow above and to the right of the line of sight.](starship-free-look.png)

Here the ship is still pointed at Mars. Its bow is 66° away from your gaze. The cyan **VEL BEHIND 97°** marker means your direction of travel is just behind your right shoulder. Checking the orbit map and returning to Pilot view preserves this angle.

## Choose a maneuver

To arrest descent and keep flying around Mars, try **Level off · Mars** before reaching the surface. It aims for a circular orbit near your current height. To cancel the old sideways velocity after turning, use **Match course**. The ship rotates and burns toward the required change in velocity. It may point away from the course during the burn.

Select **3D** to inspect the forecast in **Orbit map**. Drag to rotate. The chart uses a tilted grid, a curved reference globe and lines from the predicted path to the surface to help judge clearance. The larger map uses the simulation camera. Orange shows the trail already flown. Check where the forecast and the proposed escape split, then choose **Back to pilot**.

![The Mars orbit map shows the incoming path, its height above Mars and a dashed green escape.](starship-orbit-map.png)

The short forecast covers up to ten simulated minutes. A separate coast calculation can warn earlier. Forecasts depend on the modeled bodies, thrust, available propellant and turn time. They do not predict terrain, atmospheric hazards or weather. A warning can appear without a viable escape.

## During a transfer

Selecting **Earth** previews a destination. On a clear departure, engaging **Autopilot** changes the velocity reference to Earth and the lower readout to center-to-center **Range**. An immediate collision hazard takes priority. In the Mars approach drill the visor keeps showing **VEL / MARS** and **Altitude** while the forecast still shows an impact. Use the closing speed, transverse speed, remaining Δv and guidance phase together. When heading to Earth, the default low orbit targets 400 km above the modeled surface. The arrival setting is in **Flight**.

![Earth transfer showing range in gigametres, closing and transverse speeds, drift and delta-v reserve.](starship-transfer.png)

## Layout and resolution

The left panel starts closed. **Flight** reopens it, and the desktop pilot and Solar System layouts remember separate choices during the session. Shift-drag either speed or altitude to move the combined readout. It starts on the right and becomes two compact lines on narrow screens. If you previously moved these readouts separately, the combined panel uses the saved altitude position first, then the saved velocity position. The hologram and other readouts can move independently. Use **Flight → Move HUD** for touch and keyboard placement. **Reset HUD** restores the layout.

Hyperion, Pavonis, Acheron, Scirocco and Kite have distinct projected hulls. **Auto** adds detail to flight, interiors and ship inspectors within a device-dependent pixel budget. It leaves the Solar System view at normal resolution. The two other inspectors, Starship Block 3 and Drover Heavy, remain inspection-only. Choose **Standard** to reduce rendering cost or **Enhanced** for more detail. Explicit launch overrides take precedence over Auto.

In Pilot view on a desktop at 1× display density, **Auto** can draw up to 1.75 pixels per screen pixel along each axis. At 1920 × 1080 the automatic limit gives a 2880 × 1620 image. Small devices keep a lower budget, and Auto preserves native detail on larger screens. **Enhanced** requests twice the normal resolution on each axis within hardware and memory limits. Check **Resolution** in the left panel for the actual drawing size.

The 3D scene requests hardware anti-aliasing where available. The visor lines and labels are vector graphics. The hologram draws the hull at 4× resolution, then smooths it onto a transparent 3× canvas.

The [Mars texture notes](../data/mars-maps.md) document the [NASA Ames and USGS Viking mosaic](https://astrogeology.usgs.gov/search/map/mars_viking_colorized_global_mosaic_232m). Capable devices load the 8K map. Texture limits, reported memory of 4 GB or less, data-saving mode or a load failure select the 4K map. The image supplies surface color. Altitude and clearance still use the modeled planetary radius.

## Design references

[SpaceEngine’s flight school](https://spaceengine.org/flight/) distinguishes a navigation target from the body used for motion measurements. The [Evochron Legacy manual](https://www.starwraith.com/evochronlegacy/instructions/readme.htm) describes the separation between facing and travel during inertial flight. Those distinctions inform the named velocity frame and independent bow, aim and travel cues here.

See also [free look and orbit guidance](2026-12-29-pilot-free-look.md) and the [Mars recovery exercise](2026-12-28-pilot-approach.md).
