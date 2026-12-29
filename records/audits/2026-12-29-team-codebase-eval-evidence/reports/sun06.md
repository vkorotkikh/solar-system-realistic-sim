SUN06 / SUN-S2 / solarRotation.ts vs shader Snodgrass vs mesh spin vs backend rotation
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s2-surface.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/solarRotation.ts (complete)
- src/frontend/features/solar/solarRotation.test.ts (complete)
- backend/tests/test_solar_rotation_profile.py (complete)
- src/frontend/features/solar/sunVisuals.ts (surface shaders, Snodgrass sample, UV scroll, createSunSurfaceMaterial, updateSunspotUniforms, updateSunMaterialUniforms)
- src/frontend/features/solar/sunVisuals.sunspots.test.ts (fallback drift)
- src/frontend/features/solar/sunVisuals.snapshotBlend.test.ts (spot longitude blend)
- src/frontend/features/solar/solarFrame.ts
- src/frontend/features/solar/solarFrame.test.ts
- src/frontend/features/solar/solarGeometryContract.ts
- src/frontend/features/solar/solarGeometryContract.test.ts
- src/sunController.ts (updateSurfaceFrame, decorative clock, spotState conversion; dirty observation-poll lines only)
- src/main.ts (Sun spin ownership, updateBodyRotations, sun texture wrap)
- src/frontend/features/planetary/bodySpin.ts
- src/data/planets.ts (SUN.rotationPeriodHours)
- src/constants.ts (DEFAULT_TIME_SCALE_DAYS_PER_SEC)
- src/frontend/features/solar/solarPhysicsClient.ts (payload typing; no surface-rotation consumption)
- src/frontend/features/solar/solarWind.ts (unwired OMEGA_SUN; overlap check only)
- backend/sim/solar_active_regions.py (complete)
- backend/sim/solar_physics.py (region dirs, surface metadata, Parker omega, coronal holes)
- backend/sim/solar_frames.py (synthetic frame, IAU rate)
- backend/sim/solar_time.py (Carrington sidereal rate)
- backend/sim/pfss_magnetogram.py (synthetic_magnetogram region placement)
- backend/tests/test_solar_region_consistency.py (1-day Snodgrass advance)
- backend/tests/test_solar_physics_constants.py (Parker sidereal co-rotation)
- node_modules/three/src/geometries/SphereGeometry.js (UV vs longitude)
- tests/browser/solar-disc.spec.ts and tests/browser/fixtures/solar-disc.ts (drift/evolution are unsigned)
- docs/solar-rotation-and-display.md
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- docs/prompts/sun-review-pr136/tracker.md and optics.md
- records/audits/2026-12-29-team-codebase-eval-evidence/reports/a21.md, a23.md, sun02.md, sun07.md (overlap only)
- Snodgrass & Ulrich 1990 Table 1 Doppler residuals (ADS PDF / abstract)

FINDINGS:

[P3] Owned rotation tests do not pin shader Snodgrass sign, latitude sample, or decorative application — src/frontend/features/solar/solarRotation.test.ts:6-25
Scenario: flip `lonOffset = -snodgrassRotationOffset(...)` to `+snodgrassRotationOffset`, drop the inverse sample, ignore `rotationCoefficientsDegDay` in GLSL, or feed the shader a JD clock. Expected: the owned rotation contract test fails, because it claims to bind the published sidereal profile to the actual surface material. Actual: `solarRotation.test.ts` checks the uniform tuple, a CPU polynomial on those uniforms, `userData.rotationProfile`, and `time.value === 4` at `timeSec === 10`. It never reads `SUN_SURFACE_FRAGMENT_SHADER`. `backend/tests/test_solar_rotation_profile.py` pins backend metadata, the helper formula, and source-level frontend/backend constants; it does not execute the shader. `sunVisuals.sunspots.test.ts:79-90` pins fallback-spot drift sign and the 0.048 decorative-day step, which would catch a JS-only sign flip. `tests/browser/solar-disc.spec.ts` measures unsigned `drift`/`evolution` pixel deltas. Grep of live tests finds no assertion on `lonOffset` or `snodgrassRotationOffset`. Reachability: CI unit runs of the owned files. Live disk code currently still applies the inverse sample, the shared coefficient uniform, and decorative `time * 0.00012`. The 2026-12-19 optics mutant log already recorded that a shader rotation-sign flip and a removed rotation survive the unit suite; that gap is still on disk. SUN02 filed the same mutant survival against `sunVisuals.granulation.test.ts`; this finding is the owned rotation files.

