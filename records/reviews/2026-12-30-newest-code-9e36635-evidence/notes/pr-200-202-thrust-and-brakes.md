# r1: shoulder brakes and steering with both engine banks (PR 202 at 17b87021, paired-thrust commits of PR 200 at 2dd90393)

Paths are under `src/frontend/features/flight/` unless given in full.

## PR 202

**Verdict: fix first.** One fault, inherited from PR 200, makes the main engines strobe. The 38 T brakes, the thrust allocator and all published numbers are right.

1. **[important] [CONFIRMED] marsFlight.ts:728 with assistedBurn.ts:23 (forecast copy: courseForecastDrive.ts:80). In forward turns at Real time the main engines strobe.**
   Cause: as soon as one step needs no shoulder thrust, the shutters start to close. The steering then stops counting on the shoulders, lowers the allowed turn rate and brakes hard. That reopens the shutters, the next frame accelerates again, and this repeats every frame.
   Example: Hyperion, Real time, Thrust assist on (default), 1 g forward, Shift+D 18 times (90°). From 3.7 to 10.0 s two of the four main engines go dark on every second frame, 378 frames in a row at 60 fps. Plume lengths at 5 s alternate between 4.7/5.1/5.1/4.7 and 0/5.7/5.7/0. I read them from the real ship view with the exported model. The pilot hologram does the same. The standard 0.38 g burn gives 93 frames for 90° and 127 for 45°. At 1 g the sideways weight on a forward deck (station 350 m) flips between -0.48 and +0.47 g from frame to frame.
   How often: 289 of 528 forward turns between 0.05 and 2 g (5 to 179°, three fuel levels). None of 240 from 3 g up, so the printed practice turns at 5 and 9 g do not show it. None of 576 reverse turns, none on other ships, none without shoulders. At 10× and faster it is practically invisible, and 60× is the default. 15 to 30 flashes a second are a photosensitivity risk when the engines fill the view (WCAG 2.3.1: at most three).
   It is not on main. Commit e5d1a921 of PR 200 introduced it, so fix it there. The test at pairedDriveFlight.test.ts:27 says the shutters retract "once the turn settles". In fact they start in mid-turn.
   Smallest fix, tried in my copy: add this to `opening`, and the same rule to the forecast.
   ```ts
   || (this.brakeDoors === 1 && !!mixer && (this.turnRemaining > .01 || this.attitude.omega.length() > .01))
   ```
   Result: 0 of 768 forward turns strobe, turns settle 0.5 to 2.6 s sooner for 2 to 8 kg more CO₂, and 320 tests in 32 flight files pass. Add a test that compares neighbouring frames. None catches this today.

2. **[minor] [CONFIRMED] docs/plans/flight-controls/shoulder-brakes.html:140.** The 46 T "Concept" row needs 270 A/mm², 3.17 GPa and 78 MW per bell. The limits that the page itself assumes (line 109) are 240, 2.4 and 60. Fix: say that this row needs still stronger parts.

3. **[minor] [CONFIRMED] docs/plans/flight-controls/hyperion-38t.pdf.** Neither the program that makes it nor the flight trace is in the repository, and no test compares its numbers. They are right today. Fix: commit the script.

4. **[minor] [CONFIRMED] backend/shipyard/Martian/battlecruiser-heavy-v3/ index.html, range.html, views/shipyard.html.** The documented rebuild changes them by 37, 5 and 220 KB, and nothing of that belongs to this PR (longer material legend, newer viewer template). It was already so before. Everything this PR changes in them is current. Fix: rebuild once in its own commit after #188.

5. **[minor] [CONFIRMED] marsFlight.ts:711 has no test.** Without this line a heat-limited burn steers with thrust it does not deliver (torque wrong by up to 29 times), and the 34 flight test files I ran stay green. No fleet ship can reach the heat limit today.

