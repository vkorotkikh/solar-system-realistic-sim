SUN17 / SUN-S5 / solarPhysicsClient.ts timeout, 429, abort races, schema
REVISION: working tree on 1c7da2f (dirty)
FILES READ
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-common-protocol.md
- records/audits/2026-12-29-team-codebase-eval-evidence/briefs/sun-s5-clients.md
- records/audits/2026-12-29-team-codebase-eval-tracker.md
- src/frontend/features/solar/solarPhysicsClient.ts (complete, dirty)
- src/frontend/features/solar/solarPhysicsClient.test.ts (complete, dirty)
- scripts/solar-epoch-range.test.mjs (complete)
- scripts/solar-epoch-readiness-ownership.test.mjs
- scripts/solar-epoch-relative-base.test.mjs
- Call sites followed only as needed: src/sunController.ts (client construction, maybeRefreshPhysics, lag/unrefreshed clear, applySolarPhysicsState), src/sunController.forceRefresh.test.ts, src/main.ts (startup/time-jump force refresh, local clock), src/frontend/app/timeController.ts, src/frontend/app/frameLifecycle.ts, src/frontend/app/stateStore.ts, src/frontend/app/bodyManager.ts, src/frontend/app/simulationClient.ts, src/frontend/features/solar/solarGeometryContract.ts, src/frontend/features/solar/solarFeatureBlending.ts, src/frontend/features/solar/solarDataStatus.ts, src/constants.ts, backend/server.py (`/solar/physics`, rate limit, 19 s compute ceiling, `jd_out_of_range`, 401, CORS expose `Retry-After`), backend/sim/solar_process_worker.py (v2 schema, live_data/fidelity bind), backend/sim/solar_physics.py (hybrid fallback contract), backend/solar_delivery.py (render-v1 hash/reuse, 512 KiB/2 MiB caps)
- Docs/records consulted, not copied: README.md network-profile notes, docs/solar-render-delivery.md, records/audits/2026-12-17-sun-model-cf6935d.md, records/reviews/2026-12-19-sun-model-upgrade-ff9a26c.md, docs/prompts/sun-review-pr136/, records/audits/2026-12-04-codebase-defects.md (DEC04-005), records/audits/2026-11-17-codebase-defects.md (solar-client-01, solar-client-06), records/audits/2026-12-29-team-codebase-eval-evidence/reports/a24.md (overlap only)
- Owned tests run: 4 files, 227 passed (`solarPhysicsClient.test.ts` plus the three epoch-range scripts). Independent probes: live-shaped 429 string detail + `Retry-After: 90`, unforced vs force retry, wall-clock rollback, HTTP-date `Retry-After`, 401 classification, schema v3, 413 last-known-good, epoch-range admission, `live_data_requested`/`fidelity` mismatch, NaN/Infinity request epochs.

FINDINGS:
No findings.

CLEAN AREAS
- Timeout: browser deadline is locked at 20_000 ms (`solarPhysicsClient.ts:10`, `:510-514`), above the backend 19 s hard max / 18 s default (`backend/server.py:1008-1020`). Delivery uses `performance.now()` plus a 20 s timer; timeout wins over a late cooperative resolve. Health diagnosis has its own 2 s stages after the physics deadline. Owned deadline/abort tests passed.
- 429: `classifyHttpFailure` maps status 429 to `rate-limited` before reading `detail.code` (`solarPhysicsClient.ts:277-278`). Live backend 429 is a string `detail` plus `Retry-After: <seconds>` (`backend/server.py:2101-2106`). Probe: live-shaped 429 + `Retry-After: 90` set kind `rate-limited`, `code: null`, wait ≈ 90 s; unforced `maybeRefresh` sent no second request; wall clock rolled back 1 h left `refreshDue()` false. CORS exposes `Retry-After` (`backend/server.py:1496`). Cap is 120 s (`solarPhysicsClient.ts:233`, test `Retry-After: 3600` → 120_000). Dirty cadence uses monotonic `refreshDue()` (`solarPhysicsClient.ts:544-546`, `:634`); DEC04-005 does not reproduce.
- Abort races: force refresh and `dispose()` abort `lifetime` and the physics controller; retired work cannot publish state, failure metrics, geometry version, or a health verdict. Owned tests cover fetch/body/error-body deadline, force/dispose during delivery, stalled native readers, and late stream completion. Epoch-range scripts cover force/dispose/timeout during a 400 body so late `valid_jd_range` cannot publish.
- Schema: client requires `solar_physics_state` version 2, finite labelled TDB epochs, forcing match, `effective_forcing === 'synthetic'`, `live_data_enabled === false`, and the hybrid/synthetic fallback contract (`solarPhysicsClient.ts:79-167`). Probe rejected schema v3. First-party worker emits that contract (`solar_process_worker.py:14`, `:45-62`) and binds epoch, fidelity, forcing, and `live_data_requested` (`:141-150`). Render-v1 reuse fail-closes on unknown hash or missing arrays; 413 keeps last-known-good (probe). Epoch gate 5e-9 d and 0.01-day `solarPhysicsRequestJd` quantization held, including the 2461308.55 grid case. Default bounds `[2378495, 2524595]` sit on the 0.01-day grid.
- Auth: readable 401 classifies as `auth` (probe). README documents that the page sends no API key.
- Page wiring: `sunController.ts:258-264` constructs hybrid/`liveData: true`/`fidelity: 'high'`/`maxFeatures: 180`. Live clock sources checked (`currentJulianDate`, frame `deltaSeconds`, date parse, Now jump) stay finite. `src/main.ts` does not apply websocket `state.jd` onto `simState.julianDate`.

