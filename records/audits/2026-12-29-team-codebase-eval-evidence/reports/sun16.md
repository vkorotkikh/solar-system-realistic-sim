SUN16 / SUN-S4 / coronal holes / WSA consumer path in sunController and solarFeatureBlending; hole lat/lon vs mesh
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s4-magnetics-wind.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/sunController.ts (complete, 1192 lines; dirty vs HEAD: monotonic refresh/observation cadence only)
- src/frontend/features/solar/solarFeatureBlending.ts (complete, 552 lines; git clean)
- src/frontend/features/solar/solarFeatureBlending.test.ts
- src/frontend/features/solar/solarGeometryContract.ts (admission, solarHolesInSurfaceFrame)
- src/frontend/features/solar/solarGeometryContract.test.ts
- src/frontend/features/solar/solarFrame.ts (payload-epoch body/surface conversion, surface +Y north)
- src/frontend/features/solar/sunVisuals.ts (corona hole shader, uniform upload, hole blend, Parker/wind WSA speed consumers)
- src/frontend/features/solar/sunVisuals.corona.test.ts
- src/frontend/features/solar/sunVisuals.snapshotBlend.test.ts
- src/frontend/features/solar/solarPhysicsClient.ts (coronal_holes payload fields)
- src/frontend/features/solar/solarWind.ts (solarWindSpeedWithHoles; call-site search)
- src/sunController.frameReview.test.ts (hole glide/clear; no Parker carry assertion)
- src/sunController.test.ts (Parker mock payload)
- src/main.ts (initSunVisuals, sun spin ownership)
- src/data/planets.ts (Sun has no rotationPhaseDeg)
- backend/sim/solar_physics.py (_synthetic_coronal_holes, Parker WSA/hole fallback, geometry_frames)
- backend/sim/solar_time.py (14.1844 deg/day)
- backend/sim/pfss_magnetogram.py (WSA lon lookup, _unit_vectors)
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json (holes + WSA line speeds)
- backend/tests/fixtures/solar_frames/cspice_solar_frame.json
- docs/adr/0007-wsa-magnetogram-projection.md
- docs/prompts/sun-review-pr136/wind.md
- records/audits/2026-12-17-sun-model-cf6935d.md and wind.json
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- node_modules/three/src/geometries/SphereGeometry.js (UV vs object-space normal)

FINDINGS:

[P1] Polar coronal holes leave a bright sector at the pole — src/frontend/features/solar/sunVisuals.ts:530
Scenario: live synthetic path admits backend holes; controller converts them and uploads extents unchanged (`sunController.ts:761-772`, `sunVisuals.ts:2162-2170`). Backend polar holes use `center_lat=±72°`, `extent_lon=π` with the comment “wrap around full longitude at poles” (`backend/sim/solar_physics.py:714-721`). Expected: an axisymmetric polar cap, dimmed at every longitude of the pole. Actual: the corona shader treats the hole as a lon/lat rectangle and fades from 65% of each extent (`sunVisuals.ts:530-536`). Live generator at activity 0.20 (`extent_lat=30.10°`): pole mask min/max/mean = 0.000/1.000/0.825; only 82.5% of pole longitudes have mask > 0.5; the antipodal meridian of the converted centre has mask 0, so corona alpha stays undimmed there. Fixture JD 2451552 polar hole after conversion (`lon=1.733`, `extent_lon=3.1416`, `extent_lat=0.42`): pole mask at the centre longitude is 0.809 and at the antipode is ~0. Procedural polar holes are eased off while backend holes are drawn (`sunController.ts:780-783`; live probe `proceduralHoleWeight=0`), so the gap is not filled. Reachability: every admitted synthetic snapshot with polar holes, including solar minimum. Equatorial hole centres still dim fully (fixture equatorial centre mask 1, two extents away mask 0). Corona hole tests cover compact equatorial holes and the longitude seam, not polar wrap (`sunVisuals.corona.test.ts:167-210`).