### 2026-12-30 findings rechecked (my area)
- a1 no. 5, slow at high clock rates when a burn passes zero speed (attitude.ts:142, courseDynamics.ts:21): **STILL THERE, and now for reverse burns too.** Processor time per frame at 600×, flight only, assist on/off: Retrograde 1 g 7.5/0.3 ms (PR 200: 4.6/0.3). Prograde with 1 g of brakes 4.5/0.2 ms (PR 200: 0.4/0.3). The forecast's larger share is in r2.
- a1 no. 6, test gaps: turn times **STILL** only tested as "sooner with assist" (fleetThrust.test.ts:98). Kite's row **FIXED** (line 134).

### Checked and fine
- **Allocator:** 117,000 random requests rebuilt from the nozzle shares. No engine above its rating, axial force kept, torque, side force and roll right. In 1,200 cases against a linear program: full available torque, least possible opposing thrust. Seven requests on invented uneven layouts got less torque than promised. No fleet ship has such a layout.
- **In flight:** 774 random flights (1.16 million frames), plus 1.2 million frames rebuilt from the public readings of both PRs. Δv, spin, CO₂, heat and reactor power agree. Nothing fires on coast or through closed shutters. Included: dry tanks in mid-turn, hot loops, weak reactors, refill, switching assist, other ships, no shoulders.
- **Never slower:** 702 reverse and 648 forward turns, before against after. Price at very low thrust: up to ten times the CO₂ (47 to 469 kg, of 162,000 t).
- **Frame length** 1/60 to 120 s: same flight. Reverse within 1.2 m and 0.2 kg after 120 s, forward within 10 m at 0.38 g and 75 m at 5 g.
- **PR 202's numbers:** table exact (128.83 s and 1,760.32 kg, 43.52 and 582.18, 28.82 and 617.83), peak 8.67°/s, 20.12 s at +9 g. My trace matches the chart. -1.90 g gives 2.00 g aft and 0.10 g forward. "5,189 passed" and "14 Python checks" are right.
- **Engineering:** recomputed on my own. Python, TypeScript, flight.json, README, PDF and both calculators agree: 574.6 MPa, 2.429 GN ideal and 2.198 GN rated per engine, 148.05 PW, 13.46 %, 27.47 kg/s, 223.1 A/mm², 2.16 GPa, 51.8 MW, 36.1 T needed for 2 g, limits 2.45 and 3.01 g, stop from 1 km/s in 52.2 s and 26.69 km.
- **Calculators** over their full ranges (8,000 and 5,917 settings): right at every edge, no empty or invalid value.
- **Generated files:** flight.json, models and plans rebuild identically (the main model apart from last-digit colour rounding).
- **Tests can fail:** 42 breaks in the flight code: 36 caught, 5 change nothing in flight, 1 is finding 5. 15 in the shipyard: 13 caught, 2 only loosen a limit.

### Not checked
- The strobing on a real screen. All browser slots were taken, so I read the ship view without drawing it. Firefox and Safari likewise.
- Autopilot, escape routes, forecast (r2) and display (r3).
- The allocator after merging with 194. For six-engine Acheron (199, 186) see r9.

## PR 200, commits e5d1a921, b7b638d3, 6d226e7c, 2dd90393 only

**Verdict: fix first**, because the strobing starts here.

1. **[important] [CONFIRMED] marsFlight.ts:726 with assistedBurn.ts:22.** Same fault as finding 1 with the 26 T brakes, in 271 of the same 528 turns up to 2 g. At 0.38 g: 145 strobe frames for 90° and 201 for 45°. At 0.48 g and 45°: 390. Same fix. Then merge it up into #202.

### Checked and fine
- Turn table exact: 135/32.5, 122/39.5, 130.5/40, 141.5/35 and 45.5/45.5 s. PR 202 shortens Hyperion's 32.5 s to 30 s.
- 5 g from 6 g of mains and 1 g of brakes (turns from 135°), no gain in a 9 g yaw with full tanks, some in a diagonal turn. 1.22, 1.50 and 1.59 g, 74.03 PW, 1.035 g ideal: all right.
- Force, spin, CO₂ and ratings of the forward pairing: no error in 635,000 frames.

The trial fix is `patches/pr-202-engine-flicker.patch`.
