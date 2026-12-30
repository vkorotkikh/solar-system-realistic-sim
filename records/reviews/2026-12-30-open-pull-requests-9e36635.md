---
title: Check of all 18 open pull requests
date: 2026-12-30
target: 9e36635
status: final
---

# Check of all 18 open pull requests

## Result

**Hold the pilot view, [#200](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/200), for now.** It looks good and its thrust vectoring is correct, but four CI jobs fail and Autopilot got worse. [#188](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/188), [#195](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/195) and [#197](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/197) can land now, in that order. Main is healthy: 4,707 unit tests pass and none fail.

- **Seven PRs need real fixes first:** #200, #194, #199, #172, #173, #170 and #181.
- **Some PRs break each other even where Git shows no conflict.** The new Acheron hull (#199) breaks the pilot view's ship hologram.
- **Eight PRs sit on another PR's branch.** Merged as they are, they land on that branch and not on main. That is how #185 got lost.

## Where each PR stands

| PR | What it adds | Verdict | Next step |
| --- | --- | --- | --- |
| [#188](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/188) | Starship tab | Ready | Merge it first, with a normal merge commit |
| [#195](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/195) | Gallery links that open the right deck | Ready after another PR | Set its base to main, merge right behind #188 |
| [#197](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/197) | Asteroid catalog checks | Ready | Mark ready for review and merge |
| [#198](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/198) | Unused TypeScript cleanup | Ready after another PR | Take in main after #188 and let CI finish once |
| [#186](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/186) | Pavonis hull | Ready after another PR | After #199, set its base to main |
| [#171](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/171) | Field lines in a storm's solar wind | Ready after another PR | After #170, set its base to main |
| [#193](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/193) | Phase 1 Alpha docs | Small fix | Update 14 of 100 task statuses |
| [#177](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/177) | Kuiper belt | Small fix | Resolve two test files that conflict with main |
| [#180](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/180) | Satellite Look switch | Small fix | Hide the one-entry list, merge after #173 |
| [#174](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/174) | Impact physics | Small fix | Take in the current #173, correct one number |
| [#200](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/200) | Pilot view and thrust vectoring | Fix first | Fix CI, Autopilot and eight other problems |
| [#194](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/194) | Scirocco refit and Goliath missions | Fix first | Get its new tests through CI, unmirror the pilot display |
| [#199](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/199) | Acheron hull | Fix first | Stop it from repainting Scirocco's rooms |
| [#172](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/172) | Satellite attitude control and stations | Fix first | Fix pointing and Reboost |
| [#173](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/173) | 60 detailed satellites | Fix first | Same faults as #172, plus freezes of up to 2 s |
| [#170](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/170) | Measured geomagnetic storms | Fix first | Fix the storm chart, resolve five conflicts with main |
| [#181](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/181) | Fire particles at the ISS | Fix first | Slow the clock when a module is holed |
| [#166](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/166) | Drover Heavy landers | Blocked | Needs a hand merge, if you still want it |

Eleven PRs are still drafts, #197 and #198 among them, so press **Ready for review** before merging those.

## Merge order

Start with #188, because the CI time limit and most ship work depend on it. Merge #200 last among the ships, because it clashes with #195, #194 and #199. If you want the pilot view sooner, it can go right after #195. Then #199, #186 and #194 have to bring the fixes for those clashes.

- Ships: #188 → #195 → #199 → #186 → #194 → #200
- Satellites: #172 → #173 → #180, and #173 → #174 with #181
- Space weather: #170 → #171
- On their own: #197, #198, #193, #177, #166

Two things can undo a merge or hide a failure:

1. **Stacked PRs stay on their old base.** #195, #200, #186, #171, #173, #174, #180 and #181 target another PR's branch. [GitHub moves them to main](https://github.blog/changelog/2020-05-19-pull-request-retargeting) only when that branch is deleted after its merge, and automatic deletion is off. Turn on **Automatically delete head branches** in [the repository settings](https://github.com/vkorotkikh/solar-system-realistic-sim/settings), or change each base by hand. Use normal merge commits below a stack: after a squash of #199, #186 conflicts in 13 files.
2. **CI stops browser jobs after 25 minutes, and GitHub shows them as cancelled, not failed.** On main the slowest Chromium job needs 24.6 minutes. The limit has cut off runs of #194, #197, #198 and, since its newest push, #199. #188 splits the same tests into five jobs instead of three, so land it first and then update the others from main.

## Two decisions for you

1. **Do Acheron's two outer engines push?** #199 adds them to the engine list, while its own comment says they only light up, without adding thrust or steering. Merged with #200, Thrust assist steers with all six: a 90° turn at 0.38 g takes 35 s, against 39.5 s with only four. If they are only for show, keep them out of the steering. If they do push, her thrust and fuel figures have to change too.
2. **Do you still want #166?** Its comments describe newer winged landers on a separate local branch, while the PR still proposes the older ones. It also adds a second ship named Drover Heavy, and two viewer files need a hand merge.

## #200, pilot view and thrust vectoring

Fix these ten before merging, the first two above all. Paths are under `src/frontend/features/flight/` unless they start elsewhere.

1. **Four CI jobs fail, for two reasons.** The seat-view buttons are 43.3 px wide at 195 px and the test wants 44 (`pilotHud.css:269`). The observer list in `tests/browser/startup-ownership.spec.ts:446` is out of date. A tested patch fixes both. The PR text does not mention the red jobs.
2. **Autopilot can hover for hours or crash where it used to reach orbit** (`capture.ts:82`). Hyperion at Mars: brake at 1 g for 120 s, coast to 700 km, start Autopilot to High orbit. Before, she was in orbit after 85 minutes. Now she still hovers at 422 km after 6 hours. Of 864 starts from rest, 73 hover and 20 crash, and before all of them reached orbit. With the new default Low orbit, 204 of 900 dives crash instead of 157. Fix: apply the new correction only once the ship has had room to brake.
3. **Escape routes stop when the ship is already low** (`courseManeuver.ts:73`). On a shallow fall to Mars the last offer, at 104 km, is 15 g for 240 s. From 85 km the app says "No clear alternative found", 396 s before impact. Routes exist: 198 of 200 such falls could be saved.
4. **The keyboard goes dead after a click on Autopilot, Auto turn or Take control** (`navigationPanel.ts:88`). X no longer cuts thrust, and Space presses Take control. A tested patch gives the keys back to the scene.
5. **Guidance warnings show only in the closed drawer** (`navigationPanel.ts:113`). "Insufficient propellant" and "Impact risk during turn and braking" never reach the visor.
6. **On a phone held sideways, Autopilot, Fly route and Take control are below the screen** (`pilotHud.css:303`). On the smallest phones the throttle and Cut thrust are too.
7. **After an impact every control disappears** (`pilotHud.ts:104`). The Reset orbit button is in the closed drawer.
8. **iPhones, Safari and Firefox load the 13 MB Mars map at startup** (`src/main.ts:837`). It was 1.7 MB before. Browsers that don't report their memory are treated as 8 GB machines.
9. **Firefox can't drag four of the HUD panels** (`pilotHud.css:292`). It does not support `pointer-events: bounding-box`. I have not tried this in a real Firefox.
10. **+ can fire the main drive while you brake** (`pilotThrottle.ts:26`). Easing the brakes to 0 and pressing + once more gives 0.1 g forward.

These can wait:

- Fly route calculates a new route instead of flying the one on screen, and does nothing if it finds none (`flightController.ts:981`).
- Thrust assist slows the app to a crawl at 600× and faster when a braking burn passes through zero speed (`attitude.ts:132`).
- Some labels overlap, and the visor mixes Mm/s with km/s and prints "444 S" for seconds.
- 21 agent logs under `docs/prompts/` belong in `records/`. The flight guide links to a stranger's feedback address (`docs/plans/flight-controls/index.html:2893`).
- The branch adds 38 MB of files and 50 MB of history, so squash it when you merge.

**What holds up:** the table of turn times reproduces exactly, and thrust, momentum and fuel add up. All 138 escape routes that were accepted and flown to the end missed the planet. In 1,684 random actions the controls never disagreed with the ship.

## The other PRs

### #194, Scirocco refit and Goliath missions

1. **Its ten new browser tests have never finished in CI.** They all sit in the last Chromium job, and no run has got through that job since December 29. Take in main after #188, or give the Goliath and Scirocco tests a job of their own (`.github/workflows/frontend-ui.yml:143`).
2. **The pilot display is mirrored left to right** (`flight/interior/pilotGlass.ts:18` and `:50`). Press Yaw left and the ship turns left, but the display marks the aim on the STBD side. A patch is ready; three expectations in the test need the same change.
3. **One of the new tests fails by itself** (`tests/browser/goliath-missions.spec.ts:141`). It starts recording after the first phases are over, and failed 4 of 4 times here. CI will go red once that job has enough time.
4. **The hit physics has almost no tests** (`flight/flightDamage.test.ts:25`). They ask only that speed, spin and leak are above zero. Nine deliberate mistakes passed, one of them a push 1,000 times too small. The code itself is right today.
5. **On D09 you can be pushed out through the hull** (`flight/interior/crew.ts:265`). Main has this too, and worse.

Squash this one: it adds 32 MB to the repository that way, and 93 MB with a merge commit.

### #199 and #186, Acheron and Pavonis

1. **#199 repaints Scirocco's rooms by accident.** It changes the paint in `battlecruiser-precursor/forms.mjs`, which 34 Scirocco files also use. Her orange turns brown and her blue-gray turns dark gray. Put main's paint back and give the two precursor ships a file of their own.
2. **Pavonis is still too dark in her viewer.** Seven of the eight views I compared get 22 to 44% of the light in the PR's pictures. The newest push fixed exactly this for Acheron, so give Pavonis the same work lights.
3. **Acheron flies with her old mass.** The text estimates 40,000 t more for the new hull. With that she would reach 9.3 g, not the listed 10 g.

### #172, #173 and #180, satellites

Paths are under `src/frontend/features/satellites/`. Fix 1 to 6 in #172 and merge them up into #173.

1. **Satellites that should face Earth look past it** (`control/attitudeSimulation.ts:510`). In #173 GOES-N points 43° away and Landsat 8 31°, while the panel shows an error below 0.1°. Use the balanced attitude for stations only.
2. **One press of Reboost turns some satellites upside down** (`:440`). GOES-R in #172 and GOES-N in #173 need about 15 minutes to recover. The ISS is fine.
3. **Reboost pushes Mir and GPS the wrong way** (`:383`). Mir's push is 90° off her flight path and a GPS IIF's 158° off, so a GPS orbit can drop instead of rise.
4. **A burn never ends once the tank is empty** (`:385`), and the ISS tumbles later.
5. **No real GLONASS-K satellite is recognized** (`fleet/governmentPrograms.ts:102`). The pattern wants `(8xx)`, but real names read `COSMOS 2501 (702K)`.
6. **Many government satellites are hidden as commercial or unlisted.** Of 173 real names tried, 72 are missing, among them SDO and Hinode.
7. **#173 freezes the page for 0.5 s and 2.1 s** because it builds all 81 models at once (`models/spacecraftCatalog.ts:731`).
8. **#180's Look list has one entry for every craft.** Hide it until there are two, and give downloads a timeout (`models/spacecraftLooks.ts:89`).

### #174 and #181, impacts

1. **#181: at the opening clock a holed module is empty in under a second** (`spacecraft-physics/hits/impactPanel.ts:77`). Zvezda drops from 760 to 541 mmHg in one frame. Slow or pause the clock when a wall is holed, then land #181 together with #174.
2. **#174: two digits are swapped** (`spacecraft-physics/impact/environment.ts:145`). `0.0298` should be `0.0289`. Debris speeds are up to 17% off for orbits tilted 60° to 80°, and the ISS is not affected.
3. **#174: the risk table in its description is about three times too high.** The text says so only further down.

### #170 and #171, space weather

1. **#170: the storm chart is one solid gray block** (`spaceWeather/spaceWeather.css:51`). The page's outline for every SVG covers the bars and the storm colors. One line fixes it: `stroke: none` on the chart.
2. **#170: five files conflict with main.** All five are simple.
3. **#171: its graphics-card job has never run anywhere.** Treat it as untested. The rest is fine.

No open PR connects the measured storms to satellite drag yet. Main still offers three fixed activity levels.

### #177, #193 and #166

- **#177:** the largest Kuiper objects come out about twice too big. 2014 UZ224 gets 1,197 km and measures about 635. The license line for the JPL data still says `review-required`, as it does for the asteroid catalog on main.
- **#193:** #164, #165 and #196 are merged, but the docs still list their work as in review or local.
- **#166:** taking either side of the conflict breaks the ship pages. A starting point for the hand merge is ready. Keep the branch `review/drover-heavy-20261221`, because the PR's 320 pictures exist only there.

### #188, #195, #197 and #198

No serious problems. In #188 a loading note can appear on the wrong ship's card (`starship/shipyard.ts:270`), and Back followed by a reload restarts a flight (`flight/flightController.ts:574`). #197 caught all 2,112 damaged catalog files I tried, and main misses 119 of them.

## PRs that break each other

Four combinations break in places Git does not mark as a conflict. Whichever PR lands second needs the fix.

| Pair | What breaks | What fixes it |
| --- | --- | --- |
| #199 or #186 with #200 | `pilotHoloPrecursor.ts:57` reads `bay.rim`, which the hull PRs renamed. The type check and 8 tests fail, and the pilot's ship picture goes blank for Acheron and Pavonis. | Read `bay.fore`, then redraw both ship pictures. They still show the old hulls. Git marks three other files. |
| #194 with #200 | Escape routes ignore damage. After one hit on a drive, Scirocco was offered a "clear" route, flew it and hit Mars. All 1,088 tests pass. | Tell the forecast and Thrust assist how healthy each drive is, and test a damaged ship. Git marks 33 other places in ten files. |
| #195 with #194 | Three of 46 gallery links do nothing, because #194 moves the bridge. One test fails. | Update the station list in `launchIntent.ts:11`. |
| #195 with #200 | `view=pilot` stops working as a link. | Add the pilot view and the approach drill to `launchIntent.ts`. Git marks 16 other places in five files. |

The other pairs merge cleanly or clash in simple files such as `records/INDEX.md`. #174, #180 and #181 clash with almost everything in `tests/browser/reflow.spec.ts` until they take in the current #173.

## What was checked, and what was not

Eight Opus 5.6 reviewers at max thinking read and ran the PRs, and I repeated the serious findings myself. The report covers the newest commit of every PR, including the Acheron and Pavonis pushes that arrived during the check. No PR was changed, commented on or approved.

- **Tests:** main and five combinations that leave out the clashing pairs pass every unit test, from 4,707 to 5,514 a run.
- **Merges:** all 153 pairs of PRs were merged in test copies.
- **Seen by one reviewer and not repeated:** the damaged Scirocco that hits Mars, items 3 and 5 of #194, items 6 and 7 of the satellites, and the Kuiper sizes.
- **Not tested:** a real phone, Firefox, Safari or a graphics card. Every browser run used software rendering. Four of #194's browser tests were not run to the end.

The reviewers' full notes are in [`notes/`](2026-12-30-open-pull-requests-9e36635-evidence/notes) and four patches in [`patches/`](2026-12-30-open-pull-requests-9e36635-evidence/patches).
