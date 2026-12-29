SUN01 / SUN-S1 / limb darkening, colour pipeline, μ, colorspace in sunVisuals.ts
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s1-optics.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/sunVisuals.ts (complete, 2185 lines; clean vs HEAD)
- src/frontend/features/solar/sunVisuals.emission.test.ts (complete)
- src/frontend/features/solar/sunVisuals.blendAlpha.test.ts (complete)
- src/frontend/features/solar/sunVisuals.granulation.test.ts (limb F/I test)
- src/frontend/features/solar/sunVisuals.frames.test.ts (view-space μ pins)
- src/frontend/features/solar/solarFeatureBlending.ts (coronalEmission, solarFeatureEntryBrightness, clampUnit)
- src/frontend/features/solar/solarDisplayScale.ts
- src/frontend/features/solar/solarObservationTexture.ts (coronaHue triples)
- src/frontend/features/solar/solarFlares.ts and solarFlareArcade.ts (colorspace_fragment peers)
- src/sunController.ts (createSunMaterial, observation load, initSunVisuals, update; dirty poll lines only)
- src/main.ts (sun CanvasTexture, configureLoadedTexture, mesh scale, first render vs loop)
- src/frontend/app/textureManager.ts, src/frontend/app/sceneSetup.ts
- src/textures.ts (sunTexture canvas bytes)
- src/data/planets.ts (SUN.radiusKm)
- tests/browser/solar-disc.spec.ts and tests/browser/fixtures/solar-disc.ts
- node_modules/three r0.182: ColorManagement, Color.set/setRGB, Texture/CanvasTexture defaults, TextureLoader, WebGLTextures SRGB8_ALPHA8, WebGLRenderer.outputColorSpace, colorspace_fragment, SpriteMaterial, PointsMaterial, MeshBasicMaterial
- Neckel & Labs 1994 ADS PDF text, Table I rows 640.970 / 541.760 / 457.345 nm
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- docs/prompts/sun-review-pr136/optics.md and tracker.md (prior claims to re-check)

FINDINGS:

[P2] Glow canvas bytes are treated as linear and encoded again — src/frontend/features/solar/sunVisuals.ts:1076
Scenario: `createSunGlow` paints sRGB canvas stops such as `rgba(255, 170, 66, 0.09)` (`sunVisuals.ts:1068`) and wraps the canvas in `new CanvasTexture(canvas)` with no `colorSpace` write. Three.js r0.182 `Texture.colorSpace` defaults to `NoColorSpace`. `SpriteMaterial` samples that map without an sRGB decode, then runs `#include <colorspace_fragment>`. `createSceneSetup` leaves `WebGLRenderer.outputColorSpace` at the r0.182 default `SRGBColorSpace` (`sceneSetup.ts:95-99`, `WebGLRenderer.js:300`). Expected: canvas sRGB decoded once to linear, then encoded once for the framebuffer, matching the photosphere. Actual: the already-encoded bytes are encoded again. Independent transfer of the authored stops: (255,170,66) → (255,213,139), (255,124,42) → (255,185,113), (255,82,20) → (255,154,79), (255,246,176) → (255,251,216). The halo reads paler and less orange than the canvas. Reachability: every live frame; `initSunVisuals` adds the sprite (`sunController.ts:582-583`). No pixel capture this pass.

[P2] Chromosphere writes linearized hex colours with no output encode — src/frontend/features/solar/sunVisuals.ts:933
Scenario: `createChromosphereLayer` stores `chromoColor` as `new Color('#ff8842')` (`sunVisuals.ts:996`). `updateChromosphereLayer` then `Color.set`s `#ff3d78`, `#ff9d4d`, or `#ff8842` (`sunVisuals.ts:1042-1048`). ColorManagement is enabled, so those hex values become linear RGB. The fragment shader writes `gl_FragColor = vec4(baseColor, vAlpha)` and does not include `colorspace_fragment`. The photosphere shader does (`sunVisuals.ts:341`). Expected: linear orange encoded once to the sRGB framebuffer, recovering display `#ff8842` = (255,136,66). Actual: the linear triple `(1, 0.246201, 0.054480)` is stored as if it were already sRGB, so the same channels display as about (255, 63, 14). Channel tints `#ff3d78` → about (255,12,48) and `#ff9d4d` → about (255,86,19) take the same path. Reachability: every live frame that draws `sun-chromosphere` (`sunController.ts:598-600,827-832`). No pixel capture this pass.

