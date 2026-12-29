SUN32 / SUN-S8 / README and docs Sun claims, browser solar specs, test honesty, tracker P0/P1 Sun re-check
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s8-delivery.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- README.md (complete; Sun sections re-checked against live code)
- docs/articles/inside-the-sun/index.html (complete)
- docs/articles/inside-the-sun/article.js (complete)
- docs/articles/inside-the-sun/article.css (complete)
- docs/solar-rotation-and-display.md (complete)
- docs/solar-render-delivery.md (complete)
- docs/solar-eruption-modeling.md (complete)
- tests/browser/solar-disc.spec.ts (complete)
- tests/browser/fixtures/solar-disc.ts (complete)
- playwright.config.ts
- package.json (scripts)
- CONTRIBUTING.md (test commands)
- .github/workflows/frontend-ui.yml (browser job)
- src/frontend/features/solar/solarRotation.ts (complete)
- src/frontend/features/solar/solarRotation.test.ts (complete)
- src/frontend/features/solar/solarFrame.ts (complete)
- src/frontend/features/solar/solarFrame.test.ts (complete)
- src/frontend/features/solar/sunVisuals.granulation.test.ts (complete)
- src/frontend/features/solar/sunVisuals.frames.test.ts (complete)
- src/frontend/features/solar/sunVisuals.ts (limbIntensity, Snodgrass sample, surface colour, corona hole mask, Parker/wind updaters, hole upload, eruption layer)
- src/frontend/features/solar/sunVisuals.corona.test.ts (hole dimming tests)
- src/frontend/features/solar/sunVisuals.parkerSpiral.test.ts (header and NS tests)
- src/frontend/features/solar/solarDisplayScale.ts
- src/frontend/features/solar/solarGeometryContract.ts (admission, hole conversion)
- src/frontend/features/solar/solarFeatureBlending.ts (coronalEmission)
- src/frontend/features/solar/solarFlares.ts (score weights, spawn)
- src/frontend/features/solar/solarFlareArcade.ts (STRANDS/SEGMENTS)
- src/frontend/features/solar/solarPhysicsClient.ts (hybrid default, fetch without API key)
- src/sunController.ts (init/update Parker, wind, PFSS, loops, holes, blend)
- src/sunController.frameReview.test.ts (PFSS/loop/eruption carry; Parker/wind uncovered)
- src/main.ts (sunCtrl.update, default clock)
- src/constants.ts (DEFAULT_TIME_SCALE_DAYS_PER_SEC)
- src/data/planets.ts (SUN.radiusKm)
- src/sim/catalog.ts (star display radius)
- backend/server.py (SOLAR_PHYSICS_MODEL 540 tubes; data_driven 503)
- backend/sim/solar_physics.py (polar holes, Parker arms, PFSS lmax, tube count)
- backend/sim/solar_active_regions.py (region count, Snodgrass tuple)
- backend/sim/solar_realtime_data.py (AIA spatial_use eligible false)
- backend/sim/observed_pfss_sidecar.py (DEFAULT_DEGREE 90)
- backend/tests/test_solar_physics_constants.py (Parker footpoint co-rotation)
- backend/tests/fixtures/solar_frames/synthetic_state_2451552.json (holes, six Parker arms)
- records/audits/2026-12-17-sun-model-cf6935d.md (prior claims)
- records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md (prior claims)
- docs/prompts/sun-review-pr136/tracker.md (prior Parker freeze / optics notes)
- records/audits/2026-12-29-team-codebase-eval-evidence/reports/a21.md, sun07.md, sun15.md, sun16.md, sun06.md, sun01.md (P0/P1 re-check and overlap only)
- records/audits/2026-12-17-sun-model-cf6935d-evidence/ (article image/field.js targets exist)

FINDINGS:

