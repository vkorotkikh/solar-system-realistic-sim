SUN04 / SUN-S1 / glow, chromosphere, transition region, point sizes, eruption particles
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s1-optics.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/sunVisuals.ts (complete, 2185 lines)
- src/frontend/features/solar/sunVisuals.pointSize.test.ts (complete)
- src/frontend/features/solar/sunVisuals.eruptionAppearance.test.ts (complete)
- src/frontend/features/solar/sunVisuals.frames.test.ts (chromosphere limb-fade block)
- src/frontend/features/solar/sunVisuals.emission.test.ts (eruption emission path)
- src/frontend/features/solar/sunVisuals.reorder.test.ts (eruption blend pool)
- src/sunController.ts (init, update, onScaleChange, decorative clock, dirty tree)
- src/sunController.scaleActivity.test.ts, src/sunController.visualLifecycle.test.ts
- src/frontend/features/solar/solarDisplayScale.ts
- src/frontend/features/solar/solarFeatureBlending.ts (feature limit, emission, arc sample)
- src/frontend/features/solar/solarPhysicsClient.ts (maxFeatures cap 256; controller requests 180)
- src/frontend/features/solar/solarObservationTexture.ts (observationEmission gate)
- src/frontend/app/sceneSetup.ts (WebGLRenderer defaults)
- src/main.ts (getSunRadiusAu, applyScaleMode, pixelRatio resize)
- src/sim/catalog.ts, src/sim/catalogDisplay.test.ts, src/data/planets.ts, src/constants.ts
- tests/browser/fixtures/solar-disc.ts (glow in the disc fixture)
- docs/solar-eruption-modeling.md (prior square-footprint note)
- docs/prompts/sun-review-pr136/optics.md and tracker.md
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- node_modules/three r0.182: CanvasTexture/Texture defaults, SpriteMaterial/PointsMaterial shaders, getCurrentViewport, ColorManagement, outputColorSpace

FINDINGS:

[P2] Glow canvas bytes are treated as linear and encoded again — src/frontend/features/solar/sunVisuals.ts:1076-1078
Scenario: `createSunGlow` paints sRGB canvas stops such as `rgba(255, 170, 66, 0.09)` and `rgba(255, 124, 42, 0.03)`, then wraps the canvas in `CanvasTexture` with no `colorSpace` assignment. Live probe: `map.colorSpace === ''` (`NoColorSpace`). Three.js r0.182 uploads a `NoColorSpace` map without an sRGB decode. `SpriteMaterial` then runs `#include <colorspace_fragment>`, and `createSceneSetup` leaves the renderer on the default `outputColorSpace = SRGBColorSpace`. Expected: canvas sRGB decoded once to linear, then encoded once for the framebuffer, matching the photosphere path. Actual: the already-encoded bytes are encoded again. Independent transfer of the authored stops: (255,170,66) → (255,213,139), (255,124,42) → (255,185,113), (255,82,20) → (255,154,79). The halo reads paler and less orange than the canvas. Reachability: every live frame; `initSunVisuals` adds the sprite (`sunController.ts:582-583`) and `setSunGlowScale` keeps it on the current display radius. No pixel capture this pass.

[P2] Chromosphere writes linearized `#ff8842` with no output encode — src/frontend/features/solar/sunVisuals.ts:933,996
Scenario: `createChromosphereLayer` stores `chromoColor` as `new Color('#ff8842')`. ColorManagement is enabled, so the uniform is linear RGB. Live probe: `[1, 0.24620132669705552, 0.054480276435339814]`. The fragment shader writes `gl_FragColor = vec4(baseColor, vAlpha)` and does not include `colorspace_fragment`. The photosphere shader does (`sunVisuals.ts:341`). Expected: linear orange encoded once to the sRGB framebuffer, recovering display `#ff8842` = (1, 0.533, 0.259). Actual: the linear triple is stored as if it were already sRGB, so the same channels display as about (1, 0.246, 0.054). Reachability: every live frame that draws `sun-chromosphere` (`sunController.ts:598-600,827-832`). Channel tints `#ff3d78` and `#ff9d4d` take the same `Color` path. No pixel capture this pass.

[P2] Transition-region network is locked to world directions while the shell spins — src/frontend/features/solar/sunVisuals.ts:1153,1196-1198
Scenario: the TR mesh is a child of `spinGroup` (`sunController.ts:603-604`). `updateSurfaceFrame` writes `spinGroup.quaternion` from `solarSurfaceToEclipticMatrix(jd)` every controller tick (`sunController.ts:312-314`). The TR vertex shader sets `vWorldNormal = normalize(mat3(modelMatrix) * normal)` and the fragment shader samples `noise3(nDir * 18.0 + …)` from `nDir = normalize(vWorldNormal)`. Expected: the reticulated TR network stays glued to the rotating body, as the photosphere does with object-space `vSunNormal`. Actual: a body-frame normal `(1,0,0)` keeps that body direction, but after a 90° spin about +Y its world direction moves from `(1,0,0)` to `(0,0,-1)` (independent Three.js transform, delta 1.414). The noise field therefore stays fixed in the scene while spicules and the photosphere turn underneath it. Reachability: live playback whenever JD advances; pause freezes both clocks, so the slip appears as soon as the Sun turns. TR limb brightening itself correctly uses the view-space `N·V`.

