
# PR 194 "Refit Scirocco command, add two Goliath squad missions and model hull breakup": the part inside the main app

Reviewer a4. Head `5d1fd566`, fork point `e753c774`, main `9e366351`. The standalone Goliath pages, missions, squad AI and suit models are a5's.

**Verdict: fix first.** The code that runs in the app works (no crash, leak or lost data found), but the GitHub job that holds its new browser tests has not finished once since 29 December, and merging would hand main a check that cannot finish.

**Correction to the shared brief: CI is not green on 194.** GitHub reports the two unfinished jobs as "cancelled", not "failed", so they are easy to miss. 197 and 198 (Chromium jobs, 25-minute limit) and 195 (`r3-r4-science`, 15-minute limit) have cancelled jobs for the same reason.

## Findings, worst first

1. **[blocker] [CONFIRMED] `.github/workflows/frontend-ui.yml:143`: the last Chromium job runs out of time in every run.**
   - On the current head both runs were cut off after 25 minutes: `browser (chromium, 3/3)` (merged with main) and `2/2` (branch alone). GitHub's note: "The job has exceeded the maximum execution time of 25m0s".
   - The log says "Running 53 tests" and then "canceled". No results are printed, so a failing test in there would be invisible too.
   - All ten new browser tests of this PR are in that job (`playwright --list`). Main has 43 tests in the same job and needs 17.9 minutes.
   - All 18 runs of this branch since `7858ba86` (29 Dec 10:18 UTC) ended this way. The last complete pass was `ac61ec0b`.
   - Main's own job 1/3 took 24 min 34 s, so main is close to the limit as well.
   - Going to 4 or 5 parts does not separate them: all ten tests stay together in the last part.
   - Smallest fix: merge main, give `scirocco*` and `goliath*` specs a job of their own (or raise the limit), print results with the `list` reporter, and get one complete run before merging.

2. **[important] [CONFIRMED] `src/frontend/features/flight/interior/pilotGlass.ts:18` and `:50`: the new Pilot display is mirrored left to right.**
   - In the running app I pressed "Yaw left" six times, boarded and sat down as Pilot. The display shows AIM 30° off the bow at clock 090, on the side marked STBD. It should be on the PORT side at 270.
   - Numbers: seen from behind with dorsal up, one "Yaw left" step moves the aim left (dot product with right = −0.087), while the display draws it at x = +0.028, right. Mars, velocity and the yaw rate are mirrored too.
   - Cause: the flight code calls +X "starboard" (`attitude.ts:15`), but with +Z forward and +Y up, +X is on the left. The controller itself says so (`flightController.ts:775`). The parts named "Starboard railgun" and "Starboard hull plate N6" in the damage report also sit on the left seen from behind (x = +42.0 and +28.2 m).
   - The plot orientation is already on main. This PR adds the PORT/STBD words, the clock numbers and the seats, so now it is visible.
   - **Clash with PR 200:** its `pilotTelemetry.ts:19` says "starboard is -X" (correct) and its test pins that. This PR's `pilotGlass.test.ts:18` pins the opposite. Merged together, the pilot view and the D09 console would call the same drift by opposite names.
   - Smallest fix: flip the sign of x and of the yaw rate, two lines, in `/home/user/scratch/a4-patches/pilot-display-not-mirrored.patch`. I tried it: three expectations in `pilotGlass.test.ts` pin the mirrored picture and must be flipped as well. Renaming the ship parts is a separate decision.

3. **[important] [CONFIRMED, already on main and worse there] `src/frontend/features/flight/interior/crew.ts:265` with `carrierDeck.ts:151`: on D09 you can be pushed out through the hull.**
   - Steps in the app, first try: open `?flight=scirocco&aboard=walk&deck=9&station=lift`, hold S to back up to the Chariot 03 hatch, hold Space until you float under the roof, release Space and keep holding S. You end up outside, "On deck", walking away from a small grey ship. **Recenter** brings you back.
   - Cause: when a body comes down onto a low box, it is pushed out through the nearest face, which at the hatch is the outer one. `radius: Infinity` means nothing stops it at the hull.
   - Directed probe: main 126 of 243 tries (crew), this PR 0 of 99 thanks to the new roof, but the route above works 5 of 5 while coasting. Random walks on D09 (144 runs of 40 s): this PR 1 exit and 19 sudden sideways jumps of 0.4 to 0.9 m, main no exit and 27 jumps.
   - No quick fix: I tried two in my copy. "Rest on top of the box" removed all exits and jumps but left people stuck on consoles. "Skip faces that lead outside" still let 1 of 144 out. It needs proper support for standing on low boxes, or undoing a step that ends beyond x ±19.84 / y ±14.57 m, plus a random-walk test.

