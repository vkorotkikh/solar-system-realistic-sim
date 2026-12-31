# r9: how the 20 PRs fit together, and PR 186

**Short.** All PRs but 166 fit into one tree: with conflicts resolved, both strict type checks pass. With the seven ship PRs together, 4 of 226 affected tests fail, all from known pairs. Three breaks are caught by no test: damaged-ship forecast, Acheron's steering, Scirocco's paint.

## PR 186 (28878d5f), with 199 (18f9e9a6)
**Verdict: fix first.** Its two new commits are fine; the old faults came along unchanged.

1. [important] [CONFIRMED] `backend/shipyard/Martian/battlecruiser-precursor/forms.mjs:6`: the new dark paint also repaints Scirocco's rooms. 34 of her files import it on main, 51 in 194. With 194 + 199, 90 % of the walk-in deck surface changes; Git reports no conflict. 186's text still says Scirocco stays as on main. Fix: her own copy of the old palette.
2. [important] [CONFIRMED] `viewer.mjs:459` (199: `:441`): Pavonis is much too dark. The live page has 21 to 44 % of the light of the committed (ray-traced) pictures in 9 of 10 views: dock 21, turret 23, stern 44. `workLights(heavy && …)` lights only Acheron. Fix, untested: the same lamps for Pavonis.
3. [important once 200 lands] [CONFIRMED] `src/frontend/features/flight/vehicles.ts:91`: Acheron's two outer engines are still in the nozzle list. See merge 1.
4. [minor, owner's choice] [CONFIRMED] Masses are still the old ones. With the PR's own additions Acheron reaches 9.29 g (listed 10), Pavonis 10.51 g (listed 12). The README says so openly.

**2026-12-30 rechecked:** dark viewer FIXED for Acheron (100 % in 5 views), STILL THERE for Pavonis. Paint, mass, nozzles STILL THERE. Base is still 199's branch.
**Fine:** the longitudinal cut keeps camera, zoom and side when switching ships (Chromium, 1600×900); page and models rebuild byte for byte; six groups hold all 151 tests once.

## CI at the heads
| PR | State |
|---|---|
| 200 | red: `arsia-clock.spec.ts:86` (202 fixes that test) and `startup-ownership.spec.ts:114` (a race, also on main) |
| 194 | cut off at 25 min in both runs. One group did 39 of 70 tests in 22 min; the Scirocco tests never started |
| 198 | cut off; its second half never finished |
| 199, 197 | cut off in one run, passed in the other |
| 195 | only the science job cut off once (15 min) |
| 193 | docs only, browser jobs not triggered |
| other 13 | green |

Close to the 1,500 s limit: 201 1,489, main 1,474, 202 1,437, 186 1,304.

- **Which workflow wins: 186's six groups**, together with `scripts/ci/tests/test_r3_r4_workflow.py`. Only 188 (five) and 186 (six) changed these files, so they conflict in either order. Take six in both. A mixed result turns that test red (tried); taking 188's side goes back to five unnoticed. All others inherited two or three groups and take main's.
- Every test is in exactly one group: main 3, 194 2, 202 5, 186 6, and merged trees with 5, 6 and 8.
- 202 + 194 have 211 tests. Six groups will probably be too tight (estimate): use eight, or raise `timeout-minutes: 25`, which no test pins.
- Re-running an old run keeps its old groups. Use **Update branch**.

## Merges that go wrong without a Git conflict there
1. [blocker] [CONFIRMED] **200/202 + 199/186.** STILL THERE: `pilotHoloPrecursor.ts:57` reads `bay.rim`; the type check and eight tests fail. After `bay.fore`, Acheron's picture is still the old hull (`pilotHoloModel.test.ts:27`) and `flightView.test.ts:125` looks for `Drive_5` (now `Outer_drive_1`). Thrust assist steers with all six engines: +61 % yaw torque at 0.38 g, 90° in 30.0 s against 34.2 s, and a full yaw order puts all thrust on one outer engine. Fix: only the four rated engines at `driveMixer.ts:88`. New: `flightView.ts` now conflicts too.
2. [blocker] [CONFIRMED] **200/202 + 194.** STILL THERE: thrust assist, forecast and escape routes ignore damage. After two rail hits a turn puts 475 of 491 MN on a dead engine. After one hit, at 1 g, the forecast is 168 km off after 5 min. Of five routes offered as clear, two hit Mars after one hit, all five after two. Of 431 affected tests only `flightDamage.test.ts:105` fails (dead engine drawn burning). Fix: pass drive health to `driveMixer.ts`, `courseForecastDrive.ts`, `courseManeuver.ts`; until then switch assist and routes off when damaged. Git marks 35 places in ten files. In `marsFlight.ts` keep 202's propellant lines (with 194's, five tests fail).
3. [important] [CONFIRMED] **195 + 194.** Worse: `launchIntent.ts:7` refuses 5 of 47 gallery links (was 3): Tracking, Diagnostics, Navigator, Marine equipment, Boarding. `launchIntent.test.ts:28` catches it.
4. [important] [CONFIRMED] **195 + 200/202.** STILL THERE: `launchIntent.ts:52` refuses `view=pilot` and `approach`, which the README link and eight browser test files use. 200/202 still lose gallery destinations (`shipViewer.ts:154`). Five files, 16 places; keep the new `pilotViewRequested`. My resolved copy passes 167 of 167 tests.

