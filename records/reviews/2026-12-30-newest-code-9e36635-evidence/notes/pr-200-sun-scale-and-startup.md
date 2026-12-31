# r4: Sun, solar wind, clock, realistic scale and startup
PR 200 at 2dd90393 (base ca915ec5), compared with main 9e366351, and the clock test of PR 202 at 17b87021.
Software rendering on a busy machine, so no frame rates.

## PR 200
**Verdict: fix first.** Clock, wind, magnetic strands and the startup wait are right. The new default view is the problem: visitors open on a lone Sun and cannot see or pick a planet.

### Findings
1. **[important] [CONFIRMED] src/main.ts:1116 with 2023-2024: a new visitor sees no planets.**
   Realistic scale puts the opening camera 0.14 AU from the Sun (main: 2.6 AU), so the far half of every orbit lies above the top edge. Production builds at 1440x900 and 390x844 show the Sun, stars and a cut-off word "Earth"; main shows Mercury, Venus, Earth, Mars and the asteroid belt (out/first-{pr,main}-{desk,phone}.png).
   Over every day of 2027 (node/view.ts), no planet is in view on 204 of 365 days at 1440 px and 294 on the phone; from 2.6 AU that never happens. An Earth to Mars trip never has both ends in view (0 of 365 departure days, 330 from 2.6 AU), and plotting one does not move the camera (node/trip.ts). Zooming out to 2.6 AU takes about 57 wheel notches.
   Fix: keep realistic scale but open at 2.6 AU, and keep 0.14 AU for "focus Sun". out/wind26-pr.png shows that view: orbits, belt and four planet names, but the Sun is a 1.5 px dot, so do it with finding 2. Update tests/production/frontend.spec.ts:79. If that is too much now, open with enlarged bodies as before.
2. **[important] [CONFIRMED] src/main.ts:1852-1862 and index.html:1145: at true scale planets are invisible and cannot be double-clicked.**
   Every planet is under 0.1 px in radius. At 1.09 and 2.6 AU (out/zoom-pr-40.png, out/wind26-pr.png) nothing is drawn under the planet names. The screen still says "Double-click to follow a body". The same ray test with exact aim, all days of 2027 (node/pick.ts, calculated, not clicked live): 1 hit in 168 at the opening view, 0 of 1,706 from 2.6 AU; main's default 1,706 of 1,706. Main's realistic option has the same fault, but now everyone starts there. Choosing a body in Explorer still works.
   Fix: draw a 2-3 px dot for a body smaller than a pixel, and if the ray hits nothing take the visible body nearest the pointer within about 15 px.
3. **[important] [CONFIRMED] src/main.ts:838-840: 13 MB Mars map at page load on iPhones, Safari and Firefox (a2 #6).** They do not report memory, and "?? 8" counts them as large. First load is 140.3 MB against 128.6 MB on main, also on an emulated phone; nearly all of the difference is this map (13.0 against 1.7 MB). Unpacked it needs about 180 MB of graphics memory (calculated).
   Fix: treat unknown memory as small, or load it when Mars is focused.
4. [minor] [CONFIRMED] src/main.ts:1821: the scale choice is not stored, on main either. Nothing breaks in an upgrade, but people who prefer enlarged bodies must now switch on every visit, while resolution and pilot layout are remembered. Fix: store it the same way.
5. [minor] [CONFIRMED] src/main.ts:1164: the first reading is "Range · 20943702 km", without separators, and frontend.spec.ts:79 pins it.
6. [minor] [CONFIRMED] src/frontend/features/solar/sunVisuals.ts:1755: Parker spiral lines are not drawn closer than about 0.52 AU. Live page: 0 of 6 in the opening view, 6 of 6 at 2.6 AU. docs/solar-wind-interpretation.md does not say to zoom out, and the browser test "with Parker lines present" counts lines, not visible ones. Turning on the wind in the opening view adds about 100 faint dots that look like stars when paused.
7. [minor] [CONFIRMED] CI on 2dd90393 is red: in each of its two runs one Chromium job failed, a different one each time. arsia-clock.spec.ts:86 (PR 202 fixes it) and startup-ownership.spec.ts:143, which counted two worker stops instead of one (same line on main; LIKELY the 5 s worker start limit on a slow runner). Both passed in the other run. The PR text does not mention it.

### 2026-12-30 findings rechecked
- a2 #1 (red CI: 195 px look buttons, observer lists): fixed (300763ed, 1134359d; those jobs are green).
- a2 #6 (13 MB Mars map): still there, finding 3.

### Were tests loosened?
Two check less:
- tests/browser/arsia-flight.spec.ts:116-117: after a flight it now expects "checked", which is also the locked state, so it no longer proves that the user's choice comes back. fleet.spec.ts:119 does cover that.
- src/sunController.wind.test.ts: the in-flight stall and reduced-motion checks went away with the separate Sun clock they tested.

The others in my list check the same or more. I broke the new code in 14 places; unit tests caught 12. The end-on fade is covered only by the Chromium pixel test. The default in stateStore.ts:114 has no effect, because the checkbox overrides it.

### Checked and fine
- Wind (real controller, captured snapshot, 2,963 tracers) at 1x, 60x, 3,600x, +4, +120, -4 and -120 d/s: speeds stay 365-555 km/s, distances 0.012-3.0 AU. Pause freezes it. No jump after 200 frames hidden in the cockpit, nor when snapshots arrive every 30 s.
- The Sun turns 14.184 degrees per simulated day, on the same date as the ship. Hidden tab, tab changes, hold and return, Now, ship change and impact pause match docs/flight-timing.md and SCN-038 (by reading; CI covers hold, return and cockpit).
- Strands: all stay at the height of their centre line, none are joined, open tips fade to zero. Same draw calls as main; 20,671 against 2,953 points, 0.4 MB against 35 KB, 9 ms against 1 ms per snapshot. Sun code per frame equal within noise (0.6-1.3 ms).
- Release: live page after 4, 14 and 24 rounds of field, wind and scale switches: 431 geometries, 26 textures, 34 shader programs each time. In Node, over 25 rounds of all switches, 25 snapshots and 10 backend losses, none of 2,696 objects was dropped without release.
- rendererWarmup, 7 cases with a fake GPU: a shader that never finishes still times out, and a failing one is still reported, also when it is a replacement. A retired shader no longer blocks; main's code waits for it until the timeout.
- Startup compiles 34 shader programs against 33 on main; code is 57 KB larger compressed.
- The scale switch is on and its text is right.
- The flare test that failed in the central run (sunController.frameReview.test.ts:944) hit its 5 s limit on the busy machine. Alone it passed 3 of 3 in 1.8-3.0 s; CI takes 1.3-2.0 s.

### Not checked
- Real graphics card, real phone.
- My own live run of the flight clock steps and live double-clicks: no free browser slot.

## PR 202 (clock test only)
**Verdict: this part is ready to merge.**
- Findings: none. tests/browser/arsia-clock.spec.ts:86-89 waits up to 60 s instead of 8 s, but now demands that the date runs backward; before, any change passed. All 28 CI jobs on 17b87021 are green.
