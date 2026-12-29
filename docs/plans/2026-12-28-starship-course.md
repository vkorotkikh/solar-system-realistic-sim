# Starship pilot station and collision avoidance

[Open Hyperion in Pilot view](http://127.0.0.1:5173/?flight=arsia&view=pilot) or open Starship, launch one of the five flyable ships and choose **Pilot view**. The Starship tab contains the controls, scope and path overlays. **Follow ship** exits the visor. Starship Block 3 and Drover Heavy remain inspection models.

## What happens during a flip

The main view faces the bow, even when the ship flies backwards. As the ship turns onto a braking heading, the planet can move out of the visor while the ship is still closing on it. The white arrow on the small **3D** display turns with the ship. The chart keeps the trajectory and the body in the same frame throughout the flip. **AFT** describes direction. **CLOSING** describes the change in distance.

| Maneuver | What changes |
| --- | --- |
| Retrograde | The bow turns against the current reference-relative velocity. A manual burn continues through that turn. Coast first if you want to turn without thrust. |
| Auto turn | Guidance turns the ship and waits for alignment before applying the main drive. Near the planet it can preserve orbital motion. A safe orbit may need no turn. |
| Autopilot | Transfer guidance plans its own braking flip and capture. The visor follows actual rotation. The course display estimates what would happen under the current thrust vector, so its curve can change as guidance works. |
| Shoulder brakes | Hyperion holds its heading, opens the shutters over 1.2 simulated seconds and then delivers up to 1 g of reverse thrust. The other four independent ships use the main drive for braking. |

[See the braking view](starship-braking.png). In this capture the main drive is firing at 5 g away from Mars. The chart shows **AFT 180°** and **CLOSING 2.2 km/s**. The strip says **Impact if coasting** because cutting thrust now would still lead to a collision. The chart shows **HOLD 600s** because the current burn changes that outcome.

## Reading the suggested route

Select the **3D** display to inspect the same forecast in **Orbit map**. Drag to rotate and zoom to inspect clearance. Choose **Back to pilot** to return. Flight continues at the same time scale. Pause first if you need time to inspect the route. **Show projected course** hides the overlaid paths when switched off. Warnings and the small chart remain available.

- **Cyan** shows projected motion. **COAST** assumes no delivered thrust. **HOLD** keeps the current thrust vector fixed until the horizon or fuel limit. The seconds on the small display run to the end of that forecast leg.
- **Red** on the visor or map flags a conflict. The small chart marks the encounter with a red diamond. An impact estimate gives the body and time to contact. A close pass gives time and predicted clearance.
- **Dashed green** shows the first alternative that passes the checks below. **ALT** points to the suggested initial steering direction when a turn is needed. A green dashed path may diverge from the original only after the turn. When an alternative is outside the visor, check the chart or map.
- **No clear alternative found** means none of the tested maneuvers qualified. The search is limited. It never issues a command. Cut or change thrust yourself, then review the new prediction.

![Hyperion’s projected impact and a possible turn and burn](starship-avoidance.png)

[Inspect this example on the 3D map](starship-course-map.png) · [See the phone layout](starship-course-phone.png)

## Try an approach

1. From the initial coasting orbit choose **Toward Mars**. Wait for **Turn remaining** to fall below 1°. Pause, then request **5 g**. The visor predicts impact in about 203 simulated seconds if that thrust holds. Cutting thrust while still paused restores the original coasting trajectory.
2. For a harder case, use **10×** and allow roughly 45 simulated seconds of that burn before pausing and cutting thrust. The ship can now be on a collision course even while coasting. Read the new proposed path in the chart and Orbit map.
3. The desktop example starts with 417 seconds until impact. Read a suggestion such as **Manual D×36 · +205s 5g × 60s** as a sequence for that snapshot. While paused, coast and select Manual control. If Manual was already selected, switch to Prograde and back while paused to clear queued inputs. Focus the canvas and tap **D** 36 times for that example. Use the same steps on the touch steering controls. Note the original timings before entering the turn since each input can change the prediction.
4. Resume at a low time scale. In this example, the proposed burn starts 205 simulated seconds after the snapshot, once aligned, and uses 5 g for 60 seconds. Cut thrust at the end and check the revised course. The example numbers depend on the actual approach and ship.

## Why a separate display

The [Rocinante flight-chair listing from Propstore](https://propstoreauction.com/lot-details/index/catalog/412/lot/132196/Lot-336-The-Expanse-2015-2022-Rocinante-Flight-Deck-Chair) documents the harness, tablet mount and armrest controller. In [an interview about designing the show's screens](https://www.pushing-pixels.org/2021/09/04/the-art-and-craft-of-screen-graphics-interview-with-rhys-yorke.html), Rhys Yorke describes testing against the physical screen size and prioritizing what the pilot needs under pressure. [His examples of the ship interface](https://www.hudsandguis.com/home/2021/theexpanse) informed the separate instrument roles. The simulator uses its own graphics and controls. The independent chart solves a specific problem with a forward camera during braking. No seat model, automatic camera reversal or simulated head tracking is required.

## Model and limits

The forecast samples the existing Mars-relative gravity field at one-minute intervals and interpolates to five-second steps. Each candidate uses the flight model’s orbital integrator on copied state. The sweep checks the full relative segment against moving bodies, so a fast crossing can register even when both ends are clear. Renderers use sampled body positions at matching times. Their coordinates remain local to avoid losing small offsets at large heliocentric distances.

The horizon is 600 simulated seconds. The guard distance is 2% of a body's radius, limited to 500 m through 100 km. This is a design choice for the simulator. The Sun, all eight planets and Pluto use physical radii. Released Kite and dropships receive advisory proximity checks after separation. The live simulator does not resolve ship-to-ship impacts. Moons, rings, asteroids, terrain, atmospheric drag and space weather have no corresponding flight collision model. Forecasts exclude later steering, controller changes and future changes in thermal limits. Missing or discontinuous ephemerides produce an unavailable forecast. At extreme warp the ship can traverse the horizon between frames. Use a slower rate near encounters.

The search tries coasting and a small set of manual turns on the actual 5° steering grid. It checks the ship’s turning dynamics, sustainable acceleration, remaining propellant and a swept path against all tracked hazards. If the closest point is still closing at the horizon, it also checks a two-body periapsis where available. An alternative remains conditional on the time, direction and duration actually flown. The small chart can clip the tail of a long burn. On short landscape screens the warning takes priority over the chart. Rotate or zoom the Orbit map to see more.

## Build and verification

The work builds on [Starship PR #188](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/188) at `cc3894d4` plus simulator main at `e753c774`. The separate [pilot design](2026-12-28-pilot-view.md) preceded this integration. The [thirty-agent session](../prompts/guidance/index.md) split prediction, display and verification. The flight controller shares one forecast across the visor, chart and Orbit map.

On Node 22.23.2, `npm test` passed 4,427 tests with 27 skipped. `npm run typecheck`, `npm run test:types:ui` and `npm run build` passed. Vite reported existing layout JSON import and bundle size warnings. The distribution inventory still lists outstanding rights reviews.

The 21 focused Chromium checks covered pilot and course controls, switching between Starship and Solar System, flight, navigation, the clock and responsive layout. A browser closed during page load in the clock test. That case and both hazard tests passed on rerun. The screenshots use software WebGL on Linux and emulated viewport sizes. Physical phones and hardware graphics remain unverified.

In a separate Mars-only test, Hyperion began 420 km up with 200 m/s inward velocity. The proposed turn and timed burn avoided contact. Replaying the actual steering and thrust commands for 600 seconds put the ship within 0.30 m of the forecast endpoint. This measures one controlled case. It does not bound forecast error elsewhere. See [maneuver tests](../../src/frontend/features/flight/courseManeuver.test.ts) and [browser tests](../../tests/browser/pilot-course.spec.ts).

## Next extensions

1. **Make the proposed turn easier to fly.** Let a pilot pin a suggestion with its initial attitude, remaining turn, start time and burn duration. Show an alignment cue and countdown. Invalidate the pinned maneuver when the ship can no longer follow it and keep the live forecast separate. Leave ignition and cutoff under pilot control.
2. **Add smaller moving objects.** Integrate moon and asteroid positions, radii and epoch validity with the live flight model first. Test a fast crossing between samples, an opening pass and missing position data. Use the same physical positions in flight and on the chart.
3. **Model space weather separately.** Given a time-dependent region with a severity and validity period, draw entry and exit times and a shaded boundary. Mark exposure as a distinct warning. Score the duration of exposure along each candidate while preserving physical clearance. Hide stale forecasts and show that weather data is unavailable.
