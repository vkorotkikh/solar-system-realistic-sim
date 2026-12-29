SUN07 / SUN-S2 / solarFrame.ts, solarGeometryContract.ts, Y-up vs Z-up
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s2-surface.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/solarFrame.ts (complete)
- src/frontend/features/solar/solarGeometryContract.ts (complete)
- src/frontend/features/solar/sunVisuals.frames.test.ts (complete)
- src/sunController.frameReview.test.ts (complete)
- src/frontend/features/solar/solarFrame.test.ts
- src/frontend/features/solar/solarGeometryContract.test.ts
- src/sunController.ts (frame init/update, Parker/wind/PFSS/loops/eruptions/flares)
- src/main.ts (Sun spin ownership, animation order)
- src/frontend/features/solar/sunVisuals.ts (surface/corona Y-up shaders, Parker vertices, wind XYZ, loops, eruptions, chromosphere)
- src/frontend/features/solar/solarFlares.ts (flare −Z longitude, J2000 ejecta parent)
- src/frontend/features/solar/solarFlares.test.ts (launch/co-rotation oracle)
- src/frontend/features/solar/solarMagnetics.ts (PFSS/analytic Z-up traces)
- src/frontend/features/solar/sunVisuals.parkerSpiral.test.ts
- src/frontend/features/solar/sunVisuals.solarWind.test.ts
- src/frontend/features/solar/solarPhysicsClient.ts (hybrid forcing, schema v2)
- src/frontend/app/sceneSetup.ts (camera.up = +Z)
- backend/sim/solar_frames.py
- backend/sim/solar_physics.py (`_vector_from_lat_lon`, Parker, holes, geometry_frames)
- backend/tests/test_solar_physics_constants.py (Parker footpoint co-rotation)
- backend/tests/fixtures/solar_frames/cspice_solar_frame.json
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- docs/prompts/sun-review-pr136/tracker.md
- records/audits/2026-12-29-team-codebase-eval-evidence/reports/a21.md (overlap only)

FINDINGS:

[P1] Parker spiral and solar-wind groups stay in the frozen J2000 frame while the Sun turns — src/sunController.ts:634,642,809-810
Scenario: admit the captured JD 2451552 synthetic state on the production controller at realistic radius, draw the snapshot epoch, then advance the clock by 1 day and by 10 days with no new snapshot. `applySolarGeometryFrame` is documented to carry a snapshot with the Sun's rigid rotation until it is replaced (`solarFrame.ts:87-94`). PFSS uses that carry every frame (`sunController.ts:794`). Parker and wind are oriented once at init with `SOLAR_EQUATORIAL_J2000` and no `carryToJdTdb`; `update()` rewrites vertices and particles but never re-applies the frame. Expected: already-evolved frozen-frame Parker vertices and wind tracers co-rotate with the IAU surface, matching backend footpoints (`backend/tests/test_solar_physics_constants.py:67-74`, sidereal advance of `atan2(y, x)` after +1 d) and matching PFSS. Actual, live controller probe: at the snapshot epoch the first Parker vertex matches the CSPICE frozen transform to 3.3e-10 AU. After +1 d the Parker quaternion is unchanged, the first Parker world position is unchanged (longitude delta 0°), PFSS longitude advances 14.1844°, and the uncarried Parker footpoint sits 0.002649 AU from the pose obtained by rotating the epoch footpoint 14.1844° about the solar pole. After +10 d Parker is still unmoved while the surface meridian turns 141.844°. Wind-layer quaternion is likewise unchanged. Reachability: live path whenever the Parker layer is admitted and the clock moves. A 30 s physics poll at 1/24 d/s is about 1.25 d (~18°); at 1 d/s a poll is 30 d. The H2.7 lag window can keep a snapshot drawn for at least 30 simulated days. A replacement snapshot whose epoch matches the clock places new already-evolved vertices correctly in the frozen frame, then the slip resumes on the next clock advance. `sunController.frameReview.test.ts` asserts that PFSS, loops, and eruptions stay on the turning surface and never mentions Parker or wind. `applySolarGeometryFrame(..., snapshotEpoch, displayJd)` on a dummy frozen group does produce the missing 14.1844° carry, so the helper is sufficient and the controller simply does not call it for these two layers.

