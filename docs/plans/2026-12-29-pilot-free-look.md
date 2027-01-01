# Looking around and flying an approach

For the latest HUD and map, see [Reading the Starship visor](2026-12-29-starship-instruments.md). The images below show the earlier layout.

Open [Hyperion over Mars](http://127.0.0.1:5173/?flight=arsia&view=pilot) with the development server running. Use the [paused approach](http://127.0.0.1:5173/?flight=arsia&view=pilot&approach=mars) to compare recovery maneuvers from the same dive.

![Hyperion approaching Mars. The hologram is above the sight, the controls are on the left and the destination and maneuver buttons run along the lower edge.](pilot-approach-holo.png)

## Look around

Start in **Pilot view**. Select **Free look** in the toolbar or press **L** with the scene focused. Move the mouse without holding a button to look left, right, up, down or all the way behind you. **Esc** or **L** releases the pointer and holds your view. **F**, a double-click on the scene or **Center view** faces forward again.

If the browser blocks mouse capture, drag across the scene instead. Drag right to look right, release and drag again to keep turning. On a touchscreen use one finger. Arrow keys turn your head in 5° increments. Open **Flight** to jump straight to **Port**, **Starboard**, **Look aft**, **Up** or **Down**.

The camera stays in the same seat. Look to starboard and the view stays 90° to the right as the ship turns. During a braking flip the view rotates with the hull. To keep looking along the flight path after a full reversal, look aft and check the cyan **VEL** ring. Returning from the orbit map restores your viewing angle with the mouse free. Looking around leaves the helm and autopilot unchanged.

The small center dot marks your gaze when looking away. The white cross or **BOW** pointer show where the nose points. The cyan **VEL** ring marks your movement relative to the body shown. **AIM** is a steering command. These can all differ, especially during a braking flip. Press **F** to see the stern in the hologram. The mint triangle marks the top of the hull, the cyan ring indicates travel and the lit jets follow delivered thrust. The circular base is a projection aid. The ship uses simplified geometry for each of the five flyable hulls.

![Looking to starboard during the dive. Mars has moved left and the hologram shows the hull at an angle to the eye.](pilot-look-right.png)

## Arrange the visor

Hold **Shift** and drag either half of the combined velocity and altitude panel. You can also move the hologram, course chart, warning, navigation buttons, bow coordinates, thrust, fuel or flight mode. The physically projected marks stay on their bearings. A normal click on the chart still opens the 3D map.

For touch or keyboard use **Flight → Move HUD**, drag a readout or focus it and use arrow keys, then choose **Done moving HUD**. Hold Shift for fine keyboard adjustments. **Reset HUD** clears the layout. The browser stores relative positions locally when storage is available. The canvas bounds keep moved instruments reachable after resizing. A compact display prioritizes the sight, warning and controls.

## Choose the maneuver

| What you want | Command | What happens |
| --- | --- | --- |
| Fly across the surface instead of descending | **Level off** | Uses the nearby planet automatically. Turns to remove radial velocity and adjust sideways speed toward a circular orbit in the current plane. Altitude can change during the turn. |
| Fly to a planet or enter a chosen orbit | **Destination → Autopilot** | Starts a transfer or local capture. Earth, Mars, Mercury and Venus default to 400 km above the modeled radius. Use the arrival selector in Flight to choose the other orbit. |
| Slow down relative to the selected destination | **Auto turn** | Brakes against relative motion. Near the selected planet it preserves orbital speed where possible. |
| Stop drifting after a turn | **Match course** | Saves the commanded direction and current speed or your requested match speed, then burns to reach that velocity. Gravity keeps bending the path after cutoff. |
| Avoid a forecast collision | **Fly route** | Executes a checked turn and timed burn when a powered solution exists. A coast-only suggestion asks you to cut thrust with **X**. |

**Level off** is useful before a collision warning. For example, when Mars is local and the destination selector shows Earth, Level off still uses Mars. The destination briefly shows the local planet during the maneuver, then returns to Earth with your chosen arrival altitude. To reach a particular orbit, select the planet and check the arrival altitude before choosing Autopilot. The low-orbit setting is a simulator choice. The model does not include terrain, atmospheric drag, rings, moons or space weather.

The left **Flight** panel holds Pause, Follow ship, hangar access, thrust and layout controls. Choose **Flight** to reopen the panel. Focus the scene to press **Space** for pause or resume. **X** cuts thrust and cancels guidance. **Take control** and **Cancel route** explicitly hand back the helm. Visiting Earth or the Solar System leaves the command running. Hangar operations that would stop a scheduled burn stay locked until takeover.

## Why the flight path bends

A long transfer needs sideways velocity to miss a planet if the main drive cuts out. Guidance now steers toward a prograde flyby and reserves clearance during braking. Local capture aims for the selected equatorial ring. During approach the controller accounts for the time required to rotate, limited acceleration and gravitational bending. An offset approach reduces risk. A ship already diving too quickly, out of propellant or unable to turn in time can still collide.

The blue line predicts motion under the current commands. Red warns of a conflict. Green dashes mark an alternative when one passes the checks. The time-based forecast covers ten simulated minutes. A separate coast check can warn earlier and propose a burn before contact enters that window. Later changes in the ship's condition can invalidate a forecast. Pause or reduce time scale for a close encounter.

See the [implementation and test record](../prompts/freelook/index.md), [cutoff replays](../../src/frontend/features/flight/transferFlyby.test.ts), [low orbit tests](../../src/frontend/features/flight/lowOrbit.test.ts) and [HUD interaction tests](../../tests/browser/pilot-layout.spec.ts).
