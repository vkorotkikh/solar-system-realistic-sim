# r2: guidance and forecast in the simulator, PR 200 (2dd90393) and PR 202 (17b87021)

Paths are under `src/frontend/features/flight/` unless noted. Line numbers are for PR 202, PR 200 in brackets where they differ. "Assist" = Thrust assist (steering with the engines), now on by default. All flights ran in Node on the repository's own flight code, not in the browser.

**Verdict PR 200: fix first.** With the new default, every automatic mode can fly the ship into the planet after a planned stop or during a powered turn (finding 1), and both old guidance findings are still there.
**Verdict PR 202: fix first.** Same code, same problems. Its own additions work as described (forecast claim and -1 g turn reproduced).

## Findings, worst first

### 1. [important] [CONFIRMED] NEW, both PRs. marsFlight.ts:184 with 144-148 and 295 (200: 180, 140, 291): the engines leave the hull spinning, and Level off, Autopilot, Auto turn, Match course and Fly route then let the ship fall into the planet
With assist on, the engines turn Hyperion 145 times harder than the jets at 0.38 g and 425 times at 5 g (PR 200: 85 and 364). All automatic modes steer with the jets only, and they fire no engine until the bow is on target (autoTurn.ts:85, guidance.ts:114). A spin that the engines build up in seconds takes the jets 4 to 20 minutes. No button checks the spin.

**Planned stop** (the guide: "For a planned stop, use the main drives and a flip"), at the default 60x clock: 400 km Mars orbit, Steering Retrograde, 1 g. After 6 minutes the ship stands still. Retrograde then has no fixed direction, and the hull settles into a lasting spin of 15°/s (PR 200: 12°/s). Now press Level off · Mars: the engines never fire, impact 7.8 minutes later. The visor says "Guidance active · Current command only". The result is the same with the frame lengths of 1x, 10x, 60x and 600x.

| Level off or Autopilot (Low, High) 1, 4, 9 or 19 min after the stop, 12 flights per ship | default | assist off | spin stopped first |
|---|---:|---:|---:|
| PR 202: Hyperion 9, Scirocco 12, Pavonis 11, Acheron 11 | 43 of 48 hit Mars | 1 | 0 |
| PR 200: Hyperion 12, Scirocco 12, Pavonis 11, Acheron 11 | 46 of 48 | 1 | 0 |

**In the middle of a turn**: the project's own Mars drill (`?flight=hyperion&view=pilot&approach=mars`), clock on Real time, turn 90° or 150° at 0.38, 1 or 5 g, hand over 2 to 14 s later, 24 flights each:

| Hits on Mars, PR 202 / PR 200 | default | assist off | spin stopped first |
|---|---:|---:|---:|
| Level off | 13 / 12 | 0 | 0 |
| Autopilot, Low orbit | 13 / 10 | 0 | 0 |
| Autopilot, High orbit | 10 / 10 | 0 | 0 |
| Auto turn | 13 / 12 | 0 | 0 |
| Match course (3 km/s outward) | 13 / 10 | 0 | 0 |
| Fly route (the offer disappears: "No clear alternative found") | 21 / 20 | 0 | 0 |

Single case, PR 202: Shift+D 18 times, Burn 0.38 g, Level off 5 s later: 11°/s, engines never fire, impact after 7.3 minutes. With assist off: level at 563 km after 3.3 minutes. PR 200 just survives this one (lowest point 57 km) but crashes at 6 s, or at 1 g after 4 s. The drill opens at 10x, where this window is less than one real second. In the planned stop it does not end.

**Cut thrust (X) alone**: Hyperion 0.38 g, 90° turn, cut at peak spin: 572 s to settle instead of 70 s. 9 g, 180°: 24°/s, 1,202 s. Scirocco, Pavonis, Acheron: 253 to 985 s. The printed exercise (docs/plans/2026-12-29-starship-instruments.md:68-70, 5 g, Shift+D 30 times, X) makes the hull turn 18 to 25 full rounds in 13 to 16 minutes. The guide only says that the ship keeps "any spin" and "The maneuvering jets finish the turn" (:43). The visor shows no turn rate, only the Flight panel does.

