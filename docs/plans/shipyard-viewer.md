# Shipyard viewer protocol 1

V01 delivers two independently usable inspection pages for the planned Starship workspace. It preserves the command-line viewer. V02 owns the tab, picker, loading, retry and iframe lifecycle. V03 coordinates the main camera, journey clock and engine state.

## Open and verify a page

Run the backend with its normal configuration. Open `GET /shipyard/starship` for Starship Block 3 or `GET /shipyard/drover` for Drover Heavy. A browser needs access to the Three.js modules pinned in the import map. Automated browser tests supply them from the installed package.

```http
HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Content-Security-Policy: sandbox allow-scripts
```

Each document has one bare `<body>` and a `<meta name="shipyard-protocol" content="1">` in the head. Query parameters leave the standalone page unchanged. It supports part selection, exposure, cutaways and preset links, and ignores host messages.

[viewer.py](../../backend/shipyard/viewer.py) maps IDs to known model modules. Unknown names return 404 with `detail.code` equal to `shipyard_unknown_ship`. Request names never become imports. Authentication, origin policy and error handling are shared with the server. Requests to both page IDs share one limit of 30 per 60 seconds per client identity. Request 31 returns 429, `shipyard_rate_limit_exceeded` and `Retry-After`. Unknown IDs do not consume that quota. The trajectory budget is independent.

The synchronous handler builds pages off the event loop. Only successful UTF-8 bytes are cached per ship and template modification time in nanoseconds. A build exception is logged, returns a sanitized 500 and leaves the next request free to rebuild. A template edit invalidates the cached page. Restart the backend after changing Python geometry.

**Cold builds.** Two simultaneous cold misses may both build. The last successful write wins. A measured two-request check returned identical bodies while `GET /health/live` remained responsive. A separate cold Drover request took 3.25 s, concurrent health took 1.82 ms and warm replay took 27 ms. These are individual measurements. A prior estimate of 465 MB extra per Drover build implies approximately 14 GB for 30 simultaneous cold builds from one client. The rate limiter cannot cap server memory. No 30-way load test was run. V02 should share an in-progress request for a given model and load one viewer at a time.

## Embed contract for V02

1. Use `runtimeUiConfig.backendOrigin` and the allowlisted ID. Preload after `frameLifecycle.start()` without blocking the simulation. Check HTTP success, the exact protocol tag in the head and exactly one bare body. Replace it once with `<body data-embed>`. Cache only validated page text for this session.
2. Insert one style element before the closing head. Set `--app-bg`, `--app-panel`, `--app-line` and `--app-text` from the host's corresponding theme values. Embed local Chakra Petch 500 and 600 and Oxanium 500–700 as data URLs when available. A font failure uses the fallback.
3. Create a fresh Blob URL and iframe with `sandbox="allow-scripts"`. Keep that frame in `#viewport-shell` outside reparented panels. Reuse it on mode changes. The Blob must have its own sandbox, since the original HTTP response header does not travel with it.
4. Give every load an AbortController, generation and one 60 s deadline spanning fetch through ready. Reject events unless the source is non-null and exactly the current frame's `contentWindow` and the generation and state match. Opaque senders can all report origin `null`. Send to the specific window with target `'*'`.
5. Keep the canvas-sized frame opaque until a valid current flight pose arrives. Preserve the first queued look through lighting updates. Send visibility before flight after each ready. Pause playback on failure and clear any cached pose. Exit flight before hiding the frame. Normal close retains a stopped frame. Replacement, failure and disposal abort, cancel timers, revoke the URL and remove the frame.
6. Show an actionable error and a way back to Solar System on connection failure, timeout, malformed content, 401, 403, 404, 429 or 500. Respect the retry interval. Show page reasons as bounded text, at most 200 characters. Retry a viewer error from validated text. Retry invalid HTML with a new request. Keep app WebGL recovery reachable.

Each message is a flat object with `type` and the following payload.

| Sender | Type | Payload and effect |
| --- | --- | --- |
| Viewer | `shipyard:ready` | First frame drawn. The animation loop waits for visibility. |
| Viewer | `shipyard:failed` | `reason` reports dependency failure, startup failure or lost context. The viewer's Three.js timeout is 15 seconds. |
| Viewer | `shipyard:close` | Escape requests exit through the host's normal navigation path. |
| Host | `shipyard:visible` | Boolean `visible` controls rendering, including after preload. |
| Host | `shipyard:flight` | `on: true`, `sun`, `throttle`, `fovDeg` and optional `look` set the flight view. |
| Host | `shipyard:flight` | `on: false` restores the inspection camera, cut, groups, selection, materials and lighting. |
| Viewer | `shipyard:camera` | `position`, `quaternion` and `at` follow each rendered flight frame. |

Ship axes use metres with +Z toward the nose and the aft end at zero. Send finite, nonzero triples for the Sun direction and the direction from the midpoint to the eye. The viewer normalizes them. Supply `look` on entry, reset and renewed readiness. Otherwise the visitor's orbit persists. Throttle runs from 0 to 1. Vertical field of view covers 10° to 120°. Invalid updates leave the previous state in place. The viewer accepts messages only from its parent.

The camera quaternion is XYZW in ship coordinates. Validate a finite three-component position, finite four-component nonzero quaternion and finite `at` in milliseconds from `performance.timeOrigin + performance.now()`. Reject poses before the latest flight-on timestamp, after close, in inspection or after a model switch. This timestamp orders frames. The simulator date determines orbital position.

## Compatibility with the Martian fleet

The shipyard page ID, manual flight ID and planner vehicle ID have different meanings. Preserve the existing Martian guide URLs and the fleet picker's inspection links. In production, intercept only the configured backend's exact ship page paths. A wildcard `/shipyard/**` would also capture static `/shipyard/arsia/` assets. The static guide has its own scripts and does not implement this protocol. Never promote an inspection choice to manual launch implicitly.

The Martian build uses the same base HTML template. Preserve its module entry point, exposed `window.shipViewer.parts`, initial cutaway behaviour and per-copy clipping bounds. Do not register a ship solely because it has an offline cutaway. New powered models need verified geometry, exit rims, lighting, correct engine data, explicit picker support and measured cold costs. Passive objects such as a space station need an inspection-only capability.

## Reproduction

```sh
uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt python -m pytest -q backend/tests/test_shipyard*.py backend/tests/test_trajectory_endpoint_budget.py backend/tests/test_http_owner_disconnect.py
npm run test:types:ui
npm run test:browser -- --project=chromium tests/browser/shipyard-viewer.spec.ts
```

[shipyardPage.ts](../../tests/browser/shipyardPage.ts) exports `shipyardPage(data, { embed })` and `serveThree(page)`. Use the [two-part fixture](../../tests/browser/fixtures/shipyard-mini.json) with the real CSP, a dark host and a contrasting background. The tests cover standalone isolation, readiness, hidden frame counts, startup and dependency failures, Escape, WebGL loss, mobile controls, sunlight reversals, camera coordinates, malformed messages, visibility restoration and exhaust pixels behind the hull. Inspect both full models separately with throttle off and on. Do not commit generated pages.
