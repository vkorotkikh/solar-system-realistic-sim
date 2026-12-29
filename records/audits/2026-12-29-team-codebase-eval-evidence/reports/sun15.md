SUN15 / SUN-S4 / solarWind.ts units, holes, live wiring
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s4-magnetics-wind.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/solarWind.ts
- src/frontend/features/solar/sunVisuals.solarWind.test.ts
- src/frontend/features/solar/sunVisuals.ts (createSolarWindLayer, updateSolarWindLayer, Parker updater, coronal-hole uniforms)
- src/sunController.ts (init, update, onScaleChange, geometryStateFor, decorative clock, dispose)
- src/frontend/features/solar/solarFrame.ts
- src/frontend/features/solar/solarGeometryContract.ts
- src/frontend/features/solar/solarDisplayScale.ts
- src/frontend/features/solar/solarFeatureBlending.ts (heliosphere type)
- src/frontend/features/solar/solarPhysicsClient.ts (delivery rematerialize of parker lines)
- src/frontend/features/solar/sunVisuals.parkerSpiral.test.ts
- src/sunController.frameReview.test.ts (fixture/controller harness; Parker/wind carry uncovered)
- src/sunController.visualLifecycle.test.ts (admitted wind visibility)
- src/sunController.scaleActivity.test.ts
- src/main.ts (sun node, camera loop, default 1/24 d/s, sunCtrl.update)
- src/constants.ts (AU_KM, AU_M, DEFAULT_TIME_SCALE_DAYS_PER_SEC)
- src/data/planets.ts (SUN.radiusKm)
- backend/sim/solar_physics.py (_synthetic_coronal_holes, _build_parker_spiral, sample_state)
- backend/solar_delivery.py (parker_lines reuse)
- backend/tests/test_solar_physics_model.py (explicit hole → Parker speed)
- backend/tests/test_solar_physics_constants.py (footpoint co-rotation)
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json (holes + parker arms)
- README.md (solarWind.ts retained, not wired)
- docs/prompts/sun-review-pr136/wind.md
- docs/prompts/sun-review-pr136/tracker.md (Parker freeze note)
- docs/solar-rotation-and-display.md
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- records/audits/2026-11-17-codebase-defects.md (solar-visuals-02, solar-visuals-s5)
- records/audits/2026-12-29-team-codebase-eval-evidence/reports/a21.md
- records/audits/2026-12-29-team-codebase-eval-evidence/reports/a23.md

FINDINGS:
[P1] Solar-wind tracers stay frozen while the Sun and PFSS rotate — src/sunController.ts:642,810
Scenario: admit the captured JD 2451552 synthetic state on the production controller, draw one frame, then advance the simulation clock by 1 day with no new snapshot. Expected: already-evolved SOLAR_EQUATORIAL_J2000 wind tracers (and the Parker arms they follow) are carried with the Sun’s rigid rotation, matching PFSS (`applySolarGeometryFrame(..., snapshotEpoch, displayJd)`). Backend Parker footpoints co-rotate at the sidereal rate (`backend/tests/test_solar_physics_constants.py:67-74`; `backend/sim/solar_physics.py:791` builds `rotation_phase` from JD). `applySolarGeometryFrame` documents that carry (`solarFrame.ts:88-94`). Actual: `initSunVisuals` orients `sun-solar-wind` once at `sunController.ts:642`; `update()` redraws particles at `:810` and never re-applies the frame or `carryToJdTdb`. Independent probe on the live controller graph: wind layer visible; after +1 d the Parker footpoint world position is unchanged (longitude delta 0°, world delta 0), wind and Parker quaternions stay put (angleTo ~1.7e-6°, numerical noise), wind and Parker share the same frozen orientation, while the PFSS group quaternion advances 14.1844°. The first drawn Parker vertex sits 0.002649 AU from the pose obtained by carrying the epoch footpoint 1 day about the solar pole. Wind tracers are built in that same frozen `SOLAR_EQUATORIAL_J2000` frame (`sunVisuals.ts:1965-1971`, controller comment at `:639`). Why it is wrong: snapshot Parker/wind coordinates are inertial at the payload epoch; leaving the layer in the frozen J2000 equatorial orientation is correct only at that epoch. Between polls the photosphere, spots, loops, eruptions, holes, and PFSS continue to turn with JD, so the wind arms slide off the rotating Sun. Reachability: live path whenever a Parker layer is admitted and the clock moves. Default 1/24 d/s over the 30 s physics poll is about 1.25 d (~18°). The H2.7 lag window keeps a snapshot drawn for at least 30 simulated days. Pause holds JD, so the slip appears as soon as the clock runs. A new snapshot whose epoch matches the clock places the new already-evolved vertices correctly in the frozen frame, then the slip resumes on the next clock advance. `sunVisuals.solarWind.test.ts` drives `updateSolarWindLayer` directly and never constructs the controller; `sunController.frameReview.test.ts` asserts PFSS/loops/eruptions turn with the Sun and does not cover Parker or wind.