**202's paired steering adds none:** only Hyperion has shoulder brakes, only Scirocco has damage. **Fine:** 188 + 194 (one place: keep 188's structure, pass 194's two extra arguments); 201 and 198 with all others.

## Stacks
195 and 200 sit on 188, 202 on 200, 186 on 199, 171 on 170, 173 on 172, 174 and 180 on 173, 181 on 174. Branch deletion is off, so bases stay: pressing Merge puts the PR on a dead branch, as happened to 185, which is still not on main. After each lower merge press **Delete branch**; GitHub then moves the upper PR to main.

A squash of the lower PR causes conflicts above it, a merge commit none: 188 → 195 10 files, 200 and 202 15; 200 → 202 34; 199 → 186 17; 172 → 173 28; 173 → 174 1, 180 7.

## Order (simulated with git merge-tree)
| Step | Why | Conflicts |
|---|---|---|
| 1. 188, merge commit | ready, five groups | none |
| 2. 195 | repairs 188's links | none |
| 3. 197, 198, 193, 177 | independent, after Update branch | 177: 2 files |
| 4. 186 with 199 inside, squash; close 199 | one set of fixes, 22 instead of 48 MB | 3 files |
| 5. 194, squash (43 instead of 136 MB) | needs the new groups; update 195's list | 1 file |
| 6. 202 into 200, then 200, squash | last ship: the fixes for merges 1 and 2 are in its files | 16 files, 54 places |
| 7. 172 → 173 → 180, 174 → 181 | merge commits below; separate from the ships | `reflow.spec.ts` twice |
| 8. 170 → 171 | separate | 9 files |
| 9. 201 | only if the simulator keeps it, otherwise a link | none |
| 10. 166 | only if it is still wanted | 2 files |

PRs that others mark "fix first" need their fixes before their step. Eleven are drafts: press **Ready for review** first.

## Not checked
Browser runs of merged trees and phone size of 186 (no free browser slot).

Nothing was pushed. Trial merges are dangling commits in the shared clone: 202+186 `6eb478b4`, 202+194 `56ecec70`, 202+195 `3843b0c7`, all ships `48f816f4`, all but 166 `5d462ecd`.

---

# Working notes and extra evidence (not part of the handback)

The trial trees "all ships" and "all but 166" already contain `bay.fore` and, for the small text and test conflicts outside the ships, simply take the later PR's side.
Merge trap tried: 194's propellant lines in marsFlight.ts pass the type check in the 202 + 194 tree, then five of 202's tests fail (pairedDriveFlight 2, pairedDriveForecast 1, reverseAssist 2), because the opposing engine bank burns no CO2.