[P2] Chromosphere activity scale places spicule bases outside the TR shell — src/frontend/features/solar/sunVisuals.ts:1053-1055,1273-1274
Scenario: TR is created at `surfaceScale = 1.006` and stays there (`sunController.ts:1020-1022`). Chromosphere scale is `radiusScale * activityScale` with `activityScale = 1.004 + activity*0.010 + observationEmission*0.012 + (aia_304 ? 0.010 : 0)`. Live fallback activity at JD 2461040.5 is 0.8939, and with no usable observation texture `observationEmission` is 0 (`solarObservationTexture.ts:323-325`). Expected from the layer comments: photosphere, then chromosphere, then the TR at ~1.006 R. Actual: chromosphere bases sit at 1.0129 R, 0.0069 R outside the TR. On the 2.5 R close view that is about 2.5 px on a 711 px disc. Selecting 304 Å raises the same activity to 1.0229 R. Nesting holds only for activity ≤ 0.2 with emission 0. Reachability: default live Sun; fallback activity is already above 0.2 (`fallbackSolarActivityFromJulianDate` floor 0.02, typical mid-cycle values well above 0.2).

[P2] Eruption PointsMaterial size ignores the 58° projection, and owned tests never see screen pixels — src/frontend/features/solar/sunVisuals.ts:1398-1403,2079
Scenario: live enlarged radius is 0.245998 AU (`catalogDisplay.test.ts`). Camera starts near `(0,-10,6)`, distance 11.66 AU, FOV 58°, viewport height 900. Feature particles use `size = 0.032 R`; fallback uses `0.012 R`. Three.js r0.182 sets `gl_PointSize = size * pixelRatio * (cssHeight/2) / depth` and does not multiply by `projectionMatrix[1][1] = 1/tan(29°) ≈ 1.804`. Expected for a world diameter S: `S * projY * drawingBufferHeight/2 / depth`, the same contract the chromosphere shader uses (`sunVisuals.ts:918-919`). Actual requested sizes at pixelRatio 1: default view 0.304 px (feature) / 0.114 px (fallback); 2.5 R view 5.76 px / 2.16 px. The projection-correct sizes are 1.804× larger (0.548 px / 10.39 px). `sunVisuals.eruptionAppearance.test.ts:52-60` only asserts `material.size <= 0.12 * SOLAR_RADIUS_AU`, so a 1.804× screen-size error still passes. Reachability: every live eruption draw (`sunController.ts:819-825`). Whether a GPU floors sub-pixel points at 1 px was not re-measured this pass.

[P3] Chromosphere fragments keep the full square point footprint — src/frontend/features/solar/sunVisuals.ts:929-933
Scenario: close camera, `gl_PointSize` up to the shader cap of 6 (`sunVisuals.ts:920`). The fragment shader discards only on `vAlpha < 0.008` and never reads `gl_PointCoord`. Expected: a disc or tapered spicule, matching the eruption layer’s soft-disc `alphaMap` (`sunVisuals.ts:1314-1331`) and the comment that unmasked points rasterize as hard squares. Actual: each spicule fills its square. Reachability: live chromosphere draw; most visible when the 6 px cap binds (view depth ~0.001 AU in the B063 fixture). At the default 37 px disc the projected physical width is 0.016 px and the 0.5 px floor dominates, so the square is small.

[P3] Owned tests do not pin glow colour space, TR body frame, chromosphere/TR radii, or eruption screen size — src/frontend/features/solar/sunVisuals.pointSize.test.ts:30-139, src/frontend/features/solar/sunVisuals.eruptionAppearance.test.ts:33-94
Scenario: mutate `CanvasTexture` colour space, TR `vWorldNormal` sampling, `activityScale` versus 1.006, or eruption `PointsMaterial` attenuation. Expected: the owned suites fail. Actual: `sunVisuals.pointSize.test.ts` re-implements the chromosphere formula in JS, checks shader substrings, and mocks `getCurrentViewport`; it never constructs glow, TR, or eruptions. `sunVisuals.eruptionAppearance.test.ts` checks the soft-disc mask, a world-size ceiling, pool length ≥ 1760, and two fade cases. Live constructors currently show `glow.colorSpace === ''`, chromosphere scale 1.0129 versus TR 1.006, and fallback eruption size 0.002952 AU; none of those values are asserted. The two owned files passed 10/10 on this tree.