[P1] WSA Parker arms and wind tracers stay frozen while coronal holes co-rotate with the mesh — src/sunController.ts:634
Scenario: admit the captured JD 2451552 state on the production controller (all six layers, including `parker` and `coronal_holes`), finish the 1.5 s hole blend, then advance the clock +1 day with the same snapshot. Expected: already-evolved SOLAR_EQUATORIAL_J2000 Parker vertices and wind tracers, which carry per-line `wind_speed_kms` from the WSA-inspired map (`backend/sim/solar_physics.py:828-841`; fixture speeds 442.7 / 365.0 / 554.8 / 378.3 / 382.8 / 414.8 km/s, all `wsa_available: true`), are carried with the Sun’s rigid 14.1844°/day rotation, matching PFSS (`applySolarGeometryFrame(..., snapshotEpoch, displayJd)` at `sunController.ts:794`) and matching co-rotating holes on the spin mesh. Actual: `initSunVisuals` orients `sun-parker-spiral` and `sun-solar-wind` once (`:634`, `:642`); `update()` redraws arcs and particles (`:809-810`) and never re-applies the frame or `carryToJdTdb`. Live probe: after +1 d the equatorial hole world direction turns 12.757° with the mesh (carry error 1.7e-16; surface-frame uniforms unchanged), PFSS sample turns 11.902°, Parker footpoint turn is 0°, Parker and wind quaternions are unchanged, Parker footpoint world delta is 0 AU. Hole-to-Parker angle changes from 171.13° to 174.48°. `solarFeatureBlending.ts` never sees Parker/WSA lines. Reachability: live path whenever a Parker layer is admitted and the clock runs. Default poll is 30 s; at 1 d/s that is 30 d of slip. Pause holds JD, so slip starts as soon as the clock moves. A new snapshot whose epoch matches the clock places already-evolved vertices correctly in the frozen equatorial frame, then slip resumes. `sunController.frameReview.test.ts` checks hole longitude glide and does not assert Parker/wind carry.

CLEAN AREAS
- Hole lat/lon reconstruction matches the backend Z-up convention `_vector_from_lat_lon` (`solar_physics.py:80-86`) and the corona/spot shader convention lon=`atan(n.z,n.x)`, lat=`asin(n.y)` (`sunVisuals.ts:199`, `:525-526`). `solarHolesInSurfaceFrame` rebuilds the inertial vector, converts with the admitted payload epoch, and writes surface lon/lat (`solarGeometryContract.ts:126-136`).
- Hole centres land on the spinning mesh. Independent CSPICE carry of the fixture holes: max world error 2.8e-16 at JD 2451552, 1.1e-16 at +8 d, 1.0e-13 at JD 2461326.24. Live controller probe: converted equatorial hole uniforms equal the drawn Vector4 after blend (`lon=-2.98153`, `lat=-0.4514`, extents `0.1701/0.1076`); +1 d world position matches `solarSurfaceToEclipticMatrix` carry to 1.7e-16. Skipping conversion would miss the mesh by 71.5°. B008 (convert with the display epoch, then spin again) does not reproduce: a display-epoch conversion sits on the inertial direction (error 4.8e-16) and 1.50 away from the co-rotated direction.
- Conversion uses `context.jdTdb` (payload epoch), not the display clock. Extents stay in radians; a polar-axis longitude shift plus the Z-up→+Y-north remap preserves lon/lat half-widths, and the shader’s `abs(dLon)` is sign-invariant. Snapshot copies are not mutated (`solarGeometryContract.test.ts:170-187`).
- Coronal-hole admission fails closed unless `source === 'synthetic'` and every hole has finite lat/lon/extents (`solarGeometryContract.ts:70-77`). Contradictory sources drop only that layer (`sunController.frameReview.test.ts:48-53`). Unadmitted holes leave `solarHolesInSurfaceFrame` undefined and the corona on the procedural branch.
- Corona is a child of the spin group (`sunController.ts:587-588`); `updateSurfaceFrame` orients that group with `solarSurfaceToEclipticMatrix` and locks child quaternions (`:312-319`). Hole uniforms stay in surface-local coordinates while the mesh turns. Closest-approach sampling uses object-space normals, so Three.js SphereGeometry UVs (u=0 at −X) do not place the holes.
- Hole snapshot blend uses decorative time, shortest-path longitude, and canonical [−π, π] centres (`sunVisuals.ts:745-748`, `:823-838`). Glide and clear/arrival procedural-weight tests passed. Pause/reduced motion snap (`skipBlend`).
- WSA consumer wiring: controller passes the admitted Parker payload through to spiral and wind (`sunController.ts:809-810`). Speeds are scalars on the lines; `_wsa_result` is stripped server-side. `solarFeatureBlending.ts` blends body-frame loop/CME arcs only. `solarWindSpeedWithHoles` has no caller; live wind uses line `wind_speed_kms`.
- `solarFeatureBlending.ts` unknown-activity handling, spherical cross-fade, and density-weighted emission tests passed. Controller feature blend uses decorative `nowMs` (`sunController.ts:329-336`). Backend `maxFeatures` 180 sits under the 220/480 blend caps.
- Focused tests: `solarGeometryContract.test.ts`, `solarFeatureBlending.test.ts`, `sunVisuals.corona.test.ts`, `sunVisuals.snapshotBlend.test.ts`, `sunController.frameReview.test.ts` — 137 passed.