CLEAN AREAS
- Coefficient identity: Snodgrass & Ulrich 1990 Table 1 Doppler residuals are `(2.972, -0.484, -0.361)` µrad/s. Conversion `86400 × 180/π × 10^-6` yields `(14.712456, -2.395972, -1.787078)` deg/day. Adopted `(14.713, -2.396, -1.787)` matches `solarRotation.ts:8` and `solar_active_regions.py:21`. Equator/30°/60°/pole rates are `14.713 / 14.0023125 / 11.9108125 / 10.53` deg/day; periods `24.468157411812683` and `34.18803418803419` d match the backend metadata test.
- Shader vs CPU Snodgrass: GLSL `dot(rotationCoefficientsDegDay, vec3(1, sin², sin⁴))` uses the material uniform filled from `SOLAR_ROTATION_COEFFICIENTS_DEG_DAY`. Fallback spots use the same tuple and `days = timeSec * 0.4 * 0.00012`. After 1,000 decorative seconds both clocks are 0.048 d. Inverse sample `lonOffset = -snodgrass…` plus `mat2(c,-s,s,c)` moves the granulation lookup by `+14.713°` per decorative day at the equator; fallback longitudes move by `-14.713°`; Three.js `SphereGeometry` UV has `d(lon)/du < 0`, and `uvRotated = vUv + lonOffset/2π` moves the base map the same `-14.713°`. Probe of those three paths agreed to 1e-12 deg.
- Mesh spin: `main.ts:1175-1178` skips catalog `applyBodySpin` for the Sun. `sunController.updateSurfaceFrame` sets `spinGroup.quaternion` from `solarSurfaceToEclipticMatrix(jd)` and identity-locks children. A +1 d probe of local `+X` matches a right-handed `14.1844°` turn about local `+Y` (error ~3e-17). Catalog `609.12 h` is Carrington bookkeeping and is not superimposed. Dirty `main.ts` / `sunController.ts` diffs do not touch this spin path.
- Backend rotation: `region_polarity_dirs` advances inertial Z-up longitude by `differential_rotation_rad_day(lat) * (jd - J2000)`. `test_region_rotation_lifetime_and_cycle_transition_are_continuous` passed, including a +1 d Snodgrass advance. Magnetogram bipoles use the same `region_polarity_dirs`. Parker arms and equatorial coronal-hole templates use the Carrington sidereal rate `14.1844` deg/day (`2π/25.38` / `CARRINGTON_SIDEREAL_ROTATION_RATE_DEG_PER_DAY`); docs keep that rigid convention separate from the differential fit.
- Physics spots on the spinning mesh: live `spotState` is `solarFeaturesInSurfaceFrame(...)`. A backend region at 20° latitude, converted at the snapshot epoch and drawn with `solarSurfaceToEclipticMatrix`, matches the inertial equatorial-to-ecliptic map to ~2e-16. After +1 d at fixed snapshot, body-frame shader longitude changes by `-(ω_Snodgrass − 14.1844)` at that latitude (`-0.223868°` at 20°), i.e. Carrington carry of an already-evolved snapshot. `solarFrame.ts:60` states that differential rotation is not removed; `docs/solar-rotation-and-display.md` states snapshot features follow rigid rotation until replacement.
- Decorative vs IAU clocks: shader/fallback drift uses wall-clock decorative time; mesh orientation uses JD. Pause/reverse/reduced motion freeze decorative time (`sunController.ts:306-310`, `:691-698`) while `updateSurfaceFrame` still follows JD. `userData.rotationProfile.displayClock` is `'decorative'`. This matches the owner-approved split in `docs/solar-rotation-and-display.md`.
- Tests run this pass: `solarRotation.test.ts`, `sunVisuals.sunspots.test.ts`, `solarGeometryContract.test.ts`, `solarFrame.test.ts` — 59 passed. Backend: `test_solar_rotation_profile.py` plus the region-rotation and Parker-footpoint tests — 4 passed.

