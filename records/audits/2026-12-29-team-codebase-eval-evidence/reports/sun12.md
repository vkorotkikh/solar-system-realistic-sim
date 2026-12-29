SUN12 / SUN-S3 / eruption layer in sunVisuals.ts and sunController.events.test.ts
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s3-eruptions.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/sunVisuals.ts (complete, 2185 lines; `git diff HEAD` empty). Owned: `createSunEruptionLayer` 1334-1424, `setSunEruptionBaseRadius` 1433-1456, `rankedPaths` 1564-1577, `blendedPhase` 1598-1608, `updateSunEruptionLayerFromBlendView` 1987-2081
- src/sunController.events.test.ts (complete, 102 lines; `git diff HEAD` empty)
- src/sunController.ts (init/update/clear/scale/dispose eruption call sites; dirty diff is observation/physics poll cadence only)
- src/frontend/features/solar/solarFeatureBlending.ts (normalize, sample, brightness, blend view)
- src/frontend/features/solar/solarGeometryContract.ts and solarGeometryContract.test.ts (per-layer fail-closed admission)
- src/frontend/features/solar/solarFrame.ts (IAU_SUN z-up body frame)
- src/frontend/features/solar/solarDisplayScale.ts (`coronalToDisplay`)
- src/frontend/features/solar/sunVisuals.eruptionAppearance.test.ts, sunVisuals.emission.test.ts, sunVisuals.blendAlpha.test.ts, sunVisuals.reorder.test.ts, solarRotation.test.ts
- src/sunController.frameReview.test.ts (CME-frame withdrawal; loops/eruptions co-rotation)
- src/main.ts (`applyScaleMode`, sun update before render)
- backend/sim/solar_physics.py (`geometry_frames` writes loops and cme together)
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json (8 features: 4 cme, 3 loop, 1 plume)
- docs/solar-eruption-modeling.md
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- docs/prompts/sun-review-pr136/optics.md, events.md, tracker.md

FINDINGS:
[P2] CME-frame revocation drops eruption streams while the same features stay admitted — src/sunController.ts:821
Scenario: load the captured synthetic snapshot (loops and cme frames both valid; 8 body-frame features). Eruption particles ride those arcs: realistic-scale radii 0.00478–0.01345 AU, size `0.032 * R`, 8 loop lines visible. Then admit a new snapshot that keeps `geometry_frames.loops` and `corona.features` but omits or invalidates only `geometry_frames.cme`. Independent per-layer revocation is the contract (`solarGeometryContract.test.ts:34-42`; frameReview withdraws the CME frame at `sunController.frameReview.test.ts:446-447`).
Expected: features remain admitted through `solarLayerFrames.loops ?? solarLayerFrames.cme` (`sunController.ts:351`). Loops keep drawing. Particle streams should keep following the same admitted arcs (`docs/solar-eruption-modeling.md:41-45`: with admitted backend features the markers move along feature arcs; the shared list includes loops, plumes and CME-like fronts and is not filtered by family). Procedural plumes are the fallback when those features are absent.
Actual: `updateSunEruptionLayerFromBlendView` is given `blendView: null` whenever `solarLayerFrames.cme ?? fadingSolarLayerFrames.cme` is missing (`sunController.ts:819-821`). `applySolarPhysicsState` also clears `fadingSolarLayerFrames` (`:875`), so this is an immediate snap, not an H2.7 fade. Live probe after CME-only withdrawal: accepted frames `pfss, loops, spots, parker, coronal_holes`; 8 loops still visible; eruption size `0.012 * R`; max particle radius ~1.25 R (idle plume band). Inverse check: withdrawing only the loops frame hid the 8 lines and left eruption streams on the arcs, because the CME frame was still present.
Reachability: any payload that fails the CME frame contract while the loops frame still admits `corona.features`. The stock backend currently writes both tags together (`solar_physics.py:1055-1057`); the admission layer is still written to revoke them independently.

