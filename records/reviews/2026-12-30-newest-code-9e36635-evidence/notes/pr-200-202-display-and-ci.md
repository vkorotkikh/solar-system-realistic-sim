# r3: pilot display, controls and red CI (PR 200 at 2dd90393, PR 202 at 17b87021)

Chromium with real clicks, keys and taps on PR 202, which contains 200. Files are in `src/frontend/features/flight/` unless a path is given.

## PR 200

**Verdict: fix first.** The two red tests are not ship defects, but the serious display findings of 2026-12-30 are all still there. All but 9 are new with this PR (for 1 and 2 the code is on main, the visor is new).

1. **[important] [CONFIRMED] `navigationPanel.ts:92-93`** Flight keys go dead after a mouse click on Autopilot, Auto turn or Take control. Click Autopilot: X, + and W do nothing, and Space (to resume) switches the autopilot off while the clock stays paused. Fix: after a mouse click on these three, focus the scene.
2. **[important] [CONFIRMED] `navigationPanel.ts:113-115`, `index.html:1100`** Guidance warnings show only in the closed drawer. With 0.2 % CO₂, Match course to 900 km/s burns at 15 g. "Insufficient propellant for this velocity change" sits 325 px left of the screen, the visor says MATCHING VELOCITY and nothing is announced. Fix: also write `f.pilot.warning` on the visor and in its live region.
3. **[important] [CONFIRMED] `pilotHud.css:304-310`** On a phone held sideways the controls lie below the edge. 844x340: the navigation row shows 13 of its 44 px. 667x375 and 568x320: every throttle and navigation button is off screen, also Cut thrust and Brakes (y 395 and lower). The outside strip with the new −, + and Thrust assist is cut at 844x340 too. Fix from 704 px width up (tried on 2026-12-30): `flex: 1 0 min(300px, calc(100dvh - 86px))`. Narrower phones need more.
4. **[important] [CONFIRMED] `pilotHud.ts:104`** After an impact all flight controls disappear and the screen only says IMPACT · MARS. "Reset orbit to fly again" and its button are in the closed drawer. The Mars drill ends like this after 444 s. Fix: open the drawer on impact (`flightController.ts:575`, `:880`).
5. **[important] [CONFIRMED] `src/main.ts:839`** A browser that hides its memory (every iPhone, Safari, Firefox) requests the 13.0 MB `mars_albedo_usgs_8192.jpg` at page load. Fix: add `&& !isGraphicsConstrained()`. That spares only phones and tablets: desktop Safari and Firefox still load it, like desktop Chrome.
6. **[important] [CONFIRMED in emulation] `pilotHud.css:292`** Firefox cannot drag four display groups. Shift-drag moved the speed panel 120 px. Without the `bounding-box` rule, which Firefox ignores, it stayed put. Fix: a transparent `<rect pointer-events="all">` behind each group.
7. **[important] [CONFIRMED] `pilotThrottle.ts:42` (202: `:43`)** Ease the brakes from −2.00 g to 0 with −, then press + once: the main engines fire at +0.10 g, and Burn then recalls 0.1 g instead of the last setting (0.38 or 5 g). Fix: keep the brakes selected at zero until Burn, Cut or Brakes is pressed.
8. **[important] [CONFIRMED] Strobing engines (r1's finding 1), seen on screen.** In Aft view at 0.5 g and a 60° turn, two of the four engine glares switch between lit and dark from one 1/60 s step to the next (`pictures/engine-flicker.jpg`). 74,389 pixels flash at 1440x900, well over the WCAG 2.3.1 size limit. Replayed at 60 frames a second, bursts last 0.1 to 2 s, in half of the turns at 0.1 to 1 g.
9. **[minor] [CONFIRMED] `tests/browser/startup-ownership.spec.ts:143`, `:208`** A race, also on main, that can turn CI red again.

### CI

- **`startup-ownership.spec.ts:114`: a race in the test on slow runners.** Reproduced on PR 200: two workers made, two ended. The first missed its 5 s start deadline while the page was still loading, so the app started a second one, as designed. The test demands exactly one end. 202 does not touch it. Fix: compare `workerTerminations` with `workers`, as line 473 already does.
- **`arsia-clock.spec.ts:51`: only slowness.** One long frame froze the page for the whole 8 s. The clock is right: here the date changed after 0.6 s. **PR 202 fixes it** (smaller canvas, up to 60 s) and now also checks that the date runs backward.
- 17b87021 is green, 28 of 28 jobs in both runs, one on a slow runner. 2dd90393 still shows both failures, and the PR text does not mention them.

### Findings of 2026-12-30

| No. | Now |
|---|---|
| 1 red CI | old causes fixed, new ones above |
| 2 to 7 | still there: 1 to 6 above |
| 8 short screens | still there: no speed, altitude or propellant at 320x568 and on sideways phones |
| 9 labels overlap | still there. New: "TO AIM" prints over "EARTH AFT 175°" at 667x375 (`pilotHud.ts:349`) |
| 10 units | still there: "149.333 Mm/s", "269 S" |
| 11 small gaps | still there: Shift+click on Cut thrust is ignored, Shift outlines nine groups, no Resume on the visor |
| 12 iPhone notch | code unchanged, not rerun |
| 13 hole in Mars | still there |
| 14 agent logs in `docs/prompts/` | still there: 51 files, 334 KB, 6 `note` scripts |
| 15 stranger's email address, `docs/plans/flight-controls/index.html:2893` | still there |
| 16 weight | larger: 41.4 MB of files, 54.3 MB packed. 202 adds 2.0 MB |

## PR 202

**Verdict: for the display, ready once 200 is fixed.** Every number matched the ship, and its own findings are small.

1. **[minor] [CONFIRMED] `pilotHoloEmitter.ts:109`** Facing forward, the hologram's hull hides the shoulder jets. While braking at −1.90 g with assist it now shows two lit main engines (0.10 g) and nothing of the 2.00 g from the shoulders, so it looks like a forward burn. The words beside it are right. Fix: draw the shoulder jets over the hull in Aft view.
2. **[minor] [CONFIRMED] `docs/plans/flight-controls/visor.png`** is an old picture: Brakes without its limit, Thrust assist without its status.

**Numbers on screen: no wrong reading.**
- About 50 states in Chromium (full, half, 10 % and dry tanks, coast, doors opening, at the limit, turns, reversal, refill, 15 g, 1300 K) and both drills with real keys.
- 16,440 random actions on the real page and controller of both PRs without a browser, 123,888 frames, also dry, hot and under guidance.
- Limits 2.00, 2.45 and 3.01 g at 100, 50 and 10 %. Steps are 0.1 g while braking and 1 g above 1 g forward, as documented.
- Outside, every engine, shoulder jet and glare shows exactly its delivered share.
- The Hyperion page changed only in one caption, the 2 g value and a gallery hook, so its layout is as before. The brake calculator's numbers match the ship.

**Readable and reachable.** At 320x568, 390x844, 768x1024 and 1440x900 every control, also in the outside strip, is on screen and at least 44 px. Real taps work. Smallest text 11 px, contrast at least 9.6 to 1. Tab order is logical, every control has a name and outline.

**Tests that now check less** (the other changed ones are equal or stricter)
- 200 `marsFlight.test.ts`: the 10× CO₂ economy test runs with assist off, and the last-burn test compares with the measured speed change, not the formula.
- 200 `solarFlares.test.ts`, `sunController.wind.test.ts`, `sunController.frameReview.test.ts`: the time-lapse checks went with the feature.
- 202 `pairedDriveMixer.test.ts`, "keeps trim and small corrections": request cut from (30, −45, 1) to (1, −2, 1) g. The old one still passes at 5 g.
- 202 `marsFlightAssist.test.ts`, "applies the full brake force vector": an invented 20 PW reactor. The new `reverseAssist.test.ts` covers the normal ship.
- 202 `backend/tests/test_arsia_brakes.py`: magnet limits raised from sourced (153 A/mm², 1.02 GPa) to invented values (240 A/mm², 2.4 GPa), labelled as fiction.

## Not checked

Real phones, Safari, Firefox and a real graphics card. The flight physics page by eye (CI checks it at 320, 390 and 1024 px). CI trace files (download refused, I used the job logs).
