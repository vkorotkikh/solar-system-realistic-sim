SUN14 / SUN-S4 / Parker spiral in sunVisuals.ts radius scale and polarity colours
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s4-magnetics-wind.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/sunVisuals.ts (complete, 2185 lines; Parker draw/clear/ensure at 1483-1554 and 1751-1840)
- src/frontend/features/solar/sunVisuals.parkerSpiral.test.ts (complete)
- src/frontend/features/solar/solarDisplayScale.ts
- src/frontend/features/solar/solarDisplayScale.test.ts
- src/frontend/features/solar/solarGeometryContract.ts (parker admission; +Z north; solar_radius)
- src/frontend/features/solar/solarGeometryContract.test.ts (Parker group parent; PFSS radius uses SOLAR_RADIUS_AU)
- src/frontend/features/solar/solarFeatureBlending.ts (parker_spiral type)
- src/frontend/features/solar/solarPhysicsClient.ts (delivery merge of parker lines; no polarity check)
- src/frontend/features/solar/solarMagnetics.ts (PFSS polarity colour, for contrast)
- src/frontend/features/solar/solarMagnetics.test.ts (PFSS polarity-colour gate)
- src/sunController.ts (geometryStateFor parker, init/update/scale redraw, camera fade argument)
- src/main.ts (getSunRadiusAu, realistic-scale toggle)
- src/sim/catalog.ts, src/sim/solarSystemModel.ts (Sun radius; orbit null → origin)
- src/data/planets.ts, src/constants.ts (SUN.radiusKm 696340, AU_KM)
- src/frontend/features/solar/sunVisuals.solarWind.test.ts (arms carry polarity: 1; no colour assert)
- backend/sim/solar_physics.py (_build_parker_spiral, _vector_from_lat_lon, SOLAR_RADIUS_KM 695700)
- backend/sim/solar_frames.py (synthetic frame length_unit solar_radius, north +Z)
- backend/tests/test_solar_physics_constants.py (Parker AU conversion uses 695700 km)
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json (parker_spiral + solar_radius_*)
- docs/solar-rotation-and-display.md (Parker keeps physical AU; clip inside enlarged Sun)
- docs/history/development-improvements-through-2026-03.md (polarity-aware warm/cool encoding)
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- records/audits/2026-11-17-codebase-defects.md (solar-visuals-03)
- records/audits/2026-12-29-team-codebase-eval-evidence/reports/a21.md, a23.md (same-day overlap, re-checked)
- index.html (realistic-scale checkbox default off)

FINDINGS:
[P3] Parker solar-radius vertices are scaled with the catalog 696340 km Sun, so payload AU distances stretch by 0.092% — src/frontend/features/solar/sunVisuals.ts:1792,1810-1812
Scenario: admit the captured JD 2451552 synthetic state (`heliosphere.parker_spiral`, `length_unit: solar_radius`, payload `solar_radius_km: 695700`, `solar_radius_au: 0.004650467260962158`, `max_extent_au: 3.0`). Draw with `updateSunParkerSpiralFromPhysicsState`. Expected: a backend vertex at 1 AU lands at 1 AU so the spiral crosses Earth's orbit, and the outer vertex (`max_extent_solar_radii` 645.096467) lands at 3.0 AU, matching the comment at sunVisuals.ts:1790-1791 and docs/solar-rotation-and-display.md:51-52. Actual: the drawer multiplies every coordinate by catalog `SOLAR_RADIUS_AU = 696340/149597870.7` (`solarDisplayScale.ts:4-5`) and never reads the payload radius. Probe on the fixture: interpolated backend 1.000000 AU draws at 1.000920 AU (+137621 km); last vertex draws at 3.002760 AU. Same factor on every arm. The frontend tree has no reader of `solar_radius_au` / `solar_radius_km`. Reachability: live path whenever the parker layer is admitted (`sunController.ts:635-636,809,1029-1030`). Default enlarged scale still uses this catalog factor; only the inner clip uses display radius. `solarDisplayScale.test.ts:39` pins `644.5 * SOLAR_RADIUS_AU`, so the catalog conversion is what the suite protects. Impact is low at solar-system zoom (0.092%).

[P3] Parker polarity colours are untested; missing polarity is admitted and painted as the non-negative branch — src/frontend/features/solar/sunVisuals.ts:1824-1829, src/frontend/features/solar/sunVisuals.parkerSpiral.test.ts:15-44, src/frontend/features/solar/solarGeometryContract.ts:45-52,69
Scenario: live fixture arms alternate `polarity` +1 / −1 (`backend/sim/solar_physics.py:877`). Expected: + and − arms keep distinct warm/cool colours, and a polarity-sign invert fails a test, as PFSS open-line colour now does (`solarMagnetics.test.ts:90-131`). Actual live draw: polarity +1 is cool (spiral-00 RGB 0.460, 0.582, 0.797); polarity −1 is warm (spiral-01 RGB 0.810, 0.592, 0.453). `Number(undefined)` is NaN and `NaN < 0` is false, so a line with no `polarity` takes the cool branch. Probe: deleting `polarity` from all six fixture lines painted every arm cool. Parker admission only checks `arcs(...)`; `arcs` never requires `polarity`. `sunVisuals.parkerSpiral.test.ts` checks north-south z / `source_lat_deg` only. No solar vitest reads Parker `LineBasicMaterial.color`. Swapping the two `setRGB` branches, or flipping `polarity < 0`, would leave `sunVisuals.parkerSpiral.test.ts` and `solarDisplayScale.test.ts` green (13 tests passed this run). Reachability: live colours follow payload sign today; the missing-field path needs a payload that still passes arc admission. The shipped backend always writes `polarity`.