Tried to disprove it: from rest, 80 automated runs (5 ships, 8 modes, 2 frame lengths; 16 of them Kite, which has no assist) end identical to the last bit with assist on and off. So "Autopilot and timed escape routes use the jets" is true, and that is the cause. No test hands over with spin (fleetThrust.test.ts:102 only covers cut and relight).

Smallest fix: when an automatic mode starts, hold the heading under the running burn until the spin is below 0.5°/s, then hand over (for Fly route: before the offer is computed). That takes 1 to 5 s. I tried it from outside with the existing commands: none of 384 flights hit. For X: show the turn rate in the visor and say that Burn stops the spin. Add a test that hands over with spin.

### 2. [important] [CONFIRMED] CHANGED for the worse (old finding 5), both PRs. attitude.ts:142 (139), courseMonitor.ts:28: one forecast costs 10 to 28 times more with the default, already at real time
If a Retrograde burn stops the ship within the next 10 minutes (every 1 g braking burn from orbit), the forecast flies through the flip at zero speed and the turning after it in 1/60 s steps. One call takes 140-240 ms of processor time instead of 7-20 ms, five times a second, and it stays that slow while the ship stands still. Same frame loop as the app, processor time only, nothing drawn, busy machine: compare the columns, not the absolute values.

| Hyperion, Retrograde 1 g, PR 202 | 1x | 60x (default) | 600x | 3,600x |
|---|---:|---:|---:|---:|
| assist on: frames/s | 23 | 16 | 2.4 | 0.8 (25 % of the simulated time) |
| assist off: frames/s | 60 | 59 | 51 | 14 |
| assist on: slowest frame | 206 ms | 238 ms | 702 ms | 2,783 ms |

PR 200 is the same (21, 13, 2.8, 0.9). A steady burn without a flip costs nothing noticeable at any rate (60 frames/s). A 90° turn at 1 g costs 0.43 ms per frame of live flight instead of 0.17 at 60x, 9.2 instead of 2.1 at 3,600x. Smallest fix: wait at least ten times the last forecast's duration before the next one, and use coarser attitude steps (or jets) above 60x.

### 3. [important] [CONFIRMED] STILL THERE (old finding 1). capture.ts:74-88: Autopilot started on a sinking or stopped ship hovers for hours or crashes
`capture.ts` and `transfer.ts` have not changed since 1ea2be15. Same start states (Hyperion, Scirocco; Mars, Earth, Venus, Mercury) on the base (PR 188) and on PR 202, 4 h limit:

| Start | Base | High orbit | Low orbit (default) |
|---|---|---|---|
| 80 nearly stopped, 0.03-0.2 radii up | 80 in orbit | 67 in orbit, 7 crash, 6 not in orbit | 75 in orbit, 5 crash |
| 96 dives, 0.05-0.12 radii up | 96 in orbit | 90 in orbit, 6 not in orbit | 93 in orbit, 3 crash |

Of the 12 "not in orbit", 7 still hover at 170-733 km and 5 climbed late. The first example of 2026-12-30 (sinking to 700 km, High orbit) is still at 422 km after 6 h, the base needs 85 min. The Low orbit example (30 s of braking, Autopilot at 350 km) finishes in 55 min at four frame lengths, so I could not repeat that one. With High orbit it still bobs at 315-332 km after 5 h.
Fix proposed then, tried again on the new head in my copy (apply the correction only after `margin >= 0` once): High orbit 176 of 176 reach orbit. Low orbit still loses 7, so it also needs the wide surface clearance while sinking.

### 4. [important] [CONFIRMED] STILL THERE (old finding 2). courseManeuver.ts:73, courseSweep.ts:18, coastRisk.ts:23, flightCourse.ts:13: no escape is offered inside the safety margin, extreme ones just above it
Files unchanged. 60 gentle descents at 20-67 km over Mars: 0 offers, although Level off saves all 60. At 70-120 km: 22 of 44 offers need more than 10 km/s (typically "turn 90° · +155s 15g x 240s" = 35.3 km/s). A stable circular orbit at 60 km still reads "Close pass if coasting · 3 s · 60.0 km | Too late for ignition". Fix as before: inside the margin, judge trials against half the present gap; keep "Too late" for impacts; name Level off.

