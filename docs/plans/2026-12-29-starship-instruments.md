# Reading the Starship visor

Open the [paused Mars approach](http://127.0.0.1:5173/?flight=hyperion&view=pilot&approach=mars) with the development server running. The first thing to check is **VEL / MARS**. Earth is available as a destination, but the current readings are relative to Mars. The ship is moving at 3.853 km/s, closing on Mars at 2.206 km/s and moving across it at 3.159 km/s. The nose points at Mars. Momentum carries the ship 55° to the right of the nose.

![Mars fills the visor. A cyan line leads to the right edge while the chart shows the green escape splitting away from the collision.](starship-mars-approach.png)

## Where am I going?

| Cue | What it measures |
| --- | --- |
| Center dot when looking around | Your line of sight. Drag the scene or press **L** for mouse look. **Esc** holds the angle and **F** faces forward. |
| White cross or **BOW** | The actual nose of the ship. During a braking flip the view rotates with the hull. |
| Green diamond or **AIM** | The requested heading. The hull turns toward it over time. |
| Cyan **VEL** ring or edge pointer | Your velocity relative to the named reference. The short dotted line connects the bow to the travel direction when both are ahead. |
| Amber **RETRO** cross in a ring | The direction opposite travel, visible when looking toward it. A main drive burn along this direction reduces relative speed. |
| Hologram above the sight | The hull, delivered thrust and relative motion along your current line of sight. A dot in the cyan ring means motion toward the observer, a cross means away. |
| Blue track and gates | Predicted positions under the forecast assumptions. These can leave your field of view. The upper-left chart remains available. |
| Dashed green track | An alternative when the collision search finds one. **Fly route** accepts a timed burn. For a coast-only escape use **X** to cut thrust. |

**Drift** measures the angle between bow and relative velocity. **Lateral** is speed perpendicular to the bow. **Across** is speed perpendicular to the line from the reference body. During a straight braking flip drift can reach 180° while lateral speed stays near zero. Turning alone leaves your momentum intact.

Open **Flight → Motion vector** to read forward, starboard and upward speeds in the hull axes. Negative values mean aft, port and down. Momentum magnitude is current ship mass times relative speed. The arrow shows direction, with its length adjusted to fit the hologram. Free look changes neither the components nor the mass.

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
