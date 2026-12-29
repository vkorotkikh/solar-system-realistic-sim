SUN05 / SUN-S2 / sunspot umbra/penumbra/Wilson/faculae and updateSunspotUniforms
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s2-surface.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/sunVisuals.ts
- src/frontend/features/solar/sunVisuals.sunspots.test.ts
- src/frontend/features/solar/sunVisuals.reorder.test.ts
- src/frontend/features/solar/sunVisuals.snapshotBlend.test.ts
- src/frontend/features/solar/sunVisuals.frames.test.ts
- src/frontend/features/solar/sunVisuals.granulation.test.ts
- src/frontend/features/solar/solarGeometryContract.ts
- src/frontend/features/solar/solarGeometryContract.test.ts
- src/frontend/features/solar/solarFrame.ts
- src/frontend/features/solar/solarRotation.ts
- src/frontend/features/solar/solarFeatureBlending.ts
- src/sunController.ts
- src/sunController.test.ts
- src/sunController.frameReview.test.ts
- tests/browser/solar-disc.spec.ts
- backend/sim/solar_physics.py
- backend/sim/solar_active_regions.py
- backend/server.py
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json
- docs/solar-rotation-and-display.md
- docs/articles/inside-the-sun/index.html
- docs/prompts/sun-review-pr136/optics.md
- docs/prompts/sun-review-pr136/tracker.md
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- node_modules/three/src/geometries/SphereGeometry.js

FINDINGS:
[P2] Admitted backend spots fill all eight groups at cycle minimum — src/frontend/features/solar/sunVisuals.ts:688
Scenario: live controller path `sunController.ts:758` converts an admitted spots-frame snapshot and `updateSunspotUniforms` (`sunVisuals.ts:706-710`) writes every ranked physics group, ignoring `targetCount = min(8, activity*7+1)` which only limits synthetic fill (`:715-717`). Expected: spot-group count follows the cycle, with few groups near minimum. Actual: in-process `SolarCoronaPhysicsModel(seed=17, base_tube_count=540)` as constructed in `backend/server.py:979`, sampled at high fidelity with the controller cap `maxFeatures: 180`, yields 90 live regions / 41 drawable groups / 8 drawn groups at JD 2458820.5 (2019-12-01, activity 0.125). A 3-day scan of cycle 25 never drew fewer than 8 groups (minimum drawable groups in the 180-feature list: 21). Each drawn group has intensity at least 0.22 (`sunVisuals.ts:670`). Reachability: any frame with a validated spots layer. Fallback without backend geometry draws about two groups at the same date.

[P2] Fallback spot latitudes invert the butterfly and stay near the equator at cycle start — src/frontend/features/solar/sunVisuals.ts:728
Scenario: no admitted spots frame, so `updateSunspotUniforms` builds synthetic groups with `maxLat = 0.05 + activity * 0.55` and `|lat|` in `[0.3, 1.0] * maxLat`. Expected: Spörer's law, emergence near 25–35° at cycle start, migrating toward the equator. Actual: `fallbackSolarActivityFromJulianDate` at cycle-25 start JD 2458849.5 is 0.127, so the latitude band is 2.06–6.87°. At the cycle peak JD ≈ 2460626.9, activity 0.930, the band is 9.65–32.16°. Latitude therefore rises with activity. On 2019-12-01 the fallback band is 2.04–6.80°. Reachability: startup before the first snapshot, failed or revoked spots-frame admission (`sunController.test.ts` expects `updateSunspotUniforms(..., undefined)`), and H2.7 clears.

[P3] `wilsonFactor` shrinks the spot with μ and is not the Wilson depression — src/frontend/features/solar/sunVisuals.ts:205
Scenario: any visible spot away from disc centre. `wilsonFactor = 0.65 + 0.35 * mu` scales the angular radius used for umbra, penumbra and faculae. Expected Wilson geometry: a ~500–700 km photospheric depression that narrows the disc-centre-side penumbra and shifts the umbra. Actual: isotropic size change, up to 35% at the limb, on top of projection foreshortening; `mu` is the fragment μ (`:263`), so the scale also varies across a limb group. `sunVisuals.frames.test.ts:77` only checks that this line consumes view-space μ. Reachability: every drawn spot with μ < 1.

