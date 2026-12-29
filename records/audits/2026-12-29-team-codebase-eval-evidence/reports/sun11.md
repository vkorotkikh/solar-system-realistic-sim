SUN11 / SUN-S3 / solarProminences.ts live wiring, catenary math, clocks
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s3-eruptions.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/solarProminences.ts (complete, 372 lines; disk SHA-256 6222a66f… matches HEAD and the 2026-12-04 intake hash; git diff HEAD empty)
- src/frontend/features/solar/solarFrame.ts (surface-local +Y north, +longitude toward −Z)
- src/frontend/features/solar/solarGeometryContract.ts (body vs surface frames; flare −Z longitude)
- src/frontend/features/solar/solarFlares.ts (live surface-local footpoint map; dt guards)
- src/frontend/features/solar/solarFlareArcade.ts (live arch construction, for contrast)
- src/frontend/features/solar/solarDisplayScale.ts (SOLAR_RADIUS_AU, coronalToDisplay enlarged 0.15)
- src/frontend/features/solar/sunVisuals.ts (createSunEruptionLayer; live point-size path)
- src/sunController.ts (solar imports, spinGroup vs flare group, decorative dt, pause)
- src/main.ts (createSunController; getSunRadiusAu)
- src/constants.ts, src/data/planets.ts (AU_KM, SUN.radiusKm 696340)
- node_modules/three/src/extras/curves/CatmullRomCurve3.js, extras/core/Curve.js, math/Vector3.js
- README.md (retained-not-wired inventory; Sun eruptions illustrative)
- docs/solar-eruption-modeling.md
- docs/adr/0006-runtime-composition-and-retained-apis.md
- docs/prompts/sun-review-pr136/events.md
- records/audits/2026-12-17-sun-model-cf6935d.md
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md
- records/audits/2026-12-04-codebase-defects.md
- records/audits/2026-11-17-codebase-defects.md (solar-visuals-08 / s5)
- my-notes/Sun_Physics_Overhaul_Plan_2026-02-23.md and Report (historical claims only)

FINDINGS:
No findings.

The live page never constructs, updates, or draws this module. A defect needs a reachable trigger on the working tree; none of the geometry, clock, or shader issues below can fire until something imports `createProminence` or `ProminenceManager`.

CLEAN AREAS
- Live wiring. `src/main.ts` loads `createSunController`. `sunController.ts` imports solarFrame, solarGeometryContract, solarPhysicsClient, solarRealtimeClient, sunVisuals, solarFlares, solarMagnetics, solarFeatureBlending, gravitationalWaves, solarObservationTexture, and solarDataStatus. It does not import `solarProminences`. Content search of `src/`, `tests/`, `index.html`, and `package.json` finds no `solarProminences` importer and no `ProminenceManager` / `createProminence` call outside the module itself. There is no `solarProminences.test.ts`. README.md:427 marks the file retained, not wired. Live eruptive drawing is `SolarFlareManager` plus `createSunEruptionLayer` / coronal loops, not this shader.
- Disk identity. Owned file is unmodified on the dirty tree (HEAD 1c7da2f). Historical SHA-256 `6222a66f537d59f3be88f2a66a63c07a769f98d7f65ca7103204539505daf3b7` still matches.
- Surface-local map, if the group were parented like live flares. `sphereToCart` (`solarProminences.ts:155-160`) is +Y north and +longitude toward −Z, the same convention as `solarFlares.ts:193-196` and `solarFrame.ts:52`. Sample: lon=+π/2, lat=0, r=1 → (0, 0, −1). Live `sunSpinGroup` is oriented with `solarSurfaceToEclipticMatrix` (`sunController.ts:314`). Attachment is hypothetical; the map itself matches the live surface convention.
- Arch feet and peak, manager spans. Independent Catmull-Rom resample (Three.js centripetal default) for spans ~15–55° and heights 0.02–0.14 R: foot radii equal `sunDisplayRadius` to ~1e-16; peak radius equals `sunDisplayRadius * (1 + maxHeight)` at curve parameter 0.5; the polyline stays in the plane of the two feet (plane residual ~1e-16); the curve does not dive through the photosphere except at the feet. Default `createProminence` at realistic R = 696340/149597870.7 AU, maxHeight default 0.05, produced 200 particles with peak/R − 1 = 0.0506 after the ±0.15% thickness jitter.
- Clock freeze at dt = 0. After `update(20)`, two `update(0)` calls left `time=20`, opacity 0.6, not expired. Finite positive dt advances `elapsedSec` one-for-one. `Infinity` dt expires the instance.
- Spawn gate. `ProminenceManager.update` requires `activity > 0.05` (`:307`). 100 steps of dt=1 at activity 0.05 and 0.04 spawned nothing. Cap is 6.

UNCERTAINTIES
These reproduce by calling the module in isolation. They are not live-path findings.