## PR 186 (head 28878d5f, on 199)

Verdict: fix first. The new camera and CI commits are fine; the old findings of 199 and 186 are still in it.

- [important] [CONFIRMED] `battlecruiser-precursor/viewer.mjs:459` (186), `:441` (199). Pavonis is far too dark in the live viewer in every view except the cut. Live light against the committed picture: turret 23 %, underbow 24, quarter 26, launchers 26, wing plan 27, aft hull 22, dock 21, rails 36, stern 44, cutaway 65. Acheron as control: 100 % in all five views. FIXED for Acheron, STILL THERE for Pavonis. `workLights(heavy && name !== 'section')` turns the lamps on for Acheron only.
- [important] [CONFIRMED] `battlecruiser-precursor/forms.mjs:6`. Scirocco's rooms are repainted. 34 Scirocco files on main import it, 51 in PR 194. In 194+199: 90 % of the walk-in deck surface changes paint. STILL THERE. The description of 186 still says Scirocco stays as on main.
- [important] [CONFIRMED] Old mass. Acheron full 256,746 t gives 10.73 g possible, with the PR's own +40,000 t 9.29 g (listed 10 g). Pavonis 12.07 g, with +34,000 t 10.51 g (listed 12 g). STILL THERE. The README says openly that both fly on earlier figures.
- [important] [CONFIRMED] `src/frontend/features/flight/vehicles.ts:91`. Outer engines are in the nozzle list. STILL THERE.
- Fine: camera kept in the longitudinal cut (scale bar 102.668 px before and after, Chromium 1600x900), the built page and both models reproduce byte for byte, six groups cover all 151 tests once each.
- Not checked: phone size (no browser slot).

## CI at the heads
- 200 RED in both runs (PR run group 4/5, push run group 3/5; each passed in the other run).
- Cut off at 25 min: 194 (groups 1/3 and 3/3; both push groups), 198 (2/2 in both runs), 199 (3/3 twice), 197 (2/2 in one run). 195: r3-r4-science cut off at 15 min in one run.
- Close to the limit of 1,500 s: 200 4/5 1,495, 201 1/3 1,489, main 1/3 1,474, 199 3/3 1,441, 202 4/5 1,437, 186 2/6 1,304.
- 193: docs only, frontend workflow never ran (by design).
- Group coverage: every test in exactly one group for main (3), 194 (2, 3), 202 (5), 186 (6), 202+194 (5, 6, 8).

- Why 200 is red (job logs): `arsia-clock.spec.ts:86` (PR run 4/5; 202 fixes the test) and `startup-ownership.spec.ts:114` (push run 3/5; race in the test, also on main).
- 194 log: in push group 2/2 only 39 of 70 tests had finished after 22 minutes. The Scirocco tests never started.
- Main own slowest group has 26 s of room, so every PR on main's three groups can be cut off by chance.
- 186's CI commit 28878d5f applies to main on its own without conflict (git merge-tree). It conflicts with 188 in 2 files (workflow, pinned test).
- Six groups are enough for 186 alone (1,304 s) but probably not for 202 + 194 together: 211 tests; group 5/6 then holds 35 of the slow ship tests (arsia-yard, fleet, Goliath, pilot). Eight groups spread them. ESTIMATE from 39 tests in 22 min.