4. **[important] [CONFIRMED] `src/frontend/features/flight/flightDamage.test.ts:25`, `:26`, `:46`: the hit physics is hardly tested.**
   - The tests only ask that speed, spin and leak are "greater than 0". I put mistakes into my own copy and ran the seven flight and damage test files (59 tests). These nine all passed: impulse 1,000 times too small; impulse reversed; torque reversed; torque around the hull origin instead of the centre of mass; impulse not turned with the ship; leak 3 times too fast; leak 10 times too slow; Repair relighting a dead drive; Repair changing speed and stopping the spin.
   - The last two contradict promises in the PR ("Repair preserves ... trajectory changes"). The code is right today, but nothing guards it. The browser tests do not check these either.
   - Five other mistakes were caught (impulse 100 times too large, dropship mass on loss and on repair, throttle after repair, refilled tanks).
   - Smallest fix: one test with exact values: Δv = J/m along the shot, Δω = I⁻¹(r×J), 5,631 kg/s for one CO₂ tank rail hit, and unchanged velocity, spin and zero throttle after Repair.

5. **[minor] [CONFIRMED] `src/frontend/features/flight/marsFlight.ts:207`: a shot that passes through gives the ship its full push.** Every rail hit adds 7 MN·s even when the round leaves with most of its energy (first hit: 0.89 for the railgun, 0.90 for the dropship). With momentum following the square root of energy the ship should keep about 5 to 6 %, so the push is about 18 times too large there. The effect is small (0.058 m/s) and labelled fictional. Fix: multiply by `1 − √(remainingEnergy/energy)`.

6. **[minor] [CONFIRMED] Size.** The built site grows by 11.4 MB (226.7 to 238.1), of which 9.4 MB are gallery JPGs and 1.5 MB is `goliath-range.html`. The script every visitor loads grows by 21 kB gzipped (893 to 948 kB raw), because `flightController.ts` and `flightView.ts` import the damage code directly. The boarding chunk, loaded on demand, grows by 62 kB gzipped (289 to 450 kB raw).

7. **[minor] [CONFIRMED, already on main] `vitest.config.ts:9`: GitHub never runs the 547 shipyard Node tests.** All tests of the damage model and the breakup (fragment limit, reduced motion, repair) are among them, and the flight now depends on that code. Fix: add `node --test` for the assault-carrier folder to the `ui` job.

8. **[minor] [LIKELY] `flightController.ts:203`: opening the drill hides the navigation panel, including its alert line and "Take control".** A route warning that appears meanwhile is not shown or read out. "Cut thrust" and "Impact if coasting" stay visible.

9. **[minor] [CONFIRMED] Text.** "Merge candidate `0480ebb7` ... matches the production build tree for `5d1fd566`" is wrong as worded: the trees are `7919ab13` and `26788d85` (the first is main plus this PR). The test command in the assault-carrier `README.md:650` leaves out `scirocco-boots`, `scirocco-part-damage` and `scirocco-yard-damage`.

## Checked and fine

- **Damage:** three rails or two blasts destroy each of the four targets. Units, inertia and centre of mass are consistent. Mass drops 300 t only when a dropship is lost and returns on Repair without a jump. Repair keeps velocity, spin and lost CO₂, and does not relight a dead drive. The leak is split correctly at empty tanks. Debris is only visual, so it takes no momentum (documented as an estimate).
- **Speed-up, pause, autopilot, burn:** stable at 3,600×. One CO₂ tank hit empties the ship in 95 minutes of flight, which is 1.6 s of real time there. "Refill CO₂" helps.
- **State:** damage belongs to one flight. Reset, end and restart give a healthy ship; nothing is saved.
- **Clean-up:** four break and repair cycles stay at 636 to 645 GPU buffers. Two end and restart cycles return to 182 each time. Leaving the ship releases its whole graphics context and all window listeners, same as main.
- **Walk:** 460 random walks on 20 decks: no falling through floors, no NaN, never inside the lift shaft, never stuck. Wrong decks and stations fall back to D09 or the first station. All documented station links exist. Walking keys do not steer the ship. The boots switch, F (suit and seats), V and Space work in the app, and so do all five seats.
- **Phone 390×844:** no sideways scrolling, drill controls are 44 px high, walk buttons fit. Reduced motion: no sparks or flying debris, parts still disappear.
- **Console:** only the expected 404s for the missing backend and slow-start warnings. No page or shader errors.
- **Other ships:** 148 unit tests in 22 shared flight files pass, plus 298 in the changed flight and interior files. The PR also corrects steering jet turn rates that main rotated twice.
- Merges cleanly into main and builds. `scirocco-damage.spec.ts` passed here (1.8 min).

## Not checked

- `scirocco-part-damage.spec.ts` reached its last of five steps and then hit its 150 s limit on this slow machine. I found no fault behind it but have no pass either. `scirocco-boots`, `-inspection` and `-yard-damage` were not run (one shared browser). The boots, seats and D13 suit I tried with my own page scripts instead.
- Real graphics card speed, real phones and screen readers.
- How long the overfull CI job really needs; it was always cut off.

## Worth remembering

- On GitHub, "cancelled" on this repo's browser jobs means the 25-minute limit, not a person. Treat it as not passed. (Seen in the check notes of 194, 197 and 198.)
