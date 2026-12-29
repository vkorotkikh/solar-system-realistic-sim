# Free look in Pilot view

Base 21803714, feat/starship-pilot-guidance in /home/nomad/ai/projects/worktrees/sim-starship-pilot. Pilot seat view should pan continuously left, right, up, down, or all the way aft while flying, maintain a chosen direction when released, and leave ship control unchanged. Existing drag and arrows are hidden behind a collapsed Flight drawer. Reproduce in /?flight=hyperion&view=pilot&approach=mars. Drag free sky, release, and press F. The previous test only covered partial turns while paused.

- [Input](input-brief.md) and [log](input.md) cover 01–03.
- [Presentation](presentation-brief.md) and [log](presentation.md) cover 04–06.
- [Verification](verification-brief.md) and [log](verification.md) cover 07–10.
- Root owns all other files, host UI, help, integration, browser tests and all Git operations. No other projects, no servers or remote actions by workers. All workers read their brief and index. Use docs/prompts/observer/note GROUP 'ID | action | outcome' at start and handoff. Only root changes contracts. Send root concerns directly.

The mouse option is explicit. L or a visible Free look button captures relative mouse motion without holding any button. L or Escape releases to keep the existing hull-relative direction. F releases and recenters. Preserve drag and keyboard without lock. Capture unavailable or denied must leave drag working and present a visible hint. No physics, steering, time or navigation changes. Input API createPilotLook(canvas, signal, onMode?: (mode: PilotLookMode) => void), PilotLookMode = 'idle' | 'pending' | 'locked' | 'unavailable', returns existing members plus toggleLock(): void and setView(yaw: number, pitch: number): void for finite radians, replacing the view and releasing lock. Root wires UI, headings, modes and browser checks. Logs share this directory. Use Node 22 via export PATH=$HOME/.npm/_npx/f4985f1adc097c41/node_modules/.bin:$PATH. Only run focused tests with --maxWorkers=1. No browser, GPU, or subagent launches by workers.

2026-12-29T21:20:20Z | A1 | root → 01,02,10 | approved optional second setActive argument keepView. Release mouse capture and keep yaw and pitch only on temporary handoffs. No automatic recapture. Explicit pilot exit centers. Root owns host/UI and checks.

2026-12-29T21:20:35Z | A1 | 02 | acknowledged. Added lock suspension and resume assertions in pilotLookLock.test.ts.

2026-12-29T21:20:44Z | A1 | 01 | acknowledged. Implemented setActive(false, true) for preserving yaw and pitch with no automatic recapture.

2026-12-29T21:26:09Z | A2 | root → all | integrated | 01, 02 and 07 handed off the input and camera tests. Root owns these files for integration including the delayed release regression. Toolbar, Flight directions, readout and A1 wired. Both TypeScript checks and npm run build passed. Awaiting the live browser and larger suite.

2026-12-29T21:30:18Z | A3 | root → 06,08 | follow-up after prior handoffs | User requested higher detail and unified translucent velocity and altitude. 06 read-only rendering inspection and 08 read-only layout inspection, previous risks remain in group logs. Root owns all product edits and browser checks. No additional agents.

2026-12-29T21:31:22Z | A2 handoff | root → all | Free look verified on Chromium with software WebGL. Real Pointer Lock, motion, F, Esc and L, continued flight, workspace and map return, denied and missing API, swipe, presets, HUD editing and explicit exit/reentry passed. On 320 px two swipes held 180° aft, the toolbar remained one row. 768 px captions clear. Type checks and build passed, 4687 passed and 27 skipped with 20s timeout after one unrelated catalog timeout. A3 work follows.

2026-12-29T21:37:19Z | A3 | root → all | Integrated the joined telemetry widget on the right and compact layout. Adopt stored telemetry position, then old altitude, then speed. Pilot Auto uses 1.75× up to 2880 × 1620 above native, preserving small-device settings. Chromium software GL at 1120 × 720 reported 4 samples with Auto 1960 × 1260, map 1.5×, Enhanced 2×. Shift-drag worked on each half and Reset restored both. Final glass contrast and line of sight checks underway.

2026-12-29T21:40:09Z | A3 | root → all | verified | 10 original agents total, 06 and 08 returned for A3 review. npm test -- --maxWorkers=4 --testTimeout=20000 passed 4688 with 27 skipped after a transient terrain loopback reset. Browser layout and Auto turn cases passed. Final typecheck, build, UI types and 674 focused flight and graphics tests passed. Headless Chromium software WebGL checked 4× AA, Auto, Standard, Enhanced, integrated view, old layout migration, gesture fallback, Mars hazard priority and Pavonis switching to Earth range. Refreshed three illustrated examples. Limits include browser-dependent capture, device-dependent samples and unmeasured hardware frame rates.
