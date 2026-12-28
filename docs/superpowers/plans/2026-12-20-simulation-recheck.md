# Phase 1 Alpha · December 20 integration recheck

> **Historical snapshot.** The [December 28 reconciliation](2026-12-28-simulation-reconciliation.md) updates ship ownership, PR status and sequencing. The [live tracker](2026-12-17-simulation-tasks.csv) now includes V04.1–15. Counts below describe the original 85 steps.

[Build order](2026-12-17-simulation-now.md) · [Dependency tracker](2026-12-17-simulation-tasks.csv) · [Journey](2026-12-17-simulation-journey.md) · [Explorer and Saturn](2026-12-17-simulation-explorer.md) · [Planner](2026-12-17-simulation-planner.md)

**Decision** Keep the 85 steps. Use [simulator main at a1ffe3c8](https://github.com/vkorotkikh/solar-system-realistic-sim/commit/a1ffe3c82041b684ad4584e17b33711e67948178) as the control and review the older repairs as a separate change. Start performance measurements now. In parallel, connect the third workspace to a test host and review the existing route and ship changes. The first demonstration should switch Solar System → Earth → Starship, inspect a ship, then return by history with the original Solar view intact. Flight requires additional clock, route and camera checks.

## Status on December 20

| Sub-phase | Verified checks | Local candidates | Partial | Planned | Total |
|---|---:|---:|---:|---:|---:|
| 1A.1 | 3 | 4 | 4 | 6 | 17 |
| 1A.2 | 2 | 10 | 1 | 10 | 23 |
| 1A.3 | 1 | 4 | 0 | 13 | 18 |
| 1A.4 | 0 | 1 | 1 | 11 | 13 |
| 1A.5 | 0 | 0 | 0 | 9 | 9 |
| 1A.6 | 0 | 0 | 0 | 5 | 5 |
| **All** | **6** | **19** | **6** | **54** | **85** |

- **Verified** covers the pinned inputs, isolated controls and patch hashes (I01.1–2 and I02.1), reproduced transfer and search defects (T01.1 and X03.1) and existing worker tests (X01.2). A reproduced defect still needs a fix.
- **Local** covers I02.2–5, T01.2–5, V01.1–6, V02.1 and C01.1–4. Relevant working files, patches or commits exist outside main. Each still needs the acceptance check in the tracker.
- **Partial** covers the incomplete local classification, repair review and regression pass (I01.3–5), inventory without comparable timing (I02.6), jump handling without exact pause behavior (X01.5) and service results without a durable fixture (P02.1).
- **Planned** includes remaining work even where a December 17 prototype tested an idea. No sub-phase is accepted. Counts measure distinct checks and tasks. They do not estimate time remaining.

## Inputs and ownership

The December 17 reference `40a702b0` is 74 commits, 21 first-parent entries and 340 changed paths behind the reviewed main. The merged product now includes Earth, solar field and radiation changes, Standard and Enhanced resolution, and the [revised Drover mass](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/133). Main opens Solar System and Earth, runs at +4 days/s and draws 5,000 Kuiper primaries. It lacks the integrated Starship workspace, ship page service, solved drawing, general UTC controls and manual comparison form. The local +1 hour/s change is a separate choice.

| Input | Tested boundary | Decision |
|---|---|---|
| Local checkout at `1c7da2f7` | 166 commits behind the reviewed remote. 84 changed tracked files plus 71 untracked files under production and test roots. | Preserve it. Inspect the mixed changes individually. |
| `650a79b0` | 22 commits and 53 files from `40a702b0`. The common ancestor with current main is that earlier reference. | Compare selected fixes to current main, including clean merges. |
| I02 | Both ignored patches verified using [the I02 hashes](2026-12-17-simulation-now.md). The historical and candidate 46,080-byte grids matched. | Carry the input or rebuild from the documented sources. Recheck after the selected repairs. |
| `561d7a2d..38b01362` | 53-file outer-worlds change. The parent already has 87 commits outside current main. | Port the required Saturn slice and preserve the separate belt fade fix. Exclude unrelated flight work. |
| T01 and V01 | Working files based on `a1ffe3c8`, including untracked fixtures, in `feat/starship-t01-solved-trip` and `feat/starship-v01-ship-page`. | Review 16 trajectory and eight ship files. A checkout at their HEAD alone misses the work. |
| V02 | `afcfbc64` on `feat/starship-v02-tab` supplies `workspaceNavigation.ts` and its test only. | Integrate the visible tab, history, focus, viewer and recovery. |

**Working tree classification.** Comparing whole-file bytes in priority order found 38 tracked matches with main plus repairs, five more after I02, four with the older repair tip, five with the outer change and two with separate clock work. The other 30 tracked paths need hunk review. Of 71 untracked files under `src`, `tests`, `backend`, `scripts`, `public` and `ci`, one matched main, one the repair combination, 40 I02 and 26 the outer change. The other three are the adapted `kuiperControls.ts`, `kuiperDensityBand.ts` and `kuiperDensityBand.test.ts`. Matching bytes identify reusable edits without attributing authorship. Eighteen of the 78 patch paths differ in the mixed checkout.

## What failed when the changes met

| Combination | Observation | Required action |
|---|---|---|
| Main + repairs | Ten shared paths. The one textual conflict was `src/frontend/features/planetary/satelliteSystem.ts`. | Retain `Sphere` for the line bounds. Review `README.md`, `index.html`, `backend/flight/guidance.py`, `backend/server.py`, `backend/tests/test_flight_departure_burn.py`, `src/main.ts`, `src/sunController.ts` and both force-refresh and frame-review tests. |
| Repairs + I02 | Direct patch check failed. The three-way application conflicted in five files. Two startup cases still expected 5,000 after the population became 12,000. | Follow the [per-file resolutions](2026-12-17-simulation-now.md). Change only the verified and rejected Kuiper assertions in `tests/browser/startup-ownership.spec.ts`. Keep 50,000 for asteroids. The five startup cases passed on repeat. |
| Repairs + I02 + T01 + V01 + V02 controller | 34 of 35 browser cases passed initially. The new repair test stopped at the previous route label before reaching the deadline. | Expect “Route: Earth -> Mars · Illustrative path” in the additional test in `restored-layers.spec.ts`. Keep its deadline and hidden-route checks. All 35 passed on repeat with that single further test edit. |
| Outer change on main | `src/main.ts` expects `flight?.release()` from a different integration. | Reconcile with the actual lifetime owner. Keep the Earth camera and depth paths. |
| Outer change after repairs and I02 | Conflicts in `README.md`, `docs/distribution-policy.md`, `docs/distribution-rights-review.md`, `scripts/prepare-distribution.test.mjs`, `src/frontend/features/planetary/moonTexturePipeline.ts` and `src/main.ts`. | Review the maps and notices actually selected. Use one moon transform and guide policy. Reapply the latest eye and range after a band swap. The combined ship tests did not include this port. |

### Open branches to recheck before joining

These were open on December 20. The overlap probes applied only the shared paths of each branch delta to a disposable index containing the combined candidate. They establish conflict risks. Full builds of those combinations remain outstanding.

| Proposed change | Probe | Integration check |
|---|---|---|
| [#154 heat service](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/154) `85f05a61`, [#155 playback](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/155) `fe6d5574` and [#156 arcades](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/156) `ff9a26c0` | Stacked proposals. The three probes touched one, two and four shared paths respectively with no textual conflict. | Preserve thermal cadence and the user’s clock rate. Test a pulse seek with edited dates, paused flight and pending Solar work. |
| [#157 magnetosphere](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/157) `1a66edee` | Five shared paths, conflict in `src/main.ts`. | Check Earth depth, field timing, rate changes and disposal after reconciling the frame order. |
| [#158 Arsia flight](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/158) `98fc7c82` | Twelve shared paths, conflicts in `README.md` and `src/frontend/app/plannerController.test.ts`. This proposal excludes `38b01362`. | Keep piloting separate. If integrated first, check competing camera, time-jump, keyboard, viewer, vehicle data and service ownership. Only one flight controller may drive the view. |

## Verification record

Suites overlap across copies. Read each row independently. GitHub reported [nine frontend jobs](https://github.com/vkorotkikh/solar-system-realistic-sim/actions/runs/50609439272) and [two science and backend jobs](https://github.com/vkorotkikh/solar-system-realistic-sim/actions/runs/50609439285) successful on the reviewed main.

| Code under test | Observed passes | Limits |
|---|---|---|
| Clean main | 3,906 Vitest, both type checks, build, 7 production and 6 targeted Chromium cases. | Baseline for Earth, resolution and restored layers. |
| Main + repairs + I02 | 3,987 Vitest, both type checks, build, three offline builders and 7 production cases. Independent checks included 667 focused frontend, 574 backend and 5 corrected startup cases. | The production smoke tests did not catch the two wrong catalog expectations. |
| Main + T01 + V01 + navigation controller | 181 focused Vitest, both type checks, 160 pytest and 23 Chromium cases. | The controller ran in unit tests. Viewer cases used the real template with a miniature. |
| Main + repairs + I02 + T01 + V01 + navigation controller | 4,056 Vitest by default, both type checks, build, 177 pytest and 7 production cases. The corrected 35 Chromium cases passed, plus 10 Earth, resolution and radiation cases and 10 opt-in observed-field cases. | Includes the two startup edits and one route-label edit in the rehearsal. No integrated Starship tab or playback. |
| Planner on main | 97 pytest, 75 Vitest, 468 places, 412 alongside defaults and 17 options for all eight reference requests with the agent disabled. A Chromium probe preserved the legacy route and date across Earth, resolution and Back. The combined rehearsal also passed the 468-place, 17-option and Phobos assertions. | Manual form, persistent fixture and late-response checks remain open. |
| Explorer on three snapshots | 121 checks on main, 47 on the separate outer commit and 76 on a copy of the mixed checkout. | These results do not cover combined Saturn browser acceptance. |

The three default Vitest runs each skipped 27 optional cases. With the three shader flags enabled on the final combined tree, **4,073 tests passed and 10 were skipped**. The remaining cases need Earth terrain tiles. See [the staged terrain commands](2026-12-17-simulation-now.md#capture-a-control-before-the-first-feature-merge). Builds warned about bundle size. The main and belt production reports identified ANGLE D3D12 on an NVIDIA GeForce RTX 5090. Their smoke scenes use reduced resolution. Q01 still needs controlled first-use, native-resolution, terrain and sustained workspace measurements.

**Controls to retain**

- The 300-day Earth–Mars path on main turned −148.257924° in projection. The candidate turned +211.742076°. Substituting Mars as the origin without changing the Earth endpoint still returned a solved leg. V03.1 must reject this before Follow can start. Drover’s current departure and arrival burns in the same fixture are about 14,339.21 and 10,096.74 seconds.
- 1,873 of 73,414 UTC midnight checks displayed the previous date. Cached, pending and stalled worker tests pass. Exact-epoch handling on ordinary pause and arrival still needs a test.
- Searching “Moon” still put Ariel first. The three belt searches were empty. Use accepted catalog IDs and verify Vesta’s late replacement and Eris after a paused seek.
- Main has 441 public files and 12 retained inputs, with 50 of 54 product reviews unresolved. Both the repair and belt trial and the combined ship trial have 442 public files and 14 retained inputs, with 56 of 60 unresolved. The separate distribution rights check fails. Recount after selecting Saturn assets. External distribution remains on hold.

### Repeating the checks

Use [I01 and I02](2026-12-17-simulation-now.md) to isolate the copies, resolve the conflicts and check the data. Node 22.23.2, npm 10.9.8 and Python 3.12.13 were used for the pinned runs. The offline npm install requires a populated cache. A second browser run on the host Node 24.21.0 passed the same production, Earth, resolution, radiation and observed-field cases. It is excluded from the counts. In each candidate, include untracked source and fixtures before testing. Use a three-way merge for edits to shared paths like `src/main.ts` and `backend/server.py`. Retain the named additional assertions. Review the staged result before running these commands in that copy.

```sh
npm ci --offline
npm run typecheck && npm run test:types:ui
npm test -- --maxWorkers=4
(
  unset DISPLAY WAYLAND_DISPLAY UI_HARDWARE_WEBGL
  LIBGL_ALWAYS_SOFTWARE=1 PLANET_SHADER_GPU_TEST=1 ATMOSPHERE_GPU_TEST=1 EARTH_SHADER_WEBGL_TEST=1 \
    npm test -- --maxWorkers=4
)
VITE_BACKEND_ORIGIN= npm run build
uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt python -m pytest -q \
  backend/tests/test_shipyard*.py backend/tests/test_planner_http.py \
  backend/tests/test_trajectory_endpoint_budget.py backend/tests/test_http_owner_disconnect.py
# WSL hardware run. Omit the display and GPU settings for the ordinary software run.
(
  unset DISPLAY WAYLAND_DISPLAY
  export UI_HARDWARE_WEBGL=1
  npm run test:production
  npm run test:browser -- --project=chromium --workers=1 \
    tests/browser/{kuiper-band,startup-ownership,restored-layers,trip-assistant,shipyard-viewer}.spec.ts
  npm run test:browser -- --project=chromium --workers=1 \
    tests/browser/{earth-zoom,earth-workspace,graphics-resolution,solar-radiation}.spec.ts
  npm run test:browser -- --project=chromium-observed --workers=1 tests/browser/observed-field.spec.ts
)
```

**Snapshot fingerprints.** These are Git tree IDs from disposable indexes. They identify file contents for comparison and are not remote commits. The [December 17 trial](2026-12-17-simulation-trials.md) used a different base.

| Contents | Git tree |
|---|---|
| Main plus resolved repairs | `5e2c45c00e73c000d121bbd3c39b29d7eed92728` |
| Plus I02 before startup edits | `8b245440ff7da201b4337abce4c5ebafe5b7e39e` |
| After both startup edits | `8ad382d2048255f58975e37e9b96ef76c65a9ced` |
| Plus 26 ship changes before the extra route assertion | `c52f57047796dac0a74ae3a5e9b7ef59de31b86a` |
| After the extra label assertion | `0bcd144ba3446fbdaa7f4ef01aff1635cd96e2fa` |

To detect newer local edits, generate a relative-path SHA-256 manifest in each source worktree. The manifest digests were `0cd88d5100cca97ab9ec5730d19e9d38bda23e021808a4c2e26a727c639e8347` for T01 and `510297f934ce3d8533ae037cd0ecdbb6b152ab0ae6efaf936ffa37ff8ab957ee` for V01.

```sh
{
  git diff --name-only a1ffe3c8 -- src tests backend .github/workflows
  git ls-files --others --exclude-standard -- src tests backend .github/workflows
} | LC_ALL=C sort -u | xargs -d '\n' sha256sum | sha256sum
```

When a head or manifest changes, record the new version, repeat the affected probes and keep the combined release checks open until the integrated build has evidence.
