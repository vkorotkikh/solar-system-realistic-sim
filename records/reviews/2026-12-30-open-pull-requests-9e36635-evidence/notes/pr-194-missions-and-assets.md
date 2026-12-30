
# PR 194 "Refit Scirocco command, add two Goliath squad missions and model hull breakup": the standalone pages

Reviewer a5. Head `5d1fd566`, fork point `e753c774`. Scope: `backend/shipyard/Martian/assault-carrier/**` and `docs/goliath/**`. The parts inside the main app are a4's. Paths below without a folder are in `backend/shipyard/Martian/assault-carrier/`.

**Verdict: fix first (small).** The pages, both missions and the damage bench held up in every test I ran: no crash, no way out of the map, no stuck mission, no leak. What has to change is around the code: the CI job with the new browser tests never finishes, one of those tests fails here every time although the page is right, and CI never runs the 547 Node tests.

## Findings, worst first

1. **[blocker] [CONFIRMED] `.github/workflows/frontend-ui.yml:143`: the Chromium job with this PR's tests runs out of time.** Same finding as a4, confirmed separately.
   - Both runs at the head stopped with "The job has exceeded the maximum execution time of 25m0s": part 3/3 of the pull-request run, which already uses main's split into three (job 163022591857), and part 2/2 of the branch run (job 163022494397).
   - All 10 new browser tests are in that job. The two mission tests were added after the last run that finished, so CI has never shown a result for them. After the merge, main and every later PR that touches the frontend would get a cancelled check.
   - More parts alone do not help. I merged main into my copy and listed the parts: even with 8 parts, all 15 Goliath and Scirocco tests stay together in the last one.
   - The cut-off log prints no line per test, so nobody can see what had passed. `main` is not protected, so GitHub will still offer the merge button.
   - Smallest fix: a separate job for `goliath*` and `scirocco*`, or a higher limit. Main's own part 1/3 already takes 24.0 to 24.6 of the 25 minutes.

2. **[important] [CONFIRMED] `tests/browser/goliath-missions.spec.ts:141-160`: the ship mission test fails although the page is right.** It failed in all 4 runs here, each time in the same way.
   - It first checks five labels and only then starts to record the phases. The first phase lasts 0.82 s and the second 0.42 s of game time, and Playwright looks only once a second while the page loads.
   - Here both phases were over before recording began: 5 phases seen, 7 expected. CI renders in software as well, so expect it to turn CI red as soon as finding 1 is solved.
   - Smallest fix: start recording before the page opens (`page.addInitScript`), then read the list at the end. With that change the test passed here in its one full run (a second was cut off by my own time limit).

3. **[important] [CONFIRMED, gap already on main] `vitest.config.ts:9`: CI never runs the 547 Node tests.**
   - Only `src/**` and `scripts/**` are included, no workflow calls `node --test`, and the path filter (`frontend-ui.yml:4,6`) ignores `backend/shipyard/**`.
   - So a later change can break the missions, or leave the built HTML out of date, with every check green. Main has 46 such tests, this PR makes it 547.
   - They are good tests: I put 8 real rule breaks into my copy and all 8 were caught.
   - Smallest fix: one step, `node --test backend/shipyard/Martian/assault-carrier/*.test.mjs backend/shipyard/Martian/assault-carrier/goliath/*.test.mjs`, plus `backend/shipyard/**` in the path filter. It works from the repo root and takes about 100 s here. One of them (`physics.test.mjs`) needs Playwright's Chromium.

4. **[minor] [CONFIRMED] Size: merge this PR as a squash.** This can only be decided at merge time.
   - The 21 commits hold many versions of the same pictures and built pages. A merge commit adds about 93 MB to every clone for good, a squash 32 MB. The repo is already 1.6 GB on GitHub and has always used merge commits; squash is switched on in its settings, and no other open PR builds on this branch.
   - The files themselves grow by 15.4 MB, the shipped `shipyard/scirocco/` folder by 11.2 MB (33.2 to 44.4 MB). Table below.

5. **[minor] [CONFIRMED] `goliath/range.mjs:220-231`: the lift ride freezes the page.**
   - The next deck is built in one go inside a single frame. In Chromium that frame took 2.8 s at the first lift and 2.5 s at the second. A normal frame takes 8 to 9 ms of script. This machine is slow and busy, a normal desktop will be faster.
   - That is longer than the two hitches the PR removed (0.7 s at the breach, 0.5 s at the first shot).
   - 70 % of it rebuilds the squad's armor, which is the same on every deck. "Run again" pays the same price.
   - Smallest fix: build the squad's suit once and pass it in. `createFireteam` already accepts `suit` (`goliath/fireteam.mjs:30`); it must then not dispose of it at line 62.