UNCERTAINTIES
- Epoch gate fail-opens for a non-finite request JD: `Math.abs(epoch - Number(NaN.toFixed(8))) > 5e-9` is false (`solarPhysicsClient.ts:116-118`). Probe: `maybeRefresh(NaN)` and `maybeRefresh(Infinity)` both requested `jd_tdb=NaN` and accepted a finite 200 payload. First-party `/solar/physics` 400s non-finite `jd_tdb` (`backend/server.py:2165-2173`). Live clock sources checked above did not produce NaN. Not filed without a live non-finite JD.
- Validator accepts `live_data_requested` that disagrees with the query, a mismatched `fidelity`, and a non-numeric `activity_index` (probes). First-party worker rejects the first two. Feature blending/`resolveMagneticFieldActivity` use `finiteOrNull`, so a non-numeric activity falls back. Not filed without a live producer.
- `force=true` bypasses the 429/`Retry-After` wait (`solarPhysicsClient.ts:634`). Probe: after live-shaped 429, unforced retry sent nothing; force sent a second request. Time jumps call `maybeRefreshPhysics(..., true)` (`src/main.ts:1434`). Unforced cadence still honors Retry-After. Treated as explicit force, not filed.
- `parseRetryAfterMs` ignores HTTP-date `Retry-After` (probe fell back to 30 s). First-party physics 429 sends integer seconds.
- Operator `SOLAR_PHYSICS_RATE_WINDOW_SECONDS` may be 300 s, so `Retry-After` can exceed the client’s 120 s cap. Default window is 60 s.
- Error bodies use unbounded `response.json()` (`solarPhysicsClient.ts:287-304`); success bodies are stream-capped. First-party error payloads are small.
- No long-running backend was started. 429/timeout reachability is from the coded server contract plus mocked client probes, not a live capture.

PRIOR SUN-RECORD OVERLAP
- DEC04-005 (solar retry cadence uses wall time): re-verified on dirty 1c7da2f. Physics cadence is monotonic; 429 + `Retry-After: 90` held across a 1 h wall rollback. Does not reproduce.
- solar-client-01 (epoch-gate test gap): owned tests now include the finite request/response epoch gate. The NaN fail-open above is a separate latent hole, not the original mixed-epoch miss.
- solar-client-06 (page cannot authenticate; chip blamed generic HTTP 401): current client classifies 401 as `auth`; README and `solarDataStatus.ts` describe the missing API key. Not re-filed.
- A24: physics 429 Retry-After held; realtime 429 ignore is SUN18/`solarRealtimeClient.ts`, not this client. Stale H-1 remedy is `solarDataStatus.ts`, not this client.
- 2026-12-17 sun-model record and 2026-12-19 upgrade review: no physics-client timeout/429/abort/schema finding to re-open. PR136 tracker schema-v3/`model_driven` merge note does not match this tree (client and worker are v2 + hybrid/synthetic).
- H-1 (page timeout shorter than backend compute): client 20 s remains above the 19 s backend ceiling.
