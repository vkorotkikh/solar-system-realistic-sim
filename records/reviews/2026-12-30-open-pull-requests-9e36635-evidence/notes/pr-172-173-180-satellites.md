
# PRs 172, 173, 180: satellites (reviewer a7)

Heads checked: 172 `18a89da4`, 173 `1001bfe4`, 180 `7f163c28`. All three are drafts, green in CI and merge cleanly. Nothing was pushed or changed in the shared checkouts.

Paths are short for `/home/user/wt/<pr>/src/frontend/features/satellites/…` unless they start with `docs/`, `README.md` or `index.html`.

Order to work in: fix 1 to 6 on 172's branch, merge it up into 173, fix 7 there, then 180.

---

## PR 172: stations, attitude control, government satellites

**Verdict: fix first.** The physics core is sound, but satellites do not point at the Earth, "Reboost" makes some of them tumble, and GLONASS-K is never recognised.

### Findings, worst first

1. **[important] [CONFIRMED] `control/attitudeSimulation.ts:510` (173: `:512`): Earth-pointing satellites do not point at the Earth. PR 173 makes it much worse.**
   - What happens: every Earth-pointing craft is flown on its principal axes (its natural balance axes). That suits a space station. For a weather satellite with one wing and a boom it means the camera side looks past the Earth.
   - Evidence: I flew all 51 Earth-pointing models for two orbits through the app's own classes and measured the angle between the Earth side and the true direction to the Earth.
     - 172: MUOS 31.7°, MetOp 9.2°, Fengyun-4 7.4°, DMSP 6.5°, Sentinel-3 6.2°. NOAA POES and Landsat 7 are turned 30° and 27° off the flight path.
     - 173: GOES-13 to 15 **42.4°**, Landsat 8/9 33.9°, generic geostationary weather 32.9°, MUOS 25.6°, Sentinel-3 19.3°, Sentinel-2 17.0°, NavIC 16.1°, Himawari 15.2°, Fermi 14.5°, Luch-5 11.8°, ICESat-2 11.7°, BeiDou-3 geostationary 10.5°, GOES-R 10.3°. 20 of 51 are more than 5° off. From geostationary orbit the whole Earth is only 8.7° in half-width.
     - The panel still says "Holding its attitude" with an error of at most 0.08°, because it measures against the tilted target. At the default clock (4 days a second) the craft is drawn on the true law, so it visibly flips when you follow it.
   - The PR text says this balance attitude is "for the stations". The code applies it to all. On main, Earth-pointing craft are exactly on target (0.000°).
   - Smallest fix: add `&& this.model.kind === 'station'` to that line. Tried on a throwaway copy of 173: every craft but the ISS stays within 3.0° (the intended lean), wheels at most 11 % full after 5 to 10 days, no propellant used, and the PR's 77 control and steering tests still pass (run with the fix for finding 2 in place as well).
   - Also fix the test that should have caught it (`control/attitudeSimulation.test.ts:368`, "holds its steering law"): it compares the craft with its own tilted target. And the docs: `docs/satellite-physics.md:323` "a few degrees", `:417` "all 64 hold their steering law within 0.05°"; in 173 `:793` also says about 8° for the ISS, which is now 14.2°.

2. **[important] [CONFIRMED] `control/attitudeSimulation.ts:440` (173: `:442`): one press of "Reboost 0.25 m/s" makes some satellites tumble.**
   - What happens: the thruster allocator accepts a large turning force to get more push, far more than the wheels can hold.
   - Evidence, one press:

     | PR | Craft | Turning force left over / wheels can hold | Worst error | Back on target after |
     |---|---|---|---|---|
     | 172 | GPS IIF | 22 / 0.5 N·m | 179° | 4 min |
     | 172 | GPS III | 29 / 0.5 N·m | 178° | 15 min |
     | 172 | GOES-R | 39 / 0.8 N·m | 180° | 14 min |
     | 173 | GOES-13 to 15 | 6.9 / 0.27 N·m | 178° | 14 min |

     Three presses on GOES-13 to 15 take 87 minutes to recover. After twelve quick presses these craft are still out of control an hour later. TDRS (173) drifts 8° after three presses and 14 to 20° by the eighth. 173 cured GPS and GOES-R with better thruster positions, then added GOES-13 to 15.
   - On 172, GPS IIF's attitude becomes NaN after 31 to 59 presses at frames of 2 s or longer. Not on 173.
   - The only reboost tests fly the ISS (`control/attitudeSimulation.test.ts:144`, `satelliteSteering.test.ts:98`).
   - Smallest fix: count turning force about 20 times more while a push is asked for (multiply `armM` by 0.05 when `force` is set). Tried: no craft on 173 moves more than 0.05°, and burn times barely change (GOES-13 to 15 push 13.5 N instead of 17 N). On 172 alone GPS III still swings 3°. Add a test that reboosts every craft that has the button.

