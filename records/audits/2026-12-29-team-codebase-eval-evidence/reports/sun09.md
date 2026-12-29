SUN09 / SUN-S3 / solarFlares.ts lifetime, longitude, pause, CME width
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s3-eruptions.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/solarFlares.ts (complete, 546 lines; not in the dirty-tree diff)
- src/frontend/features/solar/solarFlares.test.ts (complete, 425 lines)
- src/frontend/features/solar/solarDisplayScale.ts
- src/frontend/features/solar/solarGeometryContract.ts (`solarFeaturesInSurfaceFrame`, `solarFlareParamsInSurfaceFrame`)
- src/frontend/features/solar/solarGeometryContract.test.ts (flare longitude case)
- src/frontend/features/solar/solarFrame.ts (surface-local +Y north, −Z longitude)
- src/frontend/features/solar/solarFlareArcade.ts (`setArcadeScale`, pause rescale)
- src/frontend/features/solar/sunVisuals.ts (surface shader flare longitude +Z; `updateSunFlaresUniforms`)
- src/sunController.ts (flare manager wiring, decorative dt, pause/reverse/reduced-motion, CME frame conversion, AGN spawn)
- src/sunController.events.test.ts (pause / reverse / reduced-motion decorative freeze)
- src/sim/catalog.ts, src/data/planets.ts, src/constants.ts (display vs realistic Sun radius; default 1/24 d/s)
- src/frontend/features/solar/solarPhysicsClient.ts (`SOLAR_PHYSICS_POLL_INTERVAL_MS` 30 s)
- backend/sim/solar_physics.py (CME features, peak/speed/id/`region_birth_jd_tdb`)
- backend/sim/solar_active_regions.py (`region_lifetime`)
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- docs/prompts/sun-review-pr136/tracker.md
- docs/prompts/sun-model/events.md, tracker.md
- docs/solar-eruption-modeling.md
- records/issue-register.md (F-SOL-03 historical claim)

FINDINGS:
[P2] CME shader keeps the front far narrower than the assigned width while the flash is brightest — src/frontend/features/solar/solarFlares.ts:57-58
Scenario: `spawnFeatureFlare` assigns `angularWidthDeg` in 24–140° (`solarFlares.ts:466-469`). Live high-activity samples put eligible widths at 70–140°. `getCmeGeometry` builds a spherical cap whose rim is half that quantized width (`solarFlares.ts:107-112`). The vertex shader then applies `opening = 0.08 + 0.92 * smoothstep(0.0, 0.85, uAge)` and `normalize(vec3(position.x * opening, position.y, position.z * opening))`. The fragment light curve is `smoothstep(0.0, 0.12, uAge) * (1.0 - smoothstep(0.2, 1.0, uAge))` (`solarFlares.ts:99`), so the front is fully lit from age 0.12 to 0.20 and is down to ~9% light when opening finally reaches 1 at age 0.85.
Expected: a CME launched at width W presents a cone near W while the ejection is visible. Geometry tests pin that rest cap (`solarFlares.test.ts:262-291`).
Actual: opening scales `tan(theta)`, so displayed full width is `2*atan(opening*tan(W/2))`. At age 0.16 (opening 0.166, light still 1) a 70° CME shows 13.2°, a 100° CME shows 22.3°, and a 140° CME shows 48.9°. Full assigned width appears only at age ≥ 0.85, after the fade has already removed most of the flash. Independent cap measurement of the unshaded mesh matched the quantized rest rim (60° → 30.000°), so the mismatch is shader-side, not a geometry construction error.
Reachability: every live CME mesh uses `CME_VERTEX_SHADER` / `CME_FRAGMENT_SHADER`. `solarFlares.test.ts` never evaluates `opening` or the shaded rim.

[P2] Only the six highest-scoring eligible CME tubes can ever launch — src/frontend/features/solar/solarFlares.ts:426
Scenario: `syncFromPhysicsState` scores every admitted `kind === "cme"` feature and sorts by score, then iterates `candidates.slice(0, 6)` into `maxEvents = 4` slots. Live `SolarCoronaPhysicsModel.sample_state` at operational/high fidelity, scored with the same frontend threshold, produced 13–24 eligible tubes on every one of 42 samples around JD 2460310.5 (activity ~0.9) and 12–20 eligible at other high-activity epochs. Cycle-minimum samples can drop to 0–5 eligible; the starvation is the high-activity live path.
Expected: an eligible tube can launch when a slot is free, subject to the four-event cap, same-epoch replay guard, and cooldown.
Actual: a 12-candidate manager replay launched t0–t3, then after expiry on the same epoch launched only t4 and t5. t6–t11 never launched. After those six ids entered `launchedAtEpoch`, later same-epoch refills stayed empty. The four-slot cap does not explain the missing ranks: slots were free when t4/t5 launched.
Reachability: `sunController.ts:759` and `:786-787` feed the admitted CME snapshot into `SolarFlareManager.update` every moving frame. High-activity snapshots currently carry well more than six eligible CMEs.