6. **[minor] [CONFIRMED] `goliath/range.mjs:306-307`: the CQB result box can take your mouse away.**
   - Die in CQB while still clicking. The next click on the scene captures the mouse again, and "Run again" does nothing until you press Esc. I repeated this in Chromium: mouse free after death, captured again after one click, "Run again" ignored, and it works once the mouse is freed.
   - Earth and Ship release the mouse in every frame after the end, CQB does not: the line sits inside `if (mission)`.
   - Smallest fix: move the `exitPointerLock` line above `if (mission)`.

7. **[minor] [CONFIRMED] `goliath/checkReview.mjs:67`: a check from the README fails.**
   - `node goliath/checkReview.mjs` (README line 637) stops with "Expected 2048, received 1600".
   - The head commit replaced `views/goliath-pack.jpg` (2048 × 2048) with a 1600 × 900 picture that cuts off the top of the helmet and the rifle. `goliath/turnaround.mjs`, the script that makes this picture, would write 2048 × 2048.
   - Smallest fix: run `node goliath/turnaround.mjs --write` again, or restore the picture from `8fda2924`.

8. **[minor] [CONFIRMED] `docs/goliath/architecture.html:7044,7080` and `workflow.html:6878`: the generated diagrams carry the tool maker's own page parts.**
   - A feedback e-mail address of the tool's author, an "Archify 3.5.0 available" notice and a button that copies a prompt for an AI agent. That prompt tells the agent to update the tool by following instructions on an outside website.
   - No network calls, no machine paths, no private data. Source references match the head commit. Licences of the tool and font are inside.
   - 34,000 lines, 2.0 MB, the generator is not in the repo, and only `mission-review.md` links to them.
   - Smallest fix: export them without feedback and update parts, and mark `docs/goliath/**` as generated in `.gitattributes`. Or keep the two JSON files and one picture.

9. **[minor] [UNSURE] `goliath/radioClips.mjs:1`: nobody can tell where the voices come from.** It says "generated with Sound". The tool, the voice and its terms are not recorded, and `NOTICE.md` does not mention the 24 clips. They are part of the shipped build. Fix: one line in `NOTICE.md` once the owner confirms the source.

10. **[minor] [LIKELY] `mission-review.md` belongs under `records/reviews/`.** It is a review of this change (what changed in the squad, checks, sources). `CLAUDE.md` wants that kind of output there, with a date in the name. Lines 49 to 67 also list 11 skills installed in the owner's Codex folder, which has nothing to do with this repo. Fix: move it, drop that section and update the two README links (`README.md:554` in the repo root, `README.md:265` here).

11. **[minor] [CONFIRMED] Pausing and sound in the range.** There is no mute or volume control. If you play by keyboard only, so the mouse is not captured, switching to another window clears the keys but the fight goes on (`goliath/rangeInput.mjs:92`). Fix: call `pause()` there, and add a sound switch to the settings.

12. **[minor] [CONFIRMED] Balance: the squad wins without you.** A player who walks along and never fires finishes Earth in 48 s (Goliath 2 kills all 8) and the ship in 93 s (the squad kills all 19), with 100 health left. Standing still does get you killed, in 18 s on the plaza.

13. **[minor] [CONFIRMED] `viewer.html:289`: a label that screen readers ignore.** `aria-label` on a plain `div`. Fix: add `role="group"`. This is the only accessibility rule the scan found broken on the hand-written pages.

14. **[minor] [CONFIRMED, already on main] Two small ones.** `goliath.html` and `index.html` show an empty stage without WebGL, while the range explains the problem. Rebuilding `scirocco.glb` changes 4 bytes (last digit of 5 colours) depending on the machine.

## Answers to the questions

**1. Do the pages work?** Yes. I opened the range (Earth, Ship, CQB, Lanes, visor lanes, unknown hash), the suit film (10 views), the ship viewer (14 views including damage), gallery, markup board, flight physics and both diagrams. From disk with the network switched off at 1280 × 720 or 1440 × 900, and through a local server at 390 × 844 (13 of the 30 views and the static pages).
- 0 script errors, 0 outside requests, 0 failed requests except a favicon 404 on `flight-physics.html` over HTTP. No sideways scrolling, no control off screen. Pictures look right on both sizes.
- They work offline as claimed. "Save PNG" on the markup board needs a server or the portable copy; the page and the README say so.