3. **[important] [CONFIRMED] `control/attitudeSimulation.ts:383-386`: "Reboost" pushes along the craft's own +X, which is not the flight path for Mir and GPS.**
   - Evidence in Chromium: Mir's orbit reads 391 × 396 km before and after four presses, with 47 kg of propellant gone. Four presses on a GPS IIF *lowered* it from 20,161 × 20,204 to 20,152 × 20,192 km.
   - In Node: Mir gains 0 m wherever it is pressed (441 m expected). GPS changes by −3.3 to +3.3 km on 173 depending on the place in the orbit (+3.4 km expected).
   - ISS (+436 to 443 m), Tiangong (+450 m), GOES and TDRS are right.
   - Smallest fix: show the button only for craft whose +X follows the flight path, or turn the craft first.

4. **[important] [CONFIRMED] `control/attitudeSimulation.ts:229, 383, 218-225`: when the tank runs dry the burn never ends, and the ISS later tumbles.**
   - Five presses of "Turn 30°" (131 to 254 kg each on 173, about 20 s of watching at 3,600×) or 23 presses of "Reboost" empty the ISS tank of 860 kg.
   - After a reboost on an empty tank `reboosting` stays true for good and the momentum control stays frozen. The gyros fill after 92 simulated hours (35 on 172) and the station turns over (180° error). On 173 the same ISS with an empty tank and no unfinished burn stays at 45 % and 0.06°. Tiangong does the same after 109 h.
   - "Reboost" and "Unload momentum" stay enabled at 0 kg, do nothing and say nothing.
   - Smallest fix: set `reboostLeftMS = 0` when the tank is empty, and make `canReboost` and `canUnload` false at 0 kg.

5. **[important] [CONFIRMED] `fleet/governmentPrograms.ts:102`: no real GLONASS-K satellite is recognised.**
   - The pattern wants `COSMOS n (8xx)`. The real names carry a K: `COSMOS 2501 (702K)`, `2569 (703K)`, `2584 (704K)`, `2557 (706K)`, `2559 (707K)`. A GitHub code search finds each of them 84 to 258 times in saved CelesTrak files. `(802)` turns up only in this PR's own two tests.
   - Seen in Chromium: `COSMOS 2501 (702K)` is shown as "Soviet or Russian state satellite", drawn as "Large satellite (representative)". So the GLONASS-K model can never appear.
   - Main also draws them as generic, but has no K model.
   - Smallest fix: `/GLONASS K|^COSMOS \d+ \(\d{3}K\)/`, and a real name in `fleet/governmentPrograms.test.ts:39` and `models/spacecraftCatalog.test.ts:166`.

6. **[important] [CONFIRMED on a list I wrote] `fleet/governmentPrograms.ts:240`, `index.html:442`, `README.md:734`: many government satellites are hidden, and labelled "a commercial, amateur or unlisted object".**
   - The switch says government satellites "of any country" are shown by default. 72 of 173 real government names I tried are hidden: SDO, MMS 1 to 4, THEMIS, Hinode, IRIS, CYGNSS, CALIPSO, CloudSat, GOSAT, COSMO-SkyMed, KOMPSAT, CBERS, SAOCOM, PRISMA, EnMAP, RADARSAT-2 and others. SDO, COSMO-SkyMed 1 and Hinode were also missing from the list in Chromium.
   - Main has no such filter: it shows everything it downloads. The PR text admits that unnamed craft are hidden; the app does not.
   - Smallest fix: add rows for the science and Earth-observation names, and say "the government satellites we have identified" in the switch note and README.

### Small ones
- [minor] [CONFIRMED] `control/attitudeSimulation.ts:68`: at 12 to 24 hours a second, steering 24 drawn models costs 18 to 29 ms a frame in Node (3.1 ms at 3,600×; the docs say 1.6). Fix: share the 800-step limit between craft.
- [minor] [CONFIRMED] `../planetary/satelliteSystem.ts:1724`: every record is moved each frame, hidden ones too. With the whole geostationary belt that is 3.9 to 4.5 ms of CPU, against 1.9 to 2.5 ms on main. Fix: skip hidden records.
- [minor] [CONFIRMED] `satelliteSteering.ts:160`: when a craft stops being drawn its propellant refills and a turn or unfinished burn is forgotten, but the orbit change stays.
- [minor] [CONFIRMED] `control/attitudeSimulation.ts:341`: gravity's torque is held fixed through each step, so a free tumble is only first-order accurate, although `docs/satellite-physics.md:312` says fourth-order Runge-Kutta. Against my own SciPy run it is 0.03° off after 30 min and 3.5° after 3 h.
- [minor] [CONFIRMED] BeiDou `BEIDOU-3S IGSO-1S (C31)` and `IGSO-2S (C56)` get the medium-orbit model.
- [minor] `README.md:741` still says "Nothing thrusts", but a reboost acts in free drift. `README.md:740` names only the ISS and Tiangong for folding arrays; 33 families fold. The "published" 290 s ISS reboost is circular: its 364 N was worked out from that same burn.