[P1] Parker spiral and solar-wind layers stay frozen while the Sun, holes, PFSS and loops rotate — src/sunController.ts:634,642,809-810
Scenario: admit the captured JD 2451552 synthetic state on the production controller at realistic radius, with the camera at 2 AU so all six Parker lines and the wind layer are visible, then advance the clock by 1 day and by 10 days with no new snapshot. Expected: already-evolved SOLAR_EQUATORIAL_J2000 Parker vertices and wind tracers are carried with the Sun’s rigid 14.1844°/day rotation, matching PFSS (`applySolarGeometryFrame(..., snapshotEpoch, displayJd)` at sunController.ts:794; helper contract solarFrame.ts:87-94) and matching backend footpoints that co-rotate at the sidereal rate (`backend/tests/test_solar_physics_constants.py:67-74`; `backend/sim/solar_physics.py:791`). Actual, independent live-controller probe: at the snapshot epoch Parker, wind and PFSS share one frozen-frame quaternion. After +1 d the first Parker world position is unchanged (delta 0 AU), Parker and wind quaternions change by 1.7e-6° (numerical noise), PFSS quaternion and sample longitude advance 14.1844°, and the uncarried Parker footpoint sits 0.002649 AU from the pose obtained by rotating the epoch footpoint 14.1844° about the solar pole. After +10 d Parker longitude is still the epoch value while PFSS has turned 141.844° (wrapped). `initSunVisuals` orients `sun-parker-spiral` and `sun-solar-wind` once; `update()` redraws arcs and particles and never re-applies the frame or `carryToJdTdb`. A dummy `applySolarGeometryFrame` with `carryToJdTdb = epoch+1` produces the same quaternion PFSS actually receives. Reachability: live path whenever Parker geometry is admitted and the clock moves (`src/main.ts:1665` calls `sunCtrl.update` every frame). Default 1/24 d/s over the 30 s physics poll is about 1.25 d (~18°). Pause holds JD, so the slip starts as soon as the clock runs. A replacement snapshot whose epoch matches the clock places new already-evolved vertices correctly in the frozen frame, then the slip resumes. `sunController.frameReview.test.ts` asserts PFSS, loops and eruptions turn with the Sun and never mentions Parker or wind. Tracker P1s from A21, SUN07, SUN15 and SUN16 reproduce.

[P1] Polar coronal holes leave a bright sector at the pole — src/frontend/features/solar/sunVisuals.ts:530-536
Scenario: live synthetic path admits backend holes; the controller converts them with the payload epoch and uploads extents unchanged (`sunController.ts:761-772`, `sunVisuals.ts:2162-2170`). Backend polar holes use `center_lat=±72°`, `extent_lon=π` with the comment “wrap around full longitude at poles” (`backend/sim/solar_physics.py:714-721`). Expected: an axisymmetric polar cap, dimmed at every longitude of the pole. Actual: the corona shader treats the hole as a lon/lat rectangle and requires `dLon < hole.z`, then fades from 65% of each extent. Independent replica of that mask on the live solar-minimum extents (`extent_lat=30.1°` at activity 0.20): pole-ring min/max/mean = 0 / 1 / 0.825; 82.5% of pole longitudes have mask > 0.5; the antipodal meridian of the centre has mask 0, so `alpha *= mix(1.0, 0.2, inHole)` (`sunVisuals.ts:550`) leaves that sector undimmed. Live controller probe after reduced-motion snap: four holes uploaded, `proceduralHoleWeight=0`, north polar uniform `[lon=1.73295, lat=1.25664, extent_lon=3.1416, extent_lat=0.42]` equal to `solarHolesInSurfaceFrame` output. On that fixture polar hole the pole mask at the converted centre longitude is 0.809 and at the antipode is ~0. Equatorial fixture holes still dim fully at the centre and are clear two extents away. Reachability: every admitted synthetic snapshot that includes polar holes, including solar minimum. Corona hole tests cover compact equatorial holes and the longitude seam, not polar wrap (`sunVisuals.corona.test.ts:167-210`). `tests/browser/solar-disc.spec.ts:126-131` plants one compact equatorial hole. Tracker P1 from SUN16 reproduces.

