# Phase 1 Alpha · What the dry runs changed

December 17, 2026 · [Build plan](2026-12-17-simulation-now.md) · [Current tracker](2026-12-17-simulation-tasks.csv) · [Assignments](../../prompts/simulation-now/alpha-assignments.md) · [Review log](../../prompts/simulation-now/tracker.md)

> **Historical tests only.** The [December 20 recheck](2026-12-20-simulation-recheck.md) supersedes this build order. Start new work from the [current Alpha plan](2026-12-17-simulation-now.md). The original temporary archive has expired here.

**December 17 recommendation** Start from the repair candidate, measure it, integrate the 12,000-primary update, then build the joint date and transfer controls before the ride. The most important release test follows one person through a search, a ride and a return to a familiar view. Separate prototypes missed faults that only surfaced when connected.

Eight disposable experiments ran against `650a79b077a09aa830b2e96df8d6f2d96e62a9a7`. Eight reviewers checked the paired experiments and four reviewed release-wide assumptions. All 20 used GPT-6.3 Astra at xhigh. The three build-spec authors prepared the stream plans separately. The coordinator combined the experiments in a ninth copy. All numbered work items were open on December 17. The temporary code covers selected behaviors and omits much of the final UI.

## Results that changed the specs

| Trial | Failure or control | Measured result and build decision |
|---|---|---|
| [T01 · Solved track](2026-12-17-simulation-journey.md) | The existing 90-segment Earth–Mars sketch missed the midpoint by 2.099 AU and turned −148.257924°. Malformed numbers could be converted to zeros before checking. | The trial turned +211.742076° with about 5.39 cm numerical endpoint residual in the [300-day fixture](https://github.com/vkorotkikh/solar-system-realistic-sim/blob/40b56e334152a2f58b16ed06d193ff58e3083c5c/src/frontend/features/trajectory/fixtures/earth-mars-leg.json). The 120 trajectory tests passed. Require a complete state contract before hydration and label sketches. This residual measures agreement with the fixture. A real mission would require its own accuracy assessment. |
| [X01 · UTC navigation](2026-12-17-simulation-explorer.md) | 1,873 of 73,414 UTC midnights displayed the previous day. The new worker hook also broke an extracted test fixture. | Rounding to the nearest millisecond before constructing the UTC date reduced failures to zero. 147 tests passed in each of UTC, America/New_York and Asia/Kathmandu. Refresh the solar test double and reject stale worker replies. Ordinary pause still needs its own exact-JD gate. |
| [C01 · Saturn](2026-12-17-simulation-explorer.md) | Reversing the ring normal failed both scale checks. Removing depth testing failed the pixel control. The original enlarged offsets buried 20 moon tracks. | 24 focused checks and 33 isolated Chromium comparisons passed using a plain control globe. The revised equatorial offset cleared all 20 in a separate 423-fit survey. Verify lighting, guide warnings, picking, disposal and identical orbital states in the real app. |
| [X03 · Object identity](2026-12-17-simulation-explorer.md) | A rejected startup retained a catalog. The initial source could still be “loading” after late adoption. Eris stayed about 0.495 AU behind after a hidden 365-day jump. | 56 focused checks passed. The delayed 100,000-record binary provided 50,000 active instances. Vesta’s diameter changed from 525.4 to 522.77 km. Bind source and instance on adoption. Refresh the selected marker after reveal and accept numeric aliases only as exact matches. |
| [P01 · Places](2026-12-17-simulation-planner.md) | An empty query returned zero. Plain Europa was ambiguous. A network-protected service returned 401. | Loading without a query returned all 468 entries. An independent reviewer exercised one representative solver request per place per role, 936 checks in total. Chromium verified both Europas, nine-place offline Direct and Clear, and Retry. This does not establish feasibility for every pair. |
| [P02 · Comparisons](2026-12-17-simulation-planner.md) | Canceling the request alone failed six of eight controller tests. IDs such as `t1` recur on subsequent searches. | A current-request guard passed 75 planner tests and a separate 24-case response-order check. Replaying the plan’s eight requests against the service yielded 17 cards with the agent disabled. Preserve returned precision and distinguish alongside from capture. The full form and interference with an active ride still need browser coverage. |
| [V01–V02 · Frame messaging](2026-12-17-simulation-journey.md) | Two different sandboxed frames both reported origin `"null"`. Replacing only the URL preserved the old window’s identity. Retry stalled without a fresh initial direction. | Six bridge tests passed. Removing source validation failed two. Chromium and Firefox confirmed the opaque-origin behavior. Use a fresh frame per generation, reject stale sources and old poses, resend direction after ready and wait for a new pose. The actual ship service, viewer rendering and full ride remain open. |
| [I02 · Kuiper](2026-12-17-simulation-now.md) | A whole-file overlay could discard repairs. Reusing a rounded size threshold on raw values would lose 16 ties. | Both application orders produced identical results. All four shared files retained their repairs and the prior 1,277 identities survived. The three builders passed. The isolated Kuiper build passed 3,511 tests with shader checks enabled, three targeted browser tests and five production checks. Keep the baseline, catalog and model counts distinct. |

### Two corrections to the transfer tests

**The 100-day hyperbola.** The original December 17 app brief (local) gives the Jupiter target as the position at exactly 100 days. The Lambert result reaches it at 99.99998970864527 days, about 0.89 s earlier. At day 100, the backend, independent DOP853 and RK4 integrations agree with each other. The old point differs by 94.063 km. T01.2 records the corrected vector, keeps the 1e−8 AU tolerance and preserves the old point as a check at its own epoch.

**Sampling a fast passage.** A separate sweep generated 270 Kepler requests, 257 solves and 255 endpoint-qualified legs. At a fixed 90 intervals, 13 appeared to turn the wrong way. In-memory refinement with at most eight extra samples corrected those 13. T01.4 keeps the regular physics samples and refines only the display line. The 30-day Earth–Mars regression must show +299.116816° instead of −60.883184°. This refinement remains to be built into the renderer.

## What happened when the copies were combined

1. Applied the 78-file population delta, merged the two independent `src/main.ts` edits and took the live Kuiper source for Eris. The first combined run passed 601 of 603 tests. The two failures identified a legacy 5,000-object assumption and an unmatched metadata edit. Restored the legacy generator and test as a pair. Used the actual population for the new search test and located Eris by SPK after reordering. The rerun passed 603 of 603.
2. The comparison disclosure added a second `summary` below the planner. The first production run passed three of five. Both desktop and mobile failed to locate the outer header uniquely. Specifying `:scope > summary` in production and accessibility helpers fixed the ambiguity. The five production checks then passed on SwiftShader and again on the headless D3D12 device. The measured renderers came from the actual app canvas.
3. A hardware attempt that inherited desktop display variables passed only one of five checks. It produced EGL initialization errors, unavailable response data and timeouts. The successful WSL run cleared `DISPLAY` and `WAYLAND_DISPLAY` in its child process. Its startup evidence identified an NVIDIA GeForce RTX 5090. A hardware flag alone is insufficient proof.
4. A diagnostic Q01 probe showed that first use can precede worker readiness. The default timing buffer retained only 251 entries including navigation. A larger buffer retained 446, including two synthetic denials. Compare first-use and settled delivery separately. Treat startup estimates from the in-memory probe as diagnostic only.

| Final check on combined scratch | Result |
|---|---|
| TypeScript, script types, UI types, blank-origin production build | Passed. The build retained a large-chunk warning. |
| All Vitest suites | 3,612 passed and 12 optional shader tests skipped by default. All 3,624 passed in 213 files with EGL enabled. |
| Focused browser checks | Four Chromium checks passed for manual selection, cancellation and Kuiper loading or corruption. Five shell accessibility checks passed. |
| Compiled product smoke tests | Five of five on SwiftShader and five of five on headless D3D12 after the selector fix. |
| Model-free C7 example runner | Eight of eight passed in process, with the expected dates, costs and 17 alternatives. |
| Inventory and release rights | 439 public assets and 453 total inputs verified in the Kuiper build. The separate rights command failed for 54 product IDs, including six Kuiper entries. External distribution remains unresolved. |

These suites overlap. Do not add their totals. WebKit lacked host libraries for the isolated frame probe. This pass did not run every backend and browser gate, measure final Q01 budgets, mount the complete date/search experience or fly a full ship. The tests establish a viable direction and the required regression cases.

## Reproduce the combined trial

This historical replay requires a previously saved copy of `alpha-dry-runs.zip`. Set `ALPHA_TRIAL_BUNDLE` to the absolute path of its extracted replay directory. It contains the two local Kuiper patches, a 35-file experimental delta and checksums. The original checkout has no production edits from these trials. Parallel Sun work continued in the checkout during the review. Its later changes are outside this pinned run. The specifications, numbers and acceptance cases remain in the repository. Do not merge the experimental delta into a release.

Use a clean, disposable clone of the pinned revision. The first patch is the current 12,000-primary change. Keep the old catalog patch for history comparison only. Copy the [manual spec](2026-12-17-simulation-planner.md) into the clone at its relative path to run its separate C7 example. Use the [project setup](../../../CONTRIBUTING.md) for dependencies.

```sh
bundle=${ALPHA_TRIAL_BUNDLE:?Set ALPHA_TRIAL_BUNDLE to the previously saved replay directory}
repo=$(git rev-parse --show-toplevel)
session=$(mktemp -d)
git clone --local --no-checkout "$repo" "$session/trial" || exit 1
cd "$session/trial" || exit 1
git checkout --detach 650a79b077a09aa830b2e96df8d6f2d96e62a9a7 || exit 1
mkdir -p docs/superpowers/plans
plan=docs/superpowers/plans/2026-12-17-simulation-planner.md
test -e "$plan" || cp "$repo/$plan" "$plan"
(cd "$bundle" && sha256sum -c SHA256SUMS) || exit 1
git apply --check "$bundle/kuiper-12000-40a702b.patch" && git apply "$bundle/kuiper-12000-40a702b.patch" || exit 1
sha256sum -c "$bundle/kuiper-files.sha256" || exit 1
git apply --check "$bundle/prototypes.patch" && git apply "$bundle/prototypes.patch" || exit 1
sha256sum -c "$bundle/trial-files.sha256" || exit 1
npm ci
npm run typecheck
npm run test:types:ui
bash "$bundle/evidence/c7.sh"
npm test -- --maxWorkers=6
PLANET_SHADER_GPU_TEST=1 npm test -- --maxWorkers=6
VITE_BACKEND_ORIGIN= npm run build
npm run test:browser -- --project=chromium --workers=1 kuiper-band manual-trips accessibility-audit
npm run test:production
(
  unset DISPLAY WAYLAND_DISPLAY
  UI_HARDWARE_WEBGL=1 npm run test:production
)
```

The experimental patch SHA-256 is `393572701f4e32813a6d501c4c170fde0920a2315e6161491023ff577138ae56`. A separate replay starting from clean Git blobs verified every intermediate and final file checksum. [Return to the release plan](2026-12-17-simulation-now.md).
