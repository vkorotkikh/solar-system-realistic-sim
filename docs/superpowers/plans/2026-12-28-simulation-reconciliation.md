# December 28, 2026 · Phase 1 Alpha and PR #188

[Starship build spec](2026-12-28-simulation-starship.md) · [Alpha plan](2026-12-17-simulation-now.md) · [Task tracker](2026-12-17-simulation-tasks.csv) · [Ten reviewer briefs and evidence](../../prompts/simulation-now/pr188/index.md)

**Decision** Adopt [PR #188](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/188) as the starting point for Starship. Keep flying, maneuvering, engine settings, autopilot, inspection, payload checks and planned journeys together. Move the remaining ship commands out of shared Time and the Solar planner. The PR was open at review. Its working gallery is ahead of the December 20 plan, while its flight transitions and solved journeys still need work.

## What changes for the user

| Current behavior | Alpha decision | Acceptance |
|---|---|---|
| Seven gallery cards and five live vehicles | Keep all seven. Make related content available inside the tab, including onboard and support pages. | V02.1–5, V04.1–3, V04.10–11, V04.13 |
| Manual thrust, deck gravity, presets, headings, braking and pilot actions already exist | Show command, signed delivery, cruise target and limit separately. Preserve per-hull controls. Require explicit takeover when guidance is coasting. | V04.3–7 |
| Earth cancels guidance or cuts a commanded burn, including while paused | Earth and Solar borrow the camera. Both preserve the same live flight as an uninterrupted run. Off-tab controls cannot command the ship. | V04.8 |
| Hold moves into shared Time. Coming back to Starship automatically resumes | Keep Hold in Starship. A held visit shows Resume and End held flight. Only an explicit Resume restores the saved clock and burn. | V04.9 |
| The vehicle, payload, help and Mission plan action belong to the Solar form. A late answer can replace the route. | Move the whole operation to Starship. Keep an independent draft and explicit Plot action. Solar keeps generic route tools and endpoint comparison. | V04.12, P01–2 |
| The model pages support flight messages. The parent host only handles inspection. | Add playback in the same viewer. A supported one-leg route and a dedicated playback action are required. | T01, V03.1–9 |
| Existing production coverage verifies the gallery and accessibility | Add actual flight, hold, recovery, device and performance coverage. | V04.14–15, Q01.6–10 |

## Inputs

| Revision | Evidence and handling |
|---|---|
| [Main `507d57d2`](https://github.com/vkorotkikh/solar-system-realistic-sim/commit/507d57d26056529358c1619e7741146af3335473) | Contains the five independent Mars starts and [#191 Chariot updates](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/191). Retain the latest cabin, ramp and gallery artwork. |
| [#188 `cc3894d4`](https://github.com/vkorotkikh/solar-system-realistic-sim/tree/cc3894d4ef5cc457bedc1db08968105b9f3377cb) | Common ancestor `8cffe354`. 75 changed paths against that ancestor. [Ship inventory](https://github.com/vkorotkikh/solar-system-realistic-sim/blob/cc3894d4ef5cc457bedc1db08968105b9f3377cb/records/audits/2026-12-28-ship-inventory.md) and [PR review](https://github.com/vkorotkikh/solar-system-realistic-sim/blob/cc3894d4ef5cc457bedc1db08968105b9f3377cb/records/reviews/2026-12-28-pr-188-starship-tab.md) are source material. The [frontend](https://github.com/vkorotkikh/solar-system-realistic-sim/actions/runs/52253150682) and [science/backend](https://github.com/vkorotkikh/solar-system-realistic-sim/actions/runs/52253150663) runs succeeded on this PR revision. |
| [#165](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/165) `927e1126` and [#184](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/184) `701470b9` | Both heads were ancestors of the reviewed #188. Verify ancestry again after upstream changes. Applying either patch twice risks lost integration work. |
| [#164](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/164) `40b56e33` | Independent solved transfer work. The 300-day Earth–Mars sketch on #188 still turns −148.257924° in projection with midpoint x = +0.835858 AU. Use the [T01 controls](2026-12-17-simulation-journey.md) before enabling Follow. |
| `650a79b0` and local catalog work | Independent experiments. A trial combining the repair tip with main plus #188 conflicted in `README.md`, `src/frontend/app/plannerController.test.ts` and `src/frontend/features/planetary/satelliteSystem.ts`. Preserve the prior [December 20 evidence](2026-12-20-simulation-recheck.md) and repeat affected checks before including any of it. |

## Publication check

After [#192](https://github.com/vkorotkikh/solar-system-realistic-sim/pull/192) landed, the proposed merge of [main at `e753c774`](https://github.com/vkorotkikh/solar-system-realistic-sim/commit/e753c77461130197de40b88d29d18fa4c0f81aea) with #188 produced tree `693cd81f7ae3e2b0adec8bc3281bf2fde5b27913` without conflicts. Adding #164 to that trial produced tree `d2980dd22ff76d43871aab4947b98da89401e0c8` without conflicts. Check Goliath suit controls on Scirocco under V04.10. The full rehearsal counts below apply to the earlier `507d57d2` baseline.

## Rehearsal results

| Isolated input | Observed result |
|---|---|
| Main + #188 | Merged cleanly into tree `4d276158527c18d8d313ee1c2fa14882d972c6ee`. 4,342 Vitest cases passed and 27 optional cases skipped. Strict and UI type checks and the blank-origin build passed. The bundle size warning remains. |
| Same candidate | 97 shipyard and planner HTTP checks passed. The [comparison script](2026-12-17-simulation-planner.md) returned 468 places, 17 options across the eight journeys and the expected Phobos result. |
| Same candidate, Chromium | 32 workspace, gallery, fleet and flight cases and 23 clock, navigation and model viewer cases passed. One additional compiled gallery check passed. These focused runs used the hardware WebGL flag. Performance certification remains open. |
| Same candidate, distribution | Inventory passed with 441 public files, 12 retained inputs and 54 products. The separate rights check failed with 50 product reviews unresolved. Keep external distribution on hold. |
| Main + #188 + #164 | Clean trial tree `99dab0278bfd788fc971bb30b967f4028132e8c8`. 587 focused checks and both type checks passed before the experimental cutoff change. The integrated V03 ride remains unbuilt. |

The existing browser suite **expects** the Earth cutoff. A green run describes current behavior. The following controls define the revised outcome.

### Earth and Back control

Use the real-scene `flyFromJupiter` setup in [starship-workspace.spec.ts](https://github.com/vkorotkikh/solar-system-realistic-sim/blob/cc3894d4ef5cc457bedc1db08968105b9f3377cb/tests/browser/starship-workspace.spec.ts). Launch Hyperion, pause, select 0.38 g and record elapsed time and fuel. For each mode, capture `#flight-live-g` and `#flight-nav-phase`, visit Earth, wait two animation frames and go Back. Compare all four readings. Take control between guidance cases.

| Before the visit | Original combined copy after Back | Scratch copy after removing the Earth-specific `burn(0)` |
|---|---|---|
| Manual, 0.38 g | 0.00 g | 0.38 g |
| Autopilot · Aligning | Manual control | Autopilot · Aligning |
| Auto turn · Clearing Mars | Manual control | Auto turn · Clearing Mars |

The test failed all three control checks before the one-line experiment in [flightController.ts](https://github.com/vkorotkikh/solar-system-realistic-sim/blob/cc3894d4ef5cc457bedc1db08968105b9f3377cb/src/frontend/features/flight/flightController.ts#L713-L720) and passed on repeat. Clock and fuel stayed fixed during pause. The change existed only in the temporary copy. Replace the stale cutoff assertion and preserve the camera checks in the actual implementation. The running and held cases require their own tests.

### Additional reviewer findings

The [shared log](../../prompts/simulation-now/pr188/index.md) records the methods and limits of the smaller probes. Their counts overlap the main tests.

- **Time and input.** A controller probe with a stub scene and ephemeris reproduced automatic resume from Back, a stale replacement after leaving and returning, and a failed ephemeris lookup after the new date had already been written. A six-case experiment matched uninterrupted manual, Auto turn and Autopilot states, paused and running, when the saved clock remainder was also restored. Without it the next frame could drift by one representable Julian-date increment.
- **Guidance.** The Hyperion deck offers a positive burn at zero demand during guidance. A simulated vent operation can silently cancel a coasting pilot. Test active guidance independently of its instantaneous demand. Instrument tests confirmed the [g and braking fixtures](2026-12-28-simulation-starship.md#flight-controls). Model-level capture checks for Mars and Pluto passed on the five independent craft. The other destinations and rendered arrivals still need end-to-end coverage.
- **Links.** A click probe found that 41 of 43 Scirocco gallery flight links lost specific station, deck, aboard or view parameters. Preserve vetted destinations through the embedded viewer.
- **Recovery.** In a 195 × 422 Chromium probe, then landscape rotation and forced WebGL loss, Retry gained focus but six old flight controls remained reachable by Tab. Direct-link and repeated failed Retry focus also fell back to the document body. Test stale controls, target sizes and return focus in the real scene.
- **CI.** The reviewed workflow filters include the viewer template but omit relevant Martian ship assets. Guard both push and pull-request triggers. Local static pages under `/shipyard/` must stay available during denied-service tests.

### Vehicle estimate control

An in-process request on #188 used `POST /mission/plan` with `from_id=earth`, `target_id=mars`, `return_id=earth`, `departure_jd=2461402.5`, `objective=min_distance`, `max_assists=1`, `ephemeris_provider=kepler`, `payload_mass_kg=6500` and `prograde=true`.

| `vehicle_id` | Result for these inputs |
|---|---|
| `battlecruiser-heavy-v3` | HTTP 200, verified outbound and return, 14.23386 km/s, about 19,224 kg propellant and 15,631 kg returned. |
| `starship-block3-ship` | HTTP 422, `mission_no_feasible_recommendation` with `no_verified_candidate`. |
| Omitted, default stages | Same refusal for this search. |

Suggested message for the latter two cases is “No verified round trip for this vehicle and search. Try another date, vehicle or payload.” Keep partial search, timeout and service failure distinct. The result describes that request only. Neither a budget nor a vehicle ID confers a flight capability.

### Reproduce the comparison

Use a fresh clone with the pinned Git objects available. The Alpha plans are published separately from #188. The temporary test changes were confined to the isolated rehearsal. Pin any newer heads before comparing results. Run the following in Bash. The temporary commit exists only to give the second merge both parents.

```sh
repo=$(git rev-parse --show-toplevel)
lab=$(mktemp -d)
git clone --local --no-checkout "$repo" "$lab/review" || exit 1
cd "$lab/review" || exit 1
git fetch --no-tags "$(git -C "$repo" remote get-url origin)" refs/heads/main refs/pull/188/head refs/pull/164/head || exit 1
main=507d57d26056529358c1619e7741146af3335473
ship=cc3894d4ef5cc457bedc1db08968105b9f3377cb
route=40b56e334152a2f58b16ed06d193ff58e3083c5c
git checkout --detach "$main" || exit 1
tree=$(git merge-tree --write-tree "$main" "$ship") || exit 1
trial=$(git -c user.name=Rehearsal -c user.email=review@localhost commit-tree "$tree" -p "$main" -p "$ship" -m Rehearsal) || exit 1
git read-tree -mu "$tree" || exit 1
git write-tree
npm ci
npm test -- --maxWorkers=5
npm run typecheck && npm run test:types:ui
VITE_BACKEND_ORIGIN= npm run build
uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt python -m pytest -q backend/tests/test_shipyard*.py backend/tests/test_planner_http.py
npm run verify:distribution
# On the WSL hardware setup, unset DISPLAY and WAYLAND_DISPLAY and export UI_HARDWARE_WEBGL=1.
npm run test:browser -- --project=chromium --workers=1 tests/browser/{starship-workspace,starship-gallery,fleet,arsia-flight}.spec.ts
npm run test:browser -- --project=chromium --workers=1 tests/browser/{arsia-navigation,arsia-clock,shipyard-viewer}.spec.ts
npm run test:production -- --project=production-chromium -g 'compiled Starship'
git worktree add --detach "$lab/route" "$trial" || exit 1
route_tree=$(git merge-tree --write-tree "$trial" "$route") || exit 1
cd "$lab/route" || exit 1
git read-tree -mu "$route_tree" || exit 1
git write-tree
npm ci
npm test -- --maxWorkers=4 src/frontend/features/{flight,trajectory,starship} src/frontend/app/{plannerController,workspaceNavigation,routeRenderer}
npm run typecheck && npm run test:types:ui
```

Run `npm run verify:distribution:rights` separately in the first copy. No application source, branch, PR or deployed app was changed by this reconciliation.
