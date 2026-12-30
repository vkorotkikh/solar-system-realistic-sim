
# PR 200 "Add Starship pilot view and faster turns with differential thrust": flight physics and guidance half

Head 1ea2be155, base ca915ec5 (PR 188). Browser, visor, controls and CSS belong to a2.

**Verdict: fix first.** The new differential thrust is physically right, but Autopilot can now hover for hours or crash where the base reaches orbit, and the escape search goes silent when a ship is already low. (CI is also red, already known.) None of these problems is on main: the course and mixer files are new, and capture.ts is unchanged there.

All paths below are under `src/frontend/features/flight/` unless noted.

## Findings, worst first

### 1. [important] [CONFIRMED] capture.ts:82-85 (rule at 74-89): Autopilot started on a sinking or stopped ship can hover on its engine for hours, or crash. The base does not
What happens: a new rule protects "the option to coast past the planet". It also acts when that option is already lost. Above its floor (up to 0.1 planet radius, or 300 km for the low arrival) it cancels the climb. Below the floor it switches off and the ship climbs again. The hull cannot turn fast enough to follow, so the ship bobs at that height, burning against gravity, and hardly gains sideways speed. The pilot only sees "Impact risk if coasting · Guidance active", the same line that a working rescue shows for its first 6 to 22 minutes. Nothing says that the Autopilot makes no progress.

Example with normal controls and default 1 g cruise: Hyperion at the default Mars start, retrograde 1 g for 120 s, coast to 700 km, Autopilot with arrival orbit "High orbit" (17,038 km, the only one on the base).
- Base: in orbit after 85 min.
- PR: still "Orbit capture" at 455 km after 2 h and at 408 km after 12 h. Same with frames of 1/60, 1 and 10 s. In one random case a Scirocco over Earth still hovered at 637 km after 3 days.

With the new default arrival "Low orbit" (400 km): Hyperion circling Mars at 400 km brakes 30 s at 1 g, sinks to 350 km, Autopilot. It hunts at 283-303 km for 5 to 15 hours, depending on the frame rate. With the rule repaired it takes 41 min.

| Test (same start states on both) | Base fails | PR fails |
|---|---:|---:|
| Default Mars start, brake 40-320 s, Autopilot at 350-900 km, High orbit (480) | 0 | 35 hover |
| Ship at rest 0.02-0.2 radii above 6 planets, High orbit (864) | 0 | 73 hover, 20 crash |
| Random sinking starts near 9 bodies, High orbit (270) | 4 crash | 11 hover, the same 4 crash |
| Brake out of a 400 km orbit, 4 inner planets (900) | 157 crash | High orbit: the same 157 crash, 33 hover. Low orbit: 204 crash, 6 hover |

The last row also shows a second effect. The new default Low orbit turns sideways before it stops the fall, so 47 dives that Autopilot used to save now hit the ground (30 of them at Mars). With High orbit all 47 still reach orbit. Example: Hyperion, 400 km Mars orbit, retrograde 1 g for 400 s, then Autopilot at 200 km while sinking at 1.3 km/s: impact 2 min later, the base saves it.

Not affected: normal transfers, circular starts at any inclination, 90 deep-space starts, 280 interrupted and resumed approaches.

Cause proven by removing single lines in a private copy: without the correction at 82-85, both traced cases reach orbit in exactly the base's time.

Smallest fix: apply the correction only after this capture has had `margin >= 0` once (remember it in `FlightDirector` next to `approachAltitude`). I tried this in a private copy: no hover is left in any row of the table or in 1,080 further close-in starts, the hover-related crashes are gone too (864 of 864 in row 2 reach orbit, High orbit in row 4 equals the base), normal transfers are unchanged, and the 44 tests in the capture, transfer, autopilot, low-orbit and approach files still pass. For the dives: use the wide surface clearance (as for High orbit) while the ship is sinking. No test starts Autopilot from a sinking or stopped ship. Add one.

The PR text says "Autopilot and accepted escape burns retain their existing steering and timing". That is true for differential thrust, but capture.ts and transfer.ts did change the Autopilot's steering law.

### 2. [important] [CONFIRMED] courseManeuver.ts:73 (with courseSweep.ts:47 and coastRisk.ts:23): inside the safety margin no escape is ever offered, and just above it the offers are extreme
The margin is 68 km over Mars and 100 km over Earth and Venus. A trial is rejected if any part of it, even the coast before ignition, is inside the margin.

Example: Hyperion on a shallow fall from 400 km. At 77.8 km an escape is offered. Five seconds later, at 77.0 km and 557 s before impact, the text is "No clear alternative found" and stays so. From that point, holding the current heading and burning 1 g for 30 s saves the ship (lowest point 50.7 km).

- 200 random gentle descents at 20-67 km over Mars: 0 offers. With the margin set to half the present height, the same search finds 198, and all 198 survive when flown.
- Just above the margin the search falls through to its last profile. A harmless 70 km orbit sinking at 5 m/s gets "turn 90° · +150s 15g × 240s": 35 km/s of Δv, the ship leaves Mars at 34 km/s. Between 80 and 120 km, 67 of 279 offers exceed 10 km/s. Above 160 km none do.
- flightCourse.ts:13: a stable 60 km orbit reads "Close pass if coasting · 3 s | Too late for ignition".

Smallest fix: when the ship is inside or about to enter the margin, judge trials against half the present gap instead of the full margin. Use "Too late for ignition" only for an impact. Until then point the pilot to Level off: it saved all 200 of these states.

