# Flying by the visor

See the [current Mars approach guide](2026-12-28-pilot-approach.md) for the new controls and practice flight. The [Starship flight station](2026-12-28-starship-course.md) includes the Pilot view, collision forecast and 3D Orbit map. The screenshots and workspace rehearsal below document the earlier design.

**Decision, 28 December 2026.** Add **Pilot view** beside Follow ship for Hyperion, Pavonis, Acheron, Scirocco and independently launched Kite. Give the pilot a clear forward view, a fixed sight, and enough information to fly a turn by eye. The existing camera stays the default. A virtual sensor at the bow feeds the helmet. It works through armored hulls without assuming a cockpit location or simulating a new interior.

## The first flight

Open [Hyperion in Pilot view](http://127.0.0.1:5173/?flight=arsia&view=pilot) and coast. A hollow velocity ring sits between the bow marks. Speed reads about 3.124 km/s relative to Mars at an altitude of 1,000 km. The reference marker points to Mars, which may be just outside the field of view. Choosing Earth in the destination menu only previews a trip.

1. With the clock paused and the canvas focused, press **D**. The requested direction moves one degree right. Hold Shift for five degrees. The stars, bow and velocity stay still. Resume and watch the nose catch the command while the velocity ring slips left.
2. Choose **Toward Mars** while coasting. Watch the limb sweep across the visor. The drives are still off. Return to **Prograde** to line up again.
3. Press **E** for a right roll. The scene banks under the fixed sight. **Follow ship** reveals the hull in the same orbit. No camera choice should start or interrupt a maneuver.

![Hyperion banking above Mars. Its cyan velocity ring sits below and right of the white bow sight.](pilot-view.png)

[Phone view over the Martian surface](pilot-phone.png) shows how the flight strip takes over speed and altitude when space is tight.

## What the brainstorm changed

Twenty GPT-6.3 Astra agents working at Ultra effort considered the display, flight model, and independent checks. The [briefs and working notes](../prompts/pilot/index.md) include alternatives, failure cases and source references.

| Concept | What the pilot gains | Decision |
| --- | --- | --- |
| Forward camera with a fixed sight | A clear view with little visual clutter | Good baseline, but offers no way to see a queued turn or sideways drift. |
| Split visor with moving flight cues | See the difference between aim, attitude and motion while keeping the center clear | Build first. Short scales and fixed readouts at the sides keep both eyes on the scene. |
| Monocular readout with independent head movement | Look sideways while the ship holds course | Explore later with a recenter action, a separate bow cue and touch controls. Looking and steering must stay independent. |
| Modeled bridge or crew seat | A distinct room and window for each hull | Keep as a possible boarding experience. Five new interiors would delay the flight instruments. |

[Collins describes the F-35 Gen III](https://www.rtx.com/collinsaerospace/what-we-do/industries/military-and-defense/displays-and-controls/airborne/helmet-mounted-displays/f-35-gen-iii-helmet-mounted-display-system) as providing continuous access to flight information. [BAE describes Striker II](https://www.baesystems.com/en/product/striker-ii-digital-helmet-mounted-display) as placing colored symbols in alignment with the outside scene. We borrow those two principles. The symbols, palette and placement below are original to this simulator. [FAA study AM-98/28](https://www.faa.gov/data_research/research/med_humanfacs/oamtechreports/1990s/1998/9828) found that extra information impaired event detection in a simulator. Leave engineering, mission planning and secondary controls in their existing locations.

## Build order and handoffs

1. **Make the camera a flight view.** In `flightView.ts` derive the virtual eye from the geometric hull midpoint plus half its length along body +Z. Reuse the center-of-mass correction and meters-to-AU conversion. Rotate the Three.js camera by the actual attitude times a half-turn about local Y, so dorsal +Y stays up through a roll. Suppress the host hull. Keep the real scene and nearby independent craft. Give the lens a 78° vertical field of view so the Martian limb is visible in a typical desktop viewport. Restore the previous field of view on exit.
2. **Project the three moving directions.** In `pilotProjection.ts` use the camera rotation, projection and canvas size in CSS pixels. Use a hollow ring for velocity, an open diamond for the requested bow and a body bearing for the navigation reference. Keep the physical bow fixed. When aligned, nest the ring and remove the command diamond. At the edges replace cropped cues with directional chevrons. Label rear bearings AFT. Directly aft has no defined left or right. Never reflect a rear direction onto the forward view.
3. **Build the visor.** Use one transparent, non-interactive SVG over the existing WebGL canvas with dark outlines, luminous pale green lines and distinct shapes. A cropped rim takes its proportions from Scirocco’s Goliath helmet. Pair speed and altitude with the same reference name. Show pending roll separately, plus drive delivery, propellant, steering and important warnings as space allows. The existing strip keeps Pause, Cut thrust and guidance controls available. On narrow screens drop decorative marks and duplicate numbers before reducing legibility.
4. **Connect the view.** Use `flightController.ts` to handle selection, the optional URL, keyboard focus and the existing time and steering controls. Reserve the main loop’s camera update for the current owner. Disable orbit input, camera tools, double-click picking and conflicting help only while looking through the visor. Do not start another timer or request pointer lock. Keep the exit visible. Hide the visor when boarding or leaving flight. Restore the correct controls on return, hold, replacement, reset and disposal.
5. **Verify the combined scene.** Run the checks below, inspect screenshots and recheck the incoming Starship workspace. Record observed limits and keep future features separate from the delivered scope.

## Instrument contract

| Reading | Source and failure behavior |
| --- | --- |
| Bow and requested turn | Use actual attitude for the camera and `MarsFlight.aim` for the request. `turnRemaining` includes twist. A pure roll must leave the requested bow centered. Use signed `rollRemaining` for manual roll. |
| Motion | Subtract `pilot.target.velocity` from velocity in m/s whenever the navigation object exists, including after takeover. Otherwise use Mars-relative velocity. Omit the ring at or below 0.1 m/s. |
| Body and altitude | Use the same retained target center and name as `navigation`, defaulting to Mars. Altitude is distance from center minus radius, in km. A surface horizon would sit about 39.45° below local level at the initial altitude. Avoid an artificial line across the bow. |
| Engine | Reuse signed delivered axial g, propellant fraction and the controller’s limit state. A brake command can deliver zero during deployment. Guidance can be active at zero thrust. Never infer a flight mode from g. |
| Invalid or frozen state | Hide undefined directions. Hide motion and command cues on impact and identify the body. Pause permits queued changes without moving the eye. Suppress the visor for an unavailable canvas. |

## Test plan

- Constrain camera axes, eye offset, near plane, hull visibility and restoration for all five ships. Confirm the final rendered camera follows a banked ship across successive frames. A disabled OrbitControls can still level the camera if its update runs.
- Check a paused **E** repeated 18 times then **D**. The requested bow should appear below center because the steering axes have rolled. Exercise exact reversal, zero speed in a moving frame, manual takeover, destination preview and impact.
- Enter and leave through the panel and direct URL. Try a burn, a coast under guidance, manual steering and **X** twice. Compare elapsed time, propellant and guidance across paused camera switches. Check boarding, hold, replacement, orbit map, Earth and teardown.
- Inspect dark sky, illuminated terrain, the terminator, phone portrait and short landscape. Require a centered sight within one CSS pixel, distinguishable silhouettes, no blocked buttons and usable keyboard focus. Check the current steering keys and Tab exit.
- Run `npm test -- src/frontend/features/flight`, `npm run typecheck`, `npm run test:types:ui`, `npm run build` and Chromium flight tests using the repository Playwright configuration.

## Integration boundary

The starting simulator revision is `e753c774`. [Starship workspace PR #188](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/188) at `cc3894d4` is a separate pending change. Rehearse the combined version locally. In that workspace, leaving Starship releases the camera even while the simulation continues. Check Solar and Earth, history navigation and hidden controls before landing a combined revision. Preserve the host’s existing clock and burn policies. The separate workspace plan revisits Earth’s cutoff and held-flight resume. Playback, inspection-only hulls, carried vehicles, real head tracking, synthetic night vision and new physics are outside this increment.


## Verification on 28 December

The implementation runs on all five selectable ships. The camera is fixed to the bow. The external view remains the default. No changes to the physics, steering or guidance model were required.

- **Simulation and display**. With Node 22.23.2, `npm test -- --maxWorkers=4` passed 4,326 tests and skipped 27. This includes tests for all five hulls and the projection of a queued yaw after 90° of roll. The full run used a complete export of the staged source on temporary storage due to limited disk space.
- **Build**. `npm run typecheck`, `npm run test:types:ui` and `npm run build` passed. Vite still warns about large chunks.
- **Browser**. `npm run test:browser -- --project=chromium pilot-view.spec.ts arsia-flight.spec.ts arsia-clock.spec.ts --trace=off` passed all eight checks. These covered a bank measured on the rendered camera, a paused steering command, a delayed boarding request across Earth and back, and touch-sized Kite entry, rotation and exit. Desktop and phone captures above came from the running simulation. Tests used Chromium with software WebGL and the standalone frontend. Hardware frame rate, physical phones and live solar data remain unverified.
- **Starship workspace**. A separate integration rehearsal against the merge of `e753c774` and `cc3894d4` passed both type checks, 68 focused unit tests and a browser trip from Jupiter through Pilot, Solar, Back, Forward and Earth. Solar restored the earlier Jupiter camera while the burn continued. Back restored Pilot at 0.38 g. Earth retained the host's cutoff and returned at 0.00 g. This combination required manual conflict resolution. When integrating #188, use its workspace hide and show callbacks to release the lens and cancel boarding, preserve its shipyard guard and skip the older Earth pre-capture hook. Recheck the final merge if either base changes.