**2. Game logic.** I ran the real page code with a simulated screen and clock, and a bot that plays through key and mouse events.

| Test | Result |
| --- | --- |
| Earth at 20 / 60 / 144 frames a second | won in 43.2 / 43.2 / 43.5 s, 8 of 8 |
| Ship, three decks, same rates | won in 88.3 / 93.5 / 98.3 s, 19 of 19 |
| Same with the whole squad dead | won: Earth 43 s, Ship 102 to 107 s |
| Touch only (stick, drag, Fire button, prompt) | won: Earth 44 s, Ship 93 s |
| Walk, jump, boost, fuel, fire rate, damage at 10 to 240 frames a second | the same |
| Random input, 48 min of missions and 20 min of CQB and Lanes | never out of the map or in a wall, no enemy unreachable, no squadmate stuck |
| Shots through walls | 0, for player, squad and enemies |
| 271 shots and 17 missiles at the closed Earth gate | no damage inside, no shots back |
| Restart in the pod, mid-fight, after death | same state as a fresh page, no graphics memory left behind |
| Lift | keeps health, ammunition, weapon, fuel, boots and squad losses; armor refills as documented |
| Pause, lost mouse, hidden tab, long stall, dead | nothing moves or fires, keys are cleared |
| Damage bench, 210 random shots, 3 repairs | no error, at most 48 fragments, hull restored exactly; 3 rails or 2 blasts destroy each part, as documented |

**3. Generated files.** I rebuilt them in my copy: `index.html`, `goliath.html`, `goliath-range.html` and `flight-physics.html` are byte-identical. Only `scirocco.glb` depends on the machine (finding 14).

**4. Tests.** All 547 pass here (one needed a matching Chromium). No skipped tests. Of the 6 new browser tests for these pages 5 pass here, the sixth is finding 2; the other 4 new ones test the main app and belong to a4. The 13 tests without a direct assertion check through helpers.

**5. Licence.** The planner is not a copy. I compared its 11 files with the 8 matching OpenJK and Quake III files: no shared names, comments, strings, unusual constants or longer code passages. README, `mission-review.md` and the PR name both as inspiration, which is enough; `NOTICE.md` does not need them. Models and textures are generated by the code, no font was added outside the diagrams (theirs carries its licence). Only the voices are open (finding 9).

**6. Weight.**

| What | Before | After | Added |
| --- | ---: | ---: | ---: |
| Files in the folder tree | 27.0 MB | 42.4 MB | 15.4 MB |
| Shipped `shipyard/scirocco/` | 33.2 MB | 44.4 MB | 11.2 MB |
| History with a merge commit | | | 93 MB |
| History with a squash | | | 32 MB |

Biggest: `goliath-turnaround.jpg` 1.69 MB, `goliath-range.html` 1.52, `index.html` 1.13, the two diagrams 1.00 and 0.98, `goliath-thrusters.jpg` 0.89, `goliath-helmet.jpg` 0.82, `goliath.html` 0.79.

**7. Accessibility and safety.**
- Flashing: automatic fire stays below the WCAG limit in 5 measured scenes (9 to 23 % of a 10-degree field, limit 25 %). Reduced motion lowers the rifle from 23 to 9 %. The hull breach is one flash, and none with reduced motion.
- Keyboard: on the hand-written pages every control can be reached with Tab and shows focus; you can play with keys only, except aiming down the sight (right mouse button or touch).
- Radio calls have captions. The reduced motion box works.
- No `eval`, `postMessage`, `fetch` or outside script. The address-bar hash is checked against a fixed list.

**8. Claims.** Weapon table, speeds, room sizes, timings, defender counts and the cover table in `mission-review.md` all match the code. F2 diagnostics work in all four exercises and on the result screen. All 223 links resolve and the gallery has 114 pictures as stated. Not true: the `checkReview.mjs` step (finding 7).

## Not checked

- Frame rate and lift freeze on a real graphics card, a real phone, Firefox and Safari. The ship mission is the heaviest: up to 1,100 objects, 2.0 million triangles and about 235 MB of graphics memory at the start.
- Finding 6 for Earth and Ship in Chromium: that part of my check did not finish. In the simulated page both release the mouse correctly.
- I did not listen to the sounds; I only checked that all 24 voice clips contain speech-level sound and that every call has one.

## Worth remembering

- Fights are fully repeatable: the same input gives the same result, whatever the random seed.