## Merges
- 202 + 186: `pilotHoloPrecursor.ts:57` reads `bay.rim`, tsc fails, 9 tests fail (ship picture is NaN), Git shows no conflict there. After `bay.fore`: 2 real failures stay: Acheron's outline is 16.5 px too narrow (`pilotHoloModel.test.ts:27`), `flightView.test.ts:125` looks for Drive_5 (engines are called Outer_drive_1/2).
- 202 + 186: mixer uses six Acheron engines: at 0.38 g yaw torque +61 %, 90 degree turn 30.0 s against 34.2 s; a full yaw order puts 100 % of the thrust on one outer engine.
- 202 + 194: thrust assist, forecast and escape routes ignore the damage. After two rail hits a turn puts 475 of 491 MN on a dead engine. Forecast wrong by 168 km after 5 min. After one hit 2 of 5 "clear" escape routes hit Mars, after two hits 5 of 5.
- 195 + 194: 5 of 47 gallery flight links refused (was 3 of 46): Tracking, Diagnostics, Navigator seat, Marine equipment, Boarding Chariot 02. 42 of 194's 73 stations are not in 195's list, 2 listed ones are gone.

## Stacked PRs: squash of the lower one (git merge-tree, conflicts in the upper one; 0 with a merge commit)
188 squashed: 195 10 files, 200 and 202 15 files. 200 squashed: 202 34 files. 199 squashed: 186 17 files. 172 squashed: 173 28 files. 173 squashed: 174 1 file, 180 7 files.

## Added history, every commit / squashed (MB on disk)
194 135.8 / 42.6, 201 75.7 / 42.7, 200 53.1 / 30.1, 186 27.1 / 5.6, 199 22.4 / 16.4, 202 2.0 / 2.0, others 1 or less.

## More merge facts
- 195's `launchIntent.ts:52` refuses `view=pilot` and `:31` has no `approach`: the README link of 202 (line 631) and 15 uses in 8 browser test files stop working after a merge that takes 195's file as it is. 200 and 202 still have none of 195's destination fix (`shipViewer.ts:154` passes only the ship's id).
- Merge of 202 + 195: 5 files, 16 places. New trap: `pilotViewRequested` (new in 200) must be kept, main.ts:445 reads it.
- 202 + 194 affected tests: 430 of 431 pass; `flightDamage.test.ts:105` fails: the dead engine is drawn burning (thrust assist feeds it). No test catches the wrong forecast or routes.
- Order simulated with git merge-tree: 188, 195, 197, 198, 193 clean; 186 (with 199 inside, squash) 3 files; 202 (with 200 inside) 7 files, 18 places; 194 10 files, 35 places; 172 1; 173, 180, 174 clean; 181 1; 177 3; 170 9; 171 clean. 201 is clean at any point after 188. 166 2 files.
- 198 removes nothing that another PR uses (checked by name in 14 merged trees).

## Type checks on merged trees (strict source check + browser test check), all pass
- 202 + 195 (with 195's file taught `pilot` and `approach`)
- all ship PRs together: 188, 195, 200, 202, 199, 186, 194 (with `bay.fore` and one extra argument in 194's tests)
- everything but 166: the ships plus 201, 197, 198, 193, 172, 173, 180, 174, 181, 177, 170, 171
- 188 + 195 + 201 + 197 + 198
So the remaining breaks are in behaviour, not in types.

## Unit tests on merged trees
- 202 + 195: 167 of 167 pass (12 files).
- 188 + 195 + 194: 139 of 140; `launchIntent.test.ts:28` fails (station list), as it should.
- 202 + 194: 430 of 431; `flightDamage.test.ts:105`.
- all seven ship PRs in one tree (with `bay.fore`): 222 of 226. The four failures are the known pair breaks: `flightDamage.test.ts:105`, `flightView.test.ts:125`, `launchIntent.test.ts:28`, `pilotHoloModel.test.ts:27`. No new break from three or more PRs together.
- No test catches: the forecast and the escape routes of a damaged Scirocco, Acheron steering with her outer engines, Scirocco's new paint.
- Simulated order 188, 195, 197, 198, 193, 177, 186 (199 inside), 194, 202 (200 inside), 172, 173, 180, 174, 181, 170, 171, 201, 166: conflicts 177 2 files; 186 3; 194 1; 202 16 files, 54 places; 172 1; 181 1; 170 9; 166 2; the rest clean.