### Checked and fine
- Quaternion signs and normalisation, the rigid-body equation, gravity-gradient torque (matches 40 point masses to 5 digits), magnetic torquer law, stored-momentum sign. Hubble's inertia figures reproduce exactly. The ISS reboost by hand: 288 s, 36.9 kg.
- All 64 steered models recover from a knock, five quick knocks, a 30° turn, an unloading, and an hour with control off.
- Long runs: ISS 12 days within limits; Mir 17 kg a day; big clock jump, pause and running backwards behave as documented.
- Mir's dates (19 February 1986 to 23 March 2001) to the minute.
- Name table: no rocket body, debris or commercial craft matched among the loaded groups.
- Downloads: 8 groups instead of 7, each cached for two hours, refusals remembered. On failure the user sees "sample orbits, not current data (Failed TLE fetch (403))", or "(No orbit records in the … download)" for an HTML page, plus three sample satellites. One failed group does not cost the others.

---

## PR 173: ISS rebuild and 60 satellites with interiors

**Verdict: fix first.** The models are good, but it makes finding 1 much worse, adds GOES-13 to 15 to finding 2, and freezes the page.

### Findings, worst first

- **Findings 1 to 6 above all still apply.** Line numbers here are two higher in `attitudeSimulation.ts`.

7. **[important] [CONFIRMED in Node] `models/spacecraftCatalog.ts:731-739` and `satelliteController.ts:312`: the page freezes because all models are built and measured at once.**
   - The first look-up of any model builds all 81: 450 to 543 ms of CPU, against 13 to 18 ms on 172 and 2 ms on main. It happens when satellites are switched on.
   - The first "Free drift from now" measures the shadows of 53 designs in one go: 2.1 s, against 0.13 s on 172 and 0.02 s on main. In Chromium here the longest block at that moment was 1.6 s. The ISS alone costs 250 ms when first selected.
   - Smallest fix: build each model when it is first asked for, and ship the measured areas as a small table (or spread the measuring over frames).

### Checked and fine
- All 81 models: finite mass, inertia and areas; masses match known figures; 60 have a hull that opens. The ISS and GOES-16 (closed, and with its hull open) look right in Chromium screenshots, with no page errors.
- Levels of detail, shared shapes and clean-up when switching: read, sound.
- ISS: 93,348 triangles and 149 draw calls, as claimed. The 24 heaviest models together: 299,792 triangles, 758 draw calls.
- With PR 200, which includes 188: one text conflict, the selector list in `tests/browser/reflow.spec.ts` (keep both sides). Type check clean, 1,734 tests pass, 1 skipped. The satellite camera and clock hand-over do not clash with the Starship tab or pilot view in the code.

---

## PR 180: Look switch

**Verdict: fix first, one small thing.** The code is sound, but today it only adds a greyed-out list with one entry. It also has to wait for 172 and 173.

### Findings
8. **[minor] [CONFIRMED] `index.html:400-404`: the disabled "Look" list helps nobody yet.** All 81 craft have exactly one look. Smallest fix: hide the field until a craft has two, or hold the PR until the first model file exists.
9. **[minor] [CONFIRMED] `models/spacecraftLooks.ts:89`: a download that never answers stays "loading".** There is no timeout, and switching away and back asks for nothing new. Smallest fix: give up after about 30 s and mark it failed.

### Checked and fine
- Missing file, HTML page, cut-off file and empty file: one warning, and the craft is drawn from parts. 20 fast switches make one request. A saved look that no longer exists falls back to parts.
- Files come only from a list in the code, so no untrusted input.
- Merged into the current 173 in my own copy: no conflict, type check clean, 1,191 satellite and planetary tests pass, 1 skipped.

---

## Not checked
- Phone layout, by eye: my first run used an invalid page setting (my mistake), and the browser queue was about 35 jobs long when I could retry. CI's `reflow.spec.ts` covers the panel at 195 px.
- The failed-download screens in a browser: the texts above come from running the app's loader in Node.
- Frame rate on a real graphics card. The real CelesTrak download (blocked here), so findings 5 and 6 rest on names from code search and my own list.
- My two copies, `/home/user/scratch/a7-s173` and `/home/user/scratch/a7-m180`, can be deleted. The scripts behind the numbers are in `/home/user/scratch/a7-work`.