Related limit, only advisory because craft do not collide in the model: drifting toward a released dropship or Kite, 24 of 28 warnings had no escape. For 7 of these 24 a few seconds of Hyperion's brakes are enough, and the search never tries the brakes. For most of the others I found no simple way out either, because the hull turns too slowly.

### 3. [important for the merge] [CONFIRMED by a3, I only read the code] PR 194 (Scirocco damage): the forecast will not know about damage
PR 194 adds reduced thrust, weaker jets and a leaking tank to `MarsFlight.thrust` and `Attitude.step`, and uses the same sixth argument that this PR uses for the mixer. Those two files conflict and will be noticed. `courseForecastDrive.ts`, `courseForecastAttitude.ts` and `courseManeuver.ts` are new here and do not conflict, so nobody is told that they assume full thrust, full jets and no leak. A damaged Scirocco is offered "checked" escapes that it cannot fly. Reviewer a3 made this merge: type check and 1,088 tests pass, and the ship flies a "clear" route into Mars. Smallest fix: whoever merges second passes the damage factors into the forecast and adds one damaged-ship route test.

### 4. [important for the merge] [CONFIRMED] driveMixer.ts:75 with PR 199 (six-engine Acheron)
vehicles.ts merges cleanly. After that the mixer steers with all six nozzles as equal engines, although #199 says that the outer pair "add no thrust". Yaw authority rises from 37 to 55 GN·m, the 90° turn drops from 40 to 36 s, and all thrust and turn tests stay green. The PR text mentions that a check is needed.

I merged 199 into 200 in a private copy: 9 of 772 flight and ship-gallery tests fail, all about the display. `pilotHoloPrecursor.ts:57` reads `bay.rim`, which 199 renamed, so the pilot's ship picture gets NaN for Pavonis and Acheron (details in a3 and a6). None of the failures points to the extra steering torque. Smallest fix: a separate list of steering engines, or a test that pins Acheron to four.

### 5. [minor] [CONFIRMED] attitude.ts:132 and courseDynamics.ts:15: Thrust assist makes high clock rates crawl when a retrograde burn passes through zero speed
Hyperion, 1 g, retrograde held, forecast included, on this machine: 600×: 7.7 frames/s with assist, 57 without. 3,600×: 1.2 against 13 frames/s, single frames up to 2 s, and only 45 % of the simulated time is covered. 60×: 42 against 58. Reason: 1/60 s attitude steps and 0.1 s flight steps run for up to 3,600 simulated seconds in one frame. Without assist the cost equals the base. Smallest fix: ignore assist, or use coarser steps, above 60×.

### 6. [minor] [CONFIRMED] Test gaps
- fleetThrust.test.ts:97 only asserts "sooner with assist". No test holds the numbers of the turn table, and Kite's row is not run.
- I broke the code in 20 places. 16 were caught. Not caught and worth a test: an escape that comes back below the margin on the next orbit (coastRisk.ts:23), and a forecast that still steers with too little fuel (courseForecastDrive.ts:69).

## Checked and fine
- Turn table: reproduced exactly (135/41.5, 122/39.5, 130.5/40, 141.5/35, 45.5/45.5 s). Independent ideal limits from mass, arms and thrust are 108-128 s on jets and 17.5-25 s with assist (Kite 28.5 s), so the numbers are plausible. Peak spin 6-8°/s. Engines are assumed to change thrust instantly.
- Allocation: total thrust kept to 1e-13, no engine above its rating in 8,124 random layouts, full authority on all fleet ships, correct signs and nozzle order, brake bank, off-centre mass, tiny and zero throttle, one engine, saturated bank (falls back to jets). For irregular off-centre layouts the method can leave authority unused (1.7 % of the random ones). No flyable ship is affected.
- Angular momentum rebuilt from the shown shares plus jets matches the hull to 6e-6, Δv to 1e-14, for frames of 1/60 to 60 s. Fuel and heat agree. Tanks running dry in mid-turn: spin kept, shares cleared, forecast within 16 m.
- Forecast: 800 held burns near 8 bodies, 337 of 337 impacts predicted, none missed or invented, time error at most 4.2 s.
- 138 accepted escape routes flown and then coasted 2 days with my own integrator: no impact, none cancelled at ignition.
- Match course: 300 random runs, all finish or warn. Level off: 150 random runs, 135 circular, 15 crashes from steep low dives, 14 of them within 160 s.
- Autopilot transfers to all planets (92 pairs): arrival time within 0.7 % and Δv within 0.2 % of the base, plus 72 low arrivals, no failure. The low arrival holds 400 km (Earth ±32 km, because the Moon is not in the flight model. That is already so on main).
- No false collision warnings in 9 normal arrivals. The planet positions never make the forecast refuse a date (30,000 random dates, years 1600 to 3000).
- Released dropships and Kite: 320 random cases against the live simulation. All 94 close passes and contacts were predicted, none invented, time error under 1 s. 147 of 147 "cut thrust and coast" escapes kept the promised distance.
- Manual flight without new features: 180 random command sequences give the same result as the base, apart from rounding (`n * n * n` instead of `n ** 3`).
- Forecast cost: 0.6-8 ms per call, 5 calls/s at 1×, every frame at 3,600×, at most 9 % of the main thread without assist.

## Not checked
- Browser side, visor, real phones and GPUs (a2, no hardware here).
- A real merge with 194 (a3 did it).
- Moons, atmosphere and damaged engines: not in this branch's flight model (documented, same on main).

Scripts: `/home/user/scratch/a1-200/a1/` (`public`, `rest`, `deorbit`, `margin`, `inside`, `strong3`, `spiral3`, `mut2.json`).
