# PR 194, playable half (reviewer r6), head 3320e157

**Verdict: fix first.** The game holds up in play, but CI still cannot finish: the job with the nine Scirocco browser tests has not completed on any push since `ac61ec0b`. The pilot display is still mirrored.

`G/` = `backend/shipyard/Martian/assault-carrier/goliath/`, `F/` = `src/frontend/features/flight/`.

## Findings, worst first

1. **[blocker] [CONFIRMED] `.github/workflows/frontend-ui.yml:143`: the 25-minute limit still cuts off browser jobs, now four instead of two.**
   - Push run: parts 1/2 and 2/2. PR run: parts 1/3 and 3/3. All end with "exceeded the maximum execution time of 25m0s", shown as "cancelled".
   - Part 2/2 (70 tests) passed 39, among them all 8 Goliath tests, and was killed before the 9 Scirocco tests started (`scirocco` 3, `-boots` 2, `-damage`, `-inspection`, `-part-damage`, `-yard-damage`). Part 3/3 (51 tests, the same Goliath and Scirocco ones) shows no result at all. Part 1/3 got through 46 of 60, part 1/2 through 23 of 72.
   - All other jobs pass in both runs, including part 2/3.
   - I ran the nine Scirocco tests here. Seven pass as they are. `scirocco.spec.ts:207` passes when it gets 3.3 minutes instead of its own limit of 150 seconds. `:23` (the walk through the decks) had no wrong result but was still going after 8.7 minutes. This machine is slow, but `:23` grew a lot since its last CI pass, so it may be the next one to time out. Four tests (`-boots`, `-part-damage`, `-yard-damage`) have never finished in CI at all.
   - Smallest fix: a job of their own for `goliath*` and `scirocco*` (or a higher limit), the `list` reporter so a cut-off job shows what ran, and `:23` split in two.
2. **[important] [CONFIRMED] `F/interior/pilotGlass.ts:18` and `:50`: the pilot display is still mirrored.**
   - Unchanged. Press A: the aim moves left on screen (−0.78), the display puts it on the right (+0.17, clock 90). D does the reverse. Up and down are right.
   - Smallest fix: two signs. `patches/pr-194-pilot-display.patch` from the previous check still applies; three expectations in `pilotGlass.test.ts` pin the wrong picture.
3. **[important] [CONFIRMED, already on main] `F/interior/crew.ts:265`: on D09 you can still leave through the hull.**
   - From the Central lift, hold S to the hatch, hold Space to float up, release it and keep S. Coming down on a thin ledge, the walker jumps 1.5 m in three frames, through the outer wall (y −13.9 to −15.1), and walks on outside to y −58.
   - 12 of 12 tries while coasting. New: also 12 of 12 in the Goliath suit at 0.38 g (1.7 m in one frame). Repeated in the built app with real keys: outside after 40 s.
   - Smallest fix: on D09, undo a step that ends beyond x ±19.84 or y ±14.57 m, and add this route as a test.
4. **[important] [CONFIRMED] `F/flightDamage.test.ts:25-26`: hit physics is still thinly tested.**
   - 7 of 14 deliberate mistakes pass all 61 flight and damage tests (9 yesterday): push 1,000 times too small, push reversed, spin reversed, spin around the hull origin, push not turned with the ship, Repair stopping the ship, Repair relighting a dead drive. The leak rate is covered now. The code is right today.
   - Smallest fix: one test with exact speed and spin after a hit, and both unchanged after Repair.
5. **[important] [CONFIRMED in Chromium, emulated touch] `G/rangeInput.mjs:142` (also `:59`, `:139`, `:141`, `:156`): on a phone you cannot slide, crouch, reload, change weapon or interact while moving.**
   - Stick held at 3.9 m/s, button reads "Slide", second thumb taps it: finger down and up arrive, no click follows, no slide. Same for a weapon button. One thumb alone works, but then you have stopped. The README (`:313`) says "tap Slide".
   - These buttons use `onclick`, and Chromium sends none for a second finger. `F/interior/carrierBoard.ts:417` notes this and uses `onpointerdown`. Fire already does here.
   - Smallest fix: `onpointerdown` for these five. The code is the same as at the last check, which missed it.
6. **[minor] [CONFIRMED] `G/range.mjs:251-257`: every lift ride freezes the page, and nothing tests what the lift carries over.**
   - Real F press in Chromium: one frame of 4.8 s, usual frame 0.15 s (busy machine without a graphics card; 3.5 to 4.0 s of computing in Node). The whole next deck is built in that frame; two thirds of the time (2.7 of 4.0 s, profiled) go into building the squad's suit again (`:128`). Reset in the Drill costs 2.0 s the same way.
   - Healing the squad or refilling the ammunition in my copy passes every test. No browser test rides a lift.
   - Smallest fix: keep the squad's suit (`createFireteam` already accepts a ready one) and add one ride to `goliath-missions.spec.ts`.
7. **[minor] [CONFIRMED in Chromium] `G/rangeInput.mjs:229`: after a finished close combat drill, one click on the scene captures the mouse again.** The result box is open, but clicking "Run again" does nothing until you press Esc. Smallest fix: no `captureMouse()` when `isOver()`.
8. **[minor] [CONFIRMED] Small things**
   - `G/range.mjs:49-50`: on `#chariot` the exercise list already says "Earth", so choosing Earth does nothing.
   - `G/range.mjs:231`: climbing while crouched makes the view jump 0.68 m in one frame (0.08 m otherwise).
   - `assault-carrier/README.md:730`: the test command omits three Scirocco files. `:318` says missions limit boosts to 4.65 m (Drill: 3.42 m). `:323` leaves Drill out of the shared settings, `:312` leaves out sealing the pod.

## 2026-12-30 findings rechecked

- CI time limit: **still there, worse** (1).
- Mirrored pilot display: **still there** (2).
- D09 through the hull: **still there** (3).
- Hit physics tests: **changed**, partly fixed (4).
- Lift freeze: **still there** (6).
- Mouse capture in close combat: **still there** (7). Drill and missions release it correctly.
- `goliath-missions.spec.ts:141-160` recording too late: **changed.** Same code, but it passed in both CI runs that reached it.
- `G/checkReview.mjs`: **fixed.** It passes here.
- PR text naming the wrong merge commit: **fixed.**

## Checked and fine

- Chromium with real keys and mouse: gangway, guide, resume, restart, close combat until death. Touch at 390×844: stick into the pod, seal, breach, fire, crouch, look, restart; ladder up, cockpit, down. No console errors. No control covered, overlapping, off screen or under 32 px.
- Restart in Drill, Chariot and close combat, also when dead or halfway: identical to a fresh page. 16 restarts leave nothing behind.
- A bot finished all three Drill decks at 60 and 12 frames a second (14 defenders, two lifts). Random play: no fall-through, no wall crossing, never stuck. Guards do hit a player who stands still.
- Ladder with real keys and from six awkward starts: always ends in the cockpit; no shots or falls there.
- App (194 merged with main): lifts by key and button, both ends of the shaft, and the changed stations on D01, D08, D13, D19 and D20 look right in Chromium. All 60 lift landings and 73 stations are free and walkable; documented walk links exist.
- Drawn figure and hit volume differ by more than 4 cm on 1 to 11 % of the drawn figure, mostly the rifle. The PR calls the zones approximate.
- Goliath node tests: 466 of 466. `interior/` passes in the central run. 22 of 28 deliberate breaks in the new code were caught.
- Other README, page and PR statements match the code.

## Not checked

- The last part of `scirocco.spec.ts:23` (after line 174): out of time.
- Real phones and frame rates: no graphics card here.