- Not a catenary. `createProminence` builds five radially projected controls and a centripetal `CatmullRomCurve3` (`:166-177`). Comment at `:128` says “catenary-approximation”. For a 28.15° / 0.08 R arch, height at quarter-span is 0.0464 R versus 0.0566 R for a sine arch and 0.0618 R for an inverted cosh arch with k=2.5 (short by 0.010 R and 0.015 R). Feet and peak still match the stated heights. Quarter controls sit at 7.31° from a foot, not at half-span 14.08°, because they are a 3D lerp toward the raised apex then re-projected.
- Header vs spawn ranges. Header height 10–100 Mm is 0.014–0.144 R at 696340 km. Spawn uses `0.02 + rand*0.12*(0.5+activity*0.5)` (`:342`), about 0.02–0.14 R (14–97 Mm). Header lifetimes weeks–months / hours–days; spawn uses 300–900 s quiescent and 60–240 s active, commented “sim time” (`:346-348`) while the updater adds `dtSec`. Live decorative time is wall seconds capped at 0.1 s (`sunController.ts:695`), not JD.
- Eruption clock vs fade. Fade-out occupies the last 30 s of `lifetime` (`:255`). Eruption may start only after `0.7 * lifetime` and then runs 30 s (`:237`, `:259-268`). Lifetime 100 s, `eruptionChance=1`, dt=1: eruption phase 0.467 at t=85 with opacity 0.30; at t=100 opacity 0 while phase is 0.967; expiry at t=102. Lifetime 60 s: at t=60 opacity 0 and phase 0.567; expiry at t=74. A late eruption is invisible for much of its lift. Full-eruption apex lift is `0.3 * sunRadius` in 30 s (`shader :77`); at 696340 km that is ~6963 km/s, versus the header’s 600–1000+ km/s.
- dt contract vs live flares. Live flare update rejects non-finite or non-positive dt (`solarFlares.ts:281`, `:366`). Prominence `update` does `elapsedSec += dtSec` with no finite/positive guard (`:249`). `update(NaN)` set time and opacity to NaN and left `isExpired()` false; a later `update(10)` stayed NaN. `update(-5)` set time −5 and opacity −0.2. `ProminenceManager.update(NaN, …)` poisoned `timeSinceLastSpawn` and child clocks. Live controller currently never calls this updater.
- Spawn/eruption Bernoulli. `Math.random() < chance * dtSec` (`:259`, `:309`) matches a Poisson process only for small dt. 8000 trials, chance 0.05, T=10 s: P(erupt) 0.396 at 60 fps and 0.397 at 10 fps versus 1−e^(−0.5)=0.393; one 10 s step gave 0.511. dt ≥ 20 s makes active `eruptionChance * dtSec ≥ 1`. Historical report claimed dt scaling “prevents frame-rate dependence”; that holds only while `chance * dt ≪ 1`. Live controller caps decorative dt at 0.1 s, which would keep the product small if this were wired that way.
- `particleCount: 1` throws. `curve.getPoints(particleCount - 1)` (`:177`) calls `getPoints(0)`, so `d / divisions` is 0/0; Three.js `CatmullRomCurve3.getPoint(NaN)` throws `Cannot read properties of undefined (reading 'x')`. Reproduced on `createProminence({…, particleCount: 1})`. `particleCount: 2` succeeds. Manager uses 150–300 (`:358`).
- Unused disk/filament path. Header promises on-disk dark filaments (`:8`). Fragment shader never reads `sunCenter` or `isOnDisk` (`:104-105`, `:111-124`); both stay at construction defaults 0 and (0,0,0). Drawing is always additive Hα (`:219-224`). `aParticleLayer` is written and unused. `AU_M` and `DoubleSide` are unused (TOOL-088).
- Display-scale contract, if wired with live `getSunRadiusAu()`. Heights use `sunDisplayRadius * (1 + maxHeight)` with no `coronalToDisplay`. At realistic R = 0.0046547 AU a 0.14 R apex matches live `coronalToDisplay`. At enlarged R = 0.246 AU the prominence apex is 0.28044 AU while live coronal points keep only 0.15 of the height (apex 0.251166 AU): 6.67× the live extra height. Shader point size `clamp(2.5 * (200 / dist), 0.8, 8)` (`:93`) saturates at 8 for every camera distance from 0.00465 to 5 (AU scene). Live chromosphere sizes points from projected physical width (`sunVisuals.ts:914-920`).
- Parenting. `ProminenceManager` adds groups to the caller’s `sunGroup` and never sets a solar-frame quaternion. Live flares sit on `sunFlareGroup` with `solarSurfaceToEclipticMatrix(J2000)` (`sunController.ts:606-611`); eruptions/loops use `applySolarGeometryFrame`. Wiring onto the unoriented Sun node would ignore IAU tilt and spin. No current caller.
- Tests. Zero tests pin feet, peak height, lifetime, pause, or spawn. Mutating the spline or the dt add cannot fail the suite.
- No WebGL capture: the module is not on the page. Geometry numbers are CPU samples of the same Three.js curve the module builds.

PRIOR SUN-RECORD OVERLAP
- 2026-12-17 sun-model review (`cf6935d`) and 2026-12-19 upgrade review (`ff9a26c`): no prominence / `solarProminences` claims to re-verify.
- `docs/prompts/sun-review-pr136/events.md`: flares, arcade, blending, eruption markers; prominences not in scope.
- 2026-11-17 solar-visuals-08 / solar-visuals-s5: module still has zero importers. README now states retained, not wired (`README.md:427`); the old live README contradiction did not reproduce. `docs/solar-eruption-modeling.md:80` still lists the file as a separate prominence implementation and correctly says its circular-point shader is not the `sun-eruptions` material.
- F-SOL-17 / R1496 / SVIS-088: still unwired. TOOL-088 unused `DoubleSide` and `AU_M`: still present, no runtime effect.
- A22 (same-day S05) recorded the same zero-importer result and listed particleCount 1, NaN dt, and unused `isOnDisk` as unwired uncertainties. Re-checked independently; not copied as live findings.
