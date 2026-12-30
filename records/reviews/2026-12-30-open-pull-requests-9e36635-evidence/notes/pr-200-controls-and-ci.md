
# a2: PR 200, pilot view, controls and browser

Head `1ea2be155`, base `ca915ec5` (PR 188). Flight physics, thrust allocation and guidance maths are a1's.

## Verdict

**Fix first.** The controls always agreed with the ship, and both causes of the red CI have small fixes that I ran. Before merging, also fix the keys that go dead after a click on Autopilot, the guidance warnings hidden in the closed drawer, the controls that fall off the screen on a phone held sideways, and the 13 MB Mars map on phones.

## The red CI, with fixes I ran

Four jobs fail on `1ea2be155`: Chromium 2/5 and 3/5, Firefox and WebKit. There are two causes.

**1. `reflow.spec.ts` at 195x422 (Chromium 2/5, Firefox, WebKit).** The six seat-view buttons in the drawer sit three to a row. At 195 px each is 43.33 px wide and the test wants 44. Fix in `src/frontend/features/flight/pilotHud.css`, inside the `@media (max-width: 319px)` block at line 298:

```css
#pilot-views { column-gap: 3px; } /* three 44 px targets at 195 px */
```

Result: all 8 reflow tests pass in Chromium, and no drawer control is under 44 px at 195, 256, 280, 319, 320 or 360 px. Firefox and WebKit are not installed here. The width is plain arithmetic, so the same line should fix them.

**2. Two tests in `startup-ownership.spec.ts` (Chromium 3/5).** The product is right: every observer is disconnected on unload. The expected list is out of date. `pilotLayout.ts:66-69` adds one observer with 11 targets, and the gallery's observer now also watches `shipyard-stage`. Fix in the test:

```ts
const PILOT_LAYOUT = ['space-canvas', 'viewport-toolbar', 'pilot-holo', 'pilot-shortcuts', 'pilot-scope', 'pilot-advisory',
  'pilot-telemetry', 'pilot-longitude', 'pilot-power', 'pilot-tank', 'pilot-legend'];
// lines 446-451: insert { targets: PILOT_LAYOUT, disconnects: 0 } before the gallery entry,
//                and make the gallery entry ['shipyard-stage', 'viewport-toolbar', 'viewport-shell']
// line 463: [1, 1, 1, 1] becomes [1, 1, 1, 1, 1]
// lines 504-506: insert PILOT_LAYOUT and the same gallery entry
// lines 515 and 522: [1, 1, 1] becomes [1, 1, 1, 1]
```

Result: both tests pass (16.6 s and 8.8 s).

## Findings, worst first

1. **[blocker] [CONFIRMED] CI is red**, `src/frontend/features/flight/pilotHud.css:269` and `tests/browser/startup-ownership.spec.ts:446`. Causes and tested fixes are above. The PR's Verification section lists passing checks and does not say that four jobs fail.

2. **[important] [CONFIRMED] After a mouse click on Autopilot, Auto turn or Take control, the flight keys do nothing**, `src/frontend/features/flight/navigationPanel.ts:88-94` with `flightController.ts:1081-1084`. The click hides the button and moves focus to its neighbour, and the keys only work while the scene has focus. I clicked Autopilot in Chromium and pressed **X** three times: the autopilot stayed on. +, −, W/A/S/D/Q/E are dead too. **Space is worse**: in the paused drill, clicking Autopilot and pressing Space to resume pressed the newly focused Take control button. The autopilot switched off and the clock stayed paused. The PR's own text says "Select Take control or press X" (`flightController.ts:354`) and "Use **X** to disengage" (`docs/plans/2026-12-29-starship-instruments.md:33`). The focus code is already on the base. The visor buttons and those instructions are new. Level off, Match course, Fly route, Cancel route and the throttle all give focus back. Fix, checked in a jsdom harness that runs the real controller (X then works, and keyboard users keep their button focus), after the `navigationPanel(...)` call at `flightController.ts:186`:

   ```ts
   for (const id of ['flight-autopilot', 'flight-auto-turn', 'flight-take-control']) {
     element(id).addEventListener('click', e => { if (e.detail && piloting()) canvas.focus({ preventScroll: true }); }, { signal });
   }
   ```

