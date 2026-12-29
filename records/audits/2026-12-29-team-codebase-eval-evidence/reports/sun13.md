SUN13 / SUN-S4 / solarMagnetics.ts PFSS payload vs analytic fallback, RK4, polarity
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s4-magnetics-wind.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/solarMagnetics.ts (complete)
- src/frontend/features/solar/solarMagnetics.test.ts (complete)
- src/frontend/features/solar/solarDisplayScale.ts
- src/frontend/features/solar/solarFrame.ts
- src/frontend/features/solar/solarFrame.test.ts (PFSS frame sample)
- src/frontend/features/solar/solarGeometryContract.ts
- src/frontend/features/solar/solarGeometryContract.test.ts (PFSS world-frame sample)
- src/frontend/features/solar/solarPhysicsClient.ts (pfss_field_lines delivery merge)
- src/sunController.ts (rebuildMagneticFieldLines, geometryStateFor, fallback, per-frame carry)
- src/main.ts (magnetic-field toggle wiring)
- index.html (toggle default off)
- backend/sim/pfss_tracing.py (RK4, polarity = B·r, boundary interpolation)
- backend/sim/pfss_magnetogram.py (payload state/polarity/arc, synthetic frame)
- backend/sim/solar_physics.py (pfss_field_lines public payload)
- backend/sim/solar_frames.py (synthetic_geometry_frame)
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json (pfss_field_lines)
- docs/adr/0001-pfss-harmonic-convention.md
- docs/prompts/sun-review-pr136/wind.md and tracker.md
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- records/audits/2026-11-17-codebase-defects.md (solar-visuals-03/05/09)
- records/audits/2026-12-29-team-codebase-eval-evidence/reports/a23.md (overlap only)

FINDINGS:

[P2] Analytic fallback quadrupole/octupole Bθ is not the potential partner of the coded Br — src/frontend/features/solar/solarMagnetics.ts:167-175
Scenario: the live page builds magnetic lines at startup (`sunController.ts:613`) and whenever the PFSS layer is not admitted (`geometryStateFor('pfss')` is null: `sunController.ts:302-304`, `:457-458`, `:935`). Those traces integrate `computeMagneticField`, whose comment calls the field a potential field (`solarMagnetics.ts:15-16`, `:126-127`). Vacuum multipoles with B = −∇Ψ fix Bθ once Br is chosen. Keeping the coded radial terms:
- ℓ=2: Br = b0_quad · P2(cos θ) / r^4 requires Bθ = ½ b0_quad · sin(2θ) / r^4. The code uses `bt_quad = b0_quad * sin2T / (r2 * r2)` (`:168`), exactly twice that. At r=1.3, θ=0.9, activity=1 the coded value is 0.17049 and the partner is 0.08524.
- ℓ=3: Br = b0_oct · (5 cos³θ − 3 cos θ) / r^5 requires Bθ = 0.75 b0_oct · sin θ · (5 cos²θ − 1) / r^5. The code uses `bt_oct = b0_oct * (1.5 * sin2T * cosT_orig) / r^5` (`:175`), which is 3 b0_oct sin θ cos²θ / r^5. At the equator that octupole Bθ is 0, while the potential partner is −0.1875 for b0_oct=0.25. Finite-difference −∇Ψ of the matching multipole potential recovers −0.1875 at the same equator sample.
Isolated |curl| / (|B|/r) on the coded harmonics at activity 1 is 1.02–1.50 (ℓ=2) and 0.12–2.63 (ℓ=3); the potential partners are ~1e-9. Dipole Br/Bθ remain the curl-free pair, and the X-tilt round-trip still matches the B060 oracle at 1e-12. After the module’s final normalize, the combined field differs from the curl-free field with the same Br by mean 1.49°, max 3.96° at activity 0.5, and mean 2.89°, max 7.65° at activity 1, on 400 samples in 1–2.5 R_sun. Tracing the live Fibonacci seeds at activity 0.5 keeps open/closed counts (17/72) but moves endpoints by up to 0.512 R_sun. At activity 0.98, seed 99 of 107 is open on the coded field (end r=2.510) and closed on the curl-free field (end r=0.990). Footpoint polarity B·r did not flip on those seeds. The B060 oracle `consistentAnalyticField` copies the same Bθ coefficients (`solarMagnetics.test.ts:43-46`), so `vitest` on `solarMagnetics.test.ts` still passed (11 tests). Expected: fallback field lines follow a potential field, matching the PFSS label. Actual: drawn fallback geometry follows a non-potential mix. Reachability: live analytic fallback. The magnetic-field checkbox is off by default (`index.html:130`) but `createMagneticFieldLines` still runs, and enabling the toggle draws these lines until a validated synthetic PFSS payload arrives. Admitted backend PFSS arcs do not use this analytic field.