[P3] Flare cooldown keys ignore region birth, so a reborn tube stays blocked — src/frontend/features/solar/solarFlares.ts:326
Scenario: backend CME ids are stable tube ids (`tube-0135`) and also carry `region_birth_jd_tdb` (`solar_physics.py:678-682`). `region_lifetime` replaces a region's emergence on a 45–75 day recurrence (`solar_active_regions.py:64-77`). `flareInputs` keys the event and `featureCooldowns` only by `feature.id ?? feature.active_region_id`. Cooldown length is 16–58 decorative seconds (`solarFlares.ts:434`). Physics snapshots refresh about every 30 s.
Expected: a new emergence of the same tube is a new eruption source once the previous flash has ended.
Actual: launch of `tube-0135` at decorative t=1 with score 0.56 set cooldown until 35.48 and lifetime 31.94 s. After expiry, a new epoch carrying the same id and a new `region_birth_jd_tdb` at t=33.14 spawned nothing. The same payload launched after the cooldown elapsed. Default clock is 1/24 d/s, so a 29-day region life is many wall hours and this collision is uncommon at the default rate. At +4 d/s, 29 days pass in ~7 s, inside one cooldown/poll window.
Reachability: live model-driven launches whenever the user runs faster than default, or whenever a low-score tube's cooldown outlasts the flash and the next snapshot still carries that tube id.

[P3] Owned width and emergence tests do not pin the live CME contract — src/frontend/features/solar/solarFlares.test.ts:262
Scenario: width tests measure the unshaded `SphereGeometry` cap at 60°, 86° and 94°. They do not sample the vertex `opening` or the fragment light curve. The “explicit zero emergence quiet” case uses brightness 0.75, emergence 0, peak 1.3 at activity 0.4 (`solarFlares.test.ts:240-255`), whose score 0.406 is already below threshold 0.504, so it does not prove emergence 0 is quiet.
Expected: a regression that leaves peak-flash CMEs at a fraction of `angularWidthDeg`, or that launches a high-score emergence-0 tube, fails a test.
Actual: `vitest` `solarFlares.test.ts` passed 19/19 on this tree. A direct manager update with brightness 1, emergence 0, peak 4.8, activity 0.8 launched feature `z` (score 0.72 > threshold 0.448). Live backend samples in this pass produced no eligible emergence-0 CME, so the emergence hole is a weak test rather than a demonstrated live misfire. The width-test hole hides the P2 shader finding above.
Reachability: test-only for the emergence gap; the width-test gap is on the live shader path.