3. **[important] [CONFIRMED] Guidance warnings appear only inside the closed drawer**, `index.html:1093`, `navigationPanel.ts:113-115`. Pilot view starts with the drawer closed. I set the tanks almost empty and asked Match course for 900 km/s. The ship burned at 15 g toward Mars and the visor said "MATCHING VELOCITY". The warning "Insufficient propellant for this velocity change" was written at x -325 to -68, in an inert drawer, so it was neither seen nor read out. "Impact risk during turn and braking" (`autoTurn.ts:82`, `transfer.ts:156`) uses the same line. Smallest fix: when `f.pilot?.active && f.pilot.warning`, put that text in `warning` at `pilotHud.ts:354` and in the announcement at `pilotHud.ts:172`.

4. **[important] [CONFIRMED] On a phone held sideways the controls are below the edge of the screen**, `pilotHud.css:303-310`. The canvas has a fixed minimum of 300 px (380 px under 704 px wide) below a 74 px toolbar.

   | Viewport | What is cut off |
   |---|---|
   | 844x340, 750x342, 750x340 (iPhone 12 to 15 in Safari) | All but the top 13 to 15 px of the navigation row: Autopilot, Level off, Match course, **Fly route**, and with guidance on **Take control** and **Cancel route** (y 327-371) |
   | 667x375, 640x360, 568x320 | Navigation and all throttle buttons, including **Cut thrust** and **Brakes** (y 395 and lower) |

   A swipe on the scene turns the view instead of scrolling (`touch-action: none`). The page scrolls only if the finger starts on the toolbar, the margin or an instrument. The drill shows a red impact warning with a green escape and no visible button to accept it. Of the 65 iPhone, Pixel and Galaxy S landscape sizes in Playwright 1.64's device list, 43 cut the navigation row and 26 show less than half of it (calculated from the measured layout). The PR's tests check the throttle at 844x390 and never check the navigation row.

   Smallest fix, for phones 704 px wide and up (most of them): let the canvas shrink, at `pilotHud.css:304`:

   ```css
   #viewport-shell[data-pilot] #space-canvas { flex: 1 0 min(300px, calc(100dvh - 86px)); height: 0; }
   ```

   In Chromium at 750x340 this alone brings every control on screen, all at least 44 px (`out/first/combo.log`). For narrower phones I also tried, on top of it, inside `@media (max-height: 479px) and (min-width: 560px)`:

   ```css
   #viewport-shell[data-pilot] #space-canvas { flex: 1 0 min(300px, calc(100dvh - 86px)); } /* must win over the 380 px rule at line 308 */
   #pilot-instruments #pilot-shortcuts { top: auto; bottom: 3px; flex-wrap: nowrap; }
   #pilot-shortcuts :is(select, .button) { padding-inline: 5px; font-size: .74rem; }
   #pilot-shortcuts #flight-target { min-width: 76px; }
   /* and pilotHud.ts:111: const landscape = w >= 530 && h < 458; */
   ```

   With this nothing is cut off at 667x375, 640x360, 568x320, 750x340, 802x293 or 844x390 (`out/fix-*.png`). Under 704 px wide it is not finished: the Burn button shrinks to 40, 26 and 8 px, so the throttle panel needs more width there. I did not run the PR's browser tests against this trial.

5. **[important] [CONFIRMED] After an impact the visor has no controls and does not say what to do**, `pilotHud.ts:104`. In the drill, doing nothing for 444 simulated seconds ends in an impact. `instruments.hidden = !!f.impact` then removes every flight control and the live region. What is left on screen is a small "IMPACT · MARS" label, the last readings, Flight and Free look (pictures at 1440x900 and 390x844). "Impact with Mars. Reset orbit to fly again." and the Reset orbit button are in the closed drawer. A screen reader hears nothing: the label is in an `aria-hidden` SVG, and the last three live-region updates went to hidden or inert elements. Smallest fix: open the Flight drawer at `flightController.ts:870`, where the impact already pauses the clock. The drawer has the message and the button.

