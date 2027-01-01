# Phase 1 Alpha · Solar system implementation plan

**Reconciled December 28, 2026** with [PR #188](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/188) at `cc3894d4` and [main](https://github.com/vkorotkikh/solar-system-realistic-sim/commit/507d57d26056529358c1619e7741146af3335473) at `507d57d2`.

[**Starship build spec**](2026-12-28-simulation-starship.md) · [100-step tracker](2026-12-17-simulation-tasks.csv) · [Rehearsal and gaps](2026-12-28-simulation-reconciliation.md) · [Journey](2026-12-17-simulation-journey.md) · [Explorer](2026-12-17-simulation-explorer.md) · [Planner](2026-12-17-simulation-planner.md)

**Starship owns every ship-specific interaction.** Choose a ship, inspect it, launch, steer, set thrust in g, engage autopilot, operate onboard equipment, check a payload or follow a solved route from one tab. Other views can show passive status and a link back. Solar System retains general route planning, comparisons and astronomical exploration. The simulation shares one physical clock.

The original 85 IDs remain. **15 new V04 steps bring Alpha to 100** across the same six sub-phases. The new steps cover both the existing five-ship flight system and the missing integration work. Seven ships can be inspected. Starship Block 3 and Drover Heavy still lack live flight models. Their V03 journey uses animated playback.

## Origins and merge order

The December 16 [simulation backlog](2026-12-16-simulation-backlog.csv) at [`40a702b0`](https://github.com/vkorotkikh/solar-system-realistic-sim/tree/40a702b0b7d05f52682c8810e64aaa1a13f8eb71) listed 53 items across Now (13), Next (19), Later (16) and Research (5). Its starting points describe that checkout, including local experiments. Use the [current tracker](2026-12-17-simulation-tasks.csv) for status and dependencies.

Vadim named the Now group **Phase 1 Alpha** and asked for smaller, testable steps and isolated prototypes. Codex and the [December 17 reviewers](../../prompts/simulation-now/tracker.md) wrote 85 steps, then [rechecked the plan on December 20](2026-12-20-simulation-recheck.md). The [December 28 review](../../prompts/simulation-now/pr188/index.md) added 15 steps to put all ship controls in Starship. The six labels 1A.1 through 1A.6 describe work within that one phase.

1. **Publish the plan independently.** This document records scope and acceptance tests. Merging the plan leaves the running simulation unchanged.
2. **Review [#188](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/188) as the Starship implementation.** It supplies the gallery and flight workspace. Its reviewed head includes #165 and #184. Check that ancestry again before merging. V04 tracks the remaining controls and continuity work.
3. **Integrate [#164](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/164) for solved transfers.** Its [six-review outline](https://github.com/vkorotkikh/solar-system-realistic-sim/blob/40b56e334152a2f58b16ed06d193ff58e3083c5c/docs/plans/starship-tab.md) covers a narrower scope. V04 now includes manual flight in Alpha. Use #164 for T01 and verify it with the merged workspace before enabling V03 playback. Inspection and piloting can proceed independently of T01.

## What to do first

1. **Take #188 as the candidate.** Its workspace, gallery, existing controls, model pages and flight clock are the starting point. Verify the actual integration with current main and capture performance controls in parallel. Preserve the latest Chariot work. Do not import the already-included #165 and #184 again.
2. **Fix flight ownership before adding new flight features.** Start with V02.1–2 and V04.1. Test 0.38 g and guidance through Earth, Solar, Back and Forward. Remove silent cutoff, automatic Resume on entry and stale loads. Make live guidance, requested g, delivered g and limitations visible. Move vehicle checks and Hold into Starship. Preserve the five live spacecraft and all ship content.
3. **Review three independent pieces.** Check the two on-demand model viewers in V02, [#164’s solved paths](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/164) in T01 and date/camera behavior in X01–2. Inspection and manual flight work without a planned transfer. Keep the comparison form independent. Continue I02, C01 and X03 with their own gates.
4. **Join for playback.** Once flight ownership, the viewer, route, clock, camera and performance baseline are ready, connect V03. A pilot must explicitly end a live or held flight before starting a solved ride. A Solar link opens a preview. Only Follow inside Starship starts playback.

**First acceptance demonstration** Fly Hyperion at 0.38 g, maneuver, engage Autopilot, inspect Earth and return. Take control, coast, Hold, change the exploration date and return without restarting the ship. Resume once at the saved instant. End the flight, inspect either backend ship and check that live flight controls are unavailable for it.

| Sub-phase | Steps | Acceptance boundary |
|---|---:|---|
| **1A.1 · Baseline** | 17 | I01.1–6, Q01.1–5 and I02.1–6. Isolate main, the ship integration, optional repairs and expanded belt. |
| **1A.2 · Building blocks** | 23 | [T01.1–5 and V01.1–6](2026-12-17-simulation-journey.md), [X01.1–7](2026-12-17-simulation-explorer.md) and [P01.1–5](2026-12-17-simulation-planner.md). Verify solved states, the two model pages, UTC controls and destination search. |
| **1A.3 · Exploration** | 18 | [X02.1–7, C01.1–5 and X03.1–6](2026-12-17-simulation-explorer.md). Camera and guide restoration, Saturn, Ceres, Vesta and Eris. |
| **1A.4 · Starship and comparisons** | 28 | [V02.1–5](2026-12-17-simulation-journey.md) for tabs and inspection, [V04.1–15](2026-12-28-simulation-starship.md) for all ship operations, [P02.1–8](2026-12-17-simulation-planner.md) for independent Solar comparisons. Start the tab work as soon as its inputs are available. |
| **1A.5 · Journey playback** | 9 | [V03.1–9](2026-12-17-simulation-journey.md). Play a qualified solved leg, animate burns, scrub, leave a marker and return. |
| **1A.6 · Integrated release** | 5 | Q01.6–10. Verify the connected journeys, interruptions, loaded assets, cost, accessibility and release decision. |

**Reading the tracker** Six verified checks establish the comparison, reproduce existing defects or confirm existing tests. Eight local candidates are outside the proposed PRs. Fifteen steps have implementations in review, 20 have partial coverage or known gaps and 51 are planned. No sub-phase has complete acceptance. The CSV’s `After` column orders final checks. Earlier work may use fixtures. A step with an existing implementation needs verification before being checked.

## Constraints

- Use Node 22.23.2, npm 10.9.8, Python 3.12.13, [project setup](../../../CONTRIBUTING.md), [runtime ownership](../../adr/0006-runtime-composition-and-retained-apis.md) and [numerical policy](../../../src/sim/TESTING_NUMERICS.md). Record a control, the change, the repeat result and remaining limits for each review.
- Keep the nine-place offline planner and explicitly label illustrative paths. A partial search can return a complete direct leg. Keep ranking confidence, ability to render a path, budget feasibility, playback and piloting as separate results. Never send credentials to a ship frame.
- The [December 20 recheck](2026-12-20-simulation-recheck.md), [original backlog](2026-12-16-simulation-backlog.csv) and [December 17 trials](2026-12-17-simulation-trials.md) preserve earlier decisions and counts. The December 28 contract governs current ship work. The [Next outline](2026-12-17-simulation-next.md) retains additional hulls, new starting orbits, maneuver lessons and full mission timelines. Carry the local plans, briefs and inputs with the reviewed handoff.

## I01 · Establish a current control

- [x] **I01.1 · Pin the comparison.** Use the [December 28 revisions](2026-12-28-simulation-reconciliation.md). The mixed checkout at `1c7da2f7` is a source of local plans and candidates. The independent repair tip `650a79b0` is based on `40a702b0`. Compare the outer-worlds tip `38b01362` against its immediate parent. Preserve each of these inputs.
- [x] **I01.2 · Isolate control and candidates.** The [integration recipe](2026-12-28-simulation-reconciliation.md#reproduce-the-comparison) separates PR code, proposed merge and T01 trial. Recheck when a head changes. For the independent repairs and I02, use this separate control setup in Bash with all required revisions present.

```sh
refs=$(git rev-parse --show-toplevel)
trial=$(mktemp -d)
base=507d57d26056529358c1619e7741146af3335473
repairs=650a79b077a09aa830b2e96df8d6f2d96e62a9a7
git rev-parse HEAD origin/main "$base" "$repairs"
git status --short -uall > "$trial/local-status"
git clone --local --no-checkout "$refs" "$trial/control" || exit 1
git -C "$trial/control" checkout --detach "$base" || exit 1
git -C "$trial/control" worktree add --detach "$trial/alpha" "$base" || exit 1
for tree in control alpha
do
  (cd "$trial/$tree" && npm ci) || exit 1
done
cd "$trial/alpha" || exit 1
```

- [ ] **I01.3 · Review overlapping inputs.** Classify each outstanding hunk. Preserve upstream Earth assets, atmosphere, satellite depth, observed fields, radiation and resolution behavior. Record the local clock change separately. Keep the 12,000-body catalog and the outer-worlds fade adaptation distinct. The working checkout is useful for selective comparisons. Replacing shared files wholesale would remove upstream work.
- [ ] **I01.4 · Reconcile repairs once.** Compare observation expiry, provider deadlines, cancellation, bounded planner windows, moon caches and satellite failures. Use `git merge-tree --write-tree --name-only <reviewed-commit> "$repairs"` with the actual candidate revision. Over the December 28 trial of main plus #188 there are three conflicts. Preserve flight documentation in `README.md`, combine mission and deadline checks in `src/frontend/app/plannerController.test.ts`, and retain `Sphere` for satellite depth in `src/frontend/features/planetary/satelliteSystem.ts`. Check clean merges too. Use only the isolated clone for resolution. Give I02 a clean reviewed snapshot with any exclusions recorded.
- [ ] **I01.5 · Recheck existing behavior.** Exercise direct zoom to Earth, Earth history and terrain fallback, graphics resolution in all available views, default and opt-in observed fields, solar radiation, both ship models and the offline planner. Keep fallback, retry and disposal cases. Run on the control and each proposed integration. Run the opt-in observed-field cases in their own Chromium project.

```sh
npm run verify:distribution
npm test -- src/frontend/app/modelWorkerController src/frontend/app/timeController src/frontend/app/graphicsResolution src/frontend/features/earth/earthView src/frontend/features/solar/observed src/frontend/features/planetary src/sim/loadMoonEphemerides
npm run test:browser -- --project=chromium earth-workspace earth-zoom graphics-resolution solar-radiation restored-layers startup-ownership trip-assistant
npm run test:browser -- --project=chromium-observed observed-field
uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt python -m pytest -q \
  backend/tests/test_shipyard*.py backend/tests/test_planner*.py \
  backend/tests/test_observed_pfss*.py backend/tests/test_solar_silso_cache.py
```

- [ ] **I01.6 · Choose the release baseline.** Record the current main revision, accepted repair set, code and asset manifests, exclusions and control results. Keep isolated changes out until reviewed. Main currently has 441 public files plus 12 retained inputs. Block on lost assets, incompatible vehicle data, unclassified changes being included or regressions. If repair review stalls, continue the independent feature work on the verified control and keep the repairs separate.

## I02 · Move the 12,000-primary catalog onto the current base

The layer on the reviewed main draws 5,000 primaries. The earlier 6,268-body version is historical. The 12,000-primary model (`docs/kuiper-belt.md` in the original checkout) is a local candidate. For repeatable results preserve the two input hashes and replay the catalog **before** any overlapping outer-worlds edits.

- [x] **I02.1 · Pin both Kuiper inputs.** Verified the current and previous patch hashes. Both inputs are ignored by Git. Preserve them with a review handoff or rebuild from the pinned inputs. Verify the hash before applying the current patch. Use the old one only as a historical identity control.

```sh
patch="$refs/artifacts/kuiper-12000/kuiper-12000-40a702b.patch"
old="$refs/artifacts/kuiper-p85/kuiper-catalog-40a702b.patch"
printf '%s  %s\n' 82ad5a0c6d15c57c76d86d9fc668c95878d1394c327d179187ece70187e64cc8 "$patch" | sha256sum -c - || exit 1
printf '%s  %s\n' 943869da65c053de802f64b8884f2cb0a4ae18a4d8247e7052856a179e22df80 "$old" | sha256sum -c - || exit 1
git apply --numstat "$patch" > "$trial/kuiper-files.tsv"
mkdir "$trial/history"
(cd "$trial/history" && git apply --include=src/data/kuiperPrimaries.json --include=public/data/kuiper-band.bin "$old") || exit 1
```

- [ ] **I02.2 · Resolve the three-way application.** Start with the reviewed I01 snapshot in its own clean candidate tree. The December 20 direct `git apply --check "$patch"` failed. Recompute conflicts on the selected December 28 build. Run `git apply --3way "$patch"` only in that disposable integration tree. Inspect `git diff --name-only --diff-filter=U` against the historical five files below and review even cleanly merged code. Preserve the I01 changes. Ensure no unmerged entries remain, inspect the staged diff and run `git diff --cached --check`. The 78-path delta plus the startup assertion update affects 79 paths.

| Conflict on the tested base | Required result |
|---|---|
| `ci/public-asset-allowlist.json` and `docs/data/distribution-files.json` | Retain both Earth atmosphere-table entries plus the Kuiper grid, sizes, hashes and provenance. Validate the complete inventory. |
| `docs/distribution-policy.md` | Remove the stale count or recalculate from the verified register. Keep existing rights restrictions. |
| `records/INDEX.md` | Preserve the Sun entry and add the Kuiper record chronologically. Keep the latest update date. |
| `src/main.ts` | Retain Earth’s local scale, center and north computations. Use one label loop with the Kuiper branch. Apply Earth occlusion to that branch before placing labels. Check decluttering, toggles and paused time. |

- [ ] **I02.3 · Rebuild offline.** Reproduce primaries, grid and fitted targets from `scripts/source-snapshots/kuiper/`. Expect 3,646 qualifying catalog rows including Pluto. Compare the old and new 46,080-byte grids byte for byte. Match all 1,277 historical IDs, including the 16 tied at the old cutoff. Compare identities before rounding. Check the 12 fitted targets through 2000–2050 and labeled orbital fallback outside coverage.
- [ ] **I02.4 · Check live objects and ranking.** Require 3,645 catalog + 7,723 modeled hot + 632 modeled cold primaries, no companion instances, 12 label targets and one separate Pluto. Verify 12,000 distinct CSV identities with descending sizes, tied ranks, origin and blank mass and gravity for model entries. Bind Eris by SPK 20136199. In `tests/browser/startup-ownership.spec.ts` update both the verified and rejected catalog cases from 5,000 to 12,000 only for the new population. Keep the separate 50,000-asteroid assertion and the 5,000-object control on main. Both stale assertions failed in the December 20 rehearsal.
- [ ] **I02.5 · Break and recover the optional band.** Exercise missing, truncated, one-bit-corrupt and delayed grid responses. Only one realistic-scale band may appear. Verify labeled model fallback, diameter slider, hide, pause and reveal after a seek. Reject stale results. Keep 20% contours around 31.58/50.85 AU for the catalog and 33.50/51.56 AU for the model. Enlarged mode suppresses the bands. Use a simulated camera change for the independent I02 test. At C01.4, forward camera changes through `kuiperControls.ts` and save and reapply the last eye and range in `kuiperDensityBand.ts` on every async replacement. Reuse the local fade regression in `kuiperDensityBand.test.ts`. It is absent from the original patch.
- [ ] **I02.6 · Measure and hand off.** Compare with Q01.5 on the same device. Separate startup JSON costs from the lazy grid. Recheck Earth, solar, service and offline controls. The December 20 repair plus belt build had 442 public files, 14 retained inputs and 56 unresolved product reviews. Recount after any further asset change. Give X03 a source-aware index and repeat the older-source Eris test if the expansion is withdrawn. Do not delay other work solely for this catalog.

```sh
node scripts/build-kuiper-band.mjs --check
node scripts/build-kuiper-primaries.mjs --check
node scripts/build-kuiper-ephemeris.mjs --check
cmp "$trial/history/public/data/kuiper-band.bin" public/data/kuiper-band.bin
npm test -- src/sim/kuiper src/frontend/features/asteroids scripts/kuiper scripts/main-label scripts/build-kuiper scripts/prepare-distribution src/main.orbitClosure src/main.moonLifetime src/frontend/features/solar/observed
npm run test:browser -- --project=chromium kuiper-band restored-layers startup-ownership
npm run verify:distribution
```

**C01 handoff.** Review the scope of `git diff 561d7a2d 38b01362`. Its 53 files include outer worlds beyond Saturn. Keep unrelated ship and map content outside Alpha unless separately selected. Port the required ring, globe, scale, label and guide work and its tests. Keep the current `flight?.release()` camera handoff and preserve the Starship adapter. The December 20 rehearsal of the full change over I02 produced six conflicts. See the [conflict list](2026-12-20-simulation-recheck.md) before choosing the port.

## Q01 · Measure the product and accept the combined build

### Capture a control before the first feature merge

Current `tests/production/frontend.spec.ts` and `earth-view.spec.ts` exercise the compiled product with `renderScale=0.5`. They are valuable smoke tests. The performance comparison needs fresh loads of `/` at native resolution. Keep the measurement harness identical on the control and every candidate.

- [ ] **Q01.1 · Define the production run.** Add opt-in `tests/production/metrics.spec.ts` under `playwright.production.config.ts`. Use one worker, 1440 × 900, DPR 1, reduced motion, three fresh foreground contexts per series, cold caches and no stored resolution preference. Start at 2026-12-17T12:00:00Z with a harness-only offset to `Date.now()` and zero-argument `new Date()`. Keep explicit dates, native animation frames and performance timers live. Record actual starting speed. Main uses +4 days/s, while a separate local change starts at +1 hour/s. Compare like speeds. Allow a dedicated timeout for the metrics suite, including slow software rendering. Budget each scene for warm-up, collection and teardown. Leave `TERRAIN_DIR` and diagnostic sizing overrides unset on the ordinary profile. Disable optional observed fields. In both production suites intercept service paths including `/planner/`, `/solar/radiation` and only the exact model routes `/shipyard/starship` and `/shipyard/drover` at the configured service origin plus external HTTP with deterministic refusals. Keep local assets, including `/shipyard/arsia/` and `/shipyard/scirocco/`, and terrain discovery real. Measure the live service and first explicit model load separately.
- [ ] **Q01.2 · Count bytes and first use.** Set the resource timing buffer to 2,048 before navigation and detect overflow. Navigate with `waitUntil: "commit"` so the readiness probe can start before load completes. Measure from navigation start to visible nonzero `#space-canvas`, numeric AU range, enabled `#toggle-play` and hidden `#renderer-unavailable`. Capture settled worker, catalog, surface maps, atmosphere and night lights separately. Reject missing or broken assets, including `[surface-maps]` warnings even when the layer reports ready. Sum completed same-origin Navigation and Resource Timing entries at each cutoff. Exclude mocked responses. Save encoded payload bytes, transfer bytes, counts and pending requests. Include worker retries in bytes and use the latest successful response for recovery assertions. Report missing worker or catalog delivery as inconclusive.
- [ ] **Q01.3 · Sample four scenes.** Validate `data-workspace=solar`, the expected unconfigured `HEAD /terrain/base/terrain-base.json` response of 204 and `data-terrain=none`. Record actual `#graphics-resolution`, `#resolution-size`, drawing-buffer size, DPR and any limit. Cold-load Standard at `/` and Enhanced at `/?renderScale=2` in separate fresh contexts. Report any live switch as a warm run. Run the four scenes below for each series. Discard five warm-up frames after each transition. Collect at least five seconds and 60 foreground frame intervals. For p99 claims use a longer run with at least 300 intervals and record sample size. Report a timeout or hidden tab as incomplete. Collect JavaScript heap before and after each scene using `Runtime.getHeapUsage.usedSize`. This proxy excludes GPU, worker and process memory.

| Scene | Action | Ready to sample |
|---|---|---|
| Overview | Cold load the default view | Sun focused, range valid, expected resolution and all readiness checks met |
| Saturn | Select `saturn` and Follow | Settled center distance. Repeat at matched range if C01 changes default framing. |
| Moon | Open Navigation and use `#focus-moon-llo` | Following Moon, realistic scale, about 1,837 km from its center |
| Paused | Pause the same lunar view | Pressed pause state, unchanged simulation date and positions, continued rendering |

- [ ] **Q01.4 · Validate measurement quality.** Negative controls include a short buffer, a failed worker and a hidden tab. Save raw timings, revision, asset manifest, CPU, actual canvas renderer, browser, OS, mode, resolution, terrain profile and viewport. Distinguish a request for hardware from an identified adapter. Flag Limited resolution, context loss or fallback. Verify that reset after context loss preserves safe defaults. Use median and nearest-rank p95 in ms per scene with total duration and frame count. Include p99 for the ride and workspace stress run.
- [ ] **Q01.5 · Establish the comparison.** Measure the current main control and the accepted I01 base first. Repeat on I02, before and after gallery entry, first inspection, warm reopen and live flight, after the Saturn port and at release. Record the median and range of three runs per condition. Keep software and hardware series separate. Archive the results and reports outside the tree immediately after each run, including the distribution manifest and build provenance when present. Detached builds can share the same HEAD. Investigate persistent regressions outside normal run spread. No global Alpha frame or memory budget has been agreed.

```sh
# Use only after the metrics spec exists. Archive each run before reusing its port.
(
  unset TERRAIN_DIR VITE_RENDER_SCALE VITE_UI_WIDTH VITE_UI_HEIGHT
  VITE_BACKEND_ORIGIN= VITE_SOLAR_OBSERVED_PFSS=0 npm run build || exit 1
  Q01=1 npm run test:production -- --project=production-chromium --trace=off --repeat-each=3 tests/production/metrics.spec.ts
)
# WSL D3D12 only, with a distinct output port.
(
  unset DISPLAY WAYLAND_DISPLAY TERRAIN_DIR VITE_RENDER_SCALE VITE_UI_WIDTH VITE_UI_HEIGHT
  UI_PRODUCTION_PORT=4186 UI_HARDWARE_WEBGL=1 Q01=1 npm run test:production -- --project=production-chromium --trace=off --repeat-each=3 tests/production/metrics.spec.ts
)
```

**Terrain profiles.** The combined shader run left ten cases untested without a staged pack. Use the same local terrain and tiles for all ten. These cover six decoder references, a dateline seam, terrain sampling, browser delivery and GPU coast agreement.

```sh
(
  export TERRAIN_DIR="${TERRAIN_DIR:?Set TERRAIN_DIR to the staged terrain pack with tiles}"
  export TILE_TEST_DIR="$TERRAIN_DIR/tiles"
  test -d "$TILE_TEST_DIR" || exit 1
  EARTH_TILE_BROWSER_TEST=1 EARTH_COAST_GPU_TEST=1 flock /tmp/earth-gpu.lock npx vitest run --maxWorkers=1 \
    src/frontend/features/earth/tiles/{decoder,coast,source,reader.browser,coastGpu}.test.ts
)
```

Apply the [existing Earth validation](https://github.com/vkorotkikh/solar-system-realistic-sim/blob/cc3894d4ef5cc457bedc1db08968105b9f3377cb/docs/earth-validation.md) to a staged full base and the [fine-flight checks](https://github.com/vkorotkikh/solar-system-realistic-sim/blob/cc3894d4ef5cc457bedc1db08968105b9f3377cb/docs/earth-flights.md) when that data is present. Keep the dedicated five-run, matched-device tests, 16.7 ms warm pan p99 and existing first-draw, memory and upload limits. An ordinary no-pack run cannot certify these profiles. List untested configurations and existing misses. Preserve direct Earth zoom independently of the workspace switch.

### Shared controls

| Surface | Integration contract | Regression test |
|---|---|---|
| Navigation | V02 owns Solar System, Earth and Starship activation and browser history. Keep the tab strip and app recovery reachable. A workspace can hide `#solar-panel` while `#control-panel` and the shared clock remain visible. | Preserve `?tab=earth` and `?tab=starship`, preserve unrelated query parameters and fragments. Test manual keyboard activation, history branch, failed activation and Earth disabled. |
| Time | After preflight X01 retains `flight?.onTimeJump()` → `earthNavigation.cancelPending()` → `modelWorkerController.invalidateSnapshot()` → solar refresh. A valid external Jump or Step leaves playback, restores borrowed state, seeks and pauses. A reverse request exits with an explanation. Invalid input leaves state untouched. | A→B→A delayed reply, ordinary pause and arrival require correct epoch. If thermal playback lands, preserve its rate and seek semantics separately. |
| Camera | X02 lends one immutable snapshot to V03. Gate competing camera updates only while the ship owns the view. Background flight never moves the Earth or Solar camera. Apply depth after final clip planes. Restore scale before pose, live aspect, target, panel and speed. Keep the reached date. | Top view → Titan follow → Starship → rotate phone → Earth → return. Check missing targets and that no other flight controller updates the camera. |
| Route | T01 owns `simState.transfer`. V03 samples its physical state at the selected JD. Only a qualified direct solution is playable. Expose illustrative, multiple, unavailable and empty states. | The 300-day sweep and midpoint, the rapid 30-day passage, clear, replace and invalid body IDs. Update every exact offline label assertion including the deadline case added by the repair branch. |
| Scrub and assistant | V03 pauses during preview and seeks once on release or after 300 ms keyboard idle. A validated late assistant date, focus or scale action leaves playback first. Passive route replacement invalidates the pending seek. | Replace a route at 299 ms with animation frames withheld. Reject stale poses, preserve planner edits and avoid redundant solar fetches. |
| Live flight | V04 owns maneuvering, g, pilot, Hold, Resume and vehicle estimates. Inactive views can read status and navigate. | Earth and Back preserve 0.38 g and both guidance modes. An explicit hold survives history, date changes and delayed replies. |
| Comparison | P01 and P02 remain inside the Solar planner. Maintain `#planner-output`, optional navigation-only `#see-ship`, then `#manual-trips`. Invalidate requests on close, inert or hidden workspace and teardown. | Model-free comparison cannot mutate the plotted route, transfer, clock or marker. Reject late answers after switching to Earth or Starship. |
| Recovery | V01 owns page generation. V02 owns one active frame and generation. V03 waits for the first fresh pose on retry. | Frame failure permits Retry. Loss of the app context tears down dependent owners and leaves recovery focus reachable. Do not leave a hidden renderer running. |

### Release checks after all streams join

- [ ] **Q01.6 · Run one connected journey.** Add `tests/browser/alpha-journey.spec.ts` on Chromium with the real miniature ship and deterministic local responses. First complete V04.15, including explicit End. Confirm there is no live, held or pending flight. Start the playback case paused with edited dates. Verify the Vesta catalog swap, jump to the fixture, isolate Titan, inspect Saturn and plot Earth–Mars. Start a held comparison immediately before choosing the navigation-only `#see-ship` on the solved leg. In Starship explicitly choose Follow this trip. Confirm it is pending when Solar becomes inactive. Complete the ignored-abort response while the ride is paused. Verify unchanged route, time, pose and marker. Inspect at day 150, exit to Solar, reopen, resume to arrival, check Mars and clear. Repeat with both full ships and the live planner. The live trip may have another duration.
- [ ] **Q01.7 · Force failures and recover.** Test offline, 401, rate limit, delayed old frame, worker failure, corrupt grid, lost iframe and lost app context. Exercise keyboard, touch, portrait, landscape and 195 × 422 reflow. Check Escape, panel restoration, remount and reduced motion. Test three workspaces on the candidate and retain the two-tab control for the reviewed main. After context loss verify no retired HUD controls remain tabbable. Test no Earth feature, no terrain pack, direct descent and back/forward from each view. Verify inactive controls cannot take focus or change the flight. Extend the Solar-only resolution test. Select Enhanced, visit Earth and Starship, then return to Solar. Check the original app WebGL context, resolution, pose and focus. Force app context loss and verify Retry starts at Standard with the saved preference reset.
- [ ] **Q01.8 · Compare performance and accuracy.** Run 20 complete Solar System → Starship → Earth → Starship → Solar System cycles with distinct saved poses for each of inspection, live piloting and playback. For live piloting compare g, pilot state and fuel with uninterrupted controls. Record worker, context, listener and terrain request counts after warm-up. Require no retained growth or duplicate loads. Measure pose delay, frame p99 and per-adapter memory. Repeat Q01.1–5 and V03.9 at matched settings. Verify pressure on memory, unchanged orbits, opposite-side ring visibility, transfer continuity and stale-frame handling on the final code.
- [ ] **Q01.9 · Run the integrated gates.** Execute the [frontend workflow](https://github.com/vkorotkikh/solar-system-realistic-sim/blob/cc3894d4ef5cc457bedc1db08968105b9f3377cb/.github/workflows/frontend-ui.yml) and [science workflow](https://github.com/vkorotkikh/solar-system-realistic-sim/blob/cc3894d4ef5cc457bedc1db08968105b9f3377cb/.github/workflows/r3-r4-science.yml) on the proposed release. Use the pinned numerical environment for moon rebuilds. Include catalog, offline sources, resolution, terrain and recovery. Check pull-request and push filters for the model template and Martian static assets with `scripts/ci/tests/test_r3_r4_workflow.py`. Report ordinary skips, configured graphics gates, browser engine coverage and distribution review separately.

```sh
npm run typecheck
npm run typecheck:ratchet
npm run typecheck:ui-delta
npm run test:types:ui
npm test
PLANET_SHADER_GPU_TEST=1 ATMOSPHERE_GPU_TEST=1 npx vitest run scripts/planetShaderGeometry.test.mjs scripts/planetShaderFragment.test.mjs src/frontend/features/earth/lighting
EARTH_SHADER_WEBGL_TEST=1 npx vitest run --maxWorkers=1 src/frontend/features/earth/sim/glsl/drawnHeight.test.ts src/frontend/features/planetary/satelliteSystem.earthDepth.test.ts
uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt python -m pytest backend/tests
VITE_BACKEND_ORIGIN= npm run build
npm run verify:asteroid-gpu
npm run verify:distribution
npm run test:browser
npm run test:production
npm run verify:distribution:rights
```

- [ ] **Q01.10 · Decide readiness and rollback.** Reconcile all 100 IDs on the same integrated build. Record revision, evidence, known limits, performance changes, source rights and reviewer. Update product documentation and notices. Keep external distribution on hold while rights checks fail. A passing local experiment is insufficient to clear this gate.

**If integration fails**, withdraw playback and its marker first while retaining separately verified inspection and trajectory work. If model loading fails, disable the affected model action and verify Earth and Solar history again. If comparisons fail, preserve the nine-place planner. If the catalog or Saturn change cannot be isolated, return to the last measured build and rerun affected identity, label and scale checks.

[Current evidence](2026-12-28-simulation-reconciliation.md) · [Original coordination log](../../prompts/simulation-now/tracker.md) · [Next outline](2026-12-17-simulation-next.md)
