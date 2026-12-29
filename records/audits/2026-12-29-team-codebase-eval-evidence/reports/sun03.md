SUN03 / SUN-S1 / corona shell, closest-approach, holes longitude, alpha in sunVisuals.ts
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s1-optics.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/sunVisuals.ts (complete, 2185 lines)
- src/frontend/features/solar/sunVisuals.corona.test.ts (complete)
- src/frontend/features/solar/sunVisuals.snapshotBlend.test.ts (coronal-hole blend)
- src/frontend/features/solar/solarGeometryContract.ts (`solarHolesInSurfaceFrame`, admission)
- src/frontend/features/solar/solarGeometryContract.test.ts
- src/frontend/features/solar/solarFrame.ts (`solarVectorToSurfaceLocal`)
- src/frontend/features/solar/solarDisplayScale.ts
- src/sunController.ts (corona init/scale, hole uniforms, blend, `updateSurfaceFrame`, `geometryStateFor`)
- src/sunController.frameReview.test.ts (hole blend / procedural weight)
- src/main.ts (Sun spin ownership, focus min distance 1.1 R, clip planes)
- src/frontend/app/sceneSetup.ts (WebGLRenderer defaults)
- src/frontend/features/planetary/planetView.ts (`minimum: radius * 1.1`)
- tests/browser/fixtures/solar-disc.ts and tests/browser/solar-disc.spec.ts (corona hole pixels)
- backend/sim/solar_physics.py (`_synthetic_coronal_holes`)
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json (`coronal_holes`)
- backend/tests/test_solar_physics_model.py (hole presence; not a shader oracle)
- node_modules/three WebGLRenderer / WebGLProgram / colorspace_fragment (r0.182 defaults)
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- docs/prompts/sun-review-pr136/optics.md and tracker.md (prior claims to re-check)
- records/audits/2026-12-29-team-codebase-eval-evidence/reports/a21.md (overlap only)

FINDINGS:

[P2] Corona fragment output stays linear while the live framebuffer is sRGB — src/frontend/features/solar/sunVisuals.ts:581
Scenario: draw the live Sun. The photosphere fragment shader ends with `#include <colorspace_fragment>` (`sunVisuals.ts:341`). The corona shader writes `gl_FragColor = vec4(color, alpha)` and returns. `createSceneSetup` constructs `WebGLRenderer` with Three.js r0.182 defaults, so `outputColorSpace` is `SRGBColorSpace`. Three.js defines `linearToOutputTexel` for ShaderMaterial but does not call it unless the shader includes the colorspace chunk. Expected: corona RGB encoded once to the same output space as the disk. Actual: corona linear values are stored as if they were already sRGB. A linear 0.4 channel displays as 0.40 instead of ~0.665 (sRGB encode ratio 1.66). Reachability: every live frame that draws `sun-corona`. Additive blending then mixes unencoded corona onto an encoded disk. SUN01 owns the surface colour pipeline; this line is the corona half of that split. No pixel capture was taken this pass.

[P3] Radial corona alpha follows truncated electron density, not the cited K-corona intensity — src/frontend/features/solar/sunVisuals.ts:484-489
Scenario: sample the live corona at impact radii 1.5, 2 and 4. The comment titles the block “K-Corona Radial Intensity Falloff (Baumbach/van de Hulst 1950)” and quotes density `N(r) = 10^8 * (0.036 r^-1.5 + 1.55 r^-6 + 2.99 r^-16)`, then drops `r^-16` as “two dominant terms” and normalises by 1.586. Expected for the cited white-light law: Baumbach 1937 intensity `0.0532 r^-2.5 + 1.425 r^-7 + 2.565 r^-17`, which falls about one extra power of r. Actual, both normalised to r=1: the shader matches the two-term density (0.09815 at 1.5 R, 0.02330 at 2 R, 0.003076 at 4 R). Versus Baumbach brightness the same samples are 3.77×, 4.58× and 7.11× too high. The dropped `r^-16` term is 65% of `N(r)` at r=1 and 54% at 1.05 R, so it is not a minor inner-corona remainder. `sunVisuals.corona.test.ts:45-51` locks the two-term density, so the suite cannot see the intensity mismatch. Reachability: every off-limb corona fragment. The mesh `displayScope` labels the shell `illustrative_corona_glow` with `physicalRadiusCalibrated: false` (`sunVisuals.ts:1127-1132`), so this is a citation/quantity error on an illustrative falloff, not a broken AU/day contract.

[P3] Owned corona tests never run closest-approach under the live IAU rotation — src/frontend/features/solar/sunVisuals.corona.test.ts:54-123,142-160
Scenario: keep the production transpose `vBodyRay = (worldPosition.xyz - cameraPosition) * mat3(modelMatrix)` (`sunVisuals.ts:357`) but imagine the mutant `mat3(modelMatrix) * ray`. Independent CPU reconstruction with a non-identity rotation, translation, and camera distances 10 R, 2.5 R and 1.1 R recovers the true closest-approach direction to 0°. The untransposed mutant is 100–129° off once the model matrix is rotated, and 0° when it is identity. Expected: a test that fails if body-ray conversion or closest-approach sampling is removed. Actual: the unit file checks shader substrings, a CPU impact radius, and a JS translation of the hole block that is fed a surface normal, not a reconstructed closest-approach direction. `tests/browser/fixtures/solar-disc.ts:114-131` does dim the right limb, but `surface.rotation` is still identity at that probe (`solar-disc.ts:107` resets it before the corona check). The 2026-12-19 optics mutant log already recorded that the untransposed ray survives that fixture; the same gap is still on disk. Reachability: the live corona mesh is a child of `spinGroup`, whose quaternion is `solarSurfaceToEclipticMatrix(jd)` every frame (`sunController.ts:312-314,587`). Live code currently uses the transpose; the tests would not catch its removal.