[P3] Unit tests would not catch a broken shader rotation law, an unused limb-darkening call, or frozen Parker/wind carry — src/frontend/features/solar/solarRotation.test.ts:6-25, src/frontend/features/solar/sunVisuals.granulation.test.ts:24-36, src/sunController.frameReview.test.ts:778-826
Scenario: flip `lonOffset = -snodgrassRotationOffset(...)` (`sunVisuals.ts:273`), stop calling `limbIntensity(mu)` while leaving the polynomial in the shader (`sunVisuals.ts:317`), or leave Parker/wind in the frozen J2000 frame. Expected: the suites that claim to bind the published rotation profile, the Neckel & Labs law, and snapshot carry fail. Actual: `solarRotation.test.ts` checks the material uniform tuple, a CPU polynomial on those uniforms, `userData.rotationProfile`, and decorative `time.value === 4` at `timeSec === 10`. It never reads `SUN_SURFACE_FRAGMENT_SHADER`. `sunVisuals.granulation.test.ts` parses the `limbIntensity` function body and recovers F/I 0.8290 / 0.8002 / 0.7651; it never asserts that `main()` multiplies by `limbIntensity(mu)`. `sunVisuals.frames.test.ts` pins view-space μ as shader substrings, not a rendered limb ratio. `solarFrame.test.ts` would catch a broken CSPICE matrix, and `sunController.frameReview.test.ts` would catch PFSS/loop/eruption carry failure, but a grep of that file finds no Parker or wind assertion. `tests/browser/solar-disc.spec.ts:16-17` does pin rendered μ=0.5 ratios 0.748 / 0.704 / 0.651 within 0.04, so a removed limb multiply would fail Chromium browser CI; unsigned `drift`/`evolution` would not prove Snodgrass sense. `npm test` does not run Playwright. Reachability: CI unit runs of the owned files. Live disk code currently still applies the inverse Snodgrass sample, multiplies linear colour by `limbIntensity(mu)`, and encodes once (`sunVisuals.ts:341`). The Parker/wind freeze above is the live defect those missing carry tests would have caught.

[P3] Inside-the-Sun article still says the default clock is four days per second — docs/articles/inside-the-sun/index.html:122
Scenario: a reader follows README.md:530 to the article and reads “Simulation time advances four days per second by default.” Expected: the live default in README.md:485 and `src/constants.ts:12` is one simulated hour per second (`1/24` d/s). Actual: the article’s current-tense default is the December replay speed (+4 d/s), not the shipped start speed. The 170° / three-second rotation figure is therefore the replay, not the default page. Reachability: the article is linked from the README Solar model section. Decorative-clock, 15% enlarged-height and pause/reverse/reduced-motion claims in the same paragraph still match `coronalToDisplay` and `decorativeMotionSuppressed`.

[P3] Eruption-modeling note still describes 360 square markers as the current implementation — docs/solar-eruption-modeling.md:77-79
Scenario: README.md:534 points to this note for “the particle architecture, the repaired square-sprite defect”. Expected: the live eruption layer uses 2,400 particles and a circular alpha map (`sunVisuals.ts:1337`, `:1396`). Actual: the December banner says the repair landed, but the §2 “Current implementation” table still says `createSunEruptionLayer` allocates 360 markers and that `PointsMaterial` has “No texture or circular alpha mask.” Reachability: readers of the README-linked architecture table. Live drawing is the repaired 2,400-particle layer.

