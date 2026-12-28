# Phase 1 Alpha · Starship workspace implementation plan

> **For agentic workers** Use superpowers:subagent-driven-development or superpowers:executing-plans. Check off each numbered step only with its own acceptance evidence.

**Goal** Open **Starship** and find every ship, interior, maneuver, thrust setting, autopilot control, vehicle estimate and planned journey there. A new pilot should be able to choose Hyperion, fly at 0.38 g, see what the engines deliver, engage Autopilot and take back control without changing tabs.

**Architecture** Build on [PR #188](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/188). Keep the shared workspace and the existing flight simulation. Separate the chosen view from the running craft. One workspace can own camera and input at a time. Ship-specific tools stay mounted under Starship or in a Starship-owned overlay.

**Tech stack** TypeScript, Three.js, Vitest, Playwright Chromium, Python and FastAPI. Use the repository lockfiles and [setup](../../../CONTRIBUTING.md).

**Spec** December 28, 2026 · [Alpha build order](2026-12-17-simulation-now.md) · [Evidence and conflicts](2026-12-28-simulation-reconciliation.md) · [Tracker](2026-12-17-simulation-tasks.csv) · [V01–V03](2026-12-17-simulation-journey.md) · [Solar planner](2026-12-17-simulation-planner.md)

The December 28 decision supersedes the earlier split between a viewer in Starship and piloting in Solar System or Next. V02 covers the workspace and inspection. **V04.1–15** adds the missing ship controls and acceptance checks in 1A.4. V03 follows in 1A.5 and plays a solved trip. The numbering preserves the original work IDs.

## What the user sees

**Solar System · Starship · Earth** share one tab strip. Opening Starship lands on the gallery, the current ship or the held-flight summary. It never starts a burn. Show the selected ship’s name and whether this is a live flight, a held flight, an inspection, a calculation or a replay.

| In Starship | What belongs there |
|---|---|
| **Ships** | Search all seven ships. Show picture, class, source or estimate, capabilities, limits and available actions. Offer Fly, Inspect, Board, Vehicle estimate and Follow trip according to capability and state. |
| **Fly** | Keep the ship name, active mode and target, signed delivered g, propellant, phase or warning, Pause and Cut thrust or Disengage within immediate reach. Open the flight controls on launch. Group steering, thrust, targets and guidance together. Place the orbit map and camera buttons nearby. |
| **Ship systems** | Orbit and engineering readouts, power and heat, mass and remaining Δv, hangar and bay operations, crew decks, payloads, carried craft, live status and available station controls. |
| **Inspect and learn** | Exterior, cutaway, deck plans, diagrams, gallery, range, guides and burn calculator. Open supported content inside the workspace and provide a clear return to the ship. An optional standalone link preserves existing bookmarks. |
| **Plan a flight** | Vehicle and payload estimate with its own results and errors. A separate journey area previews a qualified plotted route, selects the playback model, starts Follow or requests an Earth–Mars example. Playback has a scrubber, speed and simulated burn indicators. |
| **Manage flight** | Hold, Resume, Reset orbit, End flight and change ship. Explain the effect on the current flight before replacing or resetting it. Label instant refills and simulation aids. |

These are groups within **one** workspace. Reuse the flight panel and strip. Avoid a second top-level tab row or duplicate pilot panels. On a phone, keep the compact flight strip visible above the drawer and place secondary instruments in disclosures.

**Outside Starship** Solar System owns ordinary exploration, generic route solving and comparisons. Earth owns surface navigation. Either may show a passive flight status and one **Return to Starship** link. Date, general pause and graphics settings remain shared where allowed. Keep vehicle forms, ship references, Hold, Resume, target controls and flight-rate selectors out of those views. A link can navigate. It cannot issue a ship command.

## Capability matrix

Use `src/frontend/features/starship/shipCatalog.ts` for the gallery and `flight/fleetPicker.ts` for flyable vehicles. Resolve optional capabilities individually. Render the actual configured command cap. An unavailable action needs a short reason, with the working actions still available.

| Card and canonical ID | Live flight and maximum forward command | Controls and content to preserve |
|---|---|---|
| Hyperion · `arsia` | Manual, Auto turn and Autopilot · 15 g | 32 decks, hangar and Kite, shoulder brakes, explorer, cutaway, deck plans, range, physics and burn calculator. Budget ID `battlecruiser-heavy-v3`. |
| Pavonis · `pavonis` | Same three modes · 12 g | Shared precursor explorer and its own cutaway. Label scaled drive and mass estimates. |
| Acheron · `ascraeus` | Same three modes · 10 g | Shared precursor explorer with Acheron selected. Preserve the Acheron alias and matching section. |
| Scirocco · `scirocco` | Same three modes · 8 g | 20 decks, stations, gallery, physics, bay and Chariot cutaways, three dropships, ejection and follow. Preserve the latest cabin and ramp views. |
| Kite · `kite` | Same three modes when launched independently · 10 g | Cutaway and independent Mars start. Reach the onboard interior through Hyperion. A released Kite follows the carrier model’s own rules. |
| Starship Block 3 · `starship` | Inspection now. V03 modeled playback after integration. | Tank cutaway and vehicle estimate via `starship-block3-ship`. Explain refused estimates. No live flight model. |
| Drover Heavy · `drover` | Inspection now. V03 modeled playback after integration. | Crew cutaway. No live flight or named budget model. |

A model, a vehicle budget, a piloted craft and a playback model have separate eligibility. Only the five independent Mars starts expose piloting. Model the carried Kite and Chariots as subordinate craft. Do not simulate missing flight data by borrowing another hull’s pilot or engine values.

## Global constraints

- Keep the single `src/main.ts` frame loop and Julian date in TDB. The app advances `MarsFlight` once per simulation epoch. A second clock for piloting, inspection or playback would break continuity. Preserve the labeled decorative Sun animation separately.
- Use `src/frontend/app/workspace.ts` and `workspaceNavigation.ts` for tabs, focus, history and restoration. Use `src/frontend/features/flight/flightController.ts` for commands. Respect `startup.signal`, owned teardown, [numerical verification](../../../src/sim/TESTING_NUMERICS.md) and current GPU, source and distribution checks.
- Record **workspace**, **flight state** (none, active, held, ended or impacted), **pending operation** and **surface** (gallery, controls, aboard, reference, budget or playback) separately. Treat paused as a clock state. V03 cannot start with an active, impacted, held, boarding or loading flight. A pending replacement still has its original owner. Never infer availability solely from `flight.active`.
- Validate owner, request generation and selected craft at dispatch and after every asynchronous boundary. A new operation replaces only the intended state. Hiding an element by itself cannot revoke queued input. No passive page, history entry, assistant or comparison may arm a burn, engage guidance, consume a held interval or replace a ship.
- In this document `app/` is under `src/frontend/`. The prefixes `flight/`, `starship/` and `trajectory/` are under `src/frontend/features/`. Paths refer to the reviewed candidate. New files are identified explicitly. For each task, add or extend the named test, show its failing assertion or record existing coverage, make the smallest change and rerun. Save the revision, input, outcome and any skipped conditions.

## Review focus

1. Earth, Back or Forward coincides with a commanded burn or zero-thrust guidance. Keep the running flight intact and the controls isolated.
2. A held flight is revisited after changing the date. Require an explicit Resume before reattaching it.
3. A new load finishes after leaving and returning to Starship. Invalidate both success and failure from the old visit.
4. A pilot requests cruise g while the drive is limited or opening its brakes. Show the command, delivered g and constraint independently.
5. The ship’s interior or a bay action encounters a coasting autopilot. Require deliberate takeover and prevent a surprise burn.

## Transition contract

| Event | Required behavior |
|---|---|
| Open `?tab=starship` or choose Starship | Show current state and focus. A valid initial `?flight=` is the explicit launch exception. An unknown hull leads to the gallery with an explanation. |
| Live flight → Solar System or Earth, including history | Release transient controls and the ship camera. Continue the same pilot, target, rate and burn under normal physics. Preserve pause. Keep a passive status such as “Hyperion · Autopilot · Earth · 0.38 g”. A natural phase change, limit, impact or depletion remains possible. |
| Return to live flight | Restore camera and instruments against current state. Do not replay input or reset orbit. |
| Hold and explore | Snapshot the flight and its epoch, detach before changing the world date, release the camera and open Solar. Exploration may seek or reverse time. The ship, crew and auxiliary systems accrue no elapsed time. |
| Held → Starship, including Back/Forward | Show the held date and **Resume flight** or **End held flight**. Navigation alone changes neither clock nor thrust. Resume restores the saved epoch once while detached, then reattaches with its saved pause and effective rate. End leaves the exploration date alone. |
| Inspect during live flight | Preserve the actual craft and pilot. Suspend direct steering while the reference owns input. Show live status and accessible Return and Cut actions in Starship. Never allocate another flight. Aboard is a distinct live station, subject to V04.10. |
| Open playback or leave it | An explicit Follow requires a qualified track and no manual flight owner. On leaving, release camera and time overrides, cancel pending seeks, retain the marker at the reached date. Reopening the tab cannot resume playback by itself. |
| Reset, End, replacement or failure | Explain destructive actions. Failed replacement retains the current craft. End releases its controls and returns to the gallery. Keep sight of an impact, depletion or guidance failure even when away. A reload starts a new session. |

## Delivery order

| Review | Scope | Demonstration |
|---|---|---|
| Workspace and catalog | V02.1–3 and V04.1–2 | Navigate from the sky to each ship, distinguish what it can do and get back. |
| Live controls | V04.3–7 | Fly, maneuver, set g, distinguish an engine limit from coasting and take control during guidance. |
| Continuity | V04.8–9 with X01 and X02 | Leave and return during active flight. Repeat with Hold, a changed date and explicit Resume. |
| Ship services | V04.10–13 with V02.4 | Exercise decks, bay operations and vehicle checks. Preserve a valid station through loading and failure. V04.12 can start after V04.1. |
| Integrated acceptance | V04.14–15 with V02.5 and Q01.5 | Recover from context loss and prove the workflow on desktop and phone. V03’s journey follows separately. |

Use the [tracker](2026-12-17-simulation-tasks.csv) for exact predecessors. Review the existing controls against these behaviors before adding replacements.

## V04 · Flight and ship content

### Flight controls


- [ ] **V04.1 · Give Starship sole ownership of ship tools.** In `index.html`, `app/workspace.ts`, `src/main.ts` and `flight/flightController.ts` register `#flight-panel` and the new vehicle disclosure as Starship content before the workspace assigns unclaimed tools to Solar. Keep the gallery, flight strip, target and deck overlays in the viewport where required for drawing. Apply the same visibility, inertness and input policy to all of them. Remove the `#flight-inspect-sun` move into shared Time. Test the real app with and without Earth in `tests/browser/starship-workspace.spec.ts`. Enumerate visible and focusable ship buttons in each view. Require zero operable flight controls in Solar and Earth, including simulated clicks on hidden nodes.

- [ ] **V04.2 · Make the entire fleet discoverable.** Extend `starship/shipCatalog.ts`, `shipyard.ts`, `shipViewer.ts`, `flight/fleetPicker.ts` and their tests. Resolve capabilities, aliases, facts, all guide and auxiliary links from the same selected identity. Display the matrix above even if the backend is down. Cover all seven cards and five launch actions, missing art, failed guides and partial assets. Show an explanation per missing capability. Expose the existing Hyperion plans, range, Scirocco station diagrams and Chariot cabin from the ship, including during an active flight. Keep local static pages available without a live service. Verify ordinary in-app paths stay within Starship, with a stopped reference view on close and no nested simulator.

- [ ] **V04.3 · Fly and maneuver.** Preserve true-scale Mars starts at 1,000 km altitude, orbit reset and ship, aft and map cameras. In `flight/flightController.ts`, `marsFlight.ts`, `attitude.ts` and `flightView.ts` exercise prograde, retrograde, outward, inward, normal, anti-normal and manual attitude. Use matching 5° action buttons and keys. Q/E roll, W/S pitch and A/D yaw. Show the target relative to the selected body, turn remaining, roll and actual attitude. Cut preserves an existing steering target. Test opposite nudges, a held key through a tab switch, input in a form and a disposed camera. Ignore composing, modified or unfocused canvas input and cancel transient key and pointer state on blur, hide or loss. Compare input and propellant in `attitude.test.ts` and `tests/browser/arsia-flight.spec.ts`.

- [ ] **V04.4 · Set thrust in g.** Bind `#flight-acceleration` to the active hull, step 0.01 g, manual interval zero through `vehicle.maxGravityG`. Offer Coast, 0.30, 0.38, 1, 5 and the hull maximum. Keep the label, accessible value, slider, preset and flight strip synchronized when changing ships or modes. Check blank, nonfinite, negative, stale and out-of-range commands at the controller boundary. Invalid data leaves the last valid state unchanged. Reserve negative commands for the brake action. At zero show coasting and zero main-drive flow. Keep steering consumption visible separately. Exercise every hull at zero, 0.38 and maximum in `marsFlight.test.ts` and `tests/browser/fleet.spec.ts`. Verify 15 g cannot carry into an 8 g ship.

- [ ] **V04.5 · Distinguish requested and delivered acceleration.** Read `marsFlight.ts` and `thermal.ts` directly. Show the signed axial command, delivered `axialG`, thrust in N or MN, CO₂ flow, propellant left, remaining Δv, sustained level, heat and active limitation. When guiding, also display cruise g separately. Label gravitational acceleration toward the body, radial motion and deck-local effects separately. The drive instrument reports thrust acceleration. Use the signed text alongside the gauge and show a reason whenever the two values differ. Show shoulder brake selection, opening and negative delivery on Hyperion. The current `Math.max(0, f.demand)` loses a brake request. Keep the forward range nonnegative and show the signed request beside it. Extend `thermal.test.ts`, `brakingRig.test.ts` and `marsFlight.test.ts` with the fixtures below.

**Numerical checks** Use the five vehicles’ configured `standardGravity` of 9.80665 m/s². With mass in kg, forward requested newtons equal mass × standard gravity × capped demand. Delivered axial g equals delivered nozzle newtons × signed axial fraction ÷ mass ÷ standard gravity. Use the current mass and the existing power and thermal limits at each substep. The ideal display example assumes no other forces.

| Case | Observable result |
|---|---|
| Hyperion, full tanks, fixed bow, zero external field, 0.38 g | 3.726527 m/s². At about 434,872,510 kg, initial force ≈1,620.56 MN and flow ≈5.064 kg/s. After 600 s, Δv ≈2,235.916 m/s. Use the vehicle’s own impulse and economy setting once. |
| Same command, test-only 1 GN rating | Actual ≈0.23449 g initially. Keep 0.38 g requested. Indicate rated limit. At a forced thermal cutoff, show zero delivery and heat limiting. Test cooling and explicit Cut during limiting. |
| Hyperion shoulder brakes | Request −1 g, delivered zero while opening for 1.2 s, then about −1 g with the bow held. Ten fully open seconds change axial speed by about −98.0665 m/s. Use full nozzle impulse for consumption. Other hulls lack this action. |
| Dry tank, locked drive, impact or refill | No queued ignition. Explain the limiting condition. An explicit refill of an empty tank remains coasting. Refill is a simulation aid and must be distinct from Cut. |

### Guidance and continuity

- [ ] **V04.6 · Direct a ship to a target.** Use `flight/navigationPanel.ts`, `guidance.ts`, `autoTurn.ts`, `transfer.ts`, `orbitTarget.ts` and `capture.ts`. The nine flight targets are the eight planets and Pluto. Show distance, frame, approach speed, target orbit or relative braking, phase, remaining angle, warnings and terminal result. **Auto turn** runs the relative braking maneuver. **Autopilot** attempts transfer and capture into the displayed orbit. Earth and Mars use stationary targets, the giants synchronous orbits, Mercury and Venus parking at six body radii, Pluto at two. Make no promise of arrival for every epoch. Pin each target mapping, then exercise Mars and Pluto at J2000 with all five independent ships, checking positive periapsis and zero demand at successful capture. Test unreachable conditions, missing or invalid ephemerides, propellant and impact separately. Suppress Resume against an unavailable target. Preserve the actual failure on return.

- [ ] **V04.7 · Make control changes explicit.** Bind `#flight-autopilot`, `#flight-auto-turn` and `#flight-take-control` to the same command path as the strip, drawer, deck and keyboard. Lock target selection until the pilot disengages. During orbit guidance positive acceleration changes cruise, constrained to 0.05 g through hull maximum. Display the actual maneuver command even when it coasts or brakes harder. Disable manual positive throttle during Auto turn until explicit takeover. Cut, Coast, X and Take control disengage and leave zero main command. Manual steering or brakes during guidance require a clearly labeled takeover. An initial takeover cannot silently fire. Preserve same-target resume from current state and recompute from current motion. Test zero-demand alignment and a powered leg in both modes, repeated cancellation, focus restoration and no stale thrust in `autopilot.test.ts`, `autoTurn.test.ts` and `tests/browser/arsia-navigation.spec.ts`.

- [ ] **V04.8 · Keep live flight continuous while exploring.** In `flight/flightController.ts` remove the Earth-specific `burn(0)` in `advance`. Retain the camera, scale, clip planes, depth, labels and follow handoff. Guard all command handlers, including hidden DOM actions. Preserve the valid running rate (1×, 10×, 60×, 600× or 3,600×) and pause across navigation. A natural impact terminates the burn. Show a passive failure or impact notice in the active view and in Starship on return. Amend `docs/flight-timing.md`, `flightClock.test.ts`, `tests/browser/starship-workspace.spec.ts` and `arsia-clock.spec.ts`. Replace the Earth cutoff expectation and preserve the Earth altitude and camera assertions. For 0.38 g, Auto turn and Autopilot compare running and paused traces to an uninterrupted run at identical JDs. Include Back and Forward, speed, target, mode, fuel, elapsed time and pose.

- [ ] **V04.9 · Hold and resume deliberately.** Update `flight/flightController.ts`, `app/timeController.ts` and `src/main.ts`. Keep Hold in Starship and replace the implicit `show()` resume with explicit Resume and End held flight. Snapshot the same craft, pilot, propellant, heat, trails, bay and released craft, pose, JD, effective rate, pause and fractional day remainder. Aboard users must return to the flight controls before Hold. Stop pending loads. Detach before any date jump. Keep a held flight out of the ordinary gallery launcher, including late URL or model callbacks. Restore the saved date with `keepPlannerDates: true` while detached, then restore remainder, state and effective rate before the next tick. A failed restore leaves the craft held with a reason. Verify a changed exploration date, reverse speed, Back/Forward and repeated Resume. Compare the next 50 ms tick at 60× with uninterrupted control. Test the held case in `tests/browser/arsia-clock.spec.ts` and `starship-workspace.spec.ts`.

### Aboard, related content and integration

- [ ] **V04.10 · Carry the same controls aboard.** In `flight/interior/board.ts`, `flight/interior/carrierBoard.ts` and `flight/flightController.ts` share pilot state and action labels across Hyperion and Scirocco. Show deck, station, current time, signed g and pilot phase. A coasting or aligning pilot still owns guidance. Its action must say Disengage and leave zero thrust, including the Hyperion action currently labeled Burn 0.38 g. Keep moving, turning, interaction and flight shortcuts scoped to the correct input owner. Test both modes on deck, exiting with Escape, returning to the same flight, slow boarding then tab switch and cleanup after loss in `arsia-flight.spec.ts` and `scirocco.spec.ts`. Preserve [#192](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/192) on Scirocco deck 13. Exercise the Goliath rack, suit and jets in `goliath.spec.ts`. Switching away must release suit input and keep hidden shortcuts inactive.

- [ ] **V04.11 · Control the hangar and bays.** Reuse `flight/bayDynamics.ts`, `dropshipDynamics.ts` and the existing motion and station controls. Require explicit pilot disengagement, coast, safe attitude, doors and separation clearance before permitting an operation that requires them. Reject a vent request while a pilot is clearing Mars at zero demand without changing guidance. Test both aboard and exterior paths. Check carried mass, ejection impulse, carrier recoil, remaining docked count, labels, target camera, local rate and empty stations. Suppress thrust during an interlock and require a fresh command when clear. Follow a released Kite or Chariot without assigning the carrier’s thrust or autopilot to it. Include per-step tests in `bayDynamics.test.ts` and `dropshipDynamics.test.ts`.


- [ ] **V04.12 · Move vehicle estimates and results into Starship.** Extract `#planner-vehicle`, helper text, `#planner-payload-mass`, `#plan-mission`, pending, failure and result UI from Solar. Use a Starship disclosure and dedicated output. Add `starship/vehicleEstimate.ts` and its adjacent test for draft validation, request identity and display state. Separate the mission request and renderer from Solar’s `app/plannerController.ts`, preserving the existing `trajectory/index.ts` service contract. Provide editable origin, target, departure date, objective, assist count and provider in Starship. Show the return to the selected origin, matching the current round-trip request. An explicit import copies an immutable route context. Do not require users to visit Solar before a vehicle check. Keep the 6,500 kg default and validate mass before submission. Use full catalog tanks and label assumptions. Omit `vehicle_id` for default stages. Send only the two budget IDs in the matrix. Show both legs, available margins, payload, propellant, caveats and verification. Translate a refused or incomplete answer into plain language.

  Test `POST /mission/plan` in `backend/tests/test_flight_vehicle_ids.py`, `app/plannerController.test.ts` and the new `tests/browser/starship-controls.spec.ts`. Repeat the [three reference requests](2026-12-28-simulation-reconciliation.md#vehicle-estimate-control). On edits, workspace exit, Clear, cancellation or shutdown invalidate the request before abort. Reject late success, errors and cleanup even when abort is ignored. Never modify fuel, live motion or a plotted route on response. Provide a separate **Plot outbound in Solar System** action for a valid outbound leg. It must use T01 validation before playback can be offered. Hide unavailable actions with an explanation. P05 still owns detailed leg-by-leg feasibility.

- [ ] **V04.13 · Restore the right ship and station.** In `starship/shipViewer.ts`, `shipyard.ts` and `flight/flightController.ts` pass a validated local launch intent through the existing `onFly` boundary. Only forward known ship or alias, supported `view`, `aboard`, `deck` and `station` values. Reject foreign targets and irrelevant parameters. Preserve the intended Scirocco gallery station or bay instead of dropping everything except the hull ID. Use the same rules on direct URLs and in-frame links. Normalize consumed query fields without disturbing unrelated parameters, fragments and the history key. Test unknown IDs, invalid stations and modifiers, all gallery flight links, tab-only links and Back without re-launch. For slow ship or deck loads, increment the visit generation on exit. Reject completion, catch and finally from stale visits even after a fast return. Release abandoned resources and retain the old ship and controls on failure.

- [ ] **V04.14 · Keep the pilot operable.** In `flight/flight.css`, `starship/shipyard.css`, `app/workspace.css`, `flightController.ts` and `src/main.ts` put the primary controls within reach at 195 × 422, 390 × 844, 844 × 390 and desktop. Target 44 × 44 CSS px for links and buttons, including guide, range, staging and dropship actions. Pin mode, delivered g, primary warning and Cut or Disengage without covering the selected ship. Name values and units, respect reduced motion and announce phase changes once. Escape closes the innermost surface. Require visible keyboard focus on direct entry, failure, repeated Retry and close. Force loss of the app WebGL context in flight. After recovery takes focus, no retired control, tab stop or listener may survive. A fresh reload must have no automatic burn. Test in `app-smoke.spec.ts`, `starship-workspace.spec.ts` and the new controls spec.

- [ ] **V04.15 · Prove the integrated workspace.** Extend `tests/production/frontend.spec.ts` beyond gallery visibility and add `tests/browser/starship-controls.spec.ts`. In a real scene launch Hyperion, adjust 0.38 g, maneuver, change cameras, engage Autopilot, visit both other tabs, exercise history, return, take control and coast. Hold, change date, return without resuming, explicitly resume and verify the next tick. Inspect a guide, test a deck, try a failed replacement, check a vehicle estimate, end and return to the gallery. Repeat representative operations by touch on Scirocco and check independent Kite. With no backend keep all five local flight paths usable. For each hull verify the available actions and the missing ones. Run the paired clock controls and failure cases before Q01.6. Full planned playback is accepted separately at Q01.6.

## Test commands and completion

Use the [pinned integration recipe](2026-12-28-simulation-reconciliation.md#reproduce-the-comparison) first. These are Bash commands for an integrated candidate. The new controls test and additions to existing suites are deliverables. The existing gallery fixture uses a simulated launch callback, so include the real workspace tests too.

```sh
npm test -- src/frontend/features/{flight,starship} src/frontend/app/{workspaceNavigation,plannerController,timeController}
npm run typecheck && npm run test:types:ui
uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt python -m pytest -q \
  backend/tests/test_flight_vehicle_ids.py backend/tests/test_shipyard*.py backend/tests/test_planner_http.py
npm run test:browser -- --project=chromium --workers=1 \
  tests/browser/{starship-workspace,starship-gallery,shipyard-viewer,arsia-navigation,arsia-clock,arsia-flight,fleet,scirocco,goliath,app-smoke}.spec.ts
# After V04 adds the real-scene coverage
npm run test:browser -- --project=chromium tests/browser/starship-controls.spec.ts
VITE_BACKEND_ORIGIN= npm run build && npm run test:production
```

Record supported combinations per ship. Attach the failing control, the rerun, the browser and renderer, and desktop and phone captures showing active guidance, a limited burn, a held return and recovery. Keep inspection usable if a new flight integration fails. Restrict any rollback to the affected ship or mode and repeat the ownership and history checks. A passing gallery alone cannot establish flight readiness.
