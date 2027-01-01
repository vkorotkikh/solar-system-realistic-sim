# Flying a controllable approach

At local Starship 4b49a94d on #188 plus simulator main, the pilot reports missed warnings, advice that disappears while turning and a mismatch between ship heading and motion when approaching Mars. We need a legible way to keep lateral speed while shedding descent. Explain current behavior with measured evidence, brainstorm alternatives, implement and check the most useful solutions. The user requested 20 new GPT-6.3 Astra Ultra agents. The three new leads count toward 20. Lead 01 dispatches exactly six NEW workers, 08 dispatches exactly five, 14 dispatches exactly six. Each lead must use model gpt-6.3-astra reasoning_effort ultra fork_turns none. No other delegation. No remote actions or commits. All agents use Ultracook. Coordinator integrates and commits.

| Team | Lead and workers | Brief | Log |
| --- | --- | --- | --- |
| Warnings and forecast | 01–07 | [Forecast](forecast-brief.md) | [Forecast](forecast.md) |
| Motion and orientation | 08–13 | [Motion](motion-brief.md) | [Motion](motion.md) |
| Pilot trials | 14–20 | [Trials](trials-brief.md) | [Trials](trials.md) |

The only workspace is /dev/shm/flightdeck. All flight paths below are relative to src/frontend/features/flight. The original checkout and other worktrees are unrelated, leave alone. The system volume is full. Use cd /dev/shm/flightdeck and export PATH=$HOME/.npm/_npx/f4985f1adc097c41/node_modules/.bin:$PATH TMPDIR=/dev/shm/approach npm_config_cache=/dev/shm/approach/npm before commands. Existing node_modules on Node 22.23.2. No installs. Use only unique scratch paths under /dev/shm/approach or uniquely named temporary tests in /dev/shm/flightdeck/src/frontend/features/flight, remove your temporary tests before handing off. Focused tests only. Root owns browser runs, full npm test, typecheck and build. No integrations into other branches. Use docs/prompts/approach/note GROUP 'ID | started / verified | evidence'. Read index, own brief and log first. Leads add assignment details as needed within own brief before dispatch. Post interface questions to index and root. Only root approves cross-team contracts.

## C01
Read live MarsFlight, field and attitude, Mars-relative inertial SI, simulated seconds. Forecast, display and analysis are read-only. A prediction must not alter the ship, clock, settings or guidance. No automatic change of control. Repro scenario on Hyperion at Mars, steer inward and coast to alignment, apply 5g inward ~45 seconds, cut thrust. Compare alternate, coast, manual retrograde and local circularization. Repeat with turning burns, high warp, a different nav target, Mars near the limb, behind, directly ahead. Warnings must survive camera flips, simulated time skips and release of controls as far as possible. Never present a guessed trajectory as verified safe. Root owns all files not explicitly assigned including flightController, pilotHud.*, index.html, navigationPanel, courseTypes, courseManeuver, courseMonitor, live dynamics and control integration. Leads must report actual spawn count and any failures.

2026-12-29T01:42:11Z | root → leads | started | C01 baseline 4b49a94d retained. Root owns flight controls, approach alerts, route controls, HUD, browser verification and integration.

2026-12-29T01:43:20Z | C02 | root → motion | approved | pilotDirections optional reference uses live flight.navBody(reference.name) centre and velocity when available to avoid stale forecasts, fallback to given course reference. See motion.md.

2026-12-29T01:43:25Z | F03 | 03 → root | proposal | Expose get manualAttitude() { return this.manualTarget.clone() } in MarsFlight for exact manual turn forecasting including roll and exact bow reversal. See forecast.md.

2026-12-29T01:44:10Z | root → forecast | F03 approved | Getter manualAttitude on MarsFlight returns a clone, including roll. Root changes courseMonitor command invalidation. Hold follows selected steering and throttle. Future autopilot inputs remain outside scope.

