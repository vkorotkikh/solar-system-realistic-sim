# SUN08 / SUN-S2 / solarDisplayScale.ts and realistic/display radii through Parker/CME/corona

REVISION: working tree on 1c7da2f (dirty)

FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s2-surface.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/solarDisplayScale.ts
- src/frontend/features/solar/solarDisplayScale.test.ts
- src/frontend/features/solar/sunVisuals.ts (corona shell scale, loop/Parker/wind/eruption display mapping, corona `sunRadius` uniform)
- src/frontend/features/solar/solarFlares.ts (CME `coronalToDisplay` reach, scale updates)
- src/frontend/features/solar/solarFlareArcade.ts (`setArcadeScale` height compression)
- src/frontend/features/solar/solarMagnetics.ts (`coronalToDisplay` on PFSS/procedural lines)
- src/frontend/features/solar/solarFeatureBlending.ts (arc sampling, peak extent)
- src/frontend/features/solar/solarGeometryContract.ts (`length_unit: solar_radius`)
- src/frontend/features/solar/solarFrame.ts (length-preserving body/surface conversion)
- src/frontend/features/solar/solarPhysicsClient.ts (payload fields retained; radius unused)
- src/frontend/features/solar/solarFlares.test.ts
- src/frontend/features/solar/solarFlareArcade.test.ts
- src/frontend/features/solar/solarMagnetics.test.ts
- src/frontend/features/solar/sunVisuals.parkerSpiral.test.ts
- src/frontend/features/solar/sunVisuals.solarWind.test.ts
- src/frontend/features/solar/sunVisuals.corona.test.ts
- src/frontend/features/solar/sunVisuals.blendAlpha.test.ts
- src/sunController.ts (`getSunRadiusAu` consumers, `onScaleChange`, flare/Parker/wind/loop updates)
- src/sunController.scaleActivity.test.ts
- src/main.ts (`bodyBaseRadiusAu`, `applyScaleMode`, `getSunRadiusAu`)
- src/sim/catalog.ts (star display radius, perihelion cap, `realRadiusAu`)
- src/sim/catalogDisplay.test.ts
- src/data/planets.ts (`SUN.radiusKm`)
- src/constants.ts (`AU_KM`)
- backend/sim/solar_physics.py (`SOLAR_RADIUS_KM = 695_700`, Parker AU↔solar-radius conversion, feature arcs)
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json
- backend/tests/test_solar_physics_constants.py (backend radius oracle)
- docs/solar-rotation-and-display.md
- docs/solar-eruption-modeling.md
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- docs/prompts/sun-review-pr136/tracker.md
- records/audits/2026-12-29-team-codebase-eval-evidence/reports/a21.md
- records/audits/2026-12-29-team-codebase-eval-evidence/reports/a22.md

FINDINGS:

[P3] Parker arcs are drawn 0.092% outside the payload AU scale — src/frontend/features/solar/sunVisuals.ts:1810
Scenario: admit the captured JD 2451552 synthetic state (`backend/tests/fixtures/solar_frames/synthetic_state_2451552.json`). The payload publishes `solar_radius_km: 695700.0`, `solar_radius_au: 0.004650467260962158`, Parker `max_extent_au: 3.0` and `max_extent_solar_radii: 645.0964670116429`. Geometry frames declare `length_unit: solar_radius`. Live drawing does `array[base] = arc[p][0] * SOLAR_RADIUS_AU` with `SOLAR_RADIUS_AU = 696_340 / 149_597_870.7` (`solarDisplayScale.ts:5`, catalog `SUN.radiusKm`). The frontend never reads the payload radius (`solarPhysicsClient.ts` has no `solar_radius_*` consumer).
Expected: `sunVisuals.ts:1790-1791` says the heliosphere is drawn at true distances so the spiral crosses 1 AU at Earth's orbit; the payload 3.0 AU extent should land at 3.0 AU. Docs (`docs/solar-rotation-and-display.md:51`) likewise say the Parker spiral keeps physical AU distances.
Actual: fixture max vertex radius 645.096467 R_sun draws at 3.00275981 AU, 0.00276 AU beyond the payload 3.0 AU cap. A backend 1.0 AU radius reconstructed as `1 / 0.004650467260962158` solar radii draws at 1.00091994 AU, 0.000917 AU outside Earth's catalog semi-major axis 1.00000261 AU. The same catalog radius is used for solar-wind `sourceAu` (`sunVisuals.ts:1929`), so wind source radius is also 696,340 km while the backend source surface is 2.5 × 695,700 km. Surface-tied loops/CMEs/PFSS using the catalog photosphere remain consistent with the drawn Sun mesh; the miss is the heliosphere AU contract.
Reachability: live whenever an admitted Parker layer is drawn, at both realistic and enlarged scale (Parker ignores `coronalToDisplay` and always multiplies by `SOLAR_RADIUS_AU`). Owned test `solarDisplayScale.test.ts:39` builds a synthetic arc to 644.5 catalog radii and expects `644.5 * SOLAR_RADIUS_AU` (~3.0 catalog AU), so it does not see the payload 3.0 AU → 3.00276 AU drift.

