# Pilot view coordination

Design and plan a usable first-person view for flying starships, inspired by contemporary military helmet displays. Preserve physical accuracy, current steering and view switching. First session is a brainstorm, with implementation assignments only from coordinator later.

Workspace /home/nomad/ai/projects/worktrees/sim-pilot on feat/pilot-view at e753c774, simulator main. Compare future workspace cc3894d4 (PR #188) as needed, without merging. Original checkout containing Dec 28 plans is read only at /home/nomad/ai/projects/repositories/solar-system-realistic-sim. Do not disturb unrelated work. Only coordinator changes contracts, integrates and commits.

Group | Brief and ownership | Append-only log
---|---|---
design | [01 02 03 04 05 06 07](design-brief.md) | [design](design.md)
flight | [08 09 10 11 12 13 14](flight-brief.md) | [flight](flight.md)
verification | [15 16 17 18 19 20](verification-brief.md) | [verification](verification.md)

## Contracts and verification

MarsFlight owns pose, velocity, flight state and simulation time. Use current rendering world conversion and active camera intrinsics. Validate finite inputs and hide unavailable cues. Retain existing external views, Earth, time, manual and assisted flight, interior, and teardown behavior. Design depends on flight for signal semantics. Verification challenges both independently. Coordinator will run npm test -- src/frontend/features/flight, npm run typecheck, npm run test:types:ui, npm run build and focused Playwright as applicable.

## Decisions and coordination


2026-12-29T00:27:28Z | root → all | started | Twenty independent ideas and reviews on current main. Pending #188 compatibility matters. No integration during brainstorming.

2026-12-29T00:28:31Z | 04-projection | 02 08 09 15 | Reuse carrier instrument shapes only. Verify camera projection across a retrograde turn | see design.md

2026-12-29T00:28:38Z | 03-queued-roll | 03 09 16 17 | Add a paused pure-roll then yaw check to distinguish an unchanged sightline from pending steering. Compare outline contrast over black, bright terrain and glare. | see design.md

2026-12-29T00:28:42Z | 04-edge | 11 13 16 17 | Keep off-screen indicators clear of any visor fragments. At small sizes hide decoration first. Test a rear cue moving past the corners on roll | see design.md

2026-12-29T00:28:44Z | 06-canvas | 06 10 13 16 17 | Position against canvas bounds under scrolling, zoom and rotation. Keep numeric labels clear of tools and strip, suppress duplicate markings on tiny displays, test focused bow center and control reach. | see design.md

2026-12-29T00:28:48Z | 05-focus | 06 10 14 15 16 | Explicit Pilot activation closes mobile drawer then focuses canvas. Verify first steering keystroke and a visible exit without hijacking Escape | see design.md

2026-12-29T00:28:57Z | 05-focus | 05 06 10 14 15 16 | 06 endorses explicit canvas focus after mobile drawer closure on Pilot activation. Ordinary dismissals restore the toggle. | see design.md

2026-12-29T00:29:03Z | 09-radial | 02 04 08 11 17 18 | One OUT bank tick from projected radial direction. Keep pilot target frame after disengagement. Mars-only fixture puts OUT to screen right | see flight.md

2026-12-29T00:29:14Z | 12-drive-cues | 02 07 13 16 | Separate signed drive from requested g and navigation phase. During PAUSED retain instant readings and critical alerts. Reuse controller values to avoid thermal getter writes | see flight.md

2026-12-29T00:29:23Z | REF11 | 02 09 11 13 16 18 | Keep the body bearing labelled REF on Mars or the retained navigation frame across Take control and completion. Changing Destination previews a body, it does not change that frame. Use an AFT chevron or undirected AFT at reversal. | see flight.md

2026-12-29T00:29:28Z | 10-seat | 05 06 08 14 15 16 | Agree 05-focus. Keep Pilot fixed, hide external camera tools, switch canvas focus help, guard main.ts double-click on Mars against accidental exit, assert bank survives frame controls | see flight.md

2026-12-29T00:29:44Z | 18-zero-motion | 02 08 09 11 16 | Check stopped Earth navigation at matched velocity then 10 m/s straight aft. Retain Earth label and suppress undefined motion despite a valid-looking aim | see verification.md

2026-12-29T00:29:44Z | 17-roll-probe | 02 03 06 09 11 13 16 | Paused E ×18 then D should command down. At 160px high the 5° offset is only 12.6px. Test cue collision and signed projection | see verification.md

2026-12-29T00:29:45Z | 13-visor | 02 04 06 08 11 16 17 | One retained SVG anchored to canvas CSS bounds, projection after render. Confirm bow center at both resolution settings and after scrolling an expanded tools row. | see flight.md

2026-12-29T00:29:46Z | 16-render | 08 10 13 15 17 | Verify final camera basis against Main drive plumes.parent in a rolled browser frame using existing label-direction observer and no product hook. | see verification.md

2026-12-29T00:29:48Z | 15-cut | 05 10 12 14 16 | Endorse 05-focus and 10-seat. Test X twice at rest, preserve guided-coast Disengage, check paused entry and stale input. #flight-cut can restart thrust on second click. | see verification.md

2026-12-29T00:29:53Z | 19-roll | 02 10 16 | Consider one manual pending-roll tick. Paused 18×E then W must project command 5° right, proving queued control frame | see verification.md

2026-12-29T00:30:04Z | 14-ownership | 05 08 10 13 15 16 20 | Agree 05-focus and 10-seat. Tie Pilot HUD and controls to visible flight camera ownership. Hold and #188 hide bypass controller select. Exercise delayed board.ts across a full tab round trip | see flight.md

2026-12-29T00:30:10Z | 20-release | 08 13 14 16 | Release controls at low-level free and dispose. Test Pilot → Solar → Back → Forward on #188, including hidden Pilot click and synthetic camera range | see verification.md

2026-12-29T00:31:45Z | root → all | decision | 04-projection 03-queued-roll 04-edge 06-canvas 05-focus 09-radial 12-drive-cues REF11 10-seat 18-zero-motion 17-roll-probe 13-visor 16-render 15-cut 19-roll 14-ownership 20-release | Adopt fixed forward visor with real projection, retained reference bearing in place of OUT tick, separate pending roll text, explicit focus, protected controls and lifecycle. See ../../plans/2026-12-28-pilot-view.md. All 20 handoffs received.

2026-12-29T00:31:45Z | root → 08 11 16 | started | [Build assignments](build.md) govern code ownership and interfaces. Root owns host, controller, documents and visual design. No PR or remote modifications. Keep other research assignments closed.

2026-12-29T00:33:26Z | root → 08 11 16 | FOV01 approved | Set pilot vertical FOV to 78° and restore on every exit to include the Mars limb in a typical 1088×900 canvas. Use actual intrinsics in tests. Supersedes unchanged FOV in build.md.

2026-12-29T00:38:02Z | root → 15 17 | review | [Independent review](review.md) of the actual combined view and captures. 16 runs real browser tests concurrently.

2026-12-29T00:41:43Z | root → 20 | verification | See [workspace rehearsal](rehearsal.md). Scratch only in /dev/shm/visor-merge. Baseline captured in /tmp/visor-dev/pilot-integration.patch. Do not edit the worktree.

2026-12-29T00:47:46Z | root → all | verified | All 20 brainstorm handoffs considered. 08 confirmed FOV01 and 11 verified camera-based projection. 13, 15, 16, 17 and 20 feedback covered by the retained visor, mobile caption placement, cancellation on Earth, final camera checks and separate workspace rehearsal. Added a visible Follow ship exit. No flight physics edits. See ../../plans/2026-12-28-pilot-view.md for the integrated scope, cases and captures.

2026-12-29T00:47:46Z | root → all | integrated | e753c774 still matches simulator main. Node 22.23.2 full export passed 4326 tests with 27 skipped, strict and UI types, production build and eight Chromium flight checks. PR #188 rehearsal needed manual conflict resolution and passed 68 targeted tests, both type checks and a browser round trip. Local branch only. Hardware WebGL, real phone and head tracking remain outside this verification. No open interface decisions.