UNCERTAINTIES
- The 2026-12-19 claim that granulation counts the solid-body rate twice was re-derived on the decorative clock, not on JD. At default `1/24` d/s the equatorial decorative drift is `0.000706` deg per wall second versus mesh `0.591` deg/s. At real-time playback the same decorative drift is `4.3×` the mesh rate. Docs label that clock decorative, so the split is recorded here rather than re-filed as a JD double-count. SUN02 recorded the same clock split under uncertainties.
- Between snapshots, admitted spots/loops are carried at the Carrington rate. Residual Snodgrass motion appears only when a new backend epoch arrives. At 20° latitude the missed residual is `0.21°` per simulated day of lag. That is the documented rigid-carry contract, not a silent frame error.
- When fewer than eight physics groups are admitted, leftover synthetic spots keep drifting on the decorative clock while physics spots stay at snapshot body longitudes. Typical high-activity states fill all eight slots; the mixed-clock remainder was not filmed.
- `solarPhysicsClient` does not type or validate published `surface.differential_rotation_*` metadata. The shader uses the local `solarRotation.ts` tuple. Live backend constants currently match; an API-only coefficient change would not move the shader.
- `_differential_rotation_rad_day` in `solar_physics.py:96-97` has no caller. Live region motion goes through `region_polarity_dirs`. Dead wrapper only.
- Fallback longitudes use JavaScript `%`, which can be negative after long decorative sessions (`baseLon ≈ -2.37` after `1e7` s). Shader `sin`/`cos` and `lerpLongitude` still wrap. Not treated as a live placement error.
- `tests/browser/solar-disc.spec.ts` was not re-run. Unsigned drift/evolution thresholds would not prove rotation sense even if they passed.
- Unwired `solarWind.ts` still labels `OMEGA_SUN = 2.87e-6` as a 25.38 d period. A23 already recorded that module as unwired; live Parker drawing uses backend `omega_sun_rad_day`.
- SUN02 filed unbounded decorative `time` float32 stall. That clock feeds Snodgrass sampling; SUN-S5/S1 own the uniform upload. Not re-filed here.

PRIOR SUN-RECORD OVERLAP
- `records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md` and `docs/prompts/sun-review-pr136/tracker.md` optics Q5: granulation sliding at the full sidereal rate on top of IAU spin, and 11 surviving shader mutants including rotation sign. Re-checked: the shader still applies the full Snodgrass profile on decorative time while the mesh follows IAU JD; current docs describe that split. The rotation-sign mutant still has no unit-test killer in the owned rotation files.
- Same 2026-12-19 review: JS fallback drift matched the shader in sign, profile, and units. Still true on the current `updateSunspotUniforms` path.
- Older records R0032 / R0681 / the 2026-10-31 recheck: shader `(14.44, -2.87, -0.36)` labelled Snodgrass 1983, disagreeing with the backend tuple. Current shader, fallback spots, and backend all use `(14.713, -2.396, -1.787)`. That disagreement does not reproduce.
- `docs/solar-rotation-and-display.md` coefficient conversion, sidereal frame, decorative clock, and separate IAU/Carrington conventions match the live code.
- A23 (this evaluation): coefficient tuple matches paper conversion and backend. Reconfirmed.
- A21 / SUN07: Parker/wind frozen-frame slip is their finding. Spot placement on the spin mesh was re-probed here and holds.
- SUN02: decorative clock units, inverse Snodgrass sample, and granulation-test mutant gap. Overlap noted; this report adds backend Snodgrass evolution, mesh IAU ownership, and physics-spot Carrington carry.