CLEAN AREAS
- D3 radius scale. Vertices stay in solar radii until multiplied by physical `SOLAR_RADIUS_AU`, not by display `sunRadiusAu`. The old 242 AU enlarged spiral (645 R_sun × 0.3755 AU) does not reproduce. Fixture outer radius drawn 3.002760 AU at both realistic `SOLAR_RADIUS_AU` and enlarged 0.3755 AU. `solarDisplayScale.test.ts` passed.
- Enlarged clip. Condition `hypot * SOLAR_RADIUS_AU < sunRadiusAu * 1.05` (`sunVisuals.ts:1792`). Default display Sun 0.3755 AU: clip threshold 0.394275 AU; fixture keeps 36/48 points; first kept radius 0.424784 AU. Realistic scale: source 2.5 R_sun draws at 0.011637 AU, outside the 1.05 R_sun clip; all 48 points kept.
- North-south. Backend `_vector_from_lat_lon` is +Z north. Fixture first-vertex latitudes match `source_lat_deg` (spiral-00 22.808° vs 22.8°). `sunVisuals.parkerSpiral.test.ts` passed. Live group is tagged `SOLAR_EQUATORIAL_J2000` (`sunController.ts:634`); drawer copies payload xyz unchanged.
- Live polarity colours on the captured payload are distinct and follow sign: three +1 cool arms, three −1 warm arms. Wind speed only modulates within that family (`slowWindFactor`); R>B vs B>R stays polarity-stable across the fixture speeds 365–555 km/s.
- Controller wiring. `geometryStateFor('parker')` returns the admitted snapshot or null. Null hides existing lines. `maxLines=6`, `maxPoints=120` covers backend `spiral_points` 48/64/80/96. Scale changes redraw Parker (`sunController.ts:1029-1030`).
- Camera fade uses `camera.position` length. Sun `orbit: null` and parentless world position stay at the origin (`solarSystemModel.ts:120-142`), so that length is heliocentric. Probe: camera at 0.2 AU hides all six lines; camera at 3 AU draws them.
- Owned files `sunVisuals.ts` and `sunVisuals.parkerSpiral.test.ts` match HEAD 1c7da2f (`git diff` empty). Working tree dirt is elsewhere.
- Vitest this run: `sunVisuals.parkerSpiral.test.ts` + `solarDisplayScale.test.ts`, 13 passed.

UNCERTAINTIES
- Backend Parker `polarity` is `1.0 if i % 2 == 0 else -1.0`, not footpoint B·r. Warm/cool therefore marks alternating arms. PFSS open lines use outward/inward field sign and a different palette. No live legend states which Parker colour is toward or away. This review treated payload-sign colouring as the frontend contract.
- 696340 km (catalog / drawn photosphere) vs 695700 km (IAU 2015 backend) is a declared constant split also used by PFSS placement (`solarGeometryContract.test.ts:136`). Mapping 1 payload solar radius onto 1 drawn photosphere radius is consistent with the catalog Sun; mapping payload AU onto scene AU is what the Parker comment claims. P3 records the AU stretch, not a second photosphere radius.
- Did not browser-render the warm/cool lines. Colour numbers are Three.js `LineBasicMaterial.color` after the live updater.
- Parker/wind freeze versus PFSS carry is a controller finding already filed by A21 (`sunController.ts:634,809-810`); not re-opened as a sunVisuals drawer defect.
- Backend arcs re-evaluate latitude along the spiral (`solar_physics.py:885`); frontend draws those vertices as given. Latitude wander is backend geometry, not a radius or colour bug in the drawer.
- `solarDisplayScale.ts:12-13` still says the default Sun is 0.246 AU / 53×; live catalog display radius is 0.3755 AU. Parker clip uses the radius argument, so this is a stale comment.

PRIOR SUN-RECORD OVERLAP
- 2026-12-17 sun-model review and `docs/prompts/sun-model/tracker.md`: catalog 696340 vs backend 695700 (0.092%); field note that 3 AU maps to 3.00276 AU on the drawn curves. Re-measured on the JD 2451552 fixture; still true on this tree.
- 2026-12-19 upgrade review / pr136 wind: Parker arcs frozen at snapshot epoch; arcs wander 22–44° in latitude. Freeze is controller-side (A21 reconfirmed). Latitude wander is backend; drawer copies payload z.
- 2026-11-17 solar-visuals-03: north-south Parker mirror left the suite green. Current `sunVisuals.parkerSpiral.test.ts` now pins +Z / `source_lat_deg` and passed. The same record's PFSS polarity-colour gate exists; Parker polarity colour still has no equivalent test.
- F-SOL-13 / R1018 / R2085 / R2298: Parker × display radius → 242 AU. Does not reproduce; D3 true-AU draw is live and tested.
- A21 (same day): Parker true-AU clip noted clean; freeze filed as P1. A23: parkerSpiral north-south test passed. Neither measured the 0.092% AU stretch or Parker polarity RGB.
- SVIS-047: earlier “backend Rsun 695700 vs catalog 696340” marked not reproducible as a titled defect without declared semantics. This pass records the live Parker AU consequence with fixture numbers.