CLEAN AREAS
- Live catalog radii on this dirty tree: realistic `696340/149597870.7 = 0.00465474539672041` AU; enlarged display radius after `applySunPerihelionDisplayConstraint` is `0.24599820128898311` AU (`catalogDisplay.test.ts:16-27`). Uncapped `sqrt(696340)*0.00045 = 0.375511` AU is not the live default. `getSunRadiusAu` uses `bodyBaseRadiusAu(sun)` (`main.ts:311`, `:401`). Default UI scale is enlarged (`index.html` checkbox unchecked).
- `coronalToDisplay` (`solarDisplayScale.ts:22-24`): realistic heights stay `r * R_sun`; enlarged (`sunRadiusAu > 2 * SOLAR_RADIUS_AU`) keeps 15% of height above the surface. Live 4.74 R_sun → 0.384003 AU at 0.245998 AU. Surface `r = 1` stays on the displayed photosphere. Threshold 2× is far from both live radii.
- Loops (`sunVisuals.ts:1692-1695`), eruptions (`:2043-2046`), PFSS/procedural magnetics (`solarMagnetics.ts:279`, `:379`), CME nose (`solarFlares.ts:252-254`), and arcade `uHeightScale` (`solarFlareArcade.ts:146`) all consume that mapping. Arcade compression is linear in `(r-1)`, so the r=2 scale factor matches `coronalToDisplay` at other heights. Frame conversion `solarVectorToBody` / surface-local is a rotation and preserves hypot.
- Parker clip `hypot * SOLAR_RADIUS_AU < sunRadiusAu * 1.05` (`sunVisuals.ts:1792`) and wind `innerAu = max(sourceAu, sunRadiusAu * 1.05)` (`:1932`) share the 5% stand-off. Realistic clip is 1.05 R_sun; live enlarged clip is ~55.49 R_sun / 0.258 AU. Fixture Parker source is 2.5 R_sun, so realistic drawing keeps the feet.
- CME shader reach is `uStartRadius + uVelocityAuPerSec * flashDuration = coronalToDisplay(peak)` (`solarFlares.ts:48-61`, `:250-254`). Scale changes call `setScale` even when `dt = 0` (`:277-279`). A22 already measured the 0.246 AU flash reaching 0.384006 AU; F-SOL-03 first-frame expiry did not reproduce.
- Corona shell is scaled to `4 * sunRadiusAu` (`sunVisuals.ts:1129`, `sunController.ts:586`, `:1009`). Docs mark this as an illustrative glow in displayed Sun radii, not a D3 coronal-height structure. Shader falloff divides impact by the photosphere `sunRadius` uniform (`sunVisuals.ts:474`, `:2126-2127`). Live enlarged outer bound is 0.984 AU.
- `onScaleChange` rebuilds magnetics, loops, Parker, corona, glow, chromosphere, transition region, and eruption base radius (`sunController.ts:1003-1031`). The per-frame `update` path rescales flares, wind, eruptions, and the corona uniform from the current `getSunRadiusAu()`.
- Preview fixture CME arc hypot exceeds `peak_extent_solar_radii` by at most 0.0085 R_sun; loop/plume midsamples stay outside r = 1. Not filed.
- Scale-related vitest on this tree: `solarDisplayScale.test.ts`, `solarFlares.test.ts`, `solarFlareArcade.test.ts`, `sunVisuals.parkerSpiral.test.ts`, `sunVisuals.solarWind.test.ts`, `catalogDisplay.test.ts` — 6 files, 57 tests, all passed.
- Historical display-scale bombs (Parker to 242 AU, 4.74 R_sun loop past Mars, CME lifetime negative at 0.3755 AU) do not reproduce: Parker uses physical `SOLAR_RADIUS_AU`, coronal heights use `coronalToDisplay`, CME lifetime is the decorative flash clock.

UNCERTAINTIES
- High/ultra fidelity CME lateral width was not resampled: project `uv run` / default Python lacked the backend import set (`astropy`/`numpy` via `sim/__init__.py`). Preview fixture deltas are <0.01 R_sun; a larger high-fidelity hypot-vs-peak gap is possible but unmeasured.
- `solarDisplayScale.test.ts:7` still comments that 0.3755 AU is the default display radius. Live catalog default is 0.245998 AU. The tests pass a radius argument, so this is a stale oracle comment rather than a live-path error. A21's clean-area note that the live catalog radius is 0.3755 AU does not match `createSolarSystemCatalog()` on this tree.
- No browser/WebGL capture. Corona 4× and Parker AU placement were checked from source, catalog oracles, and the captured payload.
- Parker/wind inertial freeze versus solar rotation is a frame defect reported by A21; this review did not re-open it as a scale defect.
- `onScaleChange` rebuilds loops with `buildSolarFeatureBlendView(220)` while `update` uses 480 (`sunController.ts:713`, `:1027`). Loop draw cap is 144, and the next frame restores 480. Not filed.

PRIOR SUN-RECORD OVERLAP
- `records/audits/2026-12-17-sun-model-cf6935d.md:30` already recorded catalog 696,340 km vs backend 695,700 km (0.092%). Re-verified on the live Parker multiply and the captured payload AU fields; still present. This pass files the heliosphere AU consequence.
- D3 mixed scale (Parker at true AU, 15% coronal heights) is implemented on loops, eruptions, magnetics, CME, and arcade. Historical 242 AU Parker / 1.77 AU loop extents do not reproduce.
- 2026-12-19 / `docs/prompts/sun-review-pr136/` scale notes were re-checked only where they touch radii; wind-speed and Parker-latitude findings are outside this squad's scale assignment.
- A22 CME reach at 0.246 AU matches this review's `coronalToDisplay(4.74, 0.245998) = 0.384003` AU.
- B025 perihelion cap is present on disk; live enlarged Sun is 0.246 AU, not the pre-cap 0.3755 AU still named in some tests and in A21.