### 5. [minor] [CONFIRMED] PR 202, courseForecastBrakes.test.ts:35: the 2.92 m holds only in the test's 5 s strides
Reproduced exactly: 1,830.21 m with the old rule, 2.92 m with the new one, when live flight advances from sample to sample. The app advances in frames. Then the old/new peak errors are 1,779/73 m at 1x, 661/1,184 m at 10x, 1,586/267 m at 60x. After a flip at zero speed the path depends on the frame length: Hyperion over Earth, 141 km, brakes 1.63 g on Prograde: forecast impact at 498 s, live 394 s at 1x, 407 s at 60x, no impact within 600 s at 10x. Fix: say so in the text, and compare with 1/60 s and 1/6 s frames in the test.

### 6. [minor] [CONFIRMED] Tests that do not notice a break
20 deliberate breaks in my copy, 13 caught. Not caught by 14 to 18 flight test files:
- marsFlightAssist.test.ts:140 (137), "keeps the route on its original burn", still passes when escape burns do steer with the engines (`!this.route` removed from marsFlight.ts:145). The hull is already still at ignition, and `driveFractions` hides the shares on a route.
- Trial burns of the forecast steering with the engines.
- Live flight and forecast both sampling the flip at 0.5 s instead of 0.05 s (courseDynamics.ts:14), and the time step no longer split when the brake doors finish opening (forecast, and live flight).
- The two gaps of 2026-12-30: an escape that comes back below the margin (coastRisk.ts:23) and a forecast that steers without fuel (courseForecastDrive.ts:76 (73)).
- fleetThrust.test.ts:96-98 still only checks "sooner", so the turn table is not held by a test.

### 7. [minor] [CONFIRMED] Two side effects of the default
- Reset orbit or another ship switches assist on again after the pilot has switched it off (flightController.ts:689). Refill, date jump and Autopilot keep the choice.
- People on board: a 90° turn at 0.38 g gives 1.3 g sideways on Hyperion's top cabin deck and lifts everyone off the floor for 5 s (0.45 g). With assist off: 0.01 g. Scirocco, Pavonis, Acheron: 0.15-0.16 g.

## 2026-12-30 findings rechecked
- 1 Autopilot hovers or crashes: STILL THERE (finding 3). One of its two examples no longer reproduces.
- 2 No escape inside the margin: STILL THERE (finding 4).
- 5 Slow at high clock rates: CHANGED, worse, now the default and at every rate (finding 2).
- 6 Test gaps: Kite row FIXED (fleetThrust.test.ts:134), turn times and the two uncaught breaks STILL THERE (finding 6).

## Checked and fine
- Forecast against live flight: 648 random cases (5 ships, 4 planets, all headings, 0.1-15 g and brakes, hot drives, nearly empty tanks, 1x to 3,600x). All 227 impacts predicted, none invented, time error at most 2.6 s. Median error 0.2-32 m, largest 20.5 km (15 g for 10 min).
- 182 more burns that stop the ship close to a surface: never "clear" and then a hit. Two false impacts, both at 10x. Impact time off by up to 102 s after the flip.
- Escape routes accepted from a calm ship: 51 random ones, none cancelled or short, none hits anything in the next 24 h. Jets only, as described.
- Turn tables of both PRs reproduced exactly (200: 32.5/39.5/40/35/45.5 s. 202: -1 g turn 128.83 to 28.82 s, 617.83 kg). In 202 Hyperion's 0.38 g row is 30 s.
- Doors, extra fuel and heat of the second engine bank, sideways force and brake delay in the forecast: each break is caught. All four new test files can fail.
- There is no saving or restoring of a flight. Leaving the flight view keeps the flight and the switch.

## Not checked
- Finding 1 with real clicks in the browser. This was done later, see `checks/`: the ship hits Mars in the running app too.
- Exact frame rates on a real computer. The machine was very busy.
- Thrust allocator (r1), pilot display (r3), merges with 194 and 199.
- Handing over while a dropship or Kite is leaving (the drives are locked then). Boarding during a burn was only read in the code, except for the loads on the deck.
