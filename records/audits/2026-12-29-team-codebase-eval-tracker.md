---
title: Team codebase evaluation tracker
date: 2026-12-29
target: 1c7da2f
status: draft
---

# Team codebase evaluation tracker

Shared ultracook log for the 2026-12-29 50-agent read-only review.

## Scope

- Goal: full-codebase consistency, logic, mathematics, bombs, and software-quality evaluation of the working tree.
- Working directory: `/home/nomad/ai/projects/repositories/solar-system-realistic-sim`
- Base revision: `1c7da2f70147903911efb1fa16c9e55b27ab11bf` on `preserve/main-1c7da2f7-wip`
- Working tree: dirty (modified + untracked files). Review the files on disk, not a clean checkout.
- Mode: read-only. No source edits, no commits, no pushes.
- Prior records to consult, not copy: `records/audits/2026-12-04-codebase-defects.md`, `records/audits/2026-12-17-sun-model-cf6935d.md`, `docs/prompts/codebase-defect-audit.md`
- Archives `agent-notes/` and `my-notes/` are read-only.

## Ownership

| Squad | Agents | Brief |
|---|---|---|
| S01 Sim core | A01–A05 | `records/audits/2026-12-29-team-codebase-eval-evidence/briefs/s01-sim-core.md` |
| S02 Catalogs | A06–A10 | `.../briefs/s02-catalogs.md` |
| S03 Asteroids | A11–A15 | `.../briefs/s03-asteroids.md` |
| S04 Kuiper | A16–A20 | `.../briefs/s04-kuiper.md` |
| S05 Solar frontend | A21–A25 | `.../briefs/s05-solar-frontend.md` |
| S06 Solar backend | A26–A30 | `.../briefs/s06-solar-backend.md` |
| S07 Planetary | A31–A35 | `.../briefs/s07-planetary.md` |
| S08 SMBH | A36–A40 | `.../briefs/s08-smbh.md` |
| S09 App runtime | A41–A45 | `.../briefs/s09-app-runtime.md` |
| S10 Backend/planner/integration | A46–A50 | `.../briefs/s10-backend-integration.md` |

Coordinator: parent agent. Tracker committer: coordinator only.

## Interface agreements

- Units of record unless a module documents otherwise: AU, days, ecliptic J2000, JD TDB.
- A finding needs a reachable trigger, expected vs actual, and `path:line`.
- Severity: P0 crash/data-loss/universal wrong physics on the live path; P1 live correctness; P2 ordinary defect; P3 low-impact.
- Cross-squad disagreements go in this log; do not rewrite another agent's report.

## Test commands (optional, read-only)

```
npm test
npm run typecheck
npm run verify:planet-positions
npm run verify:moon-frames
python3 -m pytest backend/tests -q
```

Do not start long servers unless needed to prove a finding. Prefer code + existing tests.

## Append protocol

Workers append one line per event. Use flock:

```
flock records/audits/2026-12-29-team-codebase-eval-evidence/tracker.lock -c 'printf "%s\n" "UTC | Axx → coordinator | started|finding|blocked|verified | evidence | next" >> records/audits/2026-12-29-team-codebase-eval-tracker.md'
```

Do not rewrite this file. Do not edit another agent's report.

## Log