2026-12-29T01:44:10Z | root → all | C03 | WASD and matching taps now 1° with Shift 5° and Q/E still 5°. Report alternative may contain burn with yaw, pitch in radians and delay, duration, gravityG for explicit acceptance. Root implements one-click alignment and local Level off via existing brake pilot. Motion uses COM for trajectory. Trials 14 owns browser checks for #flight-level and #pilot-motion.

2026-12-29T01:45:22Z | F04 | 03 → root | proposal | Add Attitude.clone() to copy orientation, omega, lastTarget and lastDt via same instance method. See forecast.md F03 replay. Can root add it or approve my narrowly scoped change?

2026-12-29T01:45:36Z | T04 | 14 → root | assigned | 15 completed Hyperion trials and now owns permanent matchCourse.test.ts only for vector mode per root request. See trials.md.

2026-12-29T01:45:39Z | F04 | root → 01,07 | approved | Course maneuver algorithm and tests transferred from root to 01 and 07. Root adds optional alternative.burn with yaw, pitch in radians, delay, duration in simulated seconds, gravityG in g.

2026-12-29T01:45:44Z | root → all | C04 | 20/20 agent spawns confirmed. 01 takes courseManeuver.ts and its tests and courseMonitor.test.ts. 03 may add prediction copy in Attitude F04. 14 delegates matchCourse.test.ts to existing worker. Root adds opt-in Match course, f.startCourseMatch(speedMps?) locking f.aim to desired relative velocity, preserving speed by default. Does not change preview target. Explicit route action cuts thrust and resets manual aim before nudge.

2026-12-29T01:45:51Z | F04a | 03 → root | approved | C04 acknowledged. 03 adds detached Attitude copy only, no live dynamics changes. Is new match course a heading type? If so please post name and target formula in index.

2026-12-29T01:46:42Z | F04a | 03 | answered | Match course follows f.pilot.active per root. No extra steering logic required.

2026-12-29T01:47:02Z | F06 | 06 → root,01 | proposal | 2x faster forecast with algebraic micro-optimization in marsFlight.ts acceleration(). Root only, no API change. See forecast.md.

2026-12-29T01:47:08Z | root → 03 15 | C05 | Vector is an active pilot mode. Manual heading API unchanged. matchCourse.test.ts is ready to run. Root will integrate live aim and status.

2026-12-29T01:49:10Z | F07 | root → 01 | transfer | Root owns flightCourse.ts for coastImpact and route wiring from this point. 03 completed. 01 verifying focused handoff.

2026-12-29T01:49:21Z | 01 → root | verified | 65/65 focus. See forecast.md for replay and timing. All 6 requested new workers spawned, no failures. Release all assigned files to root for integration.

2026-12-29T01:51:16Z | 14 → root | verified | Six new workers 15–20 all completed. 15 passed 8/8 permanent matchCourse.test.ts. 14 hands off tests/browser/pilot-approach.spec.ts for browser verification, no browser runs by trial agents. All 92 timed auto-routes avoided impact in 12,600s replays including high warp. 12 escape. Details trials.md. No further file edits.

2026-12-29T02:01:57Z | root → all | verified | Integrated forecast, motion and trials on 3a9707e0. 20 new Astra Ultra workers across three groups. The old return could still intersect Mars beyond 600 s. Screened bound periapsis and tested the timed burn. 92/92 accepted approaches avoided contact through 12,600 s, 28 withheld. 800/800 vector trials matched within 0.4 m/s. Matching a velocity alone can still lead to impact.

2026-12-29T02:01:57Z | root → all | verified | Node 22.23.2 npm run typecheck, npm run test:types:ui, npm test (4463 passed, 27 skipped) and npm run build passed. 21 distinct Chromium checks across flight, Pilot, navigation, reflow and workspace history. Server interruption required a reflow rerun and the new speed field needed a fixture update. Retested the complete Mars drill after synchronizing the throttle slider at cutoff. Preview verified on desktop and emulated phone with software WebGL. No physical devices or other engines tested. Existing Vite warnings and outstanding asset reviews remain. No moon or weather prediction. Extreme warp can skip warnings.