CLEAN AREAS
- Closest-approach direction: BackSide far-side `vSunNormal`, body ray from transposed linear `modelMatrix`, and `closest = N - D * dot(N,D)` match an independent world-space reconstruction to 0° for identity, rotated, translated, enlarged-scale, and camera-inside-4R (1.1 R focus zoom) cases. Interpolating `vBodyRay` is exact on a planar triangle because the multiply is linear. Impact radius uses `vSunCenterWorld` and `sunRadius`, not `length(vWorldPosition)`.
- Live scale: `createSunCoronaShell` sets `surfaceScale = 4`; `initSunVisuals` and `onScaleChange` apply `sunRadiusAu * 4`; `updateSunMaterialUniforms` writes the same `sunDisplayRadius` into `sunRadius`. Corona and photosphere share the spin group; `updateSurfaceFrame` identities child quaternions, so holes stay in the surface frame.
- Hole longitude: backend z-up `(lon, lat)` is converted with `solarVectorToSurfaceLocal` and `atan2(local.z, local.x)` (`solarGeometryContract.ts:126-135`). Shader decode is `atan(n.z, n.x)` / `asin(n.y)`, the same convention as surface spots. Fixture JD 2451552 holes keep latitude and extents; equatorial centres move to -2.982 and 2.090 rad, inside `[-π, π]`. Polar `extent_lon_rad = 3.1416` covers all longitudes. `lerpLongitude` re-wraps blend centres into `[-π, π]` for the shader’s one-step wrap. CPU `Number(lon) || 0` leaves a true 0° centre unchanged.
- Hole dimming: data holes multiply alpha by `mix(1, 0.2, inHole)` after the 0.56 cap, so a full hole still cuts the limb glow by ~5×. Quiet-limb cap does not bind at activity 0.5 / strands 0.5 (uncapped alpha 0.31 at 1.02 R). Disk interior stays at alpha 0 for `impactR < 1`; inner glow uses `step(1.0, impactR)`.
- Hole lifecycle: admission requires finite lon/lat/extents; live controller converts then `updateSunMaterialUniforms` then `blendCoronalHoleUniforms`. Clear/snapshot paths snapshot `readCoronalHoles` first. Procedural weight eases against `coronalHoleData?.holes?.length`. `sunVisuals.corona.test.ts` (9) + snapshot-blend hole tests and `solarGeometryContract.test.ts` (41) passed.
- Focus zoom can put the camera inside the 4 R shell (`planetView` minimum 1.1 R) while OrbitControls keep the Sun on target. Closest-approach and impact-R still matched the independent reconstruction at 1.1 R.

UNCERTAINTIES
- Corona colours were not re-read from a live WebGL framebuffer this pass; the P2 finding is from shader source plus Three.js r0.182 defaults.
- `solar-disc.spec.ts` was not re-run. The right/left hole pixel thresholds remain the only GL check of closest-approach dimming.
- Backend polar holes are centred at ±72° with `extent_lat = 35° * (1 - 0.7 activity)`. At activity 1 the box is about 61.5–82.5° and does not include the pole. That placement is `backend/sim/solar_physics.py:713-729` (SUN-S6), not a shader decode error.
- Alpha cap 0.56 binds for burst+high activity+high strands near the limb (uncapped ~1.78 at 1.02 R). Quiet defaults do not hit it. Whether burst fbm exceeds 0.72 often enough to flatten live limb structure was not sampled on the GPU.
- `updateSunMaterialUniforms` maps a missing/zero extent to 0.1 rad (`sunVisuals.ts:2168-2169`). Admission currently requires finite extents; a literal 0 extent is not produced by `_synthetic_coronal_holes`.
- Non-uniform parent scale would break the transpose argument. Live Sun parents use uniform `setScalar` scales only.

PRIOR SUN-RECORD OVERLAP
- `records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md` and `docs/prompts/sun-review-pr136/tracker.md` (optics Q7): corona brightness 3.8–7.1× too slow from 1.5–4 R, and corona shader not colour-space encoded. Both still reproduce on the current `sunVisuals.ts:484-489` and `:581`. Closest-approach / hole-longitude “FOLLOWS” notes from that review still hold under independent reconstruction.
- Same tracker: untransposed `vBodyRay` mutant survived the unrotated solar-disc fixture. Still true of the current fixture order.
- `records/audits/2026-12-17-sun-model-cf6935d.md`: “photosphere and the separate 4-radius corona remain illustrative.” Consistent with `displayScope.physicalRadiusCalibrated: false`. The 4 R shell scale still holds (`sunVisuals.corona.test.ts`).
- A21 (this evaluation, S05) listed the missing corona `#include <colorspace_fragment>` as an uncertainty and did not re-render it. This squad re-checked the source split and files it as P2.
- 2026-11-17 solar-visuals-03 (hole dimming untested) is addressed: `sunVisuals.corona.test.ts` now executes the hole block and expects ~5× dimming. Closest-approach itself is still only indirectly covered.