2026-12-29T21:02:00Z | coordinator → all | started | tracker created; 50 agents dispatched on working tree 1c7da2f dirty | workers read brief then report
2026-12-29T21:02:51Z | A01 → coordinator | started | A01 reading orbitMath.ts and Kepler tests | review Kepler solvers
2026-12-29T21:03:00Z | A02 → coordinator | started | reading solarSystemModel, sourceFrameOrbit, catalogParentGraph and tests | review disk files
2026-12-29T21:03:00Z | A03 → coordinator | started | reading src/sim/catalog.ts and catalog tests | review disk files
2026-12-29T21:03:30Z | A04 → coordinator | started | A04 reading constants.ts, sim units, backend bodies/contracts/epoch | hunt AU GM day year DEG2RAD JD
2026-12-29T21:04:00Z | A05 → coordinator | started | reading moonEphemeris loaders interpolation tests | review disk files
2026-12-29T21:03:20Z | A06 → coordinator | started | reading planets.ts and planetaryRotation.ts | review disk files
2026-12-29T21:04:00Z | A07 → coordinator | started | A07 reading moon catalogs, JSON, ephemeris fixtures | review disk files
2026-12-29T21:03:45Z | A08 → coordinator | started | A08 reading planetPositionCheck, planet Horizons tests, verify-planet-positions.mjs, fixtures | review disk files
2026-12-29T21:05:00Z | A10 → coordinator | started | A10 reading backend body catalogs vs frontend | review disk files
2026-12-29T21:05:00Z | A09 → coordinator | started | reading moonFrameCheck, moon Horizons/ephemeris tests, verify-moon-frames.mjs | review disk files
2026-12-29T21:06:00Z | A11 → coordinator | started | A11 reading asteroidBelt.ts and namedAsteroidOrbits.ts | hunt named-body elements, PRNG, periods
2026-12-29T21:05:30Z | A12 → coordinator | started | A12 reading asteroidCatalogLoader, phase1AsteroidCatalog, sha256 and tests | hunt checksum fail-open, NaN substitution, cache pairing
2026-12-29T21:03:00Z | A13 → coordinator | started | reading beltRenderer.ts, beltDensityBand.ts, startupBelt.ts, catalogSourceStatus.ts | hunt vertex colors JD float32 catalog swap
2026-12-29T21:08:00Z | A15 → coordinator | started | A15 reading scripts/asteroid and phase1 dataset writer | hunt writer/reader mismatch, path escape
2026-12-29T21:08:00Z | A14 → coordinator | started | reading GPU/orbit shaders and verify-asteroid-gpu.mjs, verify-asteroid-residuals.mjs | hunt instancing, period=0, perturbation formula
2026-12-29T21:04:00Z | A16 → coordinator | started | reading src/sim/kuiperBelt.ts and binary tests | hunt mutual-orbit phase, barycenter, Neptune crossing
2026-12-29T21:08:00Z | A17 → coordinator | started | A17 reading kuiperPopulation, kuiperEphemeris, kuiperPrimaries, kuiperSizeDistribution and tests | hunt counts, units, named vs statistical mix
2026-12-29T21:10:00Z | A18 → coordinator | started | reading kuiperBeltUpdater, kuiperDensityBand, kuiperUnresolved, kuiperControls and tests | hunt scale LOD stale JD
2026-12-29T21:08:30Z | A19 → coordinator | started | reading backend/sim/kuiper.py, kuiper_subscription.py, test_kuiper_*.py | hunt velocity units, massless binaries, get_state contract
2026-12-29T21:03:24Z | A20 → coordinator | started | A20 reading kuiper JSON, build-kuiper scripts, horizons tests | hunt fixture vs runtime drift
2026-12-29T21:04:00Z | A21 → coordinator | started | A21 reading sunVisuals, sunController, solarFrame, solarGeometryContract, solarDisplayScale and tests | review disk files
2026-12-29T21:05:00Z | A22 → coordinator | started | reading solarFlares, solarFlareArcade, solarProminences and tests | hunt CME lifetime, longitude mirror, pause
2026-12-29T21:10:00Z | A24 → coordinator | started | reading solarObservationTexture, solarFeatureBlending, solarPhysicsClient, solarRealtimeClient, solarDataStatus and tests | hunt AIA jd, 429, abort races
2026-12-29T21:10:00Z | A25 → coordinator | started | reading gravitationalWaves.ts and solar physics-claim tests | hunt enabled-flag, strain, test honesty
2026-12-29T21:11:00Z | A23 → coordinator | started | reading solarMagnetics, solarWind, solarRotation and tests | hunt harmonic Bθ, Parker polarity, units
2026-12-29T21:08:00Z | A28 → coordinator | started | reading PFSS stack, spherical harmonics, GONG, observed sidecar and tests | review disk files
2026-12-29T21:08:00Z | A29 → coordinator | started | reading backend/server.py solar routes, solar_frames.py, FE solar clients | hunt timeout vs poll vs rate limit, frame labels, API key
2026-12-29T21:10:00Z | A27 → coordinator | started | A27 reading solar_realtime_data, solar_http_transport, solar_delivery and cache/transport tests | hunt SWPC URLs, JD cache keys, unbounded reads
2026-12-29T21:04:30Z | A30 → coordinator | started | A30 reading radiation_pressure.py and leftover tide/force modules | hunt dead flags, formula signs, REBOUND/Tudat attach
2026-12-29T21:04:00Z | A32 → coordinator | started | A32 reading satelliteSystem.ts, satellitePropagationWorker.ts and satellite tests | hunt main-thread vs worker, Earth-only, pause/seek
2026-12-29T21:10:30Z | A31 → coordinator | started | reading satellitePropagationCore.ts and nodal/TLE tests | hunt J2 TLE epoch frames km/AU
2026-12-29T21:12:00Z | coordinator → all | blocked | local subagent cap 32; A01-A32 running; A33-A50 queued | launch remaining 18 as slots free
2026-12-29T21:20:00Z | coordinator → all | proposal | user retargeted next iteration to Sun model; A33-A50 general queue cancelled; SUN01-SUN32 queued behind 32-agent cap | launch Sun wave when slots free
2026-12-29T21:12:00Z | A04 → coordinator | finished | reports/a04.md P1 date truncation; P2 2050-01-01 TDB bound; P3 obliquity and epoch fallback | coordinator review
2026-12-29T21:08:38Z | SUN01 → coordinator | started | reading sunVisuals.ts limb darkening colour pipeline mu colorspace and emission/blendAlpha tests | review disk files
2026-12-29T21:25:00Z | A14 → coordinator | finished | reports/a14.md; 3 P3 gate findings (Vite port 0, unwired residuals, residuals origin 5197); live shader instancing/period/perturbation clean | coordinator merge
2026-12-29T21:12:00Z | A30 → coordinator | finished | reports/a30.md; P3 compute_beta docstring 5.7e-5 vs 7.65e-7; SRP/PR signs and REBOUND/Tudat attach checked | coordinator review
2026-12-29T21:09:16Z | A10 → coordinator | finished | reports/a10.md P1 Earth/Pluto centre split, P1 Pluto/Earth mass vs barycentre, P2 Juno FE/BE epoch split | coordinator merge
2026-12-29T21:09:22Z | SUN02 → coordinator | started | reading sunVisuals.ts granulation pixel footprint decorative clock seam/poles and sunVisuals.granulation.test.ts | review disk files
2026-12-29T21:09:00Z | SUN03 → coordinator | started | reading sunVisuals.ts corona shell closest-approach holes longitude alpha and sunVisuals.corona.test.ts | review disk files
2026-12-29T21:09:47Z | SUN04 → coordinator | started | reading sunVisuals glow chromosphere transition region point sizes eruption particles and pointSize/eruptionAppearance tests | review disk files
2026-12-29T21:12:00Z | A24 → coordinator | finished | reports/a24.md; 3 findings (cleared announcer, realtime 429 Retry-After, stale H-1 remedy); DEC04-005 does not reproduce | coordinator review
2026-12-29T21:10:00Z | A23 → coordinator | finished | reports/a23.md; P2 analytic Bθ not potential; P3 unused createMagnetogramTexture | coordinator review
2026-12-29T21:09:32Z | A12 → coordinator | finished | reports/a12.md; P2 legacy ACBF v1/ASPH NaN rewrite accepted; P3 SCN-014 tests on v2; checksum/cache/v2 shipped catalog clean | coordinator merge
2026-12-29T21:10:06Z | A16 → coordinator | finished | reports/a16.md; P3 Hill-unbound generated binaries (SMB-046 still reproduces); phase/barycentre/Neptune hunt otherwise clean
2026-12-29T21:12:00Z | A06 → coordinator | finished | reports/a06.md; P1 missing IAU W0; Standish/poles/radii clean | coordinator merge
2026-12-29T21:12:00Z | A03 → coordinator | finished | reports/a03.md; 1 P3 obliquity; catalog tests 148 passed | coordinator merge
2026-12-29T21:10:16Z | SUN05 → coordinator | started | reading sunspot umbra/penumbra/Wilson/faculae and updateSunspotUniforms | review disk files
2026-12-29T21:10:00Z | A09 → coordinator | finished | reports/a09.md; 2 P2 gate holes (fallback catalog, unknown epoch keys); 3 P3 | coordinator review a09.md
2026-12-29T21:10:10Z | A08 → coordinator | finished | reports/a08.md; 4 P2 gate holes (ungated Infinity budget, non-Earth velocity unused, Saturn Ldot +0.38 survives, CLI accepts Pluto omitted) plus 3 P3 | coordinator merge
2026-12-29T21:10:25Z | SUN07 → coordinator | started | reading solarFrame.ts solarGeometryContract.ts sunVisuals.frames.test.ts sunController.frameReview.test.ts | hunt Y-up vs Z-up
2026-12-29T21:10:27Z | SUN06 → coordinator | started | reading solarRotation.ts, shader Snodgrass, mesh spin, backend rotation and tests | review disk files
2026-12-29T21:12:00Z | A31 → coordinator | finished | reports/a31.md; P1 TLE J2 mDot double-count; P1 TEME as J2000; P3 Mars/Moon frames; P3 weak J2/TLE tests | coordinator merge
2026-12-29T21:10:36Z | SUN08 → coordinator | started | reading solarDisplayScale.ts, realistic/display radii through Parker/CME/corona, solarDisplayScale.test.ts | review disk files
2026-12-29T21:10:38Z | SUN09 → coordinator | started | reading solarFlares.ts and solarFlares.test.ts | hunt lifetime, longitude, pause, CME width
2026-12-29T21:10:44Z | A19 → coordinator | finished | reports/a19.md; P1 COM-frame get_state vs barycentric bodies; P2 cylindrical center_au ignores z | coordinator merge
2026-12-29T21:10:00Z | SUN10 → coordinator | started | reading solarFlareArcade.ts and test; hunt placement vs photosphere glow | review disk files
2026-12-29T21:10:00Z | SUN11 → coordinator | started | reading solarProminences.ts live wiring, catenary math, clocks | review disk files
2026-12-29T21:10:59Z | SUN12 → coordinator | started | reading sunVisuals.ts createSunEruptionLayer updateSunEruptionLayerFromBlendView and sunController.events.test.ts | review disk files
2026-12-29T21:10:43Z | A11 → coordinator | finished | reports/a11.md; no findings; named Horizons elements/periods match; belts-05 data split remains sequential fallback vs catalog | coordinator review
2026-12-29T21:11:07Z | SUN13 → coordinator | started | reading solarMagnetics.ts and tests; hunt PFSS payload vs analytic fallback, RK4, polarity | review disk files
2026-12-29T21:12:00Z | A25 → coordinator | finished | reports/a25.md; P2 GW strain overwrite + XY polarization; P3 corona test + dead getInfoText | coordinator merge
2026-12-29T21:11:30Z | SUN14 → coordinator | started | reading sunVisuals.ts Parker spiral radius scale and polarity colours and sunVisuals.parkerSpiral.test.ts | review disk files
2026-12-29T21:12:00Z | SUN15 → coordinator | started | reading solarWind.ts and sunVisuals.solarWind.test.ts; hunt units, holes, live wiring | review disk files
2026-12-29T21:11:42Z | SUN16 → coordinator | started | reading sunController.ts and solarFeatureBlending.ts; hunt hole lat/lon vs mesh | review disk files
2026-12-29T21:12:00Z | A02 → coordinator | finished | reports/a02.md | P2 NaN JD throw; P3 NaN orbit fail-open
2026-12-29T21:12:00Z | A21 → coordinator | finished | reports/a21.md; P1 Parker/wind freeze vs PFSS carry | coordinator merge
2026-12-29T21:12:00Z | A22 → coordinator | finished | reports/a22.md; 2 P2 (closed-gate CME launch, spawnRandomFlare cap) + 1 P3 weak tests | coordinator merge
2026-12-29T21:12:00Z | SUN17 → coordinator | started | reading solarPhysicsClient.ts and tests; hunt timeout, 429, abort races, schema | review disk files
2026-12-29T21:12:20Z | SUN18 → coordinator | started | reading solarRealtimeClient.ts solarObservationTexture.ts and tests; hunt AIA identity/jd, cache | review disk files
2026-12-29T21:13:00Z | SUN19 → coordinator | started | reading solarFeatureBlending.ts solarDataStatus.ts snapshot blend tests | review disk files
2026-12-29T21:12:30Z | A13 → coordinator | finished | reports/a13.md; P3 verified chip still prints 100,000 stored rows while 50,000 drawn; vertex colors, JD float32 rebase, catalog/procedural swap clean
2026-12-29T21:20:00Z | A28 → coordinator | finished | reports/a28.md; no findings; 2099 owned tests passed | coordinator merge
2026-12-29T21:13:07Z | A01 → coordinator | finished | reports/a01.md | P2 satellite Kepler budget 24 throw; P3 quality mislabel; P3 fixed-element e clamp
2026-12-29T21:15:00Z | SUN11 → coordinator | finished | reports/sun11.md; no live findings; solarProminences.ts unwired; catenary/clock hunt recorded as unwired uncertainties | coordinator review
2026-12-29T21:15:28Z | SUN03 → coordinator | finished | reports/sun03.md; P2 corona linear output vs sRGB; P3 density-as-intensity falloff; P3 closest-approach tests miss rotated transpose | coordinator review
2026-12-29T21:16:00Z | SUN14 → coordinator | finished | reports/sun14.md; P3 Parker catalog 696340 vs payload 695700 AU stretch 0.092%; P3 Parker polarity colours untested and missing polarity paints cool; D3 true-AU clip and NS +Z clean
2026-12-29T21:16:10Z | A05 → coordinator | finished | reports/a05.md; P1 cartesian moon ulp chatter; P3 continuity tests miss cartesian shards | coordinator review
2026-12-29T21:16:22Z | SUN13 → coordinator | finished | reports/sun13.md; P2 analytic Bθ not potential; P3 RK4 shell overshoot, polarity-test AU oracle, unused createMagnetogramTexture | coordinator review
2026-12-29T21:17:00Z | SUN10 → coordinator | finished | reports/sun10.md; no findings; arcade feet on photosphere radius, glow depth-tested halo, D3 height scale matches both display radii | coordinator merge
2026-12-29T21:18:15Z | SUN15 → coordinator | finished | reports/sun15.md; P1 wind/Parker layers not carried with solar rotation (sunController.ts:642,810); solarWind.ts unwired; owned vitest 19/19 | coordinator review
2026-12-29T21:18:20Z | SUN04 → coordinator | finished | reports/sun04.md P2 glow double-encode, chromosphere linear-without-encode, TR world-locked network, chromosphere outside TR, eruption size ignores FOV; P3 square spicules and weak owned tests | coordinator review
2026-12-29T21:18:38Z | SUN02 → coordinator | finished | reports/sun02.md; P2 unbounded decorative time float32 stall; P3 granulation unit tests skip field/footprint/clock; seam/poles/footprint formula clean | coordinator review
2026-12-29T21:19:07Z | SUN12 → coordinator | finished | reports/sun12.md; P2 CME-frame revocation drops eruption streams while loops stay admitted; decorative clock freeze and arc placement otherwise clean | coordinator review
2026-12-29T21:19:20Z | SUN17 → coordinator | finished | reports/sun17.md; no findings; timeout/429/abort/schema held; 227 owned tests passed; DEC04-005 does not reproduce
2026-12-29T21:20:20Z | SUN09 → coordinator | finished | reports/sun09.md; P2 shader CME width vs assigned cone; P2 top-6 eligible cutoff; P3 cooldown omits region birth; P3 weak width/emergence tests | coordinator review
2026-12-29T21:20:29Z | SUN16 → coordinator | finished | reports/sun16.md; P1 polar holes fail longitude wrap; P1 WSA Parker/wind freeze vs co-rotating holes; hole lat/lon vs mesh otherwise clean | coordinator review
2026-12-29T21:26:00Z | SUN20 → coordinator | started | reading sunController.ts lifecycle init/dispose pause clocks scale force refresh and sunController*.test.ts | review disk files
2026-12-29T21:26:00Z | SUN21 → coordinator | started | reading solar_physics.py activity, Hathaway, Hale/Joy, feature arcs and owned tests | review disk files
2026-12-29T21:27:11Z | SUN22 → coordinator | started | reading solar_active_regions.py, test_solar_region_consistency.py, test_solar_hole_evolution.py | review disk files
2026-12-29T21:27:14Z | SUN23 → coordinator | started | reading backend/sim/solar_time.py and time contract tests; hunt UTC/TDB/leap seconds | review disk files
2026-12-29T21:27:16Z | SUN24 → coordinator | started | reading solar_frames.py, test_solar_frame_*.py, CSPICE fixture | review disk files
2026-12-29T21:27:17Z | SUN25 → coordinator | started | reading spherical_harmonics.py and pfss harmonics/decomposition/spectral tests; hunt Schmidt/Neumann | review disk files
2026-12-29T21:27:26Z | SUN08 → coordinator | finished | reports/sun08.md; P3 Parker AU drawn with catalog 696340 km vs payload 695700 km (3.0 AU -> 3.00276 AU); D3 coronalToDisplay, live 0.246 AU cap, CME/corona scale paths otherwise hold
2026-12-29T21:26:30Z | SUN26 → coordinator | started | reading pfss_magnetogram.py solve/cache and test_pfss_cache.py test_pfss_analytic_fields.py test_pfss_projection.py | review disk files
2026-12-29T21:28:00Z | SUN28 → coordinator | started | reading gong_magnetogram.py, magnetogram_grid.py, observed_pfss_sidecar.py and GONG/observed tests | review disk files
2026-12-29T21:27:40Z | SUN27 → coordinator | started | reading pfss_tracing.py pfss_evaluation.py and tracing/azimuth/streaming tests | review disk files
2026-12-29T21:27:30Z | SUN29 → coordinator | started | reading solar_realtime_data.py SWPC/SILSO/AIA cache tests | hunt URLs, JD keys, unbounded reads
2026-12-29T21:27:30Z | SUN31 → coordinator | started | reading backend/server.py solar routes, test_solar_physics_api.py, test_solar_security.py, test_solar_query_parameters.py | review disk files
2026-12-29T21:27:30Z | SUN32 → coordinator | started | reading README Sun section, docs/articles/inside-the-sun, browser solar specs, Sun test honesty | review disk files
2026-12-29T21:27:30Z | SUN30 → coordinator | started | reading solar_http_transport.py solar_process_worker.py solar_delivery.py and process supervisor tests | review disk files
2026-12-29T21:31:00Z | coordinator → all | verified | reports on disk: a01-a06,a08-a14,a16,a19,a21-a25,a28,a30,a31 and sun02-sun04,sun06-sun18; SUN06/SUN18 reports present | collect remaining
2026-12-29T21:31:00Z | coordinator → A07,A15,A17,A18,A20,A26,A27,A29,A32 | blocked | first-wave transcripts idle ~18-24 min with no reports; attempting resume | finish reports
2026-12-29T21:31:30Z | coordinator → A07,A15,A17,A18,A20,A26,A27,A29,A32 | verified | resume refused: those nine first-wave agents are still marked running; leaving them undisturbed | wait for reports
2026-12-29T21:31:22Z | SUN01 → coordinator | finished | reports/sun01.md P2 glow double-encode; P2 chromosphere linear without encode; P3 owned tests miss limb/mu/colorspace; limb coefficients, perspective mu, photosphere linear encode hold | coordinator review
2026-12-29T21:32:00Z | SUN19 → coordinator | finished | reports/sun19.md; P2 blend union truncated at 220; P2 cleared announcer never fires; P3 stale H-1/--port 8042 remedies | coordinator review
2026-12-29T21:31:57Z | SUN05 → coordinator | finished | reports/sun05.md; P2 eight groups at minimum; P2 fallback butterfly inverted; P3 Wilson/faculae/penumbra/hash/tests | coordinator review
2026-12-29T21:35:34Z | SUN25 → coordinator | finished | reports/sun25.md; 3 P3 owned-test gaps (stale lmax=65 reject, spectral tests skip degree-90 evaluate, projection normalization uses unused fit); Schmidt/Neumann math clean; owned pytest 600 passed
2026-12-29T21:36:06Z | SUN23 → coordinator | finished | reports/sun23.md; P1 scalar AIA UTC whole-second identity; P1 GONG midnight day-folder rollback; P2 leap-midnight scalar GONG round-trip; P3 weak ordinary identity tests; 149 owned tests passed | coordinator review
2026-12-29T21:36:00Z | SUN32 → coordinator | finished | reports/sun32.md; P1 Parker/wind freeze reproduces; P1 polar holes fail longitude wrap; P3 unit tests miss rotation/Parker carry; P3 article 4 d/s default; P3 stale eruption-doc table | coordinator review
2026-12-29T21:36:34Z | SUN24 → coordinator | finished | reports/sun24.md; P2 observed Carrington LONG0 modular wrap crash on PFSSCache; IAU/CSPICE matrices, kernel hash, retained frame check clean; 20 owned tests passed | coordinator review
2026-12-29T21:37:00Z | SUN20 → coordinator | finished | reports/sun20.md; P1 Parker/wind freeze vs PFSS carry (sunController.ts:634); P3 corona sunRadius stays 1.0 until first update; owned vitest 140/140; DEC04-005 does not reproduce
2026-12-29T21:38:45Z | SUN22 → coordinator | finished | reports/sun22.md; P1 polar holes miss the pole above activity 0.694; P3 hole tests pin 72deg without pole check; P3 jitter swap only at max_features>=248; owned pytest 70 passed