[P3] Facular contrast keeps rising to the limb and exceeds observed continuum levels — src/frontend/features/solar/sunVisuals.ts:230
Scenario: zoomed-in fragment in a spot's facular skirt (`pixel` small enough to pass the `0.005–0.012` fade). `facula = 0.43 * (1 - mu) * patches * ...`. Expected: continuum facular contrast of a few to ~10%, peaking around μ ≈ 0.2–0.4 and turning down at the limb. Actual: 0 at μ = 1, 0.258 at μ = 0.4, 0.344 at μ = 0.2, 0.43 at μ = 0, with no turnover. Reachability: live surface shader whenever a spot is drawn and the footprint is resolved. `solar-disc.spec.ts:19` only requires a faculae metric > 10.

[P3] Umbra and penumbra plateaus sit darker than quiet-Sun ratios — src/frontend/features/solar/sunVisuals.ts:224
Scenario: resolved spot, granulation suppressed by `spotDark`. `core = 0.064 + 0.10 * r + ...` and `streaks = 0.32 + 0.42 * r + 0.47 * fibrils + 0.15 * edgeNoise`. Expected: umbra typically ~0.1–0.2 of quiet Sun; penumbra ~0.75. Actual: core 0.064 at r = 0 and 0.074 at r = 0.1 before noise; streaks 0.551–0.677 across r = 0.55–0.85 with fibrils and edge noise zeroed. Reachability: live close-up of any spot. No unit test reads these levels; `solar-disc.spec.ts:18` only requires spotDepth > 70.

[P3] `combineSpotContrast` drops a facula when a neighbour is even slightly below 1 — src/frontend/features/solar/sunVisuals.ts:186
Scenario: overlapping sub-spots or groups. The combiner returns `min(a,b)` whenever `min(a,b) < 1`, otherwise `max(a,b)`. Expected: a bright facula (> 1) remains visible unless a darker umbra/penumbra occupies the same fragment. Actual: contrast 1.04 combined with 0.999 yields 0.999, while 1.04 combined with 1.0 yields 1.04. Reachability: any fragment where one group's facular skirt overlaps another group's weak outer penumbra. Empty slots return 1.0 and do not trigger the cut.

[P3] Pattern-seed hash collisions alias distinct drawn groups — src/frontend/features/solar/sunVisuals.ts:1534
Scenario: `stableHash01` maps `solarRegionInstance` IDs into 10,000 buckets; `blendSunspotUniforms` matches groups by that seed (`:777`); the shader also uses the seed as the sub-spot layout key (`:250-252`). Expected: distinct live region instances keep distinct pattern seeds. Actual: sampling the live 540-tube model at high fidelity / 180 features every 3 days across cycle 25 found two epochs where two of the eight drawn groups share a seed: JD 2460685.5 (`ar-109@2460670.6246680818` and `ar-033@2460664.1492268415`, hash 0.6113) and JD 2460859.5 (`ar-086@2460837.4267456774` and `ar-111@2460840.194343166`, hash 0.2845). Both pairs survive Float32 uniform storage. During the 1.5 s snapshot blend the matcher can attach the wrong previous group; while both remain drawn they also share the same sub-spot offsets and sizes. Reachability: those display dates on the live spots path. `sunVisuals.sunspots.test.ts` checks identity across longitude and score reorder, not hash uniqueness.

