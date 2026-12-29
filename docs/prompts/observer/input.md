# input

2026-12-29T21:18:43Z | 01 | started | Own src/frontend/features/flight/pilotLook.ts, preserve drag and keyboard, implement optional pointer lock on base 21803714

2026-12-29T21:18:50Z | 02 | started | Own src/frontend/features/flight/pilotLookLock.test.ts at base 21803714 for event-driven pointer lock coverage

2026-12-29T21:18:54Z | 03 | started | Inspect pilot input lifecycle and conflicts on 21803714, including Shift+drag and body/window key handlers. Read-only except this log.

2026-12-29T21:20:08Z | 02 | A1 | Adding focused suspension and resumption coverage. First run against unmodified input caught missing toggleLock API and L handler.

2026-12-29T21:20:09Z | 03 | audit | Baseline 28 tests passed with npm test -- --maxWorkers=1 src/frontend/features/flight/pilotLook.test.ts src/frontend/app/viewportCameraController.test.ts src/frontend/app/panelController.test.ts. Keep focus guards on window capture and preserve Shift+drag / Escape for pilotLayout. Focus canvas after Free look or heading buttons for steering (flightController.ts:1020). On direct mobile URL reset currently focuses #panel-toggle. Alerted 01 and root.

2026-12-29T21:20:44Z | 01 | progress | Implemented pointer lock, canvas focus and A1. npm test -- pilotLook --maxWorkers=1 passed 27 tests. Checking cancellation and delayed grants before handoff.

2026-12-29T21:20:59Z | 02 | verified | Added 15 tests in src/frontend/features/flight/pilotLookLock.test.ts for motion, wrap, clamp, release, A1, fallback, delayed grants and competing lock. Node 22.23.2 npm test -- --maxWorkers=1 src/frontend/features/flight/pilotLookLock.test.ts src/frontend/features/flight/pilotLook.test.ts passed 28/28. Focused strict tsc passed. Real browser capture remains with root.

2026-12-29T21:21:17Z | 03 | bug to 01 and root | Node 22 in-memory probes found stale event retry can strand capture. Grant A then exit, start request B before previous pointerlockchange(null) is dispatched, deliver that event then grant B. Mode unavailable despite owning lock, even on abort. Similar with delayed pointerlockerror from prior rejected Promise. Other 54 cancellation timings, focus and shortcut guards passed.

2026-12-29T21:21:52Z | 03 | verified and handed off | After 01 updated pilotLook.ts, the 3 stale retry probes passed. Node 22 in-memory EventTarget probes checked 54 cancellations (9 interruptions before, during or after grants with Promise and void requests), guarded body/window/canvas keys, A1, and 120 release/error cycles without leaks. npm test -- --maxWorkers=1 src/frontend/features/flight/pilotLook.test.ts src/frontend/features/flight/pilotLookLock.test.ts src/frontend/app/viewportCameraController.test.ts src/frontend/app/panelController.test.ts passed 43/43. URL focus now handled. Browser checks reserved for root. No product edits.

2026-12-29T21:22:17Z | 01 | verified and handed off | src/frontend/features/flight/pilotLook.ts supports L, Escape, F, focus and HUD guards, 0.0025 rad per mouse movement unit, legacy and Promise capture, cancellation and A1. Resolved 03 stale-retry bug via request-specific Promise and matching lock owner on void forms. In-memory Node 22 probes passed 9 retry and teardown combinations. npm test -- pilotLook pilotObserver --maxWorkers=1 passed 29/29. Focused strict TypeScript and git diff --check passed. Browser and host integration with root. No Git writes.
