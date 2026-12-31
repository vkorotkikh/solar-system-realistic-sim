# Starship pilot station and collision avoidance

The [Mars approach guide](2026-12-28-pilot-approach.md) covers the current flight assists. This design record includes earlier screenshots and verification results.

[Open Hyperion in Pilot view](http://127.0.0.1:5173/?flight=arsia&view=pilot) or open Starship, launch one of the five flyable ships and choose **Pilot view**. The Starship tab contains the controls, scope and path overlays. **Follow ship** exits the visor. Starship Block 3 and Drover Heavy remain inspection models.

## What happens during a flip

The main view faces the bow, even when the ship flies backwards. As the ship turns onto a braking heading, the planet can move out of the visor while the ship is still closing on it. The white arrow on the small **3D** display turns with the ship. The chart keeps the trajectory and the body in the same frame throughout the flip. **AFT** describes direction. **CLOSING** describes the change in distance.

| Maneuver | What changes |
| --- | --- |
| Retrograde | The bow turns against the current reference-relative velocity. A manual burn continues through that turn. Coast first if you want to turn without thrust. |
| Auto turn | Guidance turns the ship and waits for alignment before applying the main drive. Near the planet it can preserve orbital motion. A safe orbit may need no turn. |
| Autopilot | Transfer guidance plans its own braking flip and capture. The visor follows actual rotation. The course display estimates what would happen under the current steering and throttle, so its curve can change as guidance works. |
| Shoulder brakes | Hyperion holds its heading and opens the shutters over 1.2 simulated seconds before firing. The default request is 2 g in reverse. The limit rises as fuel burns off. The other four independent ships use the main drive for braking. |

[See the braking view](starship-braking.png). In this capture the main drive is firing at 5 g away from Mars. The chart shows **AFT 180°** and **CLOSING 2.2 km/s**. The strip says **Impact if coasting** because cutting thrust now would still lead to a collision. The chart shows **HOLD 600s** because the current burn changes that outcome.

## Reading the suggested route

Select the **3D** display to inspect the same forecast in **Orbit map**. Drag to rotate and zoom to inspect clearance. Choose **Back to pilot** to return. Flight continues at the same time scale. Pause first if you need time to inspect the route. **Show projected course** hides the overlaid paths when switched off. Warnings and the small chart remain available.

- **Cyan** shows projected motion for the current command. **COAST** assumes no delivered thrust. **HOLD** follows the current steering and throttle. An accepted route includes its scheduled ignition and cutoff.
- **Red** marks a conflict. The small chart marks the encounter with a red diamond. An impact estimate gives the body and time to contact. A close pass gives time and predicted clearance.
- **Dashed green** shows an alternative that passes the checks below. **AVOID** points toward the proposed turn. The two tracks can initially overlap. Open the [paused Mars approach](http://127.0.0.1:5173/?flight=arsia&view=pilot&approach=mars) and choose **Fly route** then **Resume** to try the maneuver.
- A warning can appear without an alternative. The search is limited and a turn needs time. If the ship cannot begin a checked maneuver, pause and inspect your options.

![The forecast impact and escape on the upper-left chart](mars-approach.png)

[Inspect this example on the 3D map](mars-escape-map.png) · [See the phone layout](mars-phone.png)

## Why a separate display

The [Rocinante flight-chair listing from Propstore](https://propstoreauction.com/lot-details/index/catalog/412/lot/132196/Lot-336-The-Expanse-2015-2022-Rocinante-Flight-Deck-Chair) documents the harness, tablet mount and armrest controller. In [an interview about designing the show's screens](https://www.pushing-pixels.org/2021/09/04/the-art-and-craft-of-screen-graphics-interview-with-rhys-yorke.html), Rhys Yorke describes testing against the physical screen size and prioritizing what the pilot needs under pressure. [His examples of the ship interface](https://www.hudsandguis.com/home/2021/theexpanse) informed the separate instrument roles. The simulator uses its own graphics and controls. The independent chart solves a specific problem with a forward camera during braking. No seat model, automatic camera reversal or simulated head tracking is required.

## Model and limits

The forecast samples the existing Mars-relative gravity field at one-minute intervals and interpolates to five-second steps. Each candidate uses the flight model’s orbital integrator on copied state. The sweep checks the full relative segment against moving bodies, so a fast crossing can register even when both ends are clear. Renderers use sampled body positions at matching times. Their coordinates remain local to avoid losing small offsets at large heliocentric distances.

The horizon is 600 simulated seconds. The guard distance is 2% of a body's radius, limited to 500 m through 100 km. This is a design choice for the simulator. The Sun, all eight planets and Pluto use physical radii. Released Kite and dropships receive advisory proximity checks after separation. The live simulator does not resolve ship-to-ship impacts. Moons, rings, asteroids, terrain, atmospheric drag and space weather have no corresponding flight collision model. Forecasts model drive heating and the current order. Subsequent pilot inputs and new guidance decisions change the prediction. Missing or discontinuous ephemerides produce an unavailable forecast. At extreme warp the ship can traverse the horizon between frames. Use a slower rate near encounters.

The search tries coasting and a small set of turns in 5° increments. Manual pitch and yaw use 1° taps. It checks the ship’s turning dynamics, sustainable acceleration, remaining propellant and a swept path against all tracked hazards. For unresolved approaches and nearby bound returns, it also checks a two-body periapsis where available. An alternative remains conditional on the time, direction and duration actually flown. The small chart can clip the tail of a long burn. On short landscape screens the warning takes priority over the chart. Rotate or zoom the Orbit map to see more.

## Build and verification

The work builds on [Starship PR #188](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/188) at `cc3894d4` plus simulator main at `e753c774`. The separate [pilot design](2026-12-28-pilot-view.md) preceded this integration. The [thirty-agent session](../prompts/guidance/index.md) split prediction, display and verification. The flight controller shares one forecast across the visor, chart and Orbit map.

On Node 22.23.2, `npm test` passed 4,427 tests with 27 skipped. `npm run typecheck`, `npm run test:types:ui` and `npm run build` passed. Vite reported existing layout JSON import and bundle size warnings. The distribution inventory still lists outstanding rights reviews.

The 21 focused Chromium checks covered pilot and course controls, switching between Starship and Solar System, flight, navigation, the clock and responsive layout. A browser closed during page load in the clock test. That case and both hazard tests passed on rerun. The screenshots use software WebGL on Linux and emulated viewport sizes. Physical phones and hardware graphics remain unverified.

In a separate Mars-only test, Hyperion began 420 km up with 200 m/s inward velocity. The proposed turn and timed burn avoided contact. Replaying the actual steering and thrust commands for 600 seconds put the ship within 0.30 m of the forecast endpoint. This measures one controlled case. It does not bound forecast error elsewhere. See [maneuver tests](../../src/frontend/features/flight/courseManeuver.test.ts) and [browser tests](../../tests/browser/pilot-course.spec.ts).

## Next extensions

1. **Add smaller moving objects.** Integrate moon and asteroid positions, radii and epoch validity with the live flight model first. Test a fast crossing between samples, an opening pass and missing position data. Use the same physical positions in flight and on the chart.
2. **Model space weather separately.** Given a time-dependent region with a severity and validity period, draw entry and exit times and a shaded boundary. Mark exposure as a distinct warning. Score the duration of exposure along each candidate while preserving physical clearance. Hide stale forecasts and show that weather data is unavailable.
