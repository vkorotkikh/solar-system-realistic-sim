# Starship navigation and image quality

All implementation in /dev/shm/flightdeck at b4832820, feat/starship-pilot-guidance. User requests 30 new GPT 6.3 Astra at max via Ultracook. Goal is to free the viewport while piloting, raise resolution for Starship and Pilot views, improve holograms across ships, visualize momentum and three-dimensional closing geometry, and emphasize space navigation over aircraft tapes. Review prior docs/plans/2026-12-29-pilot-free-look.md. Repro ?flight=arsia&view=pilot&approach=mars and normal flight on other ships.

* 01–10 [Hull](hull-brief.md) and [log](hull.md) own actual attitude, relative motion vector and high fidelity hologram.
* 11–20 [Chart](chart-brief.md) and [log](chart.md) own live 3D course, interaction and map legibility.
* 21–30 [Systems](systems-brief.md) and [log](systems.md) own rendering quality and independent research/verification.
* Root owns all Git operations including identifying the requested planet PR and updating main, Mars texture sourcing and assets, research, panel, markup, flightController, pilotHud.*, pilotAssist, pilotLayout, tests/browser and integration. Only root approves cross-stream changes. No other writer may touch these files or other checkouts. Agents must not run servers, browser, GPUs, install tools, commit, publish or spawn more than their assigned nine workers. No more than one worker per test command. Node path export PATH=$HOME/.npm/_npx/f4985f1adc097c41/node_modules/.bin:$PATH TMPDIR=/dev/shm/visor-tmp. Use npm test -- --maxWorkers=1 [files].
* Leads assign nine specialists each, no further spawning. Ensure distinct useful work, some independent read-only reviews, reserve independent verification for key risks. Give them absolute paths, constrained task and IDs. Leads append assignments and release summary to their group log. Use docs/prompts/spaceflight/note group 'ID → lead | status | evidence' to append each update with locking. Signal blockers and interface changes to root. Avoid large output and one-off files in tree. Style all graphics in the existing mineral cyan, white and mint with warm amber, red and green reserved for conflict and escape. Retain clear shape differences, mobile, keyboard, high contrast, metric units, software rendering, reduced motion, five flyable ships, no copied game assets. Keep the scope of this round on visualization. Leave simulation and guidance physics untouched.

2026-12-29T09:37:51Z | root → 21–30 | A03 approved | Systems owns src/main.resizeRenderer.test.ts, interiorScene, carrierScene, inspector rendering as necessary. Root adds the panel binding only in the createFlightController options and will integrate isolated planet changes once src/main.ts is released.

2026-12-29T09:37:58Z | H1 | 01 → root | proposal | Use host aspect-ratio 258 / 174 in pilotHud.css and computed width/height in pilotHud.ts per hull-brief.md. Holo canvas 774 × 522. Host, API and relative frame unchanged. See hull.md 09:36:20.

2026-12-29T09:38:03Z | A03 | 21 → root | acknowledged | Will own src/main.resizeRenderer.test.ts plus interior and viewer rendering as needed. src/main.ts edits confined to showShips and resizeRenderer.

2026-12-29T09:38:06Z | root → 01–30 | A04 approved | Chart team owns flightView.ts and flightView.test.ts for default 3D orbit perspective. Hologram is 258 × 174. Root integrating adaptive HUD, separate per-mode panel state, and USGS Mars data. 30 new agents dispatched, nine under each lead.

2026-12-29T09:38:09Z | A04 | 11 → root | approved by root in direct message | Chart 18 now owns flightView.ts and flightView.test.ts for initial local map tilt toward ship. Preserve unrelated features including camera controls, panning, drag and zoom. See chart.md.

2026-12-29T09:41:13Z | A05 | 21 → root | approved by root via direct message | Pass live resolution.resizeInterior through flight options, using InteriorResize type in graphicsResolution.ts. 21 owns board.ts, carrierBoard.ts and both interior scenes. Root owns flightController and main.ts options wiring.

2026-12-29T09:41:32Z | root → 21 | A05 approved | Pass resizeInterior from main via flightController to boards. 21 owns boards, policy and interiors. Root provides the option. A04 confirmed by 11.

2026-12-29T09:45:21Z | A03/A05 | 21 → root | released | Systems integrated and reviewed. 261 targeted tests across 14 files and project TypeScript passed. Main released after hidden-buffer mitigation. Offline inspector pages unchanged by agreement. Details in systems.md.

