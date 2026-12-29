SUN02 / SUN-S1 / granulation, pixel footprint, decorative clock, seam/poles in sunVisuals.ts
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s1-optics.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/sunVisuals.ts (complete, 2185 lines; clean vs HEAD)
- src/frontend/features/solar/sunVisuals.granulation.test.ts (complete)
- src/frontend/features/solar/sunVisuals.sunspots.test.ts (fallback drift clock)
- src/frontend/features/solar/solarRotation.ts and solarRotation.test.ts
- src/frontend/features/solar/solarFrame.ts
- src/frontend/features/solar/solarGeometryContract.ts (`solarFeaturesInSurfaceFrame`)
- src/sunController.ts (`update`, `updateSurfaceFrame`, decorative clock; dirty observation-poll lines only)
- src/main.ts (Sun texture wrap, spin ownership, `sunCtrl.update` wall timestamp)
- src/textures.ts (`sunTexture`, `sphereCoords`)
- src/frontend/app/textureManager.ts (`configureLoadedTexture`)
- src/frontend/app/sceneSetup.ts (WebGLRenderer defaults)
- src/data/planets.ts (`SUN.radiusKm`)
- src/constants.ts (`DEFAULT_TIME_SCALE_DAYS_PER_SEC`)
- node_modules/three/src/geometries/SphereGeometry.js (UV, pole uOffset, seam duplicate verts)
- node_modules/three WebGLCapabilities / WebGLProgram / WebGLUniforms (highp default, `uniform1f`)
- tests/browser/solar-disc.spec.ts and tests/browser/fixtures/solar-disc.ts
- docs/solar-rotation-and-display.md
- docs/articles/inside-the-sun/index.html (surface section)
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- docs/prompts/sun-review-pr136/optics.md and tracker.md (prior claims to re-check)

FINDINGS:

[P2] Decorative surface clock grows without bound and loses float32 precision — src/sunController.ts:694-698, src/frontend/features/solar/sunVisuals.ts:2110
Scenario: leave the live app unpaused in forward play. `decorativeTimeSec` starts at 0 and adds wall-clock `dt` (capped at 0.1 s) for as long as the session runs. `updateSunMaterialUniforms` writes `timeSec * 0.4` into the surface `time` uniform, which WebGL uploads with `uniform1f` (float32). Granulation warp, site jitter, and Snodgrass sampling all consume that uniform (`sunVisuals.ts:135-141`, `:273`). The controller comment at `sunController.ts:693-694` states the intent to keep shader time near zero for precision. Expected: the uploaded `time` still changes by one 60 fps step (`0.4/60 ≈ 0.006667`) every frame. Actual, from a 180-frame float32 upload simulation: at 24 h the uniform still advances every frame but only in steps of 0.00390625 or 0.0078125; at 46–72 h only 154/180 frames advance, always by 0.0078125; at 96 h and 168 h only 77/180 frames advance, by 0.015625. Reachability: every live surface frame after a long unpaused session; pause/reverse/reduced-motion freeze the clock and do not reset it. SUN-S5 owns controller uniforms; the consumed surface `time` and the granulation terms that stall are this role.

[P3] Owned granulation tests never execute the cellular field, footprint, rotation, seam, or clock — src/frontend/features/solar/sunVisuals.granulation.test.ts:19-22
Scenario: change `p = direction * cellsPerRadius` to half frequency, replace the footprint expression with the smallest singular value, flip the sign of `lonOffset`, or freeze `drift`/`motion`. Expected: the owned unit file fails. Actual: the file regex-reads `cellsPerRadius` and checks `SUN.radiusKm / cellsPerRadius ≈ 1000`, plus a flare-slot clear and a limb-coefficient integral. `vitest` on that file passed (3 tests). The header comment points at `tests/browser/solar-disc.spec.ts` for seam, pole, time, and camera distance; that spec was not re-run this pass. The 2026-12-19 optics mutant log already recorded that 2,000 km granules, frozen granulation, rotation-sign mutants, and footprint-axis mutants survive the unit suite; the same gap is still on disk. Reachability: CI unit runs of `sunVisuals.granulation.test.ts`. Live shader code currently still uses the 1,000 km lattice, σ_max footprint, and inverse Snodgrass sample.