CLEAN AREAS
- Live wind drawing is `createSolarWindLayer` / `updateSolarWindLayer` in `sunVisuals.ts`, fed by `geometryStateFor('parker')` (`sunController.ts:640-642`, `:810`). Delivery rematerializes `heliosphere.parker_spiral.lines` (`solarPhysicsClient.ts:415-455`, `backend/solar_delivery.py:59-71`). Admission requires non-empty Parker arcs (`solarGeometryContract.ts:68-69`). `sunController.visualLifecycle.test.ts:138-141` shows the layer from admitted backend spiral data.
- Live units: `wind_speed_kms` is km/s; curvature is `omega_sun_rad_day / (kms * 86400 / AU_KM)` (`sunVisuals.ts:1846`, `:1960`); payload `omega_sun_rad_day` is 2π/25.38. Fixture arms start at 2.5 solar radii; reconstructed longitude lag `lon0 − (Ω/v)·Δr` matches the last arc vertex within 0.016° on all six captured arms. Decorative outflow uses wall-clock decorative seconds and freezes with pause (`sunController.ts:688-699`); tests pin 400 km/s crossing ratios, poll-stable XYZ, wrap curvature, enlarged-Sun start, and camera fill. `sunVisuals.solarWind.test.ts`: 19/19 passed.
- Live hole path: controller sends coronal holes to corona uniforms (`sunController.ts:761-777`), not to the wind layer. Wind colour and speed come from the nearest Parker arm’s `wind_speed_kms`. On the captured epoch, WSA is available on every arm; one arm is 554.8 km/s with `in_coronal_hole: true`. Backend fallback hole tests still assign 720 km/s inside an explicit equatorial hole (`test_solar_physics_model.py:193-234`).
- `solarWind.ts` Parker pitch `ψ = atan(Ω r sinθ / v)` and IMF `B_φ = −B_r Ω r sinθ / v` use `sinθ = cos(latitude)`. At 1 AU / 400 km/s the coded constants give 47.03°; at the pole the pitch is 0. Density `400/speed` keeps `n·v` constant. README.md:427 marks the module retained, not wired; grep of `src` finds no importer. Live tracers use longitude lag `Ω/v·Δr`, which is the inertial Parker construction and matches the backend arcs.
- Particle positions are z-up solar equatorial (`x = r cosφ cosλ`, `y = r cosφ sinλ`, `z = r sinφ`), matching `_vector_from_lat_lon`. The wind layer is parented to the unscaled Sun node, not the display-radius mesh.

UNCERTAINTIES
- `solarWind.ts` remains unwired, so these module defects were not treated as live: `Math.random` speeds; `generateWindProfile(..., 1)` divides by `numBands-1`; `solarWindSpeedWithHoles` tests latitude only (`abs(lat-cLat) < eLat`) and ignores `center_lon_rad` / `extent_lon_rad` (fixture equatorial hole at lon −89.9°, extent 9.7°, would paint a full latitude ring); `generateWindProfile` never calls `solarWindSpeedWithHoles`; IMF `Br` is always +5 nT; `OMEGA_SUN = 2.87e-6` is labelled 25.38 d but is 25.339 d (0.163% fast); header “800 km/s → 24°” vs formula 28.22°; `AU_M = 1.496e11` vs `149597870700`; `windDynamicPressure` uses ½ρv² (0.669 nPa at n=5 cm⁻³, 400 km/s) while the usual solar-wind ram formula ρv² is 1.338 nPa.
- Frontend `SOLAR_RADIUS_AU` uses 696,340 km; backend Parker arcs use 695,700 km (0.092%). Live wind `sourceAu` and drawn Parker vertices both multiply by the frontend radius, so the two layers stay together; lag at 3 AU differs by ~0.15° from a backend-AU reconstruction. December 17 already recorded the catalog/backend radius split.
- Wind fill and Parker fade use `camera.position` length, which equals Sun distance while the Sun node is at the origin. Catalog Sun orbit is null; this pass did not re-derive the worker world position.
- `onScaleChange` redraws Parker lines immediately (`sunController.ts:1029-1030`) and leaves wind radii to the next `update()`. The animation loop calls `sunCtrl.update` every frame (`main.ts:1665`), so the gap is one frame.
- Did not re-run the full browser page. Carry was measured on the controller graph with the captured fixture.

PRIOR SUN-RECORD OVERLAP
- solar-visuals-02 (`records/audits/2026-11-17-codebase-defects.md`): Parker lines and solar-wind tracers not carried with solar rotation. Still reproduces on this tree; current lines `sunController.ts:642` and `:810`. A21 filed the same live freeze this wave.
- solar-visuals-s5 / F-SOL-17: `solarWind.ts` still has zero importers. README.md:427 now states it is retained, not wired.
- 2026-12-19 sun-model review / `docs/prompts/sun-review-pr136/tracker.md`: Parker arcs frozen at the snapshot epoch. Still reproduces; wind tracers share that frozen frame, so arcs and tracers stay together and both lag PFSS/surface. The #143 ballistic-wind stack (`solarWindSource.ts`, WSA source grid) is not on this working tree.
- 2026-12-17 Sun review measured hole/open-mask IoU on the backend grid; that is not the unwired `solarWindSpeedWithHoles` helper.
- A23 treated unwired `solarWind.ts` issues as uncertainties, not live defects. This pass agrees, and independently re-checked the live wind layer.