[P3] Analytic RK4 keeps the post-crossing sample, so closed fallback lines end inside the photosphere — src/frontend/features/solar/solarMagnetics.ts:241-249
Scenario: `traceFieldLine` steps 0.05 R_sun, pushes the new position, then stops when `r >= 2.5` or `r <= 1.0 && i > 5`. It does not interpolate the shell crossing. Backend PFSS tracing intersects the photosphere and source surface and stores the boundary point (`backend/sim/pfss_tracing.py:79-139`, `:217-234`). Expected: a closed line ends on r=1 and an open line ends on r=2.5. Actual, live `createMagneticFieldLines` at activity 0.5 and realistic radius: 34 of 52 drawn lines have a vertex inside the Sun; closed last radii run 0.962–0.999; open last radii run 2.504–2.547. The same interior depth appears after undoing the enlarged-height map. All 72 seeds at activity 0.5 still terminate (no NaN, no 200-step exhaustion). The B029 test allows open extents in `[2.5, 2.56)` (`solarMagnetics.test.ts:182-183`) and does not check the inner boundary. Reachability: every analytic fallback rebuild. Display compression shrinks the enlarged interior undershoot, but the realistic Sun draws the last closed vertex up to 0.038 R_sun below the photosphere.

[P3] Open-line polarity colour test evaluates `computeMagneticField` at display-AU footpoints — src/frontend/features/solar/solarMagnetics.test.ts:103-104
Scenario: the polarity test rebuilds analytic open lines at `ENLARGED_SUN_AU` (~0.246 AU), reads the first vertex in those display coordinates, and classifies polarity from `computeMagneticField(footpoint).dot(footpoint)`. The tracer itself seeds unit vectors in solar radii and sets polarity from B·r at r=1 (`solarMagnetics.ts:213-214`). Mixed dipole/quadrupole/octupole directions are not invariant under uniform scaling of (x, y, z), because the three harmonics fall as r^−3, r^−4 and r^−5. Expected: the oracle uses the same solar-radius footpoint the tracer used. Actual: at the realistic radius 696340/149597870.7 AU, 2 of 17 open lines reverse B·r sign versus the r=1 polarity that coloured them (display dots +0.00149 and +0.00029, unit dots −0.955 and −0.957; both lines keep the negative colour 0xff6f91). At the enlarged radius used by the test, this sample had 0 sign flips, so the suite stays green. Reachability: the gate, not the live colouring. Live analytic colours follow r=1 polarity; admitted PFSS colours follow payload `polarity`.

[P3] createMagnetogramTexture is exported and unused — src/frontend/features/solar/solarMagnetics.ts:422
Scenario: grep of the live tree finds only the definition. Expected: an export on the shipped magnetics module has a caller or a test. Actual: no importer, no test. Reachability: dormant symbol; the module itself is live.