[P3] Owned emission and blendAlpha tests never pin limb darkening, μ, or colorspace — src/frontend/features/solar/sunVisuals.emission.test.ts:34, src/frontend/features/solar/sunVisuals.blendAlpha.test.ts:21
Scenario: drop `#include <colorspace_fragment>` from the surface shader, replace `limbIntensity` with `vec3(1.0)`, or change μ to `viewNormal.z`. Expected: the owned SUN01 suites fail. Actual: `sunVisuals.emission.test.ts` checks coronal-loop and eruption emission scaling; `sunVisuals.blendAlpha.test.ts` checks blend endpoints and culling bounds. Neither file mentions `limbIntensity`, μ, or colorspace. Both owned files passed on this tree (with granulation and frames: 4 files, 34 tests). Coefficient F/I is pinned only in `sunVisuals.granulation.test.ts:24-36`. Rendered μ=0.5 ratios are pinned only in `tests/browser/solar-disc.spec.ts:16-17`. View-space μ operands are pinned only as shader substrings in `sunVisuals.frames.test.ts:75-76`. Reachability: CI unit runs of the two owned files.

CLEAN AREAS
- Limb polynomial: all 18 coefficients match Neckel & Labs (1994) Table I digit for digit for 640.970 / 541.760 / 457.345 nm (ADS text of p. 98: A0…A5 and F/I 0.8290 / 0.8002 / 0.7651). Horner order is A5…A0, i.e. A0 + A1 μ + … + A5 μ^5. Independent evaluation: I(1) = 1 / 1 / 1, I(0.5) = 0.747590 / 0.703705 / 0.650527, I(0) = 0.33644 / 0.26073 / 0.16604, I(0.1) = 0.45137 / 0.37650 / 0.29122. F/I recovered as 0.829012 / 0.800153 / 0.765125. On μ ∈ [0,1] each channel stays inside [A0, 1] and rises with μ. Blue darkens more than red at the limb. Narrow-band RGB proxies remain an approximation, as the comment states.
- Perspective μ: surface fragment `mu = max(0.0, dot(viewNormal, viewDir))` with `viewDir = normalize(-vViewPosition)` (`sunVisuals.ts:261-263`). CPU reconstruction on a uniformly scaled, Y-rotated sphere agrees with world-space n·v to 0 at disc centre, an interior sample, and the geometric limb, at 1.1 R, 2.5 R, and 10 R, including the app camera-up +Z / look-from −Y pose. At 1.1 R an interior point with local z = 0.5 has perspective μ = 0 while `viewNormal.z` = 0.500; the shader uses the perspective value. Live camera is `PerspectiveCamera` (`sceneSetup.ts:107`). Sun mesh scale is uniform (`main.ts:483`).
- Photosphere colour pipeline: live base map is a canvas marked `SRGBColorSpace` (`main.ts:377-378`, `textureManager.ts:50`). Observation maps take the same `configureLoadedTexture` path (`sunController.ts:533`). r0.182 uploads `SRGB8_ALPHA8` for that colour space, so `texture2D` returns linear. Palette, per-channel limb intensity, granulation, spot darkening, Rec.709 luma on the observation sample, flare flash, activity highlight, and the red soft-knee at 0.91 (`sunVisuals.ts:310-338`) combine as linear light. `#include <colorspace_fragment>` encodes once (`sunVisuals.ts:341`). `createSunSurfaceMaterial` sets `toneMapped = false` (`sunVisuals.ts:617`); the surface shader does not include tone mapping. `sunVisuals.ts` is unmodified versus `1c7da2f`.
- Loop and eruption built-in materials: `LineBasicMaterial` / `PointsMaterial` use Three.js shaders that include `colorspace_fragment`. Loop hex colours go through `Color.set`, which decodes sRGB. Eruption vertex colours are intensity weights on a managed `Color('#ff9949')`. Soft-disc `DataTexture` stays `NoColorSpace`, which is the right annotation for a mask.
- Owned tests: emission factors 0.16 / 0.40 / 0.64 match `brightness / (1 + (1.5e15/density)^2)` at brightness 0.8. Blend NaN / ±Inf fall back to the target because the loop updater requires `Number.isFinite` and the eruption updater uses `finiteOrNull(...) ?? 1`. Mid-blend loop radius and spherical interpolation checks match the current samplers. Both owned files passed.