CLEAN AREAS
- README Sun claims that match the live tree: synthetic forcing; client default `forcing: 'hybrid'` (`solarPhysicsClient.ts:502`) with backend `disabled_unvalidated` fallback; `data_driven` raises HTTP 503 `solar_observed_input_unavailable` (`backend/server.py:3967-3970`); AIA `spatial_use.eligible` is false (`solar_realtime_data.py:2830-2834`); physics fetch sends no API key (`solarPhysicsClient.ts:710-713`); GONG/`/solar/observed/pfss` has no `src/` consumer, matching “the page draws the file only once the frontend switch of the next stage exists”; `solarProminences.ts` and `solarWind.ts` have no `src/` importer (live wind is `createSolarWindLayer` in `sunVisuals.ts`); snapshot blend is 1,500 ms (`sunController.ts:106`); six Parker arms (`solar_physics.py:768`, fixture `line_count: 6`); high-fidelity PFSS is degree 40 with 120 lines (`solar_physics.py:1010-1012`); observed sidecar default degree is 90; 540 tubes give 135 regions (`server.py:979`, `solar_active_regions.py:42`); measured limb curves, decorative wind clock, and “appears only when backend spiral geometry is admitted” (`createSolarWindLayer` starts `visible = false`; wind updater shows the layer only when arms exist).
- Article numbers that still match live code: Snodgrass tuple and 24.47 / 34.19 d periods; article.js Horner coefficients identical to `limbIntensity`; independent I(0.5) = 0.7476 / 0.7037 / 0.6505 (article 70.4% green); Neckel F/I recovered as 0.8290 / 0.8002 / 0.7651; 696.34 cells per radius from `SUN.radiusKm / 1000`; 23 strands × 64 segments; four flare slots; score 0.52 / 0.28 / 0.20; density weight `b / (1 + (1.5e15/n)^2)` with fallback to `b`; high-fidelity replay figures 120 PFSS lines / degree 40; article image and `field.js` targets exist under the 2026-12-17 evidence folder.
- Limb polynomial on disk: I(1) = 1/1/1, I(0) = 0.33644 / 0.26073 / 0.16604. Surface shader multiplies linear colour by `limbIntensity(mu)` and includes `colorspace_fragment`.
- Frame law: `solarFrame.test.ts` CSPICE samples, epoch-independent `SOLAR_EQUATORIAL_J2000`, and carry helper remain the right contract; PFSS uses that carry every update. Hole conversion uses the payload epoch. Equatorial hole placement tests still hold.
- Owned tests run this pass: `solarRotation.test.ts`, `sunVisuals.granulation.test.ts`, `solarFrame.test.ts`, `sunVisuals.frames.test.ts`, `sunVisuals.corona.test.ts`, `sunController.frameReview.test.ts`, `sunVisuals.parkerSpiral.test.ts`, `sunVisuals.solarWind.test.ts` — 8 files, 117 passed.
- No tracker P0 Sun finding was present to re-check. Non-Sun P1s (A04/A05/A06/A10/A19/A31) are outside this squad.

UNCERTAINTIES
- `tests/browser/solar-disc.spec.ts` was not re-run on this pass. Coefficient and μ=0.5 reference values were re-derived on CPU; rendered ratios were not re-measured.
- The article and compare page were not opened in a browser.
- Whether outer Parker arms should stay inertial between polls is a display-policy question; leaving footpoints frozen while the photosphere turns is still wrong.
- Polar `extent_lat` shrinks with activity; once the pole leaves the latitude band the wrap gap is no longer on the pole. Solar-minimum snapshots still include the pole.
- Glow/chromosphere colour-pipeline P2s filed by SUN01/SUN04 were not re-opened here.
- `docs/solar-eruption-modeling.md` §§1–5 mix a 2026-10-31 pre-repair checkpoint with a December banner; only the current-tense §2 table was filed.

PRIOR SUN-RECORD OVERLAP
- 2026-12-19 sun-model review / `docs/prompts/sun-review-pr136/tracker.md`: Parker arcs frozen at the snapshot epoch. Still reproduces; wind tracers share that frozen frame.
- `records/audits/2026-11-17-codebase-defects.md` solar-visuals-02 (via A21/SUN15): Parker and wind not carried with solar rotation. Still reproduces at `sunController.ts:634,642,809-810`.
- A21 P1, SUN07 P1, SUN15 P1, SUN16 P1 Parker/wind freeze: independently reproduced on the live controller graph with the JD 2451552 fixture.
- SUN16 P1 polar-hole wrap: independently reproduced; live uniforms after conversion match the fixture polar hole, procedural weight is 0, antipodal pole mask is ~0.
- SUN06 P3 / SUN01 P3 / 2026-12-19 optics mutants: rotation-sign and unused-limb tests still do not kill those mutants in the unit suite; browser μ=0.5 ratios remain the rendered limb gate.
- 2026-12-17 review: article and compare links still resolve; synthetic high-fidelity degree-40 / 120-line figures still match `fidelity=high`.
- B008 display-epoch hole conversion: not re-opened as a live miss; this pass saw payload-epoch conversion land on the uploaded polar centre.
- DEC04-005: not re-probed; A21/SUN17 already reported it does not reproduce.