6. **[important] [CONFIRMED] iPhones, iPads and every visitor on Safari or Firefox download the 13 MB Mars map at page load**, `src/main.ts:837-839`. The gate treats an unknown `deviceMemory` as 8 GB, and [only Chromium browsers report it](https://caniuse.com/mdn-api_navigator_devicememory). So the devices with the least memory get the largest file: 13,018,570 bytes against 1,659,283 on the base, and about 134 MB of graphics memory (179 MB with mipmaps). It is fetched and uploaded before any flight starts. The base already loads three 8K maps for Earth and the Moon at startup, so this adds to a heavy start and is not the only cause. If the 8K file fails, the 4K file is downloaded as well, and that file doubled to 3.3 MB. I ran the gate's own lines with stand-in browsers: it says yes for iPhone, iPad and any Firefox, and no only for a Chromium browser that reports 4 GB or less. Smallest fix: add `&& !isGraphicsConstrained()`, which this PR already has in `src/frontend/app/graphicsResolution.ts:31` (then iPhone, iPad and a 4-core Firefox get the small map, a 16-core Firefox keeps the large one), or load the 8K map when a flight starts.

7. **[important] [CONFIRMED in emulation] In Firefox four HUD groups cannot be dragged**, `pilotHud.css:292-293`. Speed and altitude, bow coordinates, propellant and flight mode rely on `pointer-events: bounding-box`, which [no Firefox version supports](https://caniuse.com/mdn-css_properties_pointer-events_bounding-box) ([bug 945187](https://bugzilla.mozilla.org/show_bug.cgi?id=945187)). A browser that does not know the value drops the rule, and the visor's `pointer-events: none` stays in force. I removed that one rule in Chromium to see what Firefox shows: Shift-drag on the speed panel moved it from 760,198 to 610,238 before and not at all after, and the same drag in Move HUD turned the view by 27° instead. Arrow keys still move the groups. The pilot tests run only in Chromium. Smallest fix: a transparent `<rect pointer-events="all">` behind each group.

8. **[minor] [CONFIRMED] Altitude, speed, drift and propellant vanish on short screens**, `pilotHud.ts:119`, `:217`. They are missing at 844x390, 720x450 (1440x900 at 200 % zoom), 667x375 and 512x384, and at 320x568 while a warning shows. They remain in the drawer. `docs/plans/2026-12-29-starship-instruments.md` ("Layout and resolution") says the readout "becomes two compact lines on narrow screens".

9. **[minor] [CONFIRMED] Labels overlap**, `pilotHud.ts:305-322`.
   - In the drill, Match course prints GOAL on top of "MARS 0°" at the sight ("MGOAL0°"). Put the second crowded label above the sight.
   - "MARS 0°" also covers the lower tick of the bow cross at every size.
   - At 512 to 568 px wide the warning covers the chart's time to impact ("COAST 444s").
   - If the speed panel is moved left, the edge labels keep the old margin and print across it.
   - Looking straight up during a transfer prints "JUPITER 90°" over "TRACK OFF SCREEN".

10. **[minor] [CONFIRMED] Units are easy to misread.** `pilotTelemetry.ts:9-10` shows Hyperion's reserve as "149.331 Mm/s" and Scirocco's as "99119.80 km/s". The drawer uses km/s. `pilotHud.css:92` capitalises the warning, so "444 s" and "1.2 km" become "444 S" and "1.2 KM".

11. **[minor] [CONFIRMED] Small control gaps.**
    - When an escape route ends while Cancel route has focus, the focus is lost and X and + do nothing until the scene is clicked.
    - Shift+click on Cut thrust is swallowed (`pilotLayout.ts:150`), so the burn goes on. Every Shift press, needed for 5° steps, also draws dashed outlines round all the instruments (`pilotLayout.ts:170`) and stops mouse look (`pilotLook.ts:98`).
    - There is no Pause or Resume on the visor. The recommended drill opens paused, so a touch user sees "PAUSED" and has to find Resume in the drawer.
    - The canvas description (`index.html:230`, about 200 words) is attached to the scene, so a screen reader reads it on every return to the scene.

12. **[minor] [CONFIRMED in emulation] The visor ignores the iPhone notch.** With insets of 47 px at the sides and 21 px below, nothing moves: the chart and throttle start at x = 18 and the bottom row ends 15 px above the edge. `pilotHud.css:357-359` replaces the rule that had the bottom inset, while `index.html:6` asks for `viewport-fit=cover`.

13. **[minor] [CONFIRMED] A hole in Mars after an impact.** The pilot camera ends on the surface and one terrain tile is missing, so a black square with stars shows through the ground.

14. **[minor] [CONFIRMED] Agent logs are in the wrong place.** The briefs under `docs/prompts/` are right. Beside them are 21 timestamped agent logs (247 KB, for example `freelook/guidance.md`, 40 KB) that `CLAUDE.md` sends to `records/`. Six executable `note` scripts and seven `/home/nomad/...` paths came along too. `main` already has two such trackers under `docs/prompts/`.

15. **[minor] [CONFIRMED] The three HTML guides** make up about 38,100 of the 52,605 added lines (3.9 MB). They load nothing from outside and all their links work. `docs/plans/flight-controls/index.html:2893` has a feedback link to a stranger's email address, left by the tool that made it. The page description shows raw Markdown. Their source files are not in the repository, so nobody can regenerate them.

16. **[minor] [CONFIRMED] Weight.** The branch adds 37.9 MB of new files at its head and 50.2 MB packed over its history. A squash merge avoids the difference.

## Checked and fine

- **Controls against the ship.** 1,684 random actions over Hyperion, Pavonis, Scirocco and Kite in a jsdom harness with the real controller, panel and page. The mix had tabs mid-burn, dry tanks, the slider, brakes, routes and the drill. The ship, visor, strip and drawer never disagreed. A live Chromium trace of burn, −, +, assist, brakes, cut and resume agreed too. Under guidance every manual button is off.
- Five − taps while braking give -0.50 g and Burn recalls the last setting, as documented. Cancel route and X (with the scene focused) both cancel an accepted route. The route and the pilot view survive a trip to the Earth tab.
- **Keyboard.** Typing in Match speed changes nothing on the ship. Ctrl+X is ignored, and so is X on the Solar System tab. The tab order in the drill is logical, every stop has a name, a focus outline and at least 44x44 px.
- **Free look.** Drag, L, Escape and F behave in Chromium. Losing the window ends a drag, and opening the drawer releases the mouse.
- **Moving the HUD (Chromium).** A throttle dragged far past the corner stops inside the scene. Positions are stored as fractions, so they stayed on screen at 390x844, came back at 1200x760, and stayed clear of the open drawer. Reset HUD works.
- **Live regions.** Seven scripted flights gave two to five announcements each. There is no flicker and no repeated reading of numbers.
- **Other ships.** Pavonis, Acheron, Scirocco and Kite at 1440x900 and 390x844 look right, with no page errors. So do the Jupiter transfer, the aft and overhead views and the orbit map.
- **Forecast cost.** About 1 to 13 ms each, five a second at normal speed. At the highest clock rates it runs every frame (a1 has the numbers).
- **Cost per frame.** Development build, software rendering, 1000x640, Hyperion burning at 1 g: script 21.7 ms in pilot view against 17.9 ms in Follow ship, layout and style 3.0 against 1.5 ms. Paused, the visor's own work is about 0.7 ms and nothing is laid out again.
- **Leaks on the graphics card.** Six trips into and out of pilot view left the same counts (440 geometries, 57 textures, 47 shader programs). Switching between Kite and Hyperion twice repeats the same numbers (Kite 181 then 179, Hyperion 438 and 438). ResizeObservers stay at five.
- **Release.** Every observer disconnects on unload. The new map lines, glare and hologram are disposed with the flight.
- **Docs.** All relative links in the 62 changed Markdown and HTML files work. No secrets. The gallery's Test engines numbers match its text.

## The description against the code

- "The controls are exposed with the sidebar closed": true on desktops and upright phones, not on most phones held sideways (finding 4).
- "The exterior strip shares the throttle setting": true, also in a live trace.
- "A movable HUD": true in Chromium, partly in Firefox (finding 7).
- "Integrated #188 at `ca915ec5`, which contains `main` at `9e366351`": true, and `main` has not moved since.
- The review note that satellite tracks may stay visible in pilot view near Earth is right: `src/main.ts:1329-1330` never looks at pilot view, while planet paths and body labels do. The switch is off by default. Read in code only.
- "Autopilot and accepted escape burns retain their existing steering and timing": see a1.
- The Verification section does not mention the four red jobs (finding 1).

## Not checked

- Real phones, real Safari and real Firefox. Only Chromium is installed here.
- Frame rate on a real graphics card. Auto draws 2.25 times the pixels at 1920x1080 in pilot view and does not step down when frames are slow.
- JavaScript memory over a long session. It rose from 186 to 312 MB over four ship changes, but without a forced clean-up that proves nothing.
- Boarding and leaving a ship, live. My run was still waiting for the shared browser when I stopped it. The PR's own Chromium test does it from pilot view (`pilot-view.spec.ts:95-98`) and passes in CI.
- Satellite tracks over the visor, on screen.

Pictures and logs: `/home/user/scratch/a2-tools/out/`. CI fixes as a patch that applies to the PR head: `/home/user/scratch/a2-tools/ci-fix.patch`.
