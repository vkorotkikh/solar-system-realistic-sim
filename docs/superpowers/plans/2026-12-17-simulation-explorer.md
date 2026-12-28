# Phase 1 Alpha · Explorer and Saturn Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal** Choose an instant, isolate Titan’s path, inspect Saturn’s rings and locate Ceres, Vesta and Eris without losing a trip in progress.

**Architecture** Keep the existing JDTDB clock, scene graph, startup lifetime and frame stages. Solar System owns explorer preferences. Earth and Starship borrow the camera in turn. A small search index connects the inspector to the active belts without changing the model worker’s body list.

**Tech stack** TypeScript, Three.js r182, DOM controls, Vitest and Playwright Chromium.

**Spec** [Phase 1 Alpha](2026-12-17-simulation-now.md) · [Roadmap](2026-12-17-simulation-now.md#origins-and-merge-order) · [Acceptance rows](2026-12-16-simulation-backlog.csv)

## December 28 · Shared camera and time

Use [PR #188’s shared workspace](2026-12-28-simulation-reconciliation.md), `src/frontend/app/solarCamera.ts` and [V04’s flight transitions](2026-12-28-simulation-starship.md). Explorer settings belong to Solar. Earth and Starship borrow the camera for their active views. They must never cancel a flight simply by taking the camera. The original reference numbers below describe the earlier control.

## December 20 recheck

GitHub [main at a1ffe3c8](https://github.com/vkorotkikh/solar-system-realistic-sim/tree/a1ffe3c82041b684ad4584e17b33711e67948178) has the Earth workspace, Standard and Enhanced rendering, and worker invalidation on jumps. The local outer-worlds and Starship branches remain separate. The counts below are from fresh isolated Git exports with Node 22.23.2 and npm 10.9.8.

| Work | Evidence | Decision |
|---|---|---|
| X01 | The main tests already cover cached, pending and unanswered worker replies. A UTC midnight sweep still shows the wrong day 1,873 times in 73,414 dates. | Reuse X01.2. Complete the paused-frame and status checks in X01.5. Build the manual controls and UTC conversion separately. |
| X02 | Main restores a previous Solar System camera when leaving Earth. Local `afcfbc64` adds a three-workspace controller and its tests. Local `38b01362` has a separate minor-moon switch. | Keep one camera owner and one guide policy. Full filtering, a reversible top view and the scale legend remain open. |
| C01 | Local `38b01362` has a ring shader, a mapped oblate Saturn, moon scaling and tests. The isolated commit fails a direct patch check on main at `src/main.ts:1067`. | Review and port the Saturn slice for C01.1–4. Complete Saturn-specific WebGL checks in C01.5. |
| X03 | In-memory checks with the real catalog and explorer controller on both revisions still return Ariel first for “Moon” and no result for Ceres, Vesta or Eris. Main uses 5,000 Kuiper primaries. | Add stable search and Locate. Bind the population selected in I02. |

**Recheck commands.** Run the first line at `a1ffe3c8` and the second at `38b01362`. The first passed 121 tests in 12 files and the second passed 47 tests in seven files. A copy of the uncommitted checkout passed 76 tests across nine files using the second command plus `src/frontend/features/asteroids/{kuiperDensityBand,beltDensityBand}.test.ts`. These are separate code states. Combined browser acceptance remains open.

```sh
npm test -- src/constants.test.ts src/frontend/app/{timeController,timeController.signal,modelWorkerController,viewportCameraController,graphicsResolution}.test.ts src/frontend/features/earth/{earthWorkspace,earthView}.test.ts src/sunController.forceRefresh.test.ts src/main.{sceneRules,orbitClosure}.test.ts src/sim/kuiperBelt.horizons.test.ts
npm test -- src/frontend/features/planetary/{outerRings,outerWorlds,moonScale,planetView}.test.ts src/main.{focusBody,sceneRules,orbitClosure}.test.ts
```

## Global Constraints

- Begin after I01 records the current main and integrated revisions. Measure Q01 before changing rendering. Recheck all local candidate commits before use. Preserve Earth and Sun behavior in the integrated revision.
- Start X01, X02 and X03 discovery independently. C01 needs X02’s guide policy and Q01. X03 needs I02’s catalog decision and X02’s restoration hooks. Preserve X01 and X02 interfaces across [V02 and V03](2026-12-17-simulation-journey.md) and V04’s flight state.
- Modify `index.html`, `src/style.css` and `src/main.ts` only for each task’s controls, bindings and frame hooks. Register listeners through `startup.signal` or an owned disposer. Extend `tests/browser/fixtures/ui-shell.ts` for shell interactions. Use the real app for scene tests.
- For each task run the focused commands first with the new tests only, then after implementation. Save the failure and passing evidence, run `npm run typecheck` and `npm run test:types:ui`, and review each task as a separate change. Keep the [project gates](../../../CONTRIBUTING.md).

## Review Focus

1. A worker tick sent just before an ordinary pause can pass the running frame-age check.
2. An invalid date during travel must leave the ship and draft dates alone.
3. A view change near the ecliptic pole can flip the camera or lose the guide selection.
4. A late catalog can leave a valid name attached to the wrong instance or size.
5. A scale toggle can flatten a ring, hide a moon or change its reported orbit.

## X01 · Enter UTC and step through time

**Files** Create `src/frontend/app/utcNavigation.ts`, its adjacent `utcNavigation.test.ts` and `tests/browser/utc-navigation.spec.ts`. Extend `src/frontend/app/timeController.ts`, its tests and the paused admission logic in `src/main.ts`. Retain `src/frontend/app/modelWorkerController.ts` and its tests. Modify `src/constants.ts` and `src/constants.test.ts` for UTC display.

- [ ] **X01.1 · Pin calendar semantics.** Add Vitest assertions with imports from the new module and `src/constants.ts`. Expect missing exports initially.

```ts
it('rejects rollovers and steps in UTC', () => {
  for (const raw of ['2025-02-29T12:00', '2024-04-31T09:00',
    '2024-01-01T24:00', '2024-01-01T23:59:60', '2024-01-01T00:00+03:00', '']) {
    expect(parseUtc(raw)).toBeNull()
  }
  const start = parseUtc('2024-02-29T23:15:03')!
  expect(start).toBeCloseTo(utcJulianDateToTdb(
    julianDateFromUnixMs(Date.UTC(2024, 1, 29, 23, 15, 3))), 8)
  expect(stepUtc(start, 1)).toBeCloseTo(parseUtc('2024-03-01T00:15:03')!, 8)
  expect(stepUtc(parseUtc('2017-01-01T00:00')!, -24))
    .toBeCloseTo(parseUtc('2016-12-31T00:00')!, 8)
  expect(stepUtc(parseUtc('1900-01-01T00:00')!, -1)).toBeNull()
  expect(formatJulianAsDate(parseUtc('2015-06-29T00:00')!)).toBe('2015-06-29')
})
```

- [x] **X01.2 · Retain the merged worker regressions.** Main’s `modelWorkerController.test.ts` already exercises a cached reply, an A→B→A seek and a stalled worker. The current control and disposable integration passed those tests. Repeat on the release candidate. Use this shorter delayed-reply case only if additional coverage is needed.

```ts
it('drains the previous request without publishing it', () => {
  const { controller, workers, setJd } = setup()
  const worker = workers[0]!
  worker.ready()
  controller.tick(0)
  const old = worker.state()
  setJd(2451545.01)
  controller.invalidateSnapshot()
  worker.emit(old)
  expect(controller.latestState).toBeNull()
  controller.tick(0)
  worker.emit(worker.state(undefined, 2451545.01))
  expect(controller.latestState?.tickJd).toBe(2451545.01)
})
```

- [ ] **X01.3 · Implement `parseUtc(value: string): number | null` and `stepUtc(jdTdb: number, hours: -24 | -1 | 1 | 24): number | null`.** Require `YYYY-MM-DDTHH:mm[:ss]`, check every component against UTC getters after construction and accept manual input from 1900 through 2100 inclusive. This proposed UI range spans the epochs in `src/sim/planetPositionCheck.ts`. Accuracy varies by object and date. For steps convert via `tdbJulianDateToUtc` and `unixMsFromJulianDate`, round milliseconds, add civil hours, enforce the same bounds and convert back. Round UTC milliseconds in `julianDateToDate` before `new Date` to prevent truncating a fractional error into the previous day. In `src/constants.test.ts` round-trip all 73,414 UTC midnights in range. Test both limits, year rollover and opposite steps in two browser time zones.
- [ ] **X01.4 · Expose `TimeController.seekTo(jdTdb: number): void`.** Return without mutation for nonfinite or unrepresentable instants. Leave the manual year limits in the UI. Use the existing `jumpTo(jdTdb, {keepPlannerDates: true})` after validation. Preflight the active craft’s required body samples and target at the destination before writing any date, changing pilot state or exiting a view. Reject a failed preflight without a partial jump. Notify `onTimeJump` once. Prove both planner fields, pause and rate survive. Retain the existing Now button and assistant `jumpTo` behavior, and the GONG `jumpToNow` path. V03 calls `seekTo` directly once per settled scrub. Local `fe6d5574` adds `replayPulse`, which changes speed to 20 s/s. Keep rate selection specific to that action if integrated. Main starts at 4 d/s. An unmerged change at `6956b627` starts at 1 h/s. Set witness rates explicitly in tests.
- [ ] **X01.5 · Close the remaining pause and status gaps.** Preserve the jump sequence in `main.ts`. Call `flight?.onTimeJump()` first for active reanchoring, then `earthNavigation?.cancelPending()`, `modelWorkerController.invalidateSnapshot()` and `sunCtrl.maybeRefreshPhysics(Date.now(), true)`. The singular method already clears cached state, drains the pre-seek reply and retains its deadline. Assert this order using the existing doubles in `src/sunController.forceRefresh.test.ts`. At `applyLatestWorkerSnapshot` keep `currentEarthWorkerState` for running Earth, Sun and Moon corrections. A nonmatching tick while paused must be rejected before that correction, including for other planets. Use local propagation until a fresh reply arrives. While paused require an exact matching tick JD. Hold a tick across a 1/60-second advance at 4 days/s, then pause normally or reach V03 arrival. Reject the stale reply even without a jump. Reset the status refresh timestamps and recompute `moonPositionStatusText` for visible moons at the new JD.
- [ ] **X01.6 · Bind the Time section.** In `#time-controls` add a labeled `#seek-utc` datetime-local input with second precision, `#jump-utc` and four buttons with signed `data-step-hours`. Keep the running UTC readout separate from the draft. Check that `#time-date` still shows the correct day. Step from the live instant. On invalid submission announce the reason inline and keep focus. For a valid external action during V03 playback, ask the shared V02 navigation owner to `select('solar')` once. Cancel pending ride work and restore the previous camera before calling `seekTo` and `setPaused(true)` in the same turn. A valid jump from Earth keeps the Earth tab and its body-fixed pose. Time stays outside the Solar System panel in the existing Earth layout. Preserve speed for Resume. During live manual flight, distinguish an explicit reanchor from ordinary navigation. Warn that it skips the interval and updates guidance. Keep the existing flight rate and forbid reverse while live. Provide Hold inside Starship for independent exploration. A held ship stays detached across any external jump. Share an optional `beforeExternalJump(): void` hook with the Now button, validated assistant date and in-window GONG click before their original jumps. Skip it on internal V03 seeks and invalid inputs. Ignore repeated Enter keydown on the new buttons to avoid forcing repeated solar refreshes.
- [ ] **X01.7 · Verify on the real page.** Edit both trip dates. Test both Solar System and Earth, including pending navigation input and a jump after browser Back. Use a stub for V03 during X01.7 and test the actual ride at Q01.6. Also test a real active ship, a held ship and a missing ephemeris sample on #188. A rejected jump preserves date, drafts, camera and flight. On explicit held Resume restore the saved JD once while detached, then restore the saved fractional remainder and reattach. During V03 playback the ride owns time. Invoke the production Jump and Step handler through a test-only fixture while suspended. Reject invalid input without exiting. Verify each valid action separately causes a single exit, paused HUD and unchanged drafts. Use normal clicks after close. Test ±1 hour and ±1 day, Resume in reverse, and an out-and-back jump across the moon fits at 2050-01-01 00:00 TDB. Expect hidden required moons and the existing approximation warning outside coverage. Capture the recovery after returning.

```sh
npm test -- src/constants.test.ts src/sunController.forceRefresh.test.ts src/frontend/app/{utcNavigation,timeController,timeController.signal,modelWorkerController}.test.ts
npm run test:browser -- --project=chromium tests/browser/{utc-navigation,explorer,restored-layers,earth-workspace}.spec.ts
```

**Handoff** Give V03 the seek and invalidation tests, the restored planner assertions and the warning captures. Verify Jump separately with a stubbed viewer before running the connected exit case.

## X02 · Isolate a track and look down on the ecliptic

**Files** Create `src/frontend/app/explorerView.ts`, adjacent `explorerView.test.ts` and `tests/browser/orbit-guides.spec.ts`. Extend `src/frontend/app/viewportCameraController.ts` and its tests. Reuse `src/constants.ts`, `src/frontend/app/sceneSetup.ts`, `src/frontend/app/graphicsResolution.ts` and `src/frontend/features/earth/{earthView,earthNavigation,earthWorkspace}.ts`. Coordinate integration with V02’s `src/frontend/app/workspaceNavigation.ts`.

- [ ] **X02.1 · Pin selection and projection.** Start with failing imports. Test a visible moon and an unavailable moon, all four modes and the existing master switch.

```ts
it('isolates Titan and measures at the target plane', () => {
  expect(showGuide('selected', 'moon-saturn-titan', 'moon-saturn-titan', true, true)).toBe(true)
  expect(showGuide('selected', 'moon-saturn-rhea', 'moon-saturn-titan', true, true)).toBe(false)
  expect(showGuide('all', 'moon-saturn-titan', 'moon-saturn-titan', false, true)).toBe(false)
  expect(showGuide('major', 'pluto', null, true, true)).toBe(true)
  expect(showGuide('off', 'saturn', null, true, true)).toBe(false)
  expect(auPerCssPixel(2, 90, 1, 800)).toBeCloseTo(0.005, 10)
})
```

- [ ] **X02.2 · Define `GuideMode = 'all' | 'major' | 'selected' | 'off'`** and `showGuide(mode: GuideMode, id: string, selected: string | null, available: boolean, layerVisible: boolean): boolean`. Require an existing available line and visible layer. Major uses `MAJOR_BODY_IDS` from `src/constants.ts`. This set excludes moons even when a moon carries `isMajor` for texture or label policy. Selected uses the active inspector ID, including keyboard selection and canvas picks. Explain when a target has no guide. Keep all body meshes and labels independently controlled. Earth satellite traces follow All only. Recheck mode after asynchronous satellite initialization. Trip paths and physical rings are separate.
- [ ] **X02.3 · Consolidate visibility.** Replace competing writes at startup, toggles, worker application and local fallback in `main.ts` with that predicate. When bringing in `38b01362`, omit its separate `#toggle-minor-moon-orbits` and `updateMinorMoonOrbits`. A lingering `line.material.visible = false` there can defeat Selected. Test an unfocused minor moon such as Pan. Rework those switch assertions in the candidate’s `outer-worlds.spec.ts` if imported. Respect the six-line moon refresh budget and prioritize the selected stale loop. Mirror the mode to `#toggle-orbits` for existing assistant actions. Switching off remembers the last non-off choice. Add a native `#orbit-guide-mode` selector and a reversible `#view-top` button. Keep user changes and assistant actions synchronized without firing recursive change events. Cover restored switches, unavailable states and worker fallback in `src/main.sceneRules.test.ts` and `src/main.orbitClosure.test.ts`.
- [ ] **X02.4 · Make the preset reversible.** Expose `captureView(): ExplorerViewState` and `restoreView(state: ExplorerViewState): void` on the explorer controller. Extend the Solar pose captured by `createSolarCamera` in `src/frontend/app/solarCamera.ts`. Preserve its camera layer mask, body-fixed Earth navigation pose, panned follow offset and unavailable-target fallback. Let Earth continue to own its own capture and rebase. Compose the workspace transitions with `capture`, `relinquish` and `enter` on the shared Solar camera. Restore once per transition. A background ship may advance while the Solar or Earth camera stays independent. Keep snapshots in memory by history entry. Reuse the numeric history key and the one popstate listener in the navigation owner. Copy camera pose, up, projection, controls target, limits, damping, enabled inputs, scale, explicit free/focus/follow mode, focus/follow IDs, inspector ID, visible marker ID if still resolvable, guides, last non-off mode and any prior preset snapshot. Restore scale via the existing change listener first. Recompute aspect and projection from the live canvas after a resize. Re-resolve the captured marker against the active layer and current JD before drawing it. Restore follow relative to the current visible target. If unavailable clear follow and pressed states and return to Free. Guard unavailable Focus and Follow actions before updating camera status. Avoid shared mutable vectors. V03 borrows this state once. During the ride suppress follow, queued camera actions and competing controls including `earthNavigation.update`. Keep the model, terrain lifetime and display transforms running. Block pending ground or free-flight input from overwriting the restored pose.
- [ ] **X02.5 · Set Top view** via `applyTopView(camera: PerspectiveCamera, controls: CameraControlsLike & { enableDamping: boolean, update(): unknown }): void` in the viewport controller. Preserve target and distance. Keep Z up and use the normalized offset `(0, -0.0001, 1)` to avoid the exact pole. Set fixture up to +Z before constructing OrbitControls. Offer the preset only in Solar System. Capture the pose first. Reuse Earth’s `relinquish` sequence to cancel active drags, release terrain navigation and spend residual damping in one undamped update. Restore the target, apply the new pose and reinstate damping. Check 51 frames after an interrupted drag. Restore previous preferences when leaving. Test repeated entry, keyboard orbit afterward, finite matrices, and camera direction within 0.01° of −Z. After returning from V03, leaving Top view must still restore its original pose.
- [ ] **X02.6 · Add `auPerCssPixel(distanceAu: number, fovDeg: number, zoom: number, height: number): number`.** Use `2 * distanceAu * tan(fovDeg * π / 360) / zoom / height` after controls update. Draw the largest 1, 2 or 5 times a power of ten in km or AU fitting 120 CSS pixels. Use the canvas CSS rectangle, never the supersampled drawing-buffer height. Label “At focus distance” and flag enlarged bodies. Hide for invalid dimensions. Test resize, device pixel ratio and zoom to one CSS pixel. At a fixed camera pose Standard and Enhanced must give the same label and CSS width. Restrict this AU projection to Solar System. For an Earth-local distance, convert through `earthApproach.scale.kmPerAu` and identify the local frame. Suppress the legend if that conversion is unavailable.
- [ ] **X02.7 · Verify both scales.** Select Titan by keyboard. Keep Rhea visible and its guide hidden. Toggle Off, return to Selected, then restore All. In the real app capture both model paths with test-only observation. The shell lacks Titan. Re-enable guides with moons hidden and require both tracks stay hidden. Attempt unavailable Titan focus and preserve Saturn status. Test Earth and the real Starship adapter from #188. Use a stub for pending playback only. In Q01.7 after V03 and V04 land, exercise Solar → Starship → Earth → Starship → Solar, history Back and Forward, a resize and a disabled Earth workspace. Confirm one current camera owner, keyboard focus return and recovery of the original Solar preset. Repeat at 0.38 g and while aligning under guidance. Neither visit may cut thrust or disengage.

```sh
npm test -- src/frontend/app/{explorerView,viewportCameraController,graphicsResolution}.test.ts src/frontend/features/earth/{earthWorkspace,earthView,earthNavigation}.test.ts src/main.{sceneRules,orbitClosure}.test.ts
npm run test:browser -- --project=chromium tests/browser/{orbit-guides,camera,restored-layers,earth-workspace,graphics-resolution}.spec.ts
```

**Handoff** Give V03 the reversible camera tests and C01 the selected-guide predicate, repro steps and scale screenshots. The regular view must work without a spacecraft frame.

## C01 · Integrate Saturn’s globe and rings

**Source** The local checkout and `fix/outer-worlds` at `38b01362` have identical `outerRings.ts`, `outerWorlds.ts` and `moonScale.ts` blobs in `src/frontend/features/planetary/`. Use these as candidates. The four-band December 17 experiment remains historical evidence. No second `saturnVisual.ts` or ring mesh is required.

**Scope** Inspect `git diff 38b01362^ 38b01362`. The 53-file change includes other worlds. Port Saturn, its data, scale dependencies, notices and tests separately. Leave other new surfaces optional for Next. Scope `OUTER_MAPS` and related tests to available assets. Current main and #188 have `flight?.release()` in the camera path. Keep that handoff and recheck X02 with an active craft. Preserve the current Earth terrain, Moon texture lifecycle, I02 band controls and distribution manifests. Avoid copying the entire local `src/main.ts` or bringing in the parent history.

- [ ] **C01.1 · Reuse the candidate geometry tests.** Start with `outerRings.test.ts` and `outerWorlds.test.ts`. Verify the mean catalog radius stays 58,232 km. Derive the globe’s 60,268 km equatorial and 54,364 km polar radii from `src/data/planets.ts` and `src/sim/catalog.ts`. Check the transformed pole against `scripts/fixtures/planetary-poles-iau-j2000.json` before and after a day of `applyBodySpin`. Reject invalid radii. Sample the profile in the existing fixture at both drawing scales.

```ts
const { opacity, dispose } = fixture('saturn')
try {
  expect(opacity(80_000)).toBeLessThan(0.3)
  expect(opacity(106_000)).toBeGreaterThan(0.9)
  expect(opacity(119_900)).toBe(0)
  expect(opacity(127_000)).toBeGreaterThan(0.3)
  expect(opacity(140_224)).toBeGreaterThan(0.14)
} finally {
  dispose()
}
```

- [ ] **C01.2 · Publish the source table.** Keep the candidate’s 4,096-texel optical-depth profile. The broad C, B, Cassini and A transitions are at 74,491, 91,975, 117,570, 122,050 and 136,770 km. The sparse F ring extends the display to 140,612 km. Document the B outer edge choice where the published B and Cassini ranges overlap. Record [NAIF BODY699_RADII](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc), [PDS ring tables](https://pds-rings.seti.org/saturn/saturn_rings_table.html) and the Saturn map provenance in the proposed `docs/data/giant-maps.md` with the asset and notices. Label color, fine structure, opacity response and shadows illustrative. Keep the existing pole in `src/data/planetaryRotation.ts`.
- [ ] **C01.3 · Integrate one visual.** Call `createOuterWorlds` once after body meshes exist. Preserve the 192×96 sphere with axes baked into geometry. Keep the mean-radius mesh scale uniform and attach `createOuterRings` to that mesh. The 512-segment equatorial ring uses local +Y, double-sided depth testing, no depth writes and no picking. Check the shared light direction, front/back illumination and both shadow paths. Keep `saturn_clouds_sss_2048.jpg` and failure fallback distinct in the inspector. Release profile, material, shader hooks, geometry and late texture arrivals once through the startup owner. Preserve shared sphere resources.
- [ ] **C01.4 · Reconcile scaling and guides.** Apply `moonRangeAu` and `moonRadiusAu` to the same unmodified states in `src/main.ts` and `src/frontend/features/earth/earthApproach.ts`. Share the transform between nodes and line vertices. Preserve Earth’s dedicated Moon conversion. Do not stack the trial’s equatorial offset on the new scale. Verify realistic distances unchanged, Rhea and Mimas clear the enlarged equator and Daphnis fits the Keeler gap at mean distance. For the enlarged guide warning compare the displayed radial span against the visible ring region. Use Pan as an in-zone example and Titan and Phoebe as outside controls. A track in the region can occupy a gap. Say “The guide crosses the ring region. Switch to realistic scale to compare distances.” Clear the message on Off, realistic scale, hidden moons or unavailable tracks. Keep the physical orbit fixed.
- [ ] **C01.5 · Add Saturn-specific browser acceptance.** The candidate `outer-worlds.spec.ts` checks other targets. Add `tests/browser/saturn.spec.ts` and keep the focused tests below. Frame the outer edge using `planetViewDistances` with live aspect and effective FOV. At default focus after resize require a distance of at least `1.05 × outerAu / sin(atan(min(1, aspect) × tan(fovRad / 2) / zoom))`. Test aspect 0.19. At ±13° and nine mean radii, compare the front B band and obscured rear band against a globe-only control with identical lighting and surface shading. At 90° check division contrast and at 0° the plane narrows to a line. Exercise zoom, picking through gaps, both resolutions, ten scale changes, guides off, missing textures, context loss, recovery and disposal. Compare Saturn and Titan positions and velocities at identical JD on each propagation path. Require unchanged physical values, stable geometry counts and no unexpected errors. Recheck Q01. C03 still owns independently checked Earth-view dates and signed opening angles.

```sh
npm test -- src/frontend/features/planetary/{outerRings,outerWorlds,moonScale,planetView}.test.ts src/frontend/features/earth/earthApproach.test.ts src/main.{asteroidRefresh,focusBody,sceneRules,orbitClosure}.test.ts
npm run test:browser -- --project=chromium tests/browser/{saturn,orbit-guides,frame-lifecycle,earth-zoom}.spec.ts
npm run verify:distribution
```

**Handoff** Attach both-scale captures alongside [the original Saturn view](2026-12-16-simulation-evidence/saturn.png), source table, Q01 measurements and state comparison.

## X03 · Locate three named belt objects

**Files** Create `src/frontend/app/explorerIndex.ts`, adjacent `explorerIndex.test.ts`, `src/frontend/app/beltLocator.ts`, adjacent `beltLocator.test.ts` and `tests/browser/named-bodies.spec.ts`. Modify `src/frontend/app/explorerController.ts`, `src/main.ts` and `tests/browser/asteroid-catalog-late.spec.ts`. Use the active populations from `src/sim/asteroidBelt.ts` and `src/sim/kuiperBelt.ts`.

- [x] **X03.1 · Reproduce the search gap.** Use the [original checks](2026-12-16-simulation-evidence/checks.txt) and [probe](2026-12-16-simulation-evidence/roadmap-probe.spec.ts.txt) as the baseline. To repeat the original run, copy the probe into an isolated `40a702b0` checkout as `tests/browser/roadmap-probe.spec.ts` and run `npm run test:browser -- --project=chromium roadmap-probe`. On December 20 the unmodified explorer controller and real catalog on main returned Ariel first for “Moon” and no matches for Ceres, Vesta or Eris. This in-memory check establishes the starting behavior.

```ts
it('resolves the same targets across populations', () => {
  for (const id of ['1', '20000001']) {
    expect(canonicalBeltId('asteroid', id)).toBe('asteroid-20000001')
  }
  for (const id of ['4', '20000004']) {
    expect(canonicalBeltId('asteroid', id)).toBe('asteroid-20000004')
  }
  expect(canonicalBeltId('kuiper', '20136199')).toBe('kuiper-20136199')
  expect(canonicalBeltId('kuiper', '1')).toBeNull()
  const rows = [{ id: 'moon-uranus-ariel', name: 'Ariel', type: 'moon' },
    { id: 'moon-earth-moon', name: 'Moon', type: 'moon' }]
  expect(rankExplorerRows(rows, ' MOON ')[0]!.id).toBe('moon-earth-moon')
})
```

- [ ] **X03.2 · Build a source-aware index.** First add failing unit and browser tests for the corrected queries. Adapt the original probe’s offline routing, startup wait and WebGL cleanup. Define `canonicalBeltId(layer: 'asteroid' | 'kuiper', sourceId: string): string | null` and `rankExplorerRows(rows: readonly ExplorerRow[], query: string): ExplorerRow[]`. Extend `ExplorerBody` with optional aliases and belt metadata including source, source ID, instance index and diameter in km. Trim, case-fold and collapse spaces. Rank exact names or aliases, prefix, substring, then category with stable ties. Numeric aliases match only in full. “2” must miss Ceres. For a fresh query prefer an exact match over the previously selected category result. Retain an explicit selection on refresh and restore the previous choice when cleared. Keep ordinary empty-query counts at 433 with moons and 10 without. Add belt matches only on nonempty queries. Count scene bodies once.
- [ ] **X03.3 · Bind identity at population creation.** Initialize the active source from `asteroidStartup.source`. Use catalog rows only while the active source equals `'catalog'`. On adoption replace the source, catalog and population together from the accepted late result. The startup object can remain `'loading'` forever. Rejection can leave a non-null catalog alongside a procedural population. Accept 1 and 4 only from procedural objects whose `sourceName` agrees. Reject ASPH v1 ordinal IDs from `src/sim/phase1AsteroidCatalog.ts`. Use `acceptance.version.actual` to distinguish ASPH v2 and both ACBF versions, which carry stored IDs. Verify long IDs against the source records. Check duplicates in the accepted `catalog.asteroids` before `generateAsteroidBelt` deduplicates. Resolve instance indices and measurements only from the active population. Match names, numeric IDs, “1 Ceres”, “4 Vesta”, “136199 Eris”, “A801 AA”, “A807 FA” and “2003 UB313”. Never infer identity from array rank or a synthetic row number. Only if shipping the 5,000-body main population, add optional `spkid` to `KBODef` and explicitly tag Eris in both `NAMED_KBOS` and the first `EXPECTED_METADATA` entry in `src/sim/kuiperBelt.horizons.test.ts` as 20136199. Preserve strict equality. For the preferred 12,000-body I02 population use the existing `createKuiperPopulation().kbos` tags from `src/sim/kuiperPopulation.ts`. In this case leave the old generator and its metadata test unchanged. After reversing the list require the new index to be `length - 1 - originalIndex` for the SPK, independent of population size. The combined trial caught both mistakes. Never add a second Pluto or expose population-model rows. Test reordered inputs, missing IDs and duplicate IDs. Reject ambiguous entries.
- [ ] **X03.4 · Support Locate.** Keep ordinary bodies on existing Focus and Follow. Update `#body-search-help` with a numbered example. Offer “Show asteroid belt” or “Show Kuiper belt” for hidden matching layers through the existing checkbox change handler. Searching alone leaves switches and camera untouched. For visible belt rows offer “Locate marker” and explain that close-up and following are unavailable. In `beltLocator.ts` expose `locate(row: ExplorerRow, jdTdb: number, out: Vector3): boolean`. Evaluate only the selected asteroid via `propagateBeltPositions`. On reveal force `kuiperBeltUpdater.update` even when paused before reading Eris’s current instance transform, including the local refinement. Transform both to world coordinates and reject hidden, missing or nonfinite states. Allow Locate only in Solar System. Release Earth navigation and queued motion before changing focus, end follow, clear damping, reset `controls.minDistance` to 0.0002 AU and center at 0.25 AU. Test from enlarged Sun through a scale toggle. Suppress duplicate Eris sprites while the marker is active. Refresh that marker with the current JD. Use an empty focus ID to prevent `applyScaleMode` snapping back to it. Show “Located · Eris” for Eris and equivalent labels for the asteroids, avoiding the Sun fallback in `updateCameraMode`. Keep the marker legible with ordinary labels disabled. Clear it on deselection, no match, Escape, canvas or Moon picks and layer hide. Test immediate reveal and Locate while paused after a hidden date change. Indicate approximate elements for asteroids and legacy Eris. On I02 Eris distinguish fitted, transition and Kepler dates using `src/sim/kuiperEphemeris.ts`. Preserve the checkout’s close-up fade through `kuiperBand.updateView`, `kuiperControls.ts` and `kuiperDensityBand.ts`. Reapply the latest eye and range when replacing a density band. Its fade must never hide a located object or change the user’s layer choice. Verify marker and rendered instance centers agree within two CSS pixels at the proposed range at two dates in both scales.
- [ ] **X03.5 · Exercise replacement and failure.** Rebuild the index in `asteroidStartup.late` before `refillBodyList`. Retain the query, canonical selected ID and keyboard focus. Replace the instance lookup, marker, inspector source, period and radius together. Guard `refreshBodyInfoDistance` against overwriting belt data with a missing model state. Hold the catalog response until Vesta is selected. Release it and verify diameter changes from 525.4 to about 522.77 km using [the catalog sample](../../../public/data/asteroid-phase1/sample_top_10.json). Expect the radius to update from 262.7 to 261.4 km. Test Ceres’s source change even though its size agrees. Repeat with abort, integrity rejection and disposal during load. Keep valid fallback identities on failure. Drop a stale marker and explain a missing replacement.
- [ ] **X03.6 · Check the integrated app.** Verify Moon first, one Pluto, all aliases, hidden layer reveal, keyboard Escape, satellite and moon toggles, and the nine unchanged planner options. Test the local `kuiperDensityBand.test.ts` near-view regression with late catalog and unresolved-model replacement. Verify the selected marker through Earth and the Starship gallery on #188. Repeat at Q01.6 after a live flight and a separate solved playback. Rebind at the current epoch without changing the pilot target. Record the actual Kuiper variant. Repeat the Eris check on the 12,000-primary integration before claiming that variant passes.

```sh
npm test -- src/sim/kuiperBelt.horizons.test.ts src/frontend/app/{explorerIndex,beltLocator}.test.ts
npm run test:browser -- --project=chromium tests/browser/{named-bodies,explorer,asteroid-catalog-late,restored-layers,asteroid-shader}.spec.ts
```

**Handoff** Attach query results, selected IDs, source and size before and after replacement, and the failed-load control. X05 may reuse these identities after I02. Keep planner eligibility and close-up accuracy separate.