CLEAN AREAS
- Lifetime. Decorative flash is `15 + intensity*20` seconds (`solarFlares.ts:249`). `elapsedSec` clamps at that duration, envelope is 0 at age 1, and the manager disposes expired events. At enlarged radius 0.246 AU the CME nose reaches `coronalToDisplay(4.74, 0.246)` and does not expire on the first frames. Historical F-SOL-03 (0.3 AU travel cap vs 0.3755 AU display radius) does not reproduce: lifetime is the decorative flash, and the default display radius is now perihelion-clamped near 0.246 AU. Probe: 1/60 s + 1 s still alive; +60 s expired. Pause at age 0 held envelope 0; after advancing to age 0.15, dt 0 / −1 / NaN left age, elapsed, and envelope unchanged.
- Pause and frozen decorative time. Controller sets `dtSec = 0` for pause, reverse, and reduced motion (`sunController.ts:690-695`) and passes that into `solarFlareManager.update` (`:787`). Manager converts non-positive dt to 0, still rescales radii, and refuses new physics launches after the first frame unless `dtSec > 0` (`solarFlares.ts:366-372`). Event `update` rescales then returns without advancing age when dt is not positive (`:277-281`). First-frame dt=0 may admit one snapshot; later paused frames hold age. `sunController.events.test.ts` freezes decorative time across pause, reverse, and reduced motion. Cleared-state disposal while motion is suppressed (`sunController.ts:929-931`) is a hang guard, not a normal pause path.
- Longitude. Surface-local launch uses `atan2(-z, x)` and normal `(cos lat cos lon, sin lat, −cos lat sin lon)` (`solarFlares.ts:38-43`, `:193-197`). Live CME directions are converted with `solarFeaturesInSurfaceFrame` before spawn (`sunController.ts:759`). Mesh axis, sprite, and `solarFlareParamsInSurfaceFrame` (−lon) shader direction agreed with +X, −Z, −X, +Z, +Y and a diagonal to < 2e-16. `solarFlares.test.ts` co-rotation case keeps the CME at the launch orientation while roots follow the surface, and the shader reconstruction matches the sprite. Random procedural longitudes use the same −Z convention.
- Rest CME cap geometry. `SphereGeometry(..., 0, quantizedWidthRad * 0.5)` is a rotational cap, not a longitude lune. 60° request → 30° rim; 94° and 86° share the 90° cache and a 45° rim. Quantization is 10° bins (max live error ~5° on 70–140° features) and is the documented shared-geometry behaviour, not a separate live misfire. Polar launch axis error was ~1e-16.
- Peak display scale. Enlarged D3 mapping: start 0.246 AU, flash 25 s, nose reach 0.384006 AU = `coronalToDisplay(4.74, 0.246)`. Pause rescale keeps that peak (`solarFlares.test.ts:139-164`).
- Malformed feature rejection. Non-finite brightness/emergence/peak/speed, zero `base_dir`, and invalid `paired_dir` do not spawn (`solarFlares.test.ts:240-259`). Same-epoch replay after expiry is suppressed; a new TDB epoch can launch again.
- Tests run this pass: `vitest run src/frontend/features/solar/solarFlares.test.ts` — 19/19 passed.

UNCERTAINTIES
- Limb term `visibility = mix(0.04, 1.0, smoothstep(0.93, 1.07, impact))` (`solarFlares.ts:92-93`) still dims a near-side disk-projected front to 4%. The 17 December review treated disk overlap hiding as a display repair; the 19 December review listed the 4% floor as a finding. This pass did not re-render pixels, so the floor is recorded here rather than scored.
- `velocityKms` is stored and clamped to 20–3500 km/s but does not set display expansion; the comment at `solarFlares.ts:247-248` calls the flash a decorative clock. Not scored as a physics defect.
- Backend CME `width` (`solar_physics.py:569`) is not exported on the feature payload, so frontend `angularWidthDeg` is a brightness/peak heuristic. No contract field exists to compare against.
- A22 independently reported closed `eruption_gate` launches and `spawnRandomFlare` exceeding four slots. This pass did not re-measure `eruption_gate` (the v2 payload omits it) and did not re-count AGN overflow.
- `syncFromPhysicsState` returns immediately when four events are already active (`solarFlares.ts:405`), delaying epoch bookkeeping until a slot frees. A later sync still sees the new epoch and clears `launchedAtEpoch`. No stuck replay was reproduced.

PRIOR SUN-RECORD OVERLAP
- `records/audits/2026-12-17-sun-model-cf6935d.md`: decorative ranking/lifetime, same-epoch replay suppression, behind-limb display. Lifetime, pause, and longitude repairs from that cycle still hold on this tree. F-SOL-03 immediate expiry at display scale does not reproduce.
- `records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md`: “same four top-ranked tubes re-fire every 16 to 58 s while 17 eligible tubes never launch (`solarFlares.ts:431`)” still reproduces; the live cut is now `candidates.slice(0, 6)` at line 426, and high-activity eligible counts in this pass were 13–24 rather than a single “17”. “Flare cooldown keys omit the region's birth (`solarFlares.ts:326`)” still reproduces. “Limb term dims a near-side ejection front to 4% (`solarFlares.ts:93`)” still present in source; not pixel-rechecked. Peak-extent bound mutant (`docs/prompts/sun-review-pr136/tracker.md`) was not re-run; current tests reject non-finite and `Number.MAX_VALUE` peaks.
- `docs/prompts/sun-model/events.md` asked for repeated snapshots, source loss, pause, and fixed-front vs rotating-roots. Those four behaviours still hold in `solarFlares.test.ts`. Shader-side CME width vs assigned `angularWidthDeg` was not part of that checklist and is the new P2 in this report.
