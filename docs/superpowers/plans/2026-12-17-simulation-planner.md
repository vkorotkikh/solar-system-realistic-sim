# Phase 1 Alpha · Manual Trip Comparison Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal** Let visitors search every supported endpoint and compare complete trips without configuring a model or surrendering a plotted route.

**Architecture** Add an independent form to Mission planner inside the Solar System workspace. Load the endpoint catalog on demand, send one structured request per comparison and render every returned option through the existing trip card formatter.

**Tech stack** TypeScript, native HTML controls, Fetch, FastAPI, Vitest, pytest and Playwright.

**Spec** [Phase 1 Alpha](2026-12-17-simulation-now.md) · [P01 and P02](2026-12-16-simulation-backlog.csv) · [Eight C7 journeys, §9](../../../records/specs/2026-11-12-planner-rework-agent-epic-draft.md#9-definition-of-done).

## December 28 · Starship handoff

[The PR #188 reconciliation](2026-12-28-simulation-reconciliation.md) keeps this form independent. The combined build reproduced 468 places and 17 options in eight reference searches. P02.1 still needs a durable fixture and the form needs its own UI coverage.

| Owner | Deliverable |
|---|---|
| Solar System | Keep both nine-body selectors, Direct, Plan route, Lambert, Porkchop best, Clear and `#planner-output`. Add the P01/P02 comparisons. Their answers never modify the active route or flight. |
| [Starship V04.12](2026-12-28-simulation-starship.md) | Move the vehicle, payload, budget help, Mission plan action and all budget feedback together. Give this request its own lifetime and editable inputs inside Starship. Copy the selected context only on request. Keep full-tank estimates independent of live fuel. Plot a verified outbound result only on a separate explicit action. |
| [Journey V03](2026-12-17-simulation-journey.md) | A navigation-only `#see-ship` link opens Starship with the selected route. Preview, model selection, the Earth–Mars shortcut, Follow and all playback actions are in Starship. If piloting or held, return to that session and explain the conflict. No passive launch, takeover, replan or resume. |

Solar and Starship have independent drafts and request owners. Invalidate a pending mission check on leaving Starship, even if the drawer remains open. Release a simulated late success and error after returning to Solar. Neither may change the plotted route, status, fuel, camera or date. Test the reciprocal direction for comparisons. Keep an existing completed result when appropriate. Never replay POSTs on Back.

## Global Constraints

- Use the November journeys for acceptance. Manual plotting waits for P03, scheduling for P04, per-leg vehicle feasibility for P05 and propulsion comparisons for P06.
- Start from the main-based I01 integration build. The current review uses main `507d57d2` with #188 at `cc3894d4`. The older `650a79b0` candidate contains separate deadline, cancellation and grid changes. Repeat the acceptance checks after integrating any of those changes. Use [CONTRIBUTING](../../../CONTRIBUTING.md) with Node 22.23.2, npm 10.9.8 and Python 3.12.13. Add no runtime dependencies or endpoints.
- All new client modules and their matching `.test.ts` files live in `src/frontend/features/planner/`. Use the existing `backendBaseUrl()` and `startup.signal` from `src/main.ts`. Manual form state stays local. No assistant history, model probe, route mutation, vehicle action, camera move or simulation time write.
- Measure days and km/s from solver fields. Preserve units, bounds, approximation text and independent physics checks. Treat all API text as untrusted and assign it through `textContent` or native option text.

## Review Focus

| Input or interruption | Required observation |
|---|---|
| An ambiguous name or an edited selection | P01 clears the old ID and requires an explicit choice. |
| Missing backend or a malformed catalog | P01 offers Retry and keeps the nine destinations usable. |
| A date near the coverage limit or a zero-day stay | P02 distinguishes invalid input, clipped coverage and a valid zero. |
| One option with several labels or an incomplete search | P02 keeps its labels together and qualifies the result. |
| A late success, late error, workspace switch or shutdown during JSON parsing | P02 ignores every obsolete response and releases listeners. |

---

## P01 · Search all planner places without a model key

**Depends on I01.** Visitors can inspect both Europas. Keep `src/frontend/app/plannerController.ts` and its two `catalog.plannerBodyIds` selectors intact.

### Work packages and handoffs

| Package | Starts with | Ready to pass on when |
|---|---|---|
| P01.1–2 · Catalog and filter | I01 and the HTTP examples | One GET supplies every row. Filtering a local fixture returns both Europas with distinct IDs. |
| P01.3 · Endpoint picker | P01.1–2 or its fixture | The shell exposes two keyboard-operable choices, selected IDs and default orbits. Changing one clears only that ID. |
| P01.4–5 · Failure and recovery | P01.1–2 + P01.3 | Direct works offline, Retry restores the catalog, and closing a pending lookup prevents adoption. Pass the mount and chosen IDs to P02. |

**Files and interfaces**

- Create `manualClient.ts` and `manualClient.test.ts`. Export `createManualClient(backendBaseUrl: () => string)` with `places(signal: AbortSignal): Promise<Place[]>`. Read `{places: Place[]}`. Define `Place` from `backend/planner/places.py` functions `place_json` and `orbit_json`.
- Create `manualTrips.ts` and `manualTrips.test.ts`. Export `filterPlaces(places: readonly Place[], text: string): Place[]` and `mountManualTrips(root: HTMLElement, client: ReturnType<typeof createManualClient>, signal: AbortSignal): void`. The signal owns listeners and requests.
- Edit `index.html`, `src/style.css`, `src/main.ts` and `tests/browser/fixtures/ui-shell.ts`. A nested disclosure adds another `summary` to Mission planner. In `tests/production/frontend.spec.ts` and `tests/browser/accessibility-audit.spec.ts` use `disclosure.locator(':scope > summary')` for the direct child. Verify exactly one outer summary and that the new inner one is keyboard operable. Create `tests/browser/manual-trips.spec.ts` for the shell and `tests/browser/manual-trips-app.spec.ts` for the rendered app. Share the mount, including the real DOM structure and keyboard behavior.
- Extend `isBackend` in the production test to recognize `/planner/` alongside the other services. Check zero manual requests on startup, on expanding the outer Mission planner and on a direct Earth link. Only opening Compare trips while active may fetch the catalog. Opening the separate assistant can already trigger `/planner/capabilities`.

- [ ] **P01.1 · Pin the catalog contract.** In the new client and filter tests use the two exact entries from `backend/tests/test_planner_http.py::test_places_with_a_query_returns_the_matches_as_json`. Include an orbit with different apsides, a provisional moon and malformed records. In the shell spec test editing either endpoint after selection. Run the focused checks below first. Expect a missing module or absent controls.

```ts
expect(filterPlaces(places, ' EuRoPa ').map(p => p.id))
  .toEqual(['europa52', 'moon-jupiter-europa'])
expect(filterPlaces(places, '52').map(p => p.id)).toContain('europa52')
expect(filterPlaces(places, 'moon-jupiter-europa')).toHaveLength(1)
await expect(page.locator('#manual-to')).toHaveValue('')
```

- [ ] **P01.2 · Load once per successful mount.** On opening “Compare trips”, GET `/planner/places` without a query. The server's `find_places` defaults to five matches, and `?query=` returns zero. Filter the complete array locally. Use a 5 s timeout and caller cancellation as in `agentClient.ts`. Check unique IDs of 1–64 characters, names, kind, parent `around` and `default_orbit` with ID, name and finite, nonnegative, ordered `periapsis_altitude_km` and `apoapsis_altitude_km`. Reject corrupt payloads as a whole. Keep the count data-driven. The reviewed catalog has 8 planets, 14 dwarf planets, 18 asteroids, 423 moons and 5 named orbits. 412 defaults describe matching a path alongside a body.
- [ ] **P01.3 · Mount beside the existing form.** Append `#manual-trips` under `#planner-controls` following `#planner-output` and V03’s navigation-only `#see-ship` when present. Bind once after `planner.bindPlannerUi`. Use labeled search inputs, native selects (`#manual-from`, `#manual-to`), empty placeholder, polite match count and selected-orbit description. Filter case-insensitively on trimmed name or ID fragments in server order. Show kind and parent. Normalize slash and separator variants in both query and name. Test `S/2010 J 1` → `S2010_J_1` and `S/2004 S 26` → `S/2004_S_26`. Test partial `S/2004` and round-trip every returned name and ID. Clearing a filter restores the full list. A changed filter resets only its selection. Never auto-select the first match. Distinguish “Europa (52) · asteroid · Sun” and “Europa · moon · Jupiter”.
- [ ] **P01.4 · Explain availability.** Show Earth and Mars as the initial pair if present. Echo orbit name and altitudes. Distinguish GEO centre distance from altitude and show the NRHO ellipse. For IDs ending in `-alongside`, show the supplied matching-path description without suggesting capture. Submit the place ID in either role. Only five orbit IDs are places. Test `moon-mars-phobos` in both directions with Mars and reject `moon-mars-phobos-alongside` as an input. On connection loss disable only comparison and announce “Full search unavailable. Direct and Plan route can use Auto locally for the eight planets and Pluto.” Offer Retry. Test Vite serving HTML with HTTP 200, malformed catalogs, timeouts and 503 separately. On 401 explain the network server requires authentication. No model credentials are involved.

  **Visibility rule for P01 and P02.** Mount once. `src/main.ts` binds the planner before `startWorkspace()` on #188, so the Solar panel may not exist at mount time. Read the current workspace from the persistent `#control-panel` and recheck the form’s nearest hidden or inert ancestor on every reply. On the two-tab control observe changes to `data-workspace` and `inert` on the drawer and the open state of both disclosures. With V02 use the shared workspace owner for departures from Solar. Do not create another history listener. Treat an absent workspace as Solar when tabs are disabled. Cancel pending GETs and POSTs on exit, drawer close, disclosure close and shutdown. Preserve drafts, loaded catalog and completed results on a temporary hide. On return retry only interrupted lookups while visible. Never repeat a POST. Release all observers on shutdown.
- [ ] **P01.5 · Verify and checkpoint P01.** Block the server, confirm nine options per original selector, run Direct locally with Auto and clear its route. Once T01 lands, assert the illustrative suffix on the status of that fallback route in `manual-trips-app.spec.ts` as well. Preserve `src/frontend/features/trajectory/index.ts` fallback only on connection failure or bare 404/405. Explicit providers, timeouts, 401/503 and the other modes remain server dependent. Retry with the catalog restored. Test loading, no matches, duplicate IDs, abort during loading, reopen and remount. In all shell engines use Tab, arrows, Enter and Escape, check labels, live feedback, visible focus, wrapping at 320 CSS px and return of focus when closing. Keep the existing panel's Escape behavior. Save the catalog count, Europa selections and offline screenshot with the P01 change.

  **Rendered checks.** Use Chromium with `retireWebGlPage` and the 180 s budget in `tests/browser/earth-workspace.spec.ts`. Start at `/?uiWidth=480&uiHeight=540&maxPixelRatio=1#trip` with services blocked. Plot offline Direct, leave Mission planner expanded and select Earth. Check that Solar is hidden and inert while the desktop drawer remains interactive. Change Resolution to Enhanced and go Back. Require the original URL, selected date, route and Enhanced setting, with zero manual catalog or search calls. Repeat with a pending lookup and with `?earthWorkspace=off`. On mobile close the drawer before activating a tab. Test a direct Earth link and a 195 × 422 drawer for focus and overflow.

```sh
npm test -- src/frontend/features/planner/manualClient.test.ts src/frontend/features/planner/manualTrips.test.ts src/frontend/app/plannerController.test.ts src/frontend/features/trajectory/index.test.ts
npm run test:browser -- manual-trips.spec.ts
npm run test:browser -- --project=chromium manual-trips-app.spec.ts earth-workspace.spec.ts graphics-resolution.spec.ts restored-layers.spec.ts
```

## P02 · Compare complete trips in the manual form

**P02.1 can start once I01 selects a base.** Use P01.3 for the integrated inputs and complete P01.5 before P02.8. Compare one-way options, then price a return with an exact stay. Use full search replies for comparison.

### Work packages and handoffs

| Package | Starts with | Ready to pass on when |
|---|---|---|
| P02.1 · Request and response fixtures | Existing backend, in parallel with P01 | The recorded matrix passes in process with the agent disabled. Pass its raw envelopes to P02.2–7. |
| P02.2–3 · Trip inputs | P01.3 + P02.1 | Valid form submissions match all eight JSON bodies. Invalid fields stop submission. |
| P02.4–5 · Search lifetime | P02.1 + a fake transport | Canceled and late responses cannot overwrite valid results. Reject malformed data before display. Pass a guarded response to P02.6–7. |
| P02.6–7 · Compare options | P02.1 + `cardFor` | Every response state has an accessible rendering tested independently with recorded replies. |
| P02.8 · Integration | P01.4–5 + P02.2–7 | All eight browser journeys, failure controls and legacy checks pass. Pass the requests and returned trip IDs to P03 as test evidence only. |

**Files and interfaces**

- Extend `manualClient.ts` with `search(body: ManualSearch, signal: AbortSignal): Promise<SearchReply>` and test it. Create `manualSearch.ts` and `manualSearch.test.ts` for `buildSearch(form: FormData, places: readonly Place[]): ManualSearch` and `parseReply(value: unknown): SearchReply`. Discriminate on `status` per `backend/planner/trips.py` functions `_answer`, `_refused` and `search_trips`.
- Create `manualSearchRun.ts` and `manualSearchRun.test.ts` for `createManualSearchRun(client, render, signal)`. Expose `submit(body: ManualSearch): Promise<void>` and `clear(): void`. Render one state per transition, either idle, pending, result or error.
- Extend `manualTrips.ts`, its tests, the P01 markup, styles and both browser specs. Consume `cardFor(shown: Shown)` from existing `tripPresentation.ts`. Use `ShownTrip['trip']` and `ShownTrip['resolved']` plus returned IDs. Create `backend/tests/test_planner_manual_fixture.py` and `tests/browser/fixtures/manual-trips.json` for offline replay. Update `README.md` when shipping.

- [ ] **P02.1 · Persist the verified reference.** Repeat the matrix below on the I01 candidate. Follow `backend/tests/test_planner_agent_fixture.py` for opt-in fixture writing and checks on ordinary runs. Save the real catalog, request and complete JSON reply per case, stripping only `searched.seconds`. Regenerate with the final pytest command using `PLANNER_MANUAL_FIXTURE_WRITE=1` and just `backend/tests/test_planner_manual_fixture.py`. Require the fixture to match after regeneration. Keep it out of production bundles. The December 20 replay verifies the numbers. No manual fixture or writer exists on the reviewed main.

### C7 acceptance matrix

The common request matches `MARS` in `backend/tests/test_planner_agent.py`. Use `earliest_departure="2026-11-12"`, `latest_departure="2027-01-31"`, `objective="min_delta_v"`, `flybys=0` and `trip="one_way"`. Change only the two IDs and listed exceptions. Omit `drive` for impulsive defaults. Each row pins the first option and total card count.

| Case | from | to | Exception | Leave | Arrive or back | Days | km/s | Cards |
|---|---|---|---|---|---|---:|---:|---:|
| 1 | earth | mars | — | 2026-11-12 | 2027-09-12 | 304 | 5.756 | 3 |
| 2 | earth | moon-earth-moon | — | 2026-11-12 | 2026-11-16 | 4.9777 | 3.955 | 1 |
| 3 | earth | moon-jupiter-europa | latest_departure=2036-11-12 | 2028-12-26 | 2031-12-20 | 1089 | 11.656 | 3 |
| 4 | leo | llo | — | 2026-11-12 | 2026-11-16 | 4.9777 | 3.955 | 1 |
| 5 | leo | nrho | — | 2026-11-12 | 2026-11-16 | 4.9777 | 3.343 | 1 |
| 6 | mars | earth | — | 2026-11-12 | 2027-08-17 | 278 | 8.089 | 2 |
| 7 | earth | mars | trip=round_trip, stay_days=30 | 2027-01-11 | 2029-05-12 | 852 | 17.014 | 3 |
| 8 | earth | psyche | — | 2026-11-12 | 2028-10-19 | 707 | 10.837 | 3 |

Run from the candidate root using a populated uv cache. The script reads the table from this document. If the candidate lacks this local plan, copy just this Markdown file into a disposable copy at the same relative path. Keep the common dates fixed when rerunning after a calendar change. The test sends requests in process and needs no running server.

```sh
SOLAR_SECURITY_PROFILE=local PLANNER_AGENT_MODEL= ANTHROPIC_API_KEY= PYTHONPATH=backend uv run --offline --python 3.12.13 --with-requirements ci/backend-test-requirements.txt python - <<'PY'
from collections import Counter
from pathlib import Path
from fastapi.testclient import TestClient
import server

client = TestClient(server.app)
assert client.get('/planner/capabilities').json()['agent']['enabled'] is False
catalog = client.get('/planner/places').raise_for_status().json()['places']
assert len({place['id'] for place in catalog}) == len(catalog) == 468
assert Counter(place['kind'] for place in catalog) == {
    'moon':423, 'asteroid':18, 'dwarf planet':14, 'planet':8, 'orbit':5}
assert sum(place['default_orbit']['id'].endswith('-alongside') for place in catalog) == 412
def post(body):
    return client.post('/planner/trips/search', json=body).raise_for_status().json()
ambiguous = post({'to':'Europa'})
assert ambiguous['status'] == 'refused' and ambiguous['code'] == 'unknown_place'
assert ambiguous['suggestions'] == ['europa52', 'moon-jupiter-europa']
doc = Path('docs/superpowers/plans/2026-12-17-simulation-planner.md').read_text()
rows = [r for r in doc.splitlines() if r.startswith('| ') and r[2:3].isdigit()]
assert len(rows) == 8
total = 0
for row in rows:
    n, a, b, changes, start, end, days, dv, count = map(str.strip, row.strip('|').split('|'))
    req = {'from':a, 'to':b, 'trip':'one_way', 'objective':'min_delta_v', 'flybys':0,
           'earliest_departure':'2026-11-12', 'latest_departure':'2027-01-31'}
    if changes != '—':
        req.update(field.split('=') for field in changes.split(', '))
    if 'stay_days' in req:
        req['stay_days'] = int(req['stay_days'])
    result = post(req)
    assert result['status'] == 'ok' and result['searched']['complete'], n
    assert [result['resolved'][k]['id'] for k in ('from','to')] == [a,b]
    trips = result['trips']
    t = trips[0]
    assert len(trips) == int(count) and 'cheapest' in t['labels']
    total += len(trips)
    assert [trip['id'] for trip in trips] == [f't{i+1}' for i in range(len(trips))]
    assert all(len(trip['legs']) == (2 if req['trip'] == 'round_trip' else 1) for trip in trips)
    assert (t['legs'][0]['depart']['date'], t['legs'][-1]['arrive']['date']) == (start,end)
    assert (t['total_days'], t['total_delta_v_km_s']) == (float(days),float(dv))
    print(n, a, b, 'passed')
assert total == 17
phobos = post({'from':'earth', 'to':'moon-mars-phobos', 'earliest_departure':'2026-11-12',
               'latest_departure':'2027-01-31', 'trip':'one_way', 'flybys':0, 'objective':'min_delta_v'})
assert phobos['resolved']['to']['orbit']['id'] == 'moon-mars-phobos-alongside'
assert phobos['trips'][0]['total_delta_v_km_s'] == 5.545
print(len(catalog), 'places,', total, 'C7 options and Phobos passed')
PY
```

### Build, compare and verify

- [ ] **P02.2 · Build and validate requests.** Name fields after request keys. Require selected catalog IDs and strict UTC calendar dates. Seed the first departure once from today's UTC date and the last 365 days later, capped at 2049-12-31. Outside coverage ask for dates. Require 1990-01-01 through 2049-12-31 inclusive, ordered endpoints and at most 3,653 elapsed days. Test 2027-02-29, reversed bounds, equal dates and both sides of the span limit. Show field-specific errors, focus the first invalid field and send zero requests. The server may narrow the window to arrive by 2050-01-01. Display the actual searched bounds and notes. Confirm a 2049-12-30 departure to the Moon returns `arrives_after_2050`.
- [ ] **P02.3 · Price one-way or round trips.** Use the three objectives `min_delta_v`, `min_time` and `earliest_arrival`. Fix flybys at zero for this comparison. Require a finite exact stay of 0–3,650 days on return trips. Use `step="any"`. Test blank, negative, fractional, zero and excessive values. Strip stay fields on one-way requests. Omit `include`, `max_stay_days`, custom orbit objects and legacy objective names. Assert deep equality to the eight posted JSON bodies.
- [ ] **P02.4 · Own the network lifetime.** POST JSON to `/planner/trips/search`. Combine caller signal, request cancellation and a proposed 15 s client timeout around the server's 10 s search and 11.5 s endpoint bounds. Use AbortController identity as the generation. Invalidate before abort. Call `clear()` on edit, Cancel and disclosure close, including before validating changed fields. Abort silently on shutdown. Check `if (request !== current) return` after parsing or rejection before rendering. Test A finishing after B with a transport that ignores abort, including late rejection, cancellation during parsing and remount. Only B may update results or status. Removing the identity guard must fail this test.
- [ ] **P02.5 · Distinguish outcomes.** Validate nonempty trips and legs, resolved orbits, labels, dated ends, finite nonnegative totals, stays and burns before formatting. Reject malformed responses visibly. Cross-check echoed endpoint IDs with the request and require one leg for a one-way trip or two legs and a finite stay for a return. For HTTP 200 `refused`, show code, message and any suggested IDs. Try Earth → LEO (`same_place`) and LLO → NRHO (`orbit_change_around_moon`). For `no_route`, preserve message and search coverage. On either searched outcome with `complete=false`, announce “Partial search” and identify any cards as best found so far. For complete `no_route`, price Earth–Mars return on 2048-01-01 with both date bounds equal and 3,650 stay days. For partial `no_route` call `search_trips` with `time_budget_s=0`. For partial `ok`, set `truncated=True` on a real scan in a test double. Reject a missing return leg even on partial searches. For 401 report an access restriction, for 422 show validation feedback, for 429/503 respect available Retry-After, for 504 or disconnect preserve inputs and offer manual retry. Never retry automatically.
- [ ] **P02.6 · Render comparisons.** Build one `cardFor({kind:'trip', trip, resolved, request:{...body}})` per returned ID in server order. Show the searched objective, window, notes, all labels, dates, elapsed days, delta-v, burns, orbits and approximations. Use stacked cards on narrow screens with a concise polite summary. Explain that fastest and soonest are drawn from options within 25% of the cheapest. Show both intermediate dates for returns. Keep the solver’s exact stay in the manual row, including 0.02 and 30.5 days. The shared formatter rounds these to 0.0 and 31. Leave assistant formatting intact. Never subtract calendar dates for durations.

```ts
expect(cards[0].rows.map(row => row.value))
  .toEqual(['2026-11-12', '2027-09-12', '304 days', '5.76 km/s'])
expect(cards.map(card => card.badge)).toEqual(['cheapest', 'fastest', 'soonest'])
expect(roundTrip.legs[1].depart.jd - roundTrip.legs[0].arrive.jd).toBe(30)
```

- [ ] **P02.7 · Verify the difficult cases.** Cases 2 and 4 each show 5.0 days and all three labels together. Case 3 names Europa even though the Sun-centred leg ends at Jupiter. Check its straight-in approximation and final burn location. Case 5 flags the approximate NRHO arrival burn. Case 7 arrives at Mars on 2028-02-23 and departs on 2028-03-24. Its 852 days include the stay. Add Earth → `moon-mars-phobos` with the common dates and check `moon-mars-phobos-alongside` and 5.545 km/s raw (5.54 km/s on the card).
- [ ] **P02.8 · Verify and checkpoint P02.** Adapt the request interception, CORS handling and cleanup in `tests/browser/trip-assistant.spec.ts`. Exercise the complete form for every row, match requests before returning recorded responses, reject unexpected calls and assert zero agent POSTs. Compare all 17 rendered cards with their responses. Require the plotted route, any T01 `simState.transfer` and legacy fields to survive all outcomes. Trip IDs restart at `t1` on every request. Record the server and browser results, including screenshots of case 7 and the partial state. Repeat the outer disclosure checks in production and accessibility suites.

  | Sequence | Pass condition |
  |---|---|
  | A comparison is pending while Resolution switches between Standard and Enhanced. | One POST, one accepted result, the original WebGL context and no navigation. |
  | Hold a reply, leave Solar for Earth, then release it using a double that ignores abort. Repeat with Back and Forward and a newer comparison. | The pending request is invalidated even with the drawer open. No stale card, focus change or resubmission. A new result survives the older response. |
  | Lose the app’s WebGL context during JSON parsing, then remount the controls. | No obsolete writes or duplicate listeners. Renderer recovery remains accessible. |
  | **Q01.6 after V03**. Plot a supported leg, submit a comparison and immediately activate `#see-ship`. Verify it was pending at exit. In Starship select a playback model, explicitly choose Follow and release the late response while paused. | No change to route, paused time, marker, fuel, camera or ride. Ordinary tab selection restores the gallery or active ship state. The comparison never initiates flight. |

```sh
SOLAR_SECURITY_PROFILE=local PLANNER_AGENT_MODEL= ANTHROPIC_API_KEY= uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt python -m pytest -q backend/tests/test_planner_{manual_fixture,http,trip_search,round_trips,moons,named_orbits,agent_fixture}.py
npm test -- src/frontend/features/planner src/frontend/app/plannerController.test.ts src/frontend/features/trajectory/index.test.ts
npm run typecheck
npm run test:types:ui
npm run test:browser -- manual-trips.spec.ts
npm run test:browser -- --project=chromium manual-trips-app.spec.ts trip-assistant.spec.ts accessibility-audit.spec.ts
VITE_BACKEND_ORIGIN= npm run build
npm run test:production -- frontend.spec.ts earth-view.spec.ts
```

## Verification record

On December 20 an isolated archive of `a1ffe3c8` passed the matrix above, the six existing Python suites (97 tests) and the existing planner, controller and trajectory client Vitest suites (75 tests). Extra checks confirmed the two refusals and the 2048 no-route case in P02.5, the Moon arrival limit, both Mars–Phobos directions and the rejected alongside ID. A temporary Chromium probe passed the offline Direct → Earth → Enhanced → Back sequence in P01.5 with no page errors or comparison requests. The observed route label was `Route: Earth -> Mars`. The nine-choice form, route and departure date survived the transition.

Reproduce the existing suites on the reviewed base before starting the new checks. The broader commands in P01.5 and P02.8 include future files and belong to implementation.

```sh
SOLAR_SECURITY_PROFILE=local PLANNER_AGENT_MODEL= ANTHROPIC_API_KEY= uv run --offline --python 3.12.13 --with-requirements ci/backend-test-requirements.txt python -m pytest -q backend/tests/test_planner_{http,trip_search,round_trips,moons,named_orbits,agent_fixture}.py
npm test -- src/frontend/features/planner src/frontend/app/plannerController.test.ts src/frontend/features/trajectory/index.test.ts
```

The eight journeys also passed the December 17 repair-branch trial. The later main replay establishes the backend reference independently. The [combined repair, belt and ship rehearsal](2026-12-20-simulation-recheck.md) passed the same matrix and Phobos control. The new form, durable fixtures, full browser matrix and live ride interaction remain unverified.