UNCERTAINTIES
- Live polar `extent_lat = 35°×(1−0.7×activity)` drops the pole out of the latitude band once activity ≳ 0.694 (pole is 18° from the 72° centre). At activity 0.70 the pole mask is 0 at every longitude. That is the backend shrinking polar holes (`solar_physics.py:713-716`); this pass did not treat the 72° centre as a frontend placement error.
- Fixture polar `extent_lat=0.42` rad puts the pole already in the shader fade even at the centre longitude (mask 0.809). Live solar-min extents are larger, so that extra polar fade is fixture/activity dependent; the antipodal longitude gap is not.
- Observation textures use `sun_surface_uv_v1` on mesh UVs (`sunVisuals.ts:297-300`). Hole placement vs AIA imagery was not re-projected; holes follow object-space normals, not UVs.
- 2017 wind.json Jaccard of open mask vs hole extents (0.937 in 2019, collapsing later) was not re-measured. Live corona holes remain the synthetic templates, not the PFSS open mask (`solar_physics.py:997-1000`).
- Hole admission does not range-check lat/lon or require positive extents. Live synthetic holes stay in range.
- `Math.asin(local.y)` is unclamped (`solarGeometryContract.ts:135`). Fixture |local.y| ≤ 0.951; a future |y|>1 would NaN and `Number(NaN)||0` would park the hole at lon/lat 0 (`sunVisuals.ts:2166-2167`).

PRIOR SUN-RECORD OVERLAP
- B008 / issue-register: holes converted with the display epoch then spun again. Re-checked on this tree; conversion uses the payload epoch and the live mesh carry matches CSPICE. Does not reproduce.
- 2026-12-17 sun-model review: “Feed the same open/closed/unknown mask to the corona.” Live controller still draws synthetic hole lat/lon boxes, not the WSA/PFSS open mask. Re-checked as current consumer behaviour; IoU numbers were not recomputed.
- 2026-12-19 upgrade review / A21 same-day report: Parker/wind freeze while the Sun turns. Independently reproduced on the live controller; holes co-rotate, WSA arms do not. A21 already filed the Parker/wind half; this report adds the hole-versus-WSA-arm slip measurement.
- `docs/prompts/sun-review-pr136/wind.md` asks for WSA speed law and tracer kinematics; those live in backend/`solarWind.ts` (SUN15). This pass only checked that the controller delivers Parker `wind_speed_kms` and that hole placement on the mesh is independent of that freeze until the clock moves.
- SOL-HOLE-RESEED / P037: backend equatorial holes now rotate rigidly from J2000 at 14.1844°/day (`solar_physics.py:737`). Frontend phase removal uses the same rate (`solarFrame.ts:12`). Equatorial hole centres co-rotate on the mesh in the +1 d probe.