CLEAN AREAS
- Owned disk files. `sunVisuals.ts` and `sunController.events.test.ts` match HEAD. Dirty `sunController.ts` does not change eruption create/update/scale/dispose wiring.
- Create/upload. 2400 particles; `BufferAttribute` binds the same `positions`/`colors` arrays later written by the updater (`sunVisuals.ts:1388-1392`). Soft-disc alpha map, additive blending, `vertexColors`. Display scope tags the clock as decorative time-lapse.
- Feature placement and display scale. Body-frame fixture arcs start near 1.00–1.003 R and peak near 1.49–2.82 R. Updater maps samples with `coronalToDisplay` plus brightness radial boost (`:2042-2046`). Realistic probe: min R ≈ 1.03 display radii, max R ≈ 2.88. Enlarged R = 0.246 AU kept only 0.15 of height above the surface (`solarDisplayScale.ts:16-24`). Idle fallback stays outside 1.03 R.
- Family mix. With a valid blend view, particles land on loop, cme and plume arcs (probe nearest-sample counts 86 / 127 / 27 over 240 particles). Matches the documented unfiltered shared list.
- Decorative clock. Controller advances `decorativeTimeSec` only on forward unpaused motion (`sunController.ts:685-698`) and passes that `timeSec` into the eruption updater (`:819-824`). Live probe: particles moved while running; first-particle XYZ/colour/size were unchanged across 10 paused ticks, 8 reverse ticks, and 8 reduced-motion ticks.
- Body frame and spin. Layer is parented to the Sun node, oriented as IAU_SUN, and re-aimed every update (`sunController.ts:591-595`, `:803-806`). Features are converted with `solarFeaturesInBodyFrame`. Idle seeds use z as the pole (`sunVisuals.ts:1348-1352`), matching the z-up body frame. Frame-review co-rotation test still expects eruptions to turn with the surface.
- Blend sampling. `sampleSolarFeatureEntryPoint` / spherical interpolate, density-weighted emission, `blendedPhase` with period 1, id-stable particle assignment, and pool opacity `count/48` are exercised by emission, blendAlpha and reorder tests. This pass reran those files plus eruptionAppearance and events: 43/43 passed.
- Pause/scale helpers. `setSunEruptionBaseRadius` rewrites the bound position array and point size. `onScaleChange` updates that radius; the next frame runs `sunCtrl.update` before render (`main.ts:1665`).
- Disposal. Controller disposes the eruption alpha map, geometry and material (`sunController.ts:1115-1125`).
- Events-test assertions that the file actually makes. SCN-038 freeze of `updateSunMaterialUniforms` `timeSec` and warp `timeSec` holds under pause, reverse and reduced motion. Background AGN flare spawn and warp-grid reset also match the mocked controller fixture. The test does not observe eruption particles (see uncertainties).

UNCERTAINTIES
- `sunController.events.test.ts:14-19` mocks `createSunEruptionLayer` and `updateSunEruptionLayerFromBlendView`. The SCN-038 case reads only the mocked surface-uniform clock. A mutant that drove eruptions from wall time would still pass this file. Live controller probe showed the real updater currently freezes; this is a coverage hole, not a live clock bug.
- Idle ↔ feature mode still steps size (`0.012` ↔ `0.032` R), opacity and positions in one frame (`sunVisuals.ts:2076-2079`). First snapshot fade-in starts at blend alpha 0 with feature-mode size already applied. 2026-12-19 optics asked whether that pop is faded; it is not. Left unfiled as a long-standing illustrative transition.
- Sub-pixel additive pile-up from the 2026-12-19 optics note (point size `0.012`/`0.032` R, GPU min 1 px) was not remeasured on a GPU. SUN04 owns point-size / eruption-appearance optics. Current sizes are unchanged.
- `docs/solar-eruption-modeling.md` still says 360 markers and an older colour formula. Code uses 2400 particles and `sin(π phase) * emission / max(1, r)`. Stale doc, not a live draw error.
- No WebGL framebuffer capture this pass. Radii, clocks and the CME-gate snap are CPU/controller probes of the live modules.
- `onScaleChange` rebuilds the blend view with `featureLimit` 220 (`sunController.ts:1027`) while the frame update uses 480 (`:712`). Client `maxFeatures` is 180, so the live snapshot stays under both caps.

PRIOR SUN-RECORD OVERLAP
- 2026-12-17 sun-model review: eruptions section is flare/CME launch ranking and fronts, not this particle layer. No cf6935d particle-clock claim to reopen.
- 2026-12-19 upgrade review / `docs/prompts/sun-review-pr136` optics Q8: sub-pixel pile-up and the hasPaths size/opacity pop. Sizes and the one-frame mode switch are still in `updateSunEruptionLayerFromBlendView`. Not re-filed here; see uncertainties. Optics also recorded the switch from 360 markers to a 2400 pool; that pool size is still live.
- `docs/solar-eruption-modeling.md:41-45` remains the feature-arc contract used for the P2 expected path. Marker count in that doc is stale.
- Frame-review H4.6 still requires loops and eruptions to turn with the Sun; co-rotation was not re-broken on the live quaternion path.
- Same-day A21/A22 touched sunController / flares at a broader solar-frontend scope. This report’s P2 is the eruption blend-view gate, re-derived from the dirty tree and a CME-only withdrawal probe.