[P3] Sunspot tests do not pin umbra, penumbra, Wilson, faculae, latitude, or hash identity — src/frontend/features/solar/sunVisuals.sunspots.test.ts:29
Scenario: mutate core 0.064 → 0.45, streaks +0.30, faculae `0.43*(1-mu)` → `0.43*mu`, fallback `maxLat` independent of the butterfly, or `stableHash01` collisions. Expected: owned tests fail. Actual: `sunVisuals.sunspots.test.ts` covers pattern-seed stability, hash-input text, slot reorder, synthetic drift, activity-threshold continuity, and a missing `sunspotPatternSeeds` uniform. `sunVisuals.frames.test.ts` checks Wilson μ operand space only. `tests/browser/solar-disc.spec.ts` uses loose spotDepth/faculae floors. The six sunspot/reorder/blend/frames files run here: 21 tests passed. `sunVisuals.reorder.test.ts` exercises coronal snapshot line/particle identity, not sunspot slots. Reachability: CI on the current tree.

CLEAN AREAS
- Surface-frame conversion (`solarFeaturesInSurfaceFrame`) plus shader `atan2(z, x)` / `asin(y)` and `spotDir = (cos lat cos lon, sin lat, cos lat sin lon)` agree on +Y north. Physics-driven seeds stay in that frame; the spin group carries IAU rotation.
- Fallback longitude drift uses the Snodgrass tuple, subtracts under positive body rotation, and converts decorative `timeSec` with the same `SURFACE_TIME_SCALE * ROTATION_DAYS_PER_SHADER_SECOND` that `updateSunMaterialUniforms` applies to the shader `time` uniform (`sunVisuals.ts:734`, `:2110`, `:273`). Docs state that procedural spots follow the texture clock and backend features follow JDTDB.
- Pattern seeds stay fixed while a region's longitude changes; synthetic seeds ignore moving coordinates; score-tie reorder carries identity (`sunVisuals.sunspots.test.ts`). Snapshot blend interpolates longitude the short way (`sunVisuals.snapshotBlend.test.ts`).
- Group early-out at 3.5 group radii covers the worst-case sub-spot offset plus facular skirt at the equator (margin ≈ 0.010 rad at radius 0.105). Sub-spot weights still yield 2–5 spots. Chord-length distance is used at the umbral centre.
- `collectPhysicsDrivenSunspotGroups` skips plumes, groups by `solarRegionInstance`, and ranks at most eight groups. Live samples always had at least 21 loop/CME groups in the 180-feature list, so synthetic fill did not mix clocks with backend spots on those dates.
- View-space varyings for μ are present in both surface shader stages. Umbra/penumbra radial thresholds remain near 0.43 of the spot radius.
- `updateSunspotUniforms` returns immediately on a missing material; deleting `sunspotPatternSeeds` still updates seeds.

UNCERTAINTIES
- Umbra, penumbra and faculae numbers above are shader-formula values, not a new WebGL capture. Fibril and edge noise move the penumbra plateau around the zero-noise baseline.
- Backend samples used `SolarCoronaPhysicsModel.sample_state` in-process with PFSS stubbed out; corona feature selection itself does not use the PFSS product. No HTTP round-trip.
- `backend/tests/fixtures/solar_frames/synthetic_state_2451552.json` activity 0.44636 does not match the current model activity 0.45546 at that epoch; fixture feature IDs were not used as a live oracle.
- Differential rotation of backend spots between snapshots is rigid IAU carry, matching loops; residual Snodgrass-versus-IAU slip was not re-measured here (SUN06/SUN07).
- Visual impact of `combineSpotContrast` on a rendered disc was not re-captured.

PRIOR SUN-RECORD OVERLAP
- `records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md` and `docs/prompts/sun-review-pr136/tracker.md`: penumbra ~0.6 vs 0.75, `wilsonFactor` not the Wilson effect, faculae 0.34 at μ = 0.2 with no turnover, and weak photometry/faculae mutants still reproduce on this tree. Fallback latitudes are still equatorial at minimum, but the current band at activity ≈ 0.12 is about 2–7°, not the 0.9–2.9° quoted on 2026-12-19.
- `records/audits/2026-12-17-sun-model-cf6935d.md`: photosphere remains illustrative; eight groups still prefer ranked synthetic bipoles. That record did not claim cycle-minimum group counts.
- December 2019 optics notes that backend region liveness stays high at minimum overlap the eight-group finding; the frontend still writes every ranked group up to the eight-slot cap.