UNCERTAINTIES
- No WebGL framebuffer capture this pass, so glow double-encode and chromosphere missing encode were not re-measured in pixels. Numbers above are the r0.182 transfer contracts plus IEC sRGB.
- `tests/browser/solar-disc.spec.ts` was not re-run, so the rendered μ=0.5 ratios 0.748 / 0.704 / 0.651 (tolerance 0.04) were not remeasured.
- Corona shader omits `colorspace_fragment` (`sunVisuals.ts:581`). After the first `sunCtrl.update`, `updateSunMaterialUniforms` writes `coronaColor.setRGB(...)` in the working space (`sunVisuals.ts:2139-2142`), so the live triples `(1, 0.66+0.14 activity, 0.34+0.1 activity)` and the AIA `coronaHue` values are stored unchanged and, with no encode, display as those numbers. Shader literals such as `hotWhite = vec3(1.0, 0.96, 0.86)` look display-referred. That steady-state path is internally consistent as a display-referred palette. The constructor `new Color('#ffb877')` (`sunVisuals.ts:1104`) is linear `(1, 0.479, 0.184)`. `main.ts:1711` renders once before `frameLifecycle.start()`, and `sunCtrl.update` runs only inside the loop (`main.ts:1665`), so that first paint can emit the linearized hex without encode. Later frames use the `setRGB` palette. Whether the first paint is visible after warmup was not captured.
- Transition-region colours are shader literals (`sunVisuals.ts:1215-1231`) with no encode (`sunVisuals.ts:1238`). If those literals were authored as display values, omitting encode shows them as written.
- Parker `LineBasicMaterial.color.setRGB(0.73, 0.53, 0.40)` (`sunVisuals.ts:1827-1829`) stores working-space values; `MeshBasicMaterial` then encodes. If 0.73 was meant as display amber, the encoded line is paler (~0.875). Intent is not stated in the source.
- Surface palette literals `vec3(1.0, 0.85, 0.67)` are consumed as linear and then encoded. The 2019 review measured a plausible disc centre after that path; this pass did not re-render it.
- `createSunSurfaceMaterial` does not itself set `texture.colorSpace`. The live `main.ts` path does. A caller that passed an unmarked canvas would skip the sRGB decode.

PRIOR SUN-RECORD OVERLAP
- `docs/prompts/sun-review-pr136/tracker.md` (2026-12-19 optics Q1): limb coefficients equal Neckel & Labs Table I; Horner order; I(0.5) and I(0). Re-checked against the ADS Table I text and an independent polynomial: still holds on `sunVisuals.ts:112-118`. Line numbers moved by a few lines versus the 2026-12-19 notes.
- Same tracker Q2: surface terms combine in linear light and encode once. Re-checked: still holds for the photosphere (`sunVisuals.ts:310-341`) with live `SRGBColorSpace` maps.
- Same tracker Q3: perspective μ. Re-checked by CPU n·v reconstruction: still holds. The old orthographic `viewNormal.z` path is not in the current shader.
- Same tracker finding: glow `CanvasTexture` encoded twice. Re-checked: still holds at `sunVisuals.ts:1076` (was `:1079`). SUN04 filed the same defect this wave.
- Same tracker finding: corona shader has no `colorspace_fragment`. Re-checked: the include is still absent (`sunVisuals.ts:581`). This pass does not re-file the live corona as a linear-output defect, because the per-frame `setRGB` path writes display-referred triples. SUN03 filed the missing include as P2 on the assumption that corona RGB is linear.
- Same tracker Q2: chromosphere was not separately listed. The hex-linear / no-encode path is live on this tree. SUN04 filed the same chromosphere defect this wave.
- `records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md`: “all 18 coefficients equal Neckel & Labs Table I” and “every surface term is combined in linear light and encoded once.” Both still hold.
- `records/audits/2026-12-17-sun-model-cf6935d.md`: limb coefficients from Neckel & Labs Table I; three narrow bands approximate RGB. Still the current shader.
- Historical F-SOL-14 / R1475 claims that limb darkening is colour-neutral or that blue darkens ~40% more than red describe older polynomials. Current I(0) is 0.336 / 0.261 / 0.166, so the channels are not colour-neutral.
- A21 (this evaluation) listed missing corona encode as an uncertainty and did not re-render it.
- A25 noted that the granulation test recovers F/I 0.8290 / 0.8002 / 0.7651 and that emission factors 0.16 / 0.4 / 0.64 match `coronalEmission`. Both still hold.
