SUN10 / SUN-S3 / solarFlareArcade.ts placement vs photosphere glow
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s3-eruptions.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/solarFlareArcade.ts (complete, 147 lines; `git diff HEAD` empty)
- src/frontend/features/solar/solarFlareArcade.test.ts (complete, 49 lines; `git diff HEAD` empty)
- src/frontend/features/solar/solarFlares.ts (complete; live create/scale/parent of the arcade)
- src/frontend/features/solar/solarFlares.test.ts (arcade root, depth, scale, co-rotation cases)
- src/frontend/features/solar/solarDisplayScale.ts and solarDisplayScale.test.ts
- src/frontend/features/solar/sunVisuals.ts (`createSunGlow`, `setSunGlowScale`, photosphere/corona/TR/chromosphere radii and depth flags)
- src/frontend/features/solar/solarFrame.ts, solarGeometryContract.ts (surface-local +Y / −Z)
- src/sunController.ts (initSunVisuals glow vs spinGroup arcade, update radius, onScaleChange, dirty observation-cadence only)
- src/main.ts (unit sun SphereGeometry, mesh.scale = bodyBaseRadiusAu, applyScaleMode, frame order)
- src/sim/catalog.ts, src/data/planets.ts, src/constants.ts (display vs realistic Sun radius)
- backend/sim/solar_physics.py, solar_active_regions.py (paired_dir span 2–10°)
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json (four CME pairs)
- node_modules/three Material.js depthTest default; WebGLRenderer.getCurrentViewport; sprite shader depth
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- docs/prompts/sun-review-pr136/events.md, optics.md, tracker.md
- docs/prompts/sun-model/arcade.md and tracker.md (historical arcade claims)
- docs/solar-rotation-and-display.md (arcade feet on the rotating surface)

FINDINGS:
No findings.

CLEAN AREAS
- Live attachment. `createFlareArcade` is called only from `createSolarFlareEvent` (`solarFlares.ts:206`). The mesh is parented to `spinGroup` (`solarFlares.ts:516`, `sunController.ts:611`). The photosphere mesh is a unit `SphereGeometry(1, 128, 96)` scaled by `bodyBaseRadiusAu` (`main.ts:362`, `:483`). `setArcadeScale` sets `mesh.scale = radiusAu` (`solarFlareArcade.ts:145`). Glow is a camera-facing sprite on the Sun node, scale `sunDisplayRadius * 9.1 * pulse` (`sunVisuals.ts:1088`, `:1427-1430`; `sunController.ts:582-583`, `:813`). Arcade, photosphere, and glow therefore share one display radius on the live path.
- Feet on the photosphere, not in the glow volume as a misplaced shell. Independent CPU rebuild of `arcadeGeometry` for the four fixture CME pairs, the arcade-test polar/oblique pairs, the 0.12 fallback sink, and 2°/10° spans: every vertex radius ≥ 1 − 2e-16; both endpoints of every strand have radius 1; the middle strand roots land on the supplied source/sink (distance 0). Shader `mix(normalize(position), position, lift)` keeps those endpoints on the unit sphere at ages 0, 0.2, 1 and at `uHeightScale` 1 and 0.15. After `mesh.scale = R`, feet sit at the photosphere radius. The glow sprite is 9.1 R across (half-extent 4.55 R); the photosphere occupies the inner 1/4.55 of that sprite. Feet are on the disk edge, not floating in the halo.
- Glow vs arcade occlusion. Photosphere material writes depth (opaque, `gl_FragColor.a = 1`). Glow uses `depthTest: true`, `depthWrite: false` (`sunVisuals.ts:1082-1084`); Three.js sprite fragments keep the Sun-centre depth, so the opaque disk hides the halo centre. Arcade `ShaderMaterial` leaves the default `depthTest: true` (`Material.js:218`) with `depthWrite: false` (`solarFlareArcade.ts:131`). On-disk loops depth-test against the photosphere. Off-limb loops sit at ~1.00–1.12 R, inside the glow half-extent, which is the intended lower-corona placement. Glow `depthWrite: false` cannot hide the arcade.
- Height scale vs glow scale. `uHeightScale = coronalToDisplay(2, radiusAu) / radiusAu - 1` (`solarFlareArcade.ts:146`) is 1 at realistic R and 0.15 when `radiusAu > 2 * SOLAR_RADIUS_AU`. Catalog display radius `sqrt(696340)*0.00045 ≈ 0.3755` AU is enlarged; realistic R is `696340/149597870.7 ≈ 0.004655` AU. Fixture tube-0023 baked peak 1.1039 R becomes 1.0156 R after the 0.15 mix. `solarFlareManager.update` rescales even when `dtSec` is 0 (`solarFlares.ts:277-279`). `onScaleChange` updates glow immediately (`sunController.ts:1003-1005`); the next frame runs `sunCtrl.update` before `renderer.render` (`main.ts:1665`, `:1694`), so arcade scale catches the same radius before draw. Pause still runs that update (`sunController.ts:685-695`).
- Surface frame. Live CME directions are converted with `solarFeaturesInSurfaceFrame` (`sunController.ts:759`) before spawn. Arcade +Y north / −Z longitude matches `solarSurfaceToEclipticMatrix` on `spinGroup` (`sunController.ts:314`, `solarFrame.ts:52-55`). Glow is rotationally symmetric, so spin does not walk the halo off the arcade.
- Degenerate live inputs. Backend polarity half-separation is `max(0.005, separation_rad/2)` with separation 2–10° (`solar_active_regions.py:49`, `:90`). `createSolarFlareEvent` replaces a missing or `|dot| > 0.99999` pair with a 0.12 tangent offset (`solarFlares.ts:199-205`). Live spans stay well away from parallel collapse and from antipodes. Fixture peaks 1.076–1.118 R match `solarFlares.test.ts` bounds 1.03–1.2.
- Shader/CPU lift. `solarFlareArcade.test.ts` rebuilds `mix(radial, position, lift)` and `mix(aSurfaceTangent, aTangent, lift)` at both scales; ages 0.2 and 0.6; error < 2e-7. `uViewportHeight` is the drawing-buffer viewport height (`getCurrentViewport(...).w`). Pixel size `2*|eye.z|/(uViewportHeight * projectionMatrix[1][1])` matches a perspective pixel. `frustumCulled = false` covers the pixel-width floor.
- Ribbon vs photosphere. CPU playback of the view-plane expansion at a 2.5 R camera, 900 px viewport, display R: limb foot edges land at 0.993 R and 1.007 R. The inward edge is inside the photosphere and is depth-tested; the outward edge is a ~0.7% ribbon, not a misplaced loop. Disk-centre edges stay at 1.000018 R.
- Tests run this pass: `vitest` `solarFlareArcade.test.ts` + `solarFlares.test.ts`, 22/22 passed.

