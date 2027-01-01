# Starship tab and trip playback

Use the integrated Solar System and Earth workspace from [#149](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/149). A visitor can inspect Starship or Drover Heavy without a route. The first playable journey follows a simulated, solved direct transfer. Manual piloting, multi-leg playback and tracking real vehicles from telemetry need separate designs.

| PR | Review boundary | Prerequisites | What a reviewer can verify |
| --- | --- | --- | --- |
| 1 · T01 | Draw the solved trip | Integrated main | Correct direction, dates and midpoint. Sketches carry a visible label. |
| 2 · V01 | Serve the two ships | Integrated main, parallel to T01 | Open either standalone page and exercise its sandboxed viewer in a test host. |
| 3 · V02a | Make Starship a peer view | Integrated main, can use a stub host | Switch three views, use history and recover focus without losing the Earth pose. |
| 4 · V02b | Load and inspect | 1–3 | Inspect either real model, switch ships, handle offline and retry. |
| 5 · V03 | Follow a ship | 4, baseline measurements (Q01.5), shared clock and camera work (X01/X02) | Fly, pause and scrub a solved trip. Leave a marker at the reached date. |
| 6 · V03/Q01 | Prove transitions and performance | 5 | Repeat the complete journey on the integrated build and compare with the baseline. |

## 1 · T01 — one physical solution for line, marker and camera

**Input.** The trajectory client hydrates each spacecraft position and velocity as one `Vector3`. A missing component invalidates the entire vector. Keep the two planetary velocities in their original arrays. Cover plan, Lambert, mission outbound and return paths. A mission plots the outbound recommendation. Keep the backend solver, route ranking and planner output unchanged.

**Qualification.** [tripTrack.ts](../../src/frontend/features/trajectory/tripTrack.ts) checks nonempty IDs, increasing epochs in [2447892.5, 2469807.5] JDTDB, nonzero finite vectors, angular momentum and all seven fields of the fixture's state contract. Use geometric, Sun-centred ecliptic J2000 positions in AU and velocities in AU/day. Propagate from departure with the solar constant and bracketed universal Kepler equation from [course.py](../../backend/planner/course.py). Accept at most 1e-5 AU endpoint separation. Allow arrival velocity error up to local solar acceleration times the backend root tolerance of 1e-4 day plus 1e-10 AU/day. A failed solve must leave the rest of the simulation usable.

**Rendering.** Preserve 91 equal-time positions, including the endpoints. For drawing, bisect only intervals whose endpoint dot product is nonpositive or whose turn opposes angular momentum. Stop at depth 16, unrepresentable time or invalid state. Store the dates in `line.userData.sampleJds` and size the buffer from the actual points. Free previous buffers and materials on replacement and clear. Keep endpoints fixed to the planned epochs as the planets move.

**Playback boundary.** Read `simState.transfer` after plotting or clearing. [directTransfer.ts](../../src/frontend/features/trajectory/directTransfer.ts) captures the leg independently of later mutations. Sample `transfer.at(jdTdb)` at the simulation date. It returns position and velocity or `null` for an out-of-range date or failed propagation. Never interpolate by vertex index, advance a second clock or use wall time to compute the ship's position.

| `kind` | V02 and V03 behaviour |
| --- | --- |
| `empty` | Offer inspection and a new Earth to Mars trip. Remove any previous marker. |
| `illustrative` | Explain that a solved direct trip is needed. Keep the offline sketch. |
| `multiple` | Explain that only a single leg can be followed. |
| `unavailable` | Keep inspection usable. Request a new solution before following. |
| `solved` | Candidate for following. Also check endpoint bodies, velocities, delta-v, engine data and clearance in V03. |

Endpoint sketches unwrap longitude prograde and interpolate cylindrical radius and height. Append “ · Illustrative path” after the final planner or assistant label, including mixed itineraries. A rejected state with drawable endpoints can still show a sketch. Use “ · Path unavailable” for missing geometry. Clearing resets the selection and route status together.

**Acceptance.** Check signed ecliptic sweep before and after Float32 conversion. The spatial transfer angle in the fixture is a different measurement.

| Fixture | Failure to reproduce | Required result |
| --- | --- | --- |
| [Earth–Mars, 300 days](../../src/frontend/features/trajectory/fixtures/earth-mars-leg.json) | Old cubic −148.257924° | +211.742076°, day 150 at (−1.261141066, −0.383278688, 0.042703031) AU within 1e-8 AU |
| [Earth–Mars, 30 days](../../src/frontend/app/fixtures/earth-mars-30d.json) | 90 fixed segments give −60.883184° | +299.116816° within 0.1°, retain every original sample |
| Circular, escape and hyperbolic | Wrong sign or unstable near escape | Reverse circular motion, validate Jupiter at both the requested and computed times |
| Corrupt, mixed and coincident legs | False playback or a tail to the Sun | No playable selection, no zero-filled tail, preserve the assistant's title |

```sh
npm test -- src/frontend/features/trajectory src/frontend/app/routeRenderer.test.ts src/frontend/app/plannerController.test.ts
npm run typecheck
npm run test:browser -- --project=chromium tests/browser/restored-layers.spec.ts tests/browser/trip-assistant.spec.ts
```

## 2 · V01 — a viewer with a testable boundary

1. Exercise `GET /shipyard/starship` and `GET /shipyard/drover` against a clean server. Allowlist IDs. Return UTF-8 HTML, a sandbox header, one bare body and protocol version 1. Keep the standalone generator, cutaway and exposure control usable. A query string cannot activate the embed.
2. Build lazily in a synchronous handler off the event loop. Cache successful bytes by model and template revision. Test a cold request alongside health, repeated requests, template invalidation, concurrent misses, an unknown ID, a forced build failure and recovery. Authentication and CORS apply. The two ships share a separate 30-per-minute allowance. Test the 31st request and independence from trajectory traffic.
3. In a sandboxed frame send ready after drawing once. Wait for visibility, stop when hidden and report dependency failure, WebGL loss and Escape. Accept flight updates only from the parent. Validate every value before applying light, field of view, throttle or look. Make the sky transparent only in flight, emit ship-local poses and restore inspection on exit.
4. Test with the small two-part model and intercepted local Three.js files. Check background pixels, nozzle-only flames, light reversal, malformed updates, hidden frames and context loss. Inspect both real models separately with engines on and off. Keep generated pages and hardware records out of Git. The V01 contract lives in `docs/plans/shipyard-viewer.md` on that branch.

## 3 · V02a — make Starship a peer view

**Start with failing navigation tests.** Extend [earthWorkspace.test.ts](../../src/frontend/features/earth/earthWorkspace.test.ts) or extract the navigation tests alongside the shared controller. Use a stub Starship adapter. Preserve the current Earth adapter and terrain selections.

1. Move ownership of the boolean navigation in [earthWorkspace.ts](../../src/frontend/features/earth/earthWorkspace.ts) to the shared `createWorkspaceNavigation` controller in `src/frontend/app/workspaceNavigation.ts` on the V02 branch. Use `'solar' | 'earth' | 'starship'` identities. Own one tab strip and one history listener in the app. Register Earth conditionally. The early return in `startEarthView()` in `src/main.ts` must only disable Earth. Keep Starship available with detailed Earth disabled or terrain missing.
2. Use Solar System by default. Preserve `?tab=earth`, support `?tab=starship` and fall back to Solar System for unknown or unavailable tabs. Preserve all other parameters, fragments and unrelated history state. Explicit changes push once. Restore on startup and popstate without pushing. Re-selecting the active tab is a no-op. Save numeric entry keys in history and keep poses in memory. Prune forward poses after branching history. Roll back a failed entry to a usable prior view.
3. Keep Earth capture, rebase, leave and reset in [earthView.ts](../../src/frontend/features/earth/earthView.ts). Capture before leaving and restore the selected entry at current simulation time. Invalidate pending asynchronous work on every transition. Only the active view can consume controls or own the sky camera. Preserve the existing simulation clock.
4. Mount the Starship host once inside `#viewport-shell`, outside the panels Earth reparents. Keep the tab strip, visible return control and renderer error recovery reachable. Suspend the drawer and restore its previous state across a resize. Hidden views must be inert and hidden from assistive technology. A frame slot must still measure the canvas rectangle while inactive.
5. Use a named tablist with manual activation, selected state, linked panels, one tab stop, wrapping arrows, Home and End. Enter or Space activates. Deep links need predictable focus. Escape from the document or active frame leaves once and restores a visible control. Preserve 44 px targets and a usable drawer at 195×422 and 844×390.
6. Dispose listeners, pending callbacks and adapter resources on teardown and WebGL loss. Verify that renderer recovery and Retry receive focus. Test remounting without duplicate listeners. Keep the host independent from actual network fetches in this PR.

**Review matrix.** Cover a fresh boot, both deep links, disabled Earth, unknown tab, repeated clicks, history both ways, Back then new selection, failed entry and keyboard-only switching. Repeat Solar System → Starship → Earth → Starship → Solar System with nondefault poses. Assert one selected tab, one visible panel, one camera owner and preserved focus. Run existing Earth unit and browser coverage plus isolated Chromium, Firefox and WebKit shell checks.

### Integrate with the Martian fleet

Use the [Arsia flight controller](../../src/frontend/features/flight/flightController.ts) from [#158](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/158). Recheck the [pending fleet changes](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/163) when they land. Keep manual flight separate from solving or inspecting a trip.

| Scenario | Required outcome |
| --- | --- |
| `?tab=starship&flight=fleet` or a specific flight ID | Restore the tab first. Only Solar System may process a manual launch. Preserve the query on navigation. |
| Switch during a model or interior download | Invalidate the pending camera, modal and UI callbacks. A late result cannot steal focus or replace the frame. |
| Switch from chase, the command hall or a burn | Suspend manual input, the flight rate override, the HUD and `renderInterior()`. Check the mobile strip and footer rules as well as the camera. Return without starting a second session. |
| Visit the Martian cutaways | Reuse the fleet picker's section links when present. Keep static `/shipyard/arsia/` resources separate from the two exact viewer requests. |
| Plan a mission, then inspect another model | Preserve the planner's `vehicleId` to `vehicle_id` selection. The inspector ID does not authorize a vehicle for planning. |

The incoming fleet presents Hyperion under the legacy `arsia` key and Acheron under `ascraeus`. Use the fleet's display names and lookup table instead of duplicating aliases. Verify switching, launch failure, retry, cancellation and touch input with `tests/browser/fleet.spec.ts` once available. Keep the existing Starship and Drover viewer allowlist independent.

**Station boundary.** The satellite layer can display an ISS marker. Only `sat-norad-25544` identifies the catalog station. The first record of a stations feed may be a different vehicle. Treat `sat-iss-fallback` as an illustration. A future inspection model can be viewed without a current orbit. For following, expose source, epoch, age and propagation method. Sample in a consistent frame at the current simulation date. Never reuse a display-lifted map position for physical distance, or allow a station to initiate an interplanetary burn.

## 4–6 · Integration and release checks

**V02b.** Bind the V01 protocol to one sandboxed iframe. Use a named two-ship picker, Look inside, Fly Earth to Mars and a reason when following is unavailable. Enable travel actions when V03 supplies the command. Start preload after the first render. Bound fetch through ready to 60 seconds. Reject stale sources, timestamps and generations. Include 401, 403, 404, 429, 500, timeout, bad HTML, offline and context loss in retry tests. Close retains a stopped frame. Replacement and disposal abort, revoke and remove. Reuse validated HTML on viewer retry. Compare picker IDs to the backend allowlist.

**V03.** Validate simulations against both endpoint body states, positive radii and nonzero relative burn directions. Reject endpoint mismatches over 0.001 AU before visual offsets. Label departure arcs and burns as approximations. Expose route, day, throttle, fuel warning, pause, play, speed, scrub and endpoint jumps. Keep the sky on the main canvas. Gate competing Earth controls and update depth after clip selection. Cancel stale seeks on route changes. Restore scale before pose, then follow state, panel, speed and focus. Retain the reached date and marker.

**V03/Q01.** Start paused. Pick each ship, fly Earth to Mars, inspect on day 150 of the fixed fixture, exit to the same date, reopen, resume to arrival and clear the route. Repeat with the live planner, whose duration may vary. Exercise late planner responses and offline recovery. Run 20 view cycles on keyboard and touch. Record departure, midpoint and arrival, pose delay, frame p99, live workers, listeners, WebGL contexts and terrain requests. Separate software and hardware results. Check for growth and retain private device details only in local evidence.