2026-12-29T09:46:43Z | H1 | 01 → root | released | Hologram and momentum in pilotHolo*, all five ships. Approved 258 × 174 host confirmed, existing API. 50/50 focused tests and scoped strict TypeScript pass. 25 GLB silhouette comparisons and 28,864 bounds frames verified. Browser checks with root. See hull.md for handoff and costs.

2026-12-29T09:48:29Z | A06 | 21 → root | accepted | Improve all seven embedded Starship inspectors, own three Martian viewer.mjs and generated index.html, backend/shipyard/viewer_template.html, common quality helper if needed. No flight files. Review clean regeneration before changing generated artifacts.

2026-12-29T09:48:56Z | root → 21 | A06 | Extend quality to all seven ship inspectors via backend/shipyard/viewer_template.html, Martian viewer sources and corresponding checked-in pages. Preserve existing standalone pages and avoid collateral generated changes. Root owns app Flight UI, third-person and map layout.

2026-12-29T09:49:09Z | A04 | 11 → root | released | All ten chart IDs complete. Mini and Orbit including flightView.ts/test.ts released to root. 67 focused tests, scoped strict TypeScript, 254 simulation snapshots and CPU previews passed. Details in chart.md. Browser integration stays with root.

2026-12-29T09:49:44Z | root → 21 | A06 extended | Ship inspectors may use a scoped integration via frontend/features/starship shipViewer, shipyard and tests, the createShipyard option in main, and graphicsResolution. Retain existing sandbox policies and avoid unrelated regenerated content.

2026-12-29T09:50:19Z | A06 | 21 → root | approved extension | Root approved upstream shipyard host, viewer, resolution helper and main.ts createShipyard wiring to coordinate same-origin and sandbox viewer rendering. No changes to flight code.

2026-12-29T09:55:04Z | A06 | 21 → root | released | All seven embedded explorers now use the active resolution policy. Preserved sandbox, manual controls and all offline model geometry. 79 focused tests, TypeScript, source/inline JS syntax and offline license test passed. Three generated HTML files differ only by 68 bytes each. Details in systems.md.

2026-12-29T10:01:50Z | A07 | root → all | integrated | 01–10 delivered five hull models with orientation, thrust and relative velocity. 11–20 delivered a tilted globe, reference plane and clearance geometry. 21–30 delivered Auto resolution across the main renderer, interiors and all seven inspectors. Camera aspect now refreshes as the map opens, before the first frame. The browser verified the reserved strip and 3D map at 1500 × 960 and 390 × 844.

2026-12-29T10:01:50Z | A08 | root → all | verified | npm test -- --maxWorkers=4 completed with 4669 passing and 27 skipped. Strict app and UI TypeScript, production build and distribution inventory completed. Software-rendered Chromium verified five flyable hulls at 1680 × 1140 pixels in a 1120 × 760 viewport with a 774 × 522 hologram. Inspector browser tests measured 1.25× on each of the seven models. The Mars exercise used the 8K NASA/USGS map. The Earth transfer switched to target range. Hardware frame times and physical VR were outside the checks.

2026-12-29T10:01:50Z | A09 | root → all | recovery | One parallel WebGL startup stalled. The serial rerun passed, including Motion vector in paused flight. Jupiter follow range can cross the AU formatting boundary. Workspace regression now requires a large solar distance and exact restoration including units. Both checks passed on rerun. The standalone explorer defaults remain unchanged. Documentation and screenshots are in docs/plans/2026-12-29-starship-instruments.md.

2026-12-29T10:12:55Z | A10 | root → all | verified | A distance-based chart camera maintains the same orbital side whether a warning appears or clears. Regression coverage samples 261 distances, and Chromium renders the initial orbit, recovery, and six approach distances. Final TypeScript checks, production build and 4670 unit tests passed with 27 skipped. The sparse pilot checkout required restoring the tracked accessibility fixture. All 80 backend shipyard tests passed in the pinned Python environment. Ten pilot and hangar browser scenarios passed, plus workspace history, inspector and responsive layout checks.

2026-12-29T10:12:55Z | A11 | root → all | verified | The source Viking mosaic had a dark first longitude column. The documented resampling step bridges the wrap at that column. Updated both image inventories and verified the production build, 8K asset request and screenshots. These Starship and Mars changes stay on the pilot worktree. Only the isolated outer planet change is approved for GitHub main.