CLEAN AREAS
- Dipole terms and the tilt round-trip: Br = 2 cos θ / r³, Bθ = sin θ / r³, X-tilt of the dipole only, inverse rotation back to the scene. B060 frame samples still match at 1e-12. Z-up spherical angles agree with IAU_SUN +Z north.
- Analytic tracer polarity uses footpoint B·r > 0 → +1, matching `backend/sim/pfss_tracing.py:183`. Open PFSS colouring follows payload polarity (`trace.polarity > 0` → `#5df0b4`, else `#ff6f91`). Fixture `synthetic_state_2451552.json` has 24 open lines of both polarities and 16 closed lines; `solarMagnetics.test.ts` polarity and topology tests passed. Closed PFSS lines share `#ffe8d6`.
- PFSS display mapping uses `coronalToDisplay`; B029 enlarged/realistic height tests passed. Indeterminate backend traces are skipped; explicit `state` wins over legacy `is_open`. Live admission requires `source === 'synthetic'`, a matching frame contract, and non-empty finite arcs (`solarGeometryContract.ts:64-67`). Observed IAU_SUN body-fixed sidecar lines are not admitted.
- Live switch: `createMagneticFieldLines` takes the PFSS branch only when `physicsState.pfss_field_lines.lines` is present; the controller passes the full state only after PFSS admission, otherwise null, which draws the analytic fallback. The controller, not the wrapper, applies `SOLAR_EQUATORIAL_J2000` for admitted PFSS and `IAU_SUN` for analytic lines, and carries the group each frame (`sunController.ts:457-463`, `:794`). `solarGeometryContract.test.ts` (41) and `solarFrame.test.ts` PFSS sample passed.
- Analytic RK4 on the unit field is the standard four-stage step. On Fibonacci seeds at activities 0.02, 0.5, 0.98 and 1.0 every trace terminated, produced finite points, and stayed within 99 steps. Poles and the origin guard return finite vectors.
- Owned vitest: `solarMagnetics.test.ts` + `solarFrame.test.ts` 21 passed; geometry-contract file 41 passed.

UNCERTAINTIES
- `createMagneticFieldLines` takes the PFSS branch on any truthy `lines` array, including `[]`, and would then draw an empty data-driven group. Live admission requires `arcs(pfss.lines)` with length > 0, so the empty-array path was not shown on the controller.
- `arcs()` does not require `polarity` or `state`. An admitted open line with missing polarity would take the negative colour (`undefined > 0` is false). The live synthetic builder always writes `polarity` ±1 (`pfss_magnetogram.py:457`); the captured fixture has no missing or zero polarity.
- `createMagneticFieldLinesFromPFSS` writes NaN positions if an arc point is non-finite. Live admission rejects non-finite vectors.
- Feature-seeded analytic starts (`extractFeatureSeedDirections`) were not reached from `sunController`, which passes either a validated PFSS state or null.
- Did not re-run the browser page. Fallback reachability is from controller call sites plus the magnetic-field toggle.
- Isolated-harmonic curl samples here are not the November point set; the combined-field direction error and the seed-99 topology change are the live-path numbers.

PRIOR SUN-RECORD OVERLAP
- Harmonic Bθ / non-potential fallback still reproduces: November 2026 solar-visuals-05 (`records/audits/2026-11-17-codebase-defects.md`). Same coefficients; line numbers are now `:167-175`. Isolated curl ratios remain in the old ~0.1–2.6 band. A23 reported the same P2 on this working tree; this pass re-derived Br/Bθ, curl, direction error, and the activity-0.98 topology change independently.
- Unused `createMagnetogramTexture` still reproduces: solar-visuals-09 and A23 P3.
- solar-visuals-03 (polarity colour untested) no longer holds: `solarMagnetics.test.ts` now checks open PFSS colours against the analytic palette. The remaining gate hole is the display-AU oracle in that new test.
- RK4 shell overshoot / interior last vertex was not opened in the December 17/19 Sun records or in A23.
- December 2026 records checked backend PFSS/GONG, not this frontend analytic fallback. `docs/prompts/sun-review-pr136/wind.md` asks about backend flux and WSA, not `solarMagnetics.ts` harmonics.