CLEAN AREAS
- Chromosphere point-size contract (B063): shader projects `sunRadius * (660 or 200)/696340` through `modelViewMatrix`, `projectionMatrix[1][1]`, and drawing-buffer `viewportHeight` from `getCurrentViewport` (`_currentViewport` is logical viewport × pixelRatio). Clamp is `[0.5, 6]`. `onBeforeRender` refreshes height. `sunRadius` stays at the create-time radius while `onScaleChange` applies `radiusScale`; object scale carries both height and width. Type I/II speed split (`aSpeed >= 3`) matches constructor ranges 0.5–2.0 and 5.0–15.0. Limb fade uses view-space axis and Sun centre (`sunVisuals.frames.test.ts`).
- Type I heights 0.005–0.014 R = 3482–9749 km; Type II 0.007–0.020 R = 4874–13927 km, matching the shader comments within rounding. Widths 660 km and 200 km use catalog 696340 km.
- Glow `depthTest: true`, `depthWrite: false`, sprite scale `9.1 * R * pulse`. Photosphere is opaque, so the halo centre is occluded. Pulse and opacity run on decorative `timeSec`, which freezes on pause/reverse/reduced motion (`sunController.ts:690-698,812-816`).
- Eruption soft-disc map writes the falloff into RGB with A=255; `PointsMaterial` samples the green channel. `needsUpdate` is set. Pool is 2400 particles. Live physics requests `max_features=180`, so the pool is about 13 particles per admitted feature. Feature path uses `coronalToDisplay`, body-frame quaternion, fade `sin(π phase)`, and fallback dark-on-surface `max(0, sin)`. `computeBoundingSphere` runs after updates. Scale changes go through `setSunEruptionBaseRadius` from `applyScaleMode`.
- Decorative clocks: chromosphere `time = timeSec`; TR `time = timeSec * 0.4`; glow pulse `sin(timeSec * 1.7)`. Controller `dtSec` is 0 while paused.
- TR 094 Å discards; 304 Å raises opacity. Shared unit sphere geometry is scaled, not mutated. Chromosphere and TR set `frustumCulled = false`.
- `sunVisuals.ts` is unmodified versus `1c7da2f`. Dirty `sunController.ts` does not change the glow/chromosphere/TR/eruption call sequence this role owns.

UNCERTAINTIES
- No WebGL capture this pass, so glow double-encode, chromosphere missing encode, square spicules, and eruption screen size were not re-measured in pixels. Arithmetic uses the r0.182 shader contracts and the live camera defaults.
- Eruption sub-pixel pile-up from a 1 px hardware floor (2026-12-19: +26–33% disc light at a 3 px disc) was not re-rendered. Current requested default-view size is 0.30 px; whether this GPU floors at 1 px is unverified.
- TR fragment colours are shader literals, not `THREE.Color`. If those literals were authored as display values, omitting `colorspace_fragment` would show them as written. Chromosphere is the clear linear-without-encode case because it stores a managed `Color`.
- Corona `innerGlow` (`sunVisuals.ts:517-518,560`) sits in the corona shader owned by SUN03.
- `solarDisplayScale.ts` still comments the default Sun as 0.246 AU; that matches the live perihelion cap 0.245998 AU. A21’s 0.3755 AU figure is the uncapped `sqrt(radiusKm)*0.00045` value, not the catalog radius after `applySunPerihelionDisplayConstraint`.

PRIOR SUN-RECORD OVERLAP
- 2026-12-19 review / `docs/prompts/sun-review-pr136/tracker.md`: glow texture encoded twice (`createSunGlow`). Re-checked on this tree: `CanvasTexture` still defaults to `NoColorSpace`, sprite shader still encodes, finding still holds. Line is now `sunVisuals.ts:1076`, not `:1079`.
- Same review: eruption points clamp at one pixel and add 26–33% disc light at 3 px. Current sizes are `0.032 R` / `0.012 R` (were much larger). Sub-pixel request sizes remain; the light-fraction measurement was not replayed.
- Same review: corona shader omits `colorspace_fragment`. SUN03 re-filed that as P2. Chromosphere has the same omission plus a managed `Color`, filed here.
- 2026-12-17 cf6935d review: eruption fronts and photosphere captures; this pass did not re-run those pixel masks.
- B063 / `sunVisuals.pointSize.test.ts`: projection-based spicule size still present; the old 6 px pin from 0.5–100 AU does not reproduce.
- `docs/solar-eruption-modeling.md` hard-square footprint: repaired for `sun-eruptions` via `alphaMap`; chromosphere points remain unmasked squares.