CLEAN AREAS
- Pixel footprint: `pixel = sqrt(0.5 * (xx + yy + length(vec2(xx-yy, 2*dot(dx,dy)))))` (`sunVisuals.ts:269-271`) equals the largest singular value of the 3×2 Jacobian `[dFdx(n) dFdy(n)]` on isotropic, anisotropic, and limb-like probes (matches to 1e-12). Derivatives are taken from body-frame `sunNormal` before the `resolved` branch. Uniform Sun scale keeps object-space normals unit length, so the same angular footprint applies at physical and enlarged display radii.
- Granulation sampling: 3D Voronoi on `direction * 696.340` (`SUN.radiusKm/1000`). CPU replica of `hash33`/`granuleContrast` is continuous across longitude 0 (mean |Δcontrast| 0.00134 vs 0.00114 a few degrees away). Polar-cap contrast RMS 0.172 matches the equator 0.171. Equivalent cell diameters: equator median 934 km, seam 935 km, 45° 915 km, near-pole 936 km. `hash33` χ² on 20,000 random samples at |p|~700 is 17.3 / 14.2 on 19 dof.
- Decorative clock units: shader `time` is already `timeSec * 0.4`; rotation uses `time * 0.00012`. Fallback spots use `timeSec * 0.4 * 0.00012` (`sunVisuals.ts:734`). After 1,000 s both clocks are 0.048 decorative days. Inverse sample `lonOffset = -snodgrassRotationOffset(...)` moves the lookup longitude by +0.2568 rad per decorative day at the equator; fallback spots move by −0.2568 rad, so the drawn field and the fallback groups stay locked. `solarRotation.test.ts` pins `time.value === 4` at `timeSec === 10`. Pause, reverse, and reduced motion freeze `decorativeTimeSec` (`sunController.ts:306-310`, `:691-698`).
- Body frame vs shader: the Sun mesh sits under `spinGroup`, whose quaternion is `solarSurfaceToEclipticMatrix(jd)` (`sunController.ts:312-314`). Catalog scalar spin is skipped for the Sun (`main.ts:1175-1178`). Granulation is sampled in that body frame after the decorative Snodgrass offset. Docs keep IAU orientation and the decorative fit as separate conventions (`docs/solar-rotation-and-display.md`).
- Seam/poles for the base map: `SphereGeometry` duplicates the u=0/u=1 column; `main.ts:379-380` sets `RepeatWrapping` on both axes; `sunTexture()` is 3D noise and matches at lon 0 and 2π. Pole rows use Three.js `uOffset = ±0.5/widthSegments`. Observation UVs use `fract(vUv.x)` and `clamp(vUv.y)` (`sunVisuals.ts:299`).
- Footprint fade: CPU `photosphereContrast` RMS falls from 0.184 at pixel 0.0002 to 0 at pixel 0.05, when the disc is only a few tens of pixels across.
- Renderer precision: `sceneSetup` leaves Three.js r0.182 default `highp` when the GPU supports it.
- Unit tests run this pass: `sunVisuals.granulation.test.ts` and `solarRotation.test.ts`, 5 passed.

UNCERTAINTIES
- `tests/browser/solar-disc.spec.ts` was not re-run, so seamJump / poleDetail / evolution thresholds were not remeasured on a GPU or SwiftShader this pass.
- Granulation numbers are from a CPU replica of the GLSL, not a framebuffer read. Equivalent diameter depends on the area-to-diameter map; median ~934 km vs the 1,000 km lattice comment.
- Hash χ² used float64 JS. A float32 `hash33` replica was not re-binned; prior review reported float32 hashes as statistically uniform.
- Devices that drop the renderer to mediump were not tested. highp is the live desktop default.
- Differential shear of the decorative field is real (equator 14.713 °/decorative-day vs 13.068 at 45°). One ~1,000 km granule of 45° shear takes ~0.29 h of unpaused decorative time. Whether that wind-up is acceptable is a display choice; it was not filmed.
- Backend spots stay in the surface frame and ride JD spin; granulation also drifts on the decorative clock. At the default 1/24 d/s the extra equatorial drift is 0.0012× the mesh rate; at real-time playback it is 4.3×. Docs label the shader clock decorative.

PRIOR SUN-RECORD OVERLAP
- `records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md` and `docs/prompts/sun-review-pr136/tracker.md` (optics Q4/Q5): granulation sliding at the full sidereal rate on top of IAU spin; granules averaging 835 km; pattern correlation plateau ~0.58–0.60; 11 surviving shader mutants. Re-checked on current disk: the shader still applies the full Snodgrass profile on decorative time while the mesh follows IAU JD; current docs describe that split, so the double-clock slide is recorded under uncertainties rather than re-filed. CPU cell medians are ~934 km, same 3D-slice effect as the 835 km note, with a different diameter statistic. Correlation vs t=0 is 0.90 at 10 s, 0.62 at 60 s, 0.60 at 600 s; the article states that sites stay put while deformations evolve. The unit-test mutant gap is still present (`sunVisuals.granulation.test.ts`).
- Same tracker: pixel-footprint formula “FOLLOWS” and float32 hash uniformity. Both still hold on the current `sunVisuals.ts:269-271` and a random `hash33` χ².
- `records/audits/2026-12-17-sun-model-cf6935d.md`: “Three-dimensional cellular noise follows the rotating body, with a nominal 1,000 km spacing and viewing-angle filtering.” The 3D field, body-frame sample, and footprint fade still match that description. The 1,000 km figure is the lattice spacing, not the measured 2D median.
- Unbounded `decorativeTimeSec` float32 stall was not in those Sun records.