CLEAN AREAS
- `solarFrame.ts` IAU_SUN and SOLAR_EQUATORIAL_J2000 matrices match every CSPICE N0067 sample in `cspice_solar_frame.json` to <2e-10. The frozen equatorial matrix is epoch-independent. Surface +Y maps onto the IAU pole. `SURFACE_LOCAL_TO_BODY` / `solarVectorToSurfaceLocal` is the Y-up ↔ Z-up swap `(x, y, z)_body → (x, z, −y)_local`. Pre-J2000 and non-finite epochs fail closed.
- Live graph: `main.ts` skips catalog spin for the Sun; `sunController.updateSurfaceFrame` owns `solarSurfaceToEclipticMatrix(jd)`. Surface, corona, chromosphere, spots, holes, and flare sprites/arcades use +Y north on the spin group. Loops, eruptions, PFSS, analytic field lines, Parker, and wind use Z-up with explicit frame matrices. Geometry-contract tests place accepted layers without double spin at display epochs 2451545, 2451552, and 2461326.24.
- Admission fails closed: only `SOLAR_EQUATORIAL_J2000` / `IAU_SUN_AT_J2000` / `north_axis: +Z` / already-evolved synthetic tags are accepted. `+Y` north, left-handed, body-fixed, observed, and IAU_SUN tags are rejected. Features are converted with the payload epoch, not the display epoch (historical B008 does not reproduce). Spots use shader `atan2(z, x)`; holes use the same +Z longitude after conversion; flares keep −Z longitude and `solarFlareParamsInSurfaceFrame` negates into the shader.
- Backend synthetic vectors are Z-up (`_vector_from_lat_lon`: z = sin lat). Parker vertices are copied as XYZ under the frozen group and match source latitude in `sunVisuals.parkerSpiral.test.ts`. Wind tracers use `atan2(y, x)` and Z-up `(r cos lat cos lon, r cos lat sin lon, r sin lat)`.
- Owned tests: `solarFrame.test.ts`, `solarGeometryContract.test.ts`, `sunVisuals.frames.test.ts`, `sunController.frameReview.test.ts`, and `sunVisuals.parkerSpiral.test.ts` — 125 passed. `sunVisuals.frames.test.ts` is a view-space μ / Wilson / spicule test (B032), not a body-frame test; body-frame CSPICE coverage lives in `solarFrame.test.ts` and `solarGeometryContract.test.ts`.
- Dirty-tree delta on `sunController.ts` / `sunController.frameReview.test.ts` is refresh cadence and wall-clock retry, not frame math.

UNCERTAINTIES
- Parker/wind camera fade uses `camera.position` length, which equals Sun distance only while the Sun node is at the origin. Not re-derived here.
- Carry of the whole Parker spiral, including the 1 AU arms, is the co-rotating steady-wind picture and matches PFSS snapshot carry. Whether outer arms should instead stay inertial between polls is a display-policy question; leaving them frozen while the photosphere turns is still wrong at the footpoints.
- Backend Parker phase uses 25.38 d (360/25.38 ≈ 14.184397°/d) versus IAU 14.1844°/d. The difference is ~3e-6 °/d and was not treated as a frame defect.
- Analytic `computeMagneticField` returns `+Y` at r < 1e-4 (`solarMagnetics.ts:132`). Traces start near r = 1, so that Y-up fallback was not shown on the live path.

PRIOR SUN-RECORD OVERLAP
- 2026-12-19 sun-model review / `docs/prompts/sun-review-pr136/tracker.md`: Parker arcs frozen at the snapshot epoch while tracers then extrapolated JD rotation (arcs and tracers 18° apart after one poll). Re-checked: tracers no longer extrapolate JD; arcs and tracers now share the frozen frame, stay together, and both lag the turning surface and PFSS.
- A21 (`reports/a21.md`) reported the same Parker/wind freeze as P1. Independently reproduced on the live controller with the numbers above.
- Historical R0019 / SCN-042 Y-up vs Z-up mix-up: current surface +Y, backend +Z, and CSPICE oracles agree. The September 2026 pole-on-equator failure does not reproduce.
- B008 (convert with display epoch, features stuck in inertial space): current conversion uses payload `context.jdTdb`; co-rotation tests pass.