UNCERTAINTIES
- No WebGL framebuffer was captured. Glow occlusion of the disk and arcade limb placement are from shader/depth contracts plus CPU geometry, not pixels.
- `solarFlareArcade.test.ts` never asserts endpoint radius, `uHeightScale`, or glow/photosphere coincidence. Those radii are covered for one fixture pair in `solarFlares.test.ts:90-123` and `:153-154`. A mutant that lifted feet off r=1 would miss the owned unit file.
- Outer-strand `lerpVectors` parameter reaches −0.004 and 1.069 before `normalize()`. Feet stay on the photosphere; they fan ~0.03 from the middle-strand roots on fixture spans. Documented as fan-out, not a glow-radius error.
- Isolated `createFlareArcade` with identical or antipodal directions is not a live spawn. Parallel inputs collapse `across` to 0; antipodal mid-span can lerp through the origin if the interpolation hits 0.5 exactly. Live guards and 2–10° pairs do not reach those cases.
- At default enlarged scale, D3 arcade peak ~1.016 R sits in the same radial band as chromosphere bases/tips (~1.009–1.023 R at activity 0.5). Chromosphere is SUN04; glow placement of the arcade feet is still on the photosphere.
- Glow scale pulses with activity (`sunController.ts:812-813`); photosphere and arcade radii do not. Halo size breathes around a fixed disk.
- Local-system stars get `createSunGlow` only (`localSystemRenderer.ts:515`); they do not spawn flare arcades.

PRIOR SUN-RECORD OVERLAP
- `docs/prompts/sun-model/tracker.md` 2026-12-17 arcade verified: 23-strand projection, culling, both scales. Current `solarFlareArcade.ts` still uses camera-XY extrusion, blended flattened/raised tangents, and `frustumCulled = false`. This pass re-checked photosphere seating and glow radii rather than replaying the 640×480 WebGL drift numbers.
- `records/audits/2026-12-17-sun-model-cf6935d.md`: 23 attached strands and behind-the-limb occlusion. Still true: arcade `depthTest` default true; feet co-rotate on `spinGroup` (`solarFlares.test.ts` co-rotation case).
- `records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md` arcade notes are thermal-layer / #156, not this illustrative `solarFlareArcade.ts` placement. No current `solarThermalLayer.ts` in the live tree was required for this hunt.
- `docs/prompts/sun-review-pr136/optics.md` / tracker: glow `depthTest: true` hides the halo behind an opaque body; disk leak 0 in the cited clip-plane probes. Re-checked in source: glow still depth-tests, photosphere still opaque. Arcade feet remain on that same photosphere radius.
- `docs/solar-rotation-and-display.md:59-60`: both ends of a flare arcade stay on the rotating surface. Independent samples agree.
- 2026-12-19 optics colour note (glow canvas encoded twice) is a glow-texture issue, not arcade placement. Arcade fragment shader still includes `#include <colorspace_fragment>` (`solarFlareArcade.ts:120`).
