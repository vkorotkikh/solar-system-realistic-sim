# Sun Model Lab

A Sun-focused browser visualization of the solar system, with local orbital propagation, procedural Sun and planet visuals, asteroid/Kuiper belts, and experimental AGN displays. An optional Python backend provides synthetic solar-state data and separate N-body, trajectory, mission and benchmark APIs. The page includes moons, a mission planner, an optional Earth-satellite layer and a trip assistant that plans trips from plain-language prompts when the backend has a model configured; the retained nearby-system and cloud interfaces are not exposed.

## Highlights

The current [accepted product policies](docs/supported-product-policies.md)
define platform support, asteroid sampling, timing, decorative motion and
backend configuration.

- **Sun + 8 planets + Pluto** with axial tilt, spin, and search/focus controls for every rendered body
- **423 moons** from the NASA/JPL satellite mean-elements table, behind a Moons switch that is on by default. All 423 use fitted JPL Horizons models for 2000–2050, preloaded at startup; outside those years the status bar says the moons are approximate. Enlarged view preserves moon-to-planet size ratios outside the Earth system and compresses distant orbits. Realistic scale preserves the physical distances
- **Synthetic Sun visualization** with physically inspired surface, corona, flare, magnetic-field and solar-wind layers; these are models, not a calibrated observation reconstruction
- **SMBH/AGN experiments** with transient timelines and exotic hypothesis-model displays
- **Resolution** in the controls panel switches the scene between Standard and Enhanced without resetting the camera. Enhanced doubles each drawing dimension where supported. The readout shows the actual pixel dimensions and indicates when the display or graphics limits restrict the increase. The browser remembers your choice. An explicit `renderScale` URL parameter or `VITE_RENDER_SCALE` setting takes priority on startup.
- **Adjustable simulation clock** with pause, reverse, time-warp, and a Now control
- **6,000 procedural background stars**, rather than catalog proper-motion or survey-sky rendering
- **Asteroid belt** targeting 50,000 displayed objects from an accepted Phase 1 subset of up to 100,000 source rows, with deterministic procedural fallback. If the catalog takes longer than 10 s, the page starts with the procedural belt and swaps in the catalog when it arrives; the status bar says which is drawn
- **5,000-object Kuiper field** including binary companions
- **Earth satellites** (off by default): several hundred current orbits from CelesTrak, 44 spacecraft models built from published sizes and masses, a follow camera, and drag, gravity-field, Sun, Moon and sunlight-pressure forces; see [Satellite physics](#satellite-physics)

Catalog-star proper motion, nearby-system navigation, live Earth clouds and Oort-related UI/update hooks remain repository modules/assets, not enabled features of this entry. Backend APIs are described separately below.

See [CONTRIBUTING](CONTRIBUTING.md) for pinned toolchains and test commands,
[ADR 0006](docs/adr/0006-runtime-composition-and-retained-apis.md) for ownership,
and the [closure ledger](agent-notes/AUGUST_PARTIALS_CLOSURE_2026-10-31.md) for
current repair/verification status.

## Current TypeScript Status

- `src` is fully TypeScript-native; legacy `.js` shim/re-export files have been removed from the frontend/runtime tree.
- All `// @ts-nocheck` directives have been removed across the entire `src` tree. Strict type checking is now active on every source file.
- Type annotations have been added to simulation, rendering, solar-feature, planetary-feature, and asteroid-pipeline modules. Remaining files still require explicit type definitions for full compile-time safety.
- The browser runtime is driven from [`src/main.ts`](src/main.ts) with solar-system model propagation in [`src/workers/modelWorker.ts`](src/workers/modelWorker.ts). Earth satellites propagate on the main thread when their switch is on; the satellite worker is not used.
- Small-body data tooling includes compact binary pack/read utilities in [`src/data/asteroidCatalogLoader.ts`](src/data/asteroidCatalogLoader.ts). The Phase 1 runtime requires SHA-256 verification through WebCrypto and fetches binary/metadata in parallel. ACBF v2 preserves provider orbital values as Float64, including fractional epochs; legacy formats remain readable. GPU display attributes remain Float32, and source-value integrity does not certify trajectory accuracy.
- Ongoing hardening: replacing implicit `any` types with concrete interfaces across app, rendering, and feature modules.

## Quick Start

```bash
npm ci
npm run dev
```

Open the local Vite URL shown in the terminal.

This standalone command runs the browser simulation without starting the optional
backend. Backend requests default to the page's own origin (for example,
`http://localhost:5173`), not port 8042; unavailable services leave the local
simulation running with explicitly reported fallback data. For both processes,
use `npm run dev:full`, or set the explicit backend origin as shown below.

### CLI resolution overrides

```bash
npm run dev:ui -- --width 2560 --height 1440 --render-scale 1.25 --max-pixel-ratio 2.5
```

### Full-stack dev (frontend + backend)

```bash
npm run dev:full
```

The unified launcher binds both processes to `127.0.0.1`. A non-loopback
`--host` is rejected unless `SOLAR_SECURITY_PROFILE=network`; the backend then
also requires `SOLAR_PHYSICS_API_KEYS` at startup.
The launcher supplies `VITE_BACKEND_ORIGIN` from the selected backend host/port
unless you explicitly set it yourself.

## Backend (optional)

The backend requires a POSIX process environment. Its supported verification
platform is Linux, including Linux under WSL2; native Windows is unsupported.
Other POSIX hosts need the owned-process transport checks before support can be
claimed. See [backend platform support](docs/backend-platform-support.md).

The shipped frontend always propagates the planets in-browser (**Local
(Keplerian)** model). The backend adds, over HTTP, the solar physics route
that drives the Sun model and the trajectory, mission and benchmark APIs. It
also serves a WebSocket N-body simulation engine, but the current entry UI
has no engine selector or Connect control for it: that engine is reachable
through the `SimulationClient` class and the WebSocket API below, not
through the shipped page.

`SimulationClient` status: **API/library-only; not integrated into the default UI.**
The client, its protocol tests, and the backend repairs are retained. Starting
the backend does not activate N-body simulation in the page. Either retiring
the client or adding an opt-in N-body UI requires a separate, explicit product
decision and a scoped implementation/acceptance plan. See the
[scope decision and verification boundaries](agent-notes/CODEBASE_SCAN_AND_ISSUE_TRACKER_2026-10-10.md#simulationclient-scope-decision--2026-10-17).

| Engine | Description | Reachable from the shipped UI |
|---|---|---|
| Local (Keplerian) | No backend required; two-body element propagation in-browser | Yes (always on) |
| REBOUND N-body | IAS15 adaptive integrator via FastAPI/WebSocket | No; API/library only |
| TudatPy | Conda-based engine; falls back to REBOUND if unavailable | No; API/library only |

### Starting the backend

```bash
cd backend
python -m pip install -r requirements.txt
python -m uvicorn server:app --host 127.0.0.1 --port 8042 --reload --no-proxy-headers --ws-max-size 16384
```

In a second terminal at the repository root, explicitly point standalone Vite
at that backend:

```bash
VITE_BACKEND_ORIGIN=http://127.0.0.1:8042 npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

`VITE_BACKEND_ORIGIN` must be an HTTP(S) origin without a path, query, credentials
or fragment. Nondefault backend ports are supported. Cross-origin deployments
must allow the exact frontend origin through backend `SOLAR_CORS_ALLOWED_ORIGINS`;
setting the frontend variable does not widen the backend CORS policy. For a
same-origin reverse-proxy deployment, leave the variable unset and route backend
API paths on the frontend origin. Vite embeds the variable at build time, so set
it for `npm run build` too when deploying a separate backend origin. See
[Frontend configuration](docs/frontend-configuration.md) for the full contract.
With the backend available, the Sun chip reports its solar model source/status.
The page's mission planner uses the trajectory and mission services when the
backend is reachable; without it, route planning falls back to a local solver.

The default `SOLAR_SECURITY_PROFILE=local` keeps solar endpoints available
without a key and should stay bound to loopback. If `SOLAR_PHYSICS_API_KEYS` is
set, `/solar/physics`, `/solar/realtime`, `/solar/realtime/aia-tile` and
`/solar/observed/pfss` need a key in this profile too, and the page, which sends none, shows the procedural
Sun. To expose the backend on a
network, explicitly set `SOLAR_SECURITY_PROFILE=network`, provide one or more
comma-separated `SOLAR_PHYSICS_API_KEYS`, configure exact
`SOLAR_CORS_ALLOWED_ORIGINS`, and pass a non-loopback host to Uvicorn without
`--reload`. Network profile startup fails closed when no API key is configured,
and its default browser CORS policy is deny-all. Forwarded client addresses are
accepted only from `SOLAR_TRUSTED_PROXY_CIDRS`; otherwise the immediate socket
peer is used for rate limiting. Keep Uvicorn proxy-header rewriting disabled so
the application can verify that immediate peer itself.

In the network profile every HTTP route except `GET /health/live` needs one of
the keys, sent as `X-API-Key: <key>` or `Authorization: Bearer <key>`; a key in
the query string is refused, and a request without a key gets HTTP 401. The page
itself sends no key, so against a network-profile backend it shows the
procedural Sun and the status bar says the server requires an API key. To use
the page there, serve it from the same origin as a reverse proxy that adds the
key to backend requests. The profile does not replace production TLS or proxy
policy.

Solar rate-limit identity stores have fixed memory ceilings and TTL expiry.
Under more simultaneous valid peer identities than the configured ceiling,
the least-recently-used identity is evicted; this is memory containment, not a
replacement for an edge rate limiter in a network deployment.

### WebSocket tuning

The optional N-body WebSocket API accepts query parameters:

- `fps` — simulation thread target rate
- `stream_hz` — outbound state update rate

### Health and diagnostic endpoints

```bash
curl http://127.0.0.1:8042/health
curl http://127.0.0.1:8042/info
curl http://127.0.0.1:8042/bodies
curl http://127.0.0.1:8042/trajectory/capabilities
curl http://127.0.0.1:8042/mission/capabilities
curl http://127.0.0.1:8042/benchmark/accuracy
curl http://127.0.0.1:8042/solar/physics
curl http://127.0.0.1:8042/solar/realtime
```

### Trip planner endpoints

The reworked trip planner searches a date range for one-way trips and round
trips (`"trip": "round_trip"` with `stay_days`, and `max_stay_days` for a
range) between planets, dwarf planets, asteroids and all 423 moons, and prices
each trip as burns from a default orbit at each end. A moon is reached straight
in at the end of a transfer to its planet, or by a transfer around the planet
when both ends are there. Moon masses come from `backend/data/moon_gm.json`,
which `scripts/generate_moon_gm.py` derives offline from the pinned JPL table.
Five named orbits can be a trip's end too: `leo`, `geo`, `llo` (low lunar
orbit), `nrho` (approximate) and `lmo` (low Mars orbit). Either end can also be
a body with an orbit of your choosing, `{"body": "mars", "altitude_km": 300}`,
or `periapsis_altitude_km` and `apoapsis_altitude_km` for an ellipse; the orbit
must stay inside the body's sphere of influence.
A change of orbit around one moon, such as `llo` to `nrho`, is refused for now.
A body that cannot hold its default orbit is reached alongside, 100 km off and
matching its path, with no capture burn: the 380 moons and 14 asteroids and
distant bodies with no mass in the catalog, and 18 moons whose 100 km orbit lies
beyond their Hill radius, such as Phobos.
A refusal is an answer with `"status": "refused"`, a `code` and a plain
`message`, not an HTTP error. A plan puts several trips
on one date axis; a trip can be tied to leave no sooner than `gap_days` after
another trip `departs` or `arrives`, and the plan reports its first departure,
its last arrival and any problems (a loop of ties, a tie to a missing trip, a
tie that cannot be met). The vehicle check says whether a staged
vehicle can fly a list of burns, and how much fuel each burn uses.

```bash
curl 'http://127.0.0.1:8042/planner/places?query=europa'
curl -X POST http://127.0.0.1:8042/planner/trips/search \
  -H 'Content-Type: application/json' \
  -d '{"from": "earth", "to": "mars", "earliest_departure": "2026-11-12", "latest_departure": "2028-11-12"}'
curl -X POST http://127.0.0.1:8042/planner/plans/solve \
  -H 'Content-Type: application/json' \
  -d '{"trips": [{"key": "cargo", "search": {"to": "mars", "latest_departure": "2028-11-12"}},
                 {"key": "crew", "search": {"to": "mars"}, "after": {"trip": "cargo", "event": "arrives", "gap_days": 60}}]}'
curl -X POST http://127.0.0.1:8042/planner/vehicle-check \
  -H 'Content-Type: application/json' \
  -d '{"burns_km_s": [3.71, 2.04], "payload_mass_kg": 6500, "stages": [{"name": "main", "dry_mass_kg": 6500, "propellant_mass_kg": 18000, "isp_s": 360}]}'
```

In place of `stages`, the vehicle check takes a `vehicle_id`, such as
`starship-block3-ship` from the flight catalog or `battlecruiser-heavy-v3` from
the [Martian shipyard](backend/shipyard/Martian/battlecruiser-heavy-v3/README.md).
Both start with full tanks as one stage. `POST /mission/plan` takes the same field
in place of `vehicle`. An unknown ID or an ID sent together with a typed-in
vehicle returns 422.

**Torch ships.** A search can also be flown by a ship that thrusts the whole
way: it accelerates, flips at about the middle and decelerates, like the drives
in The Expanse. Add `"drive": {"kind": "torch", "acceleration_g": 1.0}` (0.1 to
12 g, held constant). The course is solved under the Sun's gravity between the
two bodies' centres; the orbits at each end are named, not flown, and each leg
prints the most they could add (`ends_bound_percent`). A course that would pass
within 0.1 AU of the Sun is bent around it (`detour`). Any day works for a
torch ship, so the answer holds the trip leaving on the first day asked for
(`soonest`) and the trip leaving on the quickest day in the range (`fastest`,
`cheapest`). A moon is reached only as far as its planet (`unflown_km`), and a
trip around one planet is a straight flip-and-burn across the gap between the
two orbits. `exhaust_velocity_km_s` adds the share of the ship's mass burned as
propellant, and `"include": ["path"]` adds 181 sampled positions to each leg
around the Sun, rocket legs included.

```bash
curl -X POST http://127.0.0.1:8042/planner/trips/search \
  -H 'Content-Type: application/json' \
  -d '{"from": "earth", "to": "mars", "earliest_departure": "2026-11-12", "latest_departure": "2028-11-12",
       "drive": {"kind": "torch", "acceleration_g": 1.0, "exhaust_velocity_km_s": 11000}}'
```

The first of the two trips in the answer, without its notes: leaving that day
takes 3.3 days; waiting for the opposition of 2027-02-19 takes 2.35 days.

```json
{"id": "t1", "labels": ["soonest"], "total_delta_v_km_s": 2791.026, "total_days": 3.294, "propellant_fraction": 0.2241,
 "legs": [{
   "from": "earth", "to": "mars", "around": "sun",
   "drive": {"kind": "torch", "acceleration_g": 1.0, "exhaust_velocity_km_s": 11000.0},
   "depart": {"date": "2026-11-12", "jd": 2461356.5}, "arrive": {"date": "2026-11-15", "jd": 2461359.794},
   "flight_days": 3.294,
   "thrust": [
     {"phase": "accelerate", "start": {"date": "2026-11-12", "jd": 2461356.5},
      "end": {"date": "2026-11-13", "jd": 2461358.1385}, "hours": 39.32, "delta_v_km_s": 1388.269},
     {"phase": "decelerate", "start": {"date": "2026-11-13", "jd": 2461358.1385},
      "end": {"date": "2026-11-15", "jd": 2461359.794}, "hours": 39.73, "delta_v_km_s": 1402.757}],
   "peak_speed_km_s": 1418.1, "closest_sun_approach_au": 0.9862, "detour": false,
   "ends_bound_percent": 0.4, "unflown_km": {"depart": 0.0, "arrive": 0.0}}]}
```

Every leg, rocket or torch, carries its `drive`, and `searched.objective` says
which objective ordered the trips: the least delta-v for rockets and the
earliest arrival for torch ships unless the request names one.

**Course report.** `"include": ["course"]` adds to each leg around the Sun,
for either drive, what the course passes: its closest approach to the Sun; the
dates it is inside the asteroid belt (2.06 to 3.28 AU from the Sun) and the
Kuiper belt (30 to 50 AU); the three nearest catalog bodies; and the nearest of
the 100,000 catalogued main-belt asteroids the app draws, with how many pass
within 1.5 million km. The belts are bands of distance, not obstacles: a 1 g
course to Jupiter spends under a day in the asteroid belt and passes about a
million km from the nearest catalogued asteroid. The asteroid screen takes
about half a second a leg; when the search is nearly out of time it is left out
(`"status": "not_searched"`) and `searched.complete` is false, and once the
time is up the nearest bodies are left out too. A trip around one planet has no
leg around the Sun, so no path or report. Dust and rocks too small to be
catalogued are not estimated.

### Route-planning agent

`POST /planner/agent` answers a trip prompt in plain words, such as "Earth to
Mars and back with a 30 day stay". A Claude model calls the planner above as
tools and can also queue three app actions (move the camera, set the date,
switch a layer). The browser sends the conversation so far, the current plan
and a short app state with every prompt; the backend stores nothing. The reply
carries the answer text, the planner's own trip or plan to show, the queued
actions, a `check` of the answer, and the token usage.

Every number in an answer must be a rounding, at the decimals written, of a
number in the planner's results, the app state or the user's own words. A number
with a unit after it, such as "5.8 km/s", "270 days" or "a 6-hour burn", must
match a result given in the same unit (km/s, days, hours, km, AU, kg...), so
0.75 AU never backs "0.75 km", or a number the user wrote without a unit. A
whole number of ten or less passes as a count unless a unit follows it, and a
number written as a word counts the same way, in the answer or, with a unit
after it, in the user's message. A fraction in a result, such as a 0.05 reserve, also backs "5%". A
date must
appear in the results as written (its year may be quoted alone, its month and day
are not numbers), and how a search ran, its seconds and solver count, is not a
source. A failing answer gets one
corrective retry, then is replaced by a sentence built from the trip. One
prompt makes at most 6 model calls and 8 tool calls in 30 seconds, and a
prompt is at most 2,000 characters. The whole request, with the conversation,
is at most 32 KiB (`max_request_bytes` in `GET /planner/capabilities`), so a
long conversation drops its oldest turns. The agent's searches share the
planner's two search slots with the HTTP search routes.

In the default local profile the agent answers only a direct loopback request
from this machine, with a loopback `Host` and, from a browser, an `Origin` listed in
`SOLAR_CORS_ALLOWED_ORIGINS`, because each prompt spends model credit. The network
profile requires an API key for it.

The agent is off until a model is chosen; there is no default model:

| Setting | Meaning |
|---|---|
| `PLANNER_AGENT_MODEL` | Model id, for example `claude-opus-5-5`. Unset turns the agent off, and `GET /planner/capabilities` reports it off. |
| `ANTHROPIC_API_KEY` | The API key, or sign in once with `ant auth login`; the Anthropic SDK finds either. |
| `PLANNER_AGENT_MAX_PROMPTS_PER_DAY` | Prompts answered per UTC day by this backend process (each Uvicorn worker counts its own), default 200. A prompt the model never answered does not count. |

```bash
PLANNER_AGENT_MODEL=claude-opus-5-5 npm run dev:full
curl http://127.0.0.1:8042/planner/capabilities
curl -X POST http://127.0.0.1:8042/planner/agent \
  -H 'Content-Type: application/json' \
  -d '{"messages": [{"role": "user", "text": "Earth to Mars"}], "app": {"date": "2026-11-16", "focused": "earth"}}'
```

The model call is in `backend/planner/agent/provider_anthropic.py`, the only
file that imports the Anthropic SDK; another provider would be a sibling
module with the same `call_model` function.

The page's control panel has a **Trip assistant** section. Opening it asks the
backend whether the agent is on; a page that never opens it sends nothing. With
no model set, or no backend, the section says so and its controls stay
disabled; close and reopen it after starting the backend with a model. Type a
trip and the reply appears in a short conversation with:

- a card whose dates, flight time and delta-v come straight from the planner's
  trip object, with each burn and the trip's approximations;
- the route drawn in the scene for legs around the Sun, as an illustrative arc
  between where the bodies are on the departure and arrival dates (legs around
  one planet, such as Earth to the Moon, are not drawn yet);
- buttons for the choices when the planner asks which place you meant;
- one line per app action it applied. Setting the date also pauses the clock,
  so the date stays on screen.

The page checks each action again before applying it and skips anything other
than a camera move to a known body, a date from 1990 to 2050, or one of the
eight display switches. The conversation lives in the page for the session;
"New chat" clears it.

## Project Structure

Inventory of active and retained modules; this is not a live wiring diagram.
Not every module or asset below is imported by the shipped entry: entries marked
"(retained, not wired)" are not reachable from `src/main.ts` or
`src/workers/modelWorker.ts`. [ADR 0006](docs/adr/0006-runtime-composition-and-retained-apis.md)
records the runtime owners.

```
├── src/
│   ├── main.ts                                # Application entry point
│   ├── constants.ts                           # Shared constants (AU, scale factors, utilities)
│   ├── textures.ts                            # Procedural texture generation
│   ├── sunController.ts                       # Sun lifecycle orchestration
│   ├── style.css
│   ├── data/
│   │   ├── planets.ts                         # Planet orbital elements + metadata
│   │   ├── moons.json                         # 423 unique moons (JPL SSD)
│   │   ├── moonEphemerisChebyshev.json        # Validated Horizons fits for corrected moons (loaded at startup with the 410 shards)
│   │   ├── stars_catalog.json                 # Background star catalog (retained, not wired)
│   │   ├── asteroidCatalogLoader.ts           # Phase 1 asteroid data loader
│   │   ├── asteroidCatalogBinaryFormat.md     # Binary catalog format specification
│   ├── sim/
│   │   ├── orbitMath.ts                       # Kepler solver, coordinate transforms
│   │   ├── moonEphemeris.ts                    # Fitted moon-state interpolation/validation
│   │   ├── sourceFrameOrbit.ts                 # Native Laplace/equatorial propagation
│   │   ├── solarSystemModel.ts                # Canonical solar system model
│   │   ├── catalog.ts                         # Body catalog utilities
│   │   ├── asteroidBelt.ts                    # Asteroid belt element generation
│   │   ├── kuiperBelt.ts                      # Kuiper belt + binary KBO pipeline
│   │   └── phase1AsteroidCatalog.ts           # Phase 1 real-data asteroid catalog
│   ├── frontend/
│   │   ├── app/
│   │   │   ├── sceneSetup.ts                  # Three.js scene, renderer, lights
│   │   │   ├── bodyManager.ts                 # Celestial body lifecycle
│   │   │   ├── runtimeLifetime.ts             # Disposal: every acquired resource has one retirement path
│   │   │   ├── rendererRecovery.ts            # Renderer loss: stops simulation work, DOM recovery stays usable
│   │   │   ├── frameLifecycle.ts              # One animation-frame owner; hidden pages cancel frames
│   │   │   ├── modelWorkerController.ts       # Orbital worker transport: readiness, exact replies, deadlines, restarts
│   │   │   ├── viewportCameraController.ts    # Keyboard and button orbit, pan and zoom for the camera
│   │   │   ├── sceneAnnotations.ts            # Screen-size labels and decorative stars
│   │   │   ├── panelController.ts             # Simulation-controls panel open/close, mobile modal and focus handling
│   │   │   ├── explorerController.ts          # Explorer body search with focus and follow actions
│   │   │   ├── experimentController.ts        # AGN / H29 experiment selectors, status text and trigger
│   │   │   ├── animationLoop.ts               # Render + simulation tick loop (retained, not wired)
│   │   │   ├── cameraController.ts            # Focus, follow, clip-plane logic (retained, not wired)
│   │   │   ├── textureManager.ts              # Texture load, cache, fallback
│   │   │   ├── stateStore.ts                  # Application state
│   │   │   ├── inputHandler.ts                # Keyboard / mouse / touch (retained, not wired)
│   │   │   ├── timeController.ts              # Simulation clock controls
│   │   │   ├── labelSystem.ts                 # Camera-relative 3D label rendering (retained, not wired)
│   │   │   ├── simulationClient.ts            # Backend WebSocket client (retained, not wired)
│   │   │   ├── plannerController.ts           # Mission planner panel bridge
│   │   │   ├── routeRenderer.ts               # Transfer-arc visualization
│   │   │   ├── uiBindings.ts                  # DOM ↔ state bindings (retained, not wired)
│   │   │   ├── localSystemRenderer.ts         # Local solar system renderer (retained, not wired)
│   │   │   └── nearbySystemsRenderer.ts       # Nearby star systems renderer (retained, not wired)
│   │   ├── camera/
│   │   │   └── transitions.ts                 # Smooth camera transitions (retained, not wired)
│   │   ├── features/
│   │   │   ├── asteroids/
│   │   │   │   ├── beltRenderer.ts            # Instanced asteroid belt renderer
│   │   │   │   └── beltDensityBand.ts         # Orbit-averaged density band from the verified catalog
│   │   │   ├── planetary/                     # Planet views, shaders, quadtree terrain, spin, Moon/Mars
│   │   │   │   │                              #   surface maps, satellites and moon textures; cloud and
│   │   │   │   │                              #   terrain-synthesis modules are retained, not wired
│   │   │   ├── satellites/                    # Spacecraft models, force model, NRLMSISE-00, orbit drift,
│   │   │   │   │                              #   3D model layer, follow camera and the satellite panel
│   │   │   ├── solar/                         # Sun visuals, flares, magnetics, corona, GW visualization,
│   │   │   │   │                              #   observation textures, feature blending, solar physics client;
│   │   │   │   │                              #   solarProminences.ts and solarWind.ts are retained, not wired
│   │   │   ├── superluminal-modeling/         # SMBH/AGN shockwave engine,
│   │   │   │   │                              #   propagation, warp slipstream visuals
│   │   │   ├── planner/                       # Trip assistant: prompt box, agent client, action
│   │   │   │   │                              #   applier, trip card and route for the agent's replies
│   │   │   └── trajectory/                    # Planner client and local patched-conic fallback
│   │   │       ├── index.ts                   #   Backend trajectory client with offline fallback
│   │   │       └── localPlanner.ts            #   Local route planning and arc construction
│   │   └── rendering/
│   │       ├── milkyWay.ts                    # Milky Way background layer (retained, not wired)
│   │       ├── orbitRenderer.ts               # Orbit-line drawing (retained, not wired)
│   │       └── lodManager.ts                  # Level-of-detail management (retained, not wired)
│   ├── workers/
│   │   ├── modelWorker.ts                     # Off-thread body propagation (all 433 bodies, including the 423 moons and their fits)
│   │   └── modelWorkerContract.ts             # Worker message contract (Float64 transport)
├── backend/
│   ├── server.py                              # FastAPI entry point
│   ├── requirements.txt
│   ├── sim/
│   │   ├── __init__.py                        # Sim package exports
│   │   ├── base.py                            # Abstract engine base class
│   │   ├── contracts.py                       # API data contracts
│   │   ├── rebound_nbody.py                   # REBOUND IAS15 integrator
│   │   ├── tudatpy_hooks.py                   # TudatPy integration
│   │   ├── solar_physics.py                   # Synthetic solar corona model
│   │   ├── solar_realtime_data.py             # SDO/AIA, SWPC, SILSO ingestion
│   │   ├── kuiper.py                          # Kuiper belt physics + binary KBOs
│   │   └── radiation_pressure.py              # SRP, Poynting-Robertson, Yarkovsky
│   ├── planner/                               # Trip planner: places, launch-window search
│   ├── trajectory/                            # Lambert solver, MGA optimizer, planner
│   ├── mission/                               # Multi-agent mission planner + services
│   ├── benchmark/                             # Accuracy benchmarks + calibration protocol
│   ├── data/                                  # Body definitions, nearby systems catalog
│   └── tests/                                 # Contract, regression and benchmark tests
├── public/
│   ├── data/asteroid-phase1/                  # Phase 1 asteroid catalog data files
│   ├── textures/moons/                        # Moon texture assets
│   └── solar-systems/manifests/               # Nearby system JSON manifests
├── scripts/
│   ├── update-moons-data.mjs                  # Refresh moon catalog from JPL
│   ├── generate_moon_ephemeris.py              # Rebuild/validate fitted Horizons artifact
│   ├── ingest-moon-textures.mjs               # Download moon texture assets
│   ├── run-ui-dev.mjs                         # Dev server with CLI resolution args
│   ├── dev-full.mjs                           # Full-stack dev launcher
│   ├── build_asteroid_phase1_dataset.py       # Build Phase 1 asteroid real-data catalog
│   ├── fetch_gaia_catalog.py                  # Gaia DR3 star catalog fetcher
│   ├── fetch_jpl_sbdb.py                      # Legacy SBDB preview (publication retired)
│   ├── fetch_utils.py                         # Shared HTTP/cache utilities
│   └── asteroid/                              # Retired acquisition entrypoint + migration guide
├── index.html                                 # Main HTML shell with UI controls
├── package.json                               # Vite + Three.js + TypeScript
└── tsconfig.json
```

## Features

### Time controls

Pause/resume, reverse/forward time, adjustable warp speed, and jump to present date.
The header shows the configured rate, such as "Simulation · +4.0 d/s", or "Paused".

### Fly the Martian fleet

Start `npm run dev:full` and open the [**Starship** tab](http://127.0.0.1:5173/?tab=starship).
It lists every ship with its length to scale. **Fly** launches one of the five
Martian ships. **Look inside** opens a cutaway in the tab, also for Starship
Block 3 and Drover Heavy, which cannot be flown yet. Those two models need the
backend. The Martian ships work with the frontend alone.

The ship, planets, Sun’s rotation and solar wind share the [flight clock](docs/flight-timing.md).
Choose **Flight → Time scale → Real time** for 1×. The ship keeps flying while
you look at **Solar System**. Use **Hold flight & explore Sun** to freeze the
ship and regain the solar speed slider. Returning to **Starship** restores
the flight date and your controls.

| Ship | Length | Dry mass | Command limit | Configuration |
| --- | ---: | ---: | ---: | --- |
| [Fly Hyperion](http://127.0.0.1:5173/?flight=hyperion) | 563 m | 270,000 t | 15 g | Heavy V3 with boarding, Kite hangar and railgun practice range |
| [Fly Pavonis](http://127.0.0.1:5173/?flight=pavonis) | 455 m | 142,519 t | 12 g | Battlecruiser with two fixed rails recessed into the bow |
| [Fly Acheron](http://127.0.0.1:5173/?flight=acheron) | 455 m | 171,023 t | 10 g | Battlecruiser with three twin light railgun turrets and four forward missile tubes in the split bow |
| [Fly Scirocco](http://127.0.0.1:5173/?flight=scirocco) | 265 m | 88,000 t | 8 g | Assault ship with 430 crew, 120 Marines including 12 in Force Recon, three Chariots and twelve breaching pods |
| [Fly Kite](http://127.0.0.1:5173/?flight=kite) | 67.5 m | 2,299.4 t | 10 g | Six-person corvette, also carried aboard Hyperion |

Pavonis and Acheron share four drives and [swept wings](backend/shipyard/Martian/battlecruiser-precursor/views/wing-plan.jpg) spanning 140 m.
Each wing carries four forward-facing launchers and six rotary point-defense cannons, three on each face.

Each ship starts coasting 1,000 km above Mars at about 3.124 km/s.
**Switch ship** opens the selector during flight. Choosing another ship starts
a fresh orbit. **Reset orbit** keeps your current ship. **End flight** returns
to the full fleet.

The fleet uses **CO₂ collected from the Martian atmosphere** as propellant.
Hyperion’s four tanks hold about 162,169 t in total. Pavonis and Acheron
each carry about 85,600 t. Scirocco carries about 31,972 t and Kite carries 200 t.
Select **Refill** next to **CO₂ propellant** to top up the tanks during flight
without resetting the orbit. When the tanks run dry, **Refill CO₂** also appears
in the bottom flight bar. The ship keeps coasting until you command a burn or
resume autopilot. The fusion reactors use deuterium extracted from water. The
simulation omits reactor fuel consumption.

**Inspect the ships.** Choose a ship under **3D cutaways** in the fleet list,
or use **3D explorer** and **Cutaway** during flight. Each opens a new tab.
In the [Pavonis](backend/shipyard/Martian/battlecruiser-precursor/index.html#section)
or [Acheron](backend/shipyard/Martian/battlecruiser-precursor/index.html#acheron/section)
cutaway, move the **Longitudinal** slice across the hull or select **Crew decks**
to see a furnished **Transverse** section. The [precursor shipyard](backend/shipyard/Martian/battlecruiser-precursor/README.md)
includes an offline viewer and a same-scale comparison with Hyperion.

The [Scirocco shipyard](backend/shipyard/Martian/assault-carrier/README.md)
includes a [gallery](backend/shipyard/Martian/assault-carrier/gallery.html),
a [flight physics calculator](backend/shipyard/Martian/assault-carrier/flight-physics.html)
and 17 exterior views. Inspect the [starboard railgun](backend/shipyard/Martian/assault-carrier/index.html#railgun)
or use the [centerline cutaway](backend/shipyard/Martian/assault-carrier/index.html#section)
to find the dorsal truss, command capsule and Marine quarters. Select **Dropships → Separate dropships**
to expose the collars. The [four-view drawing](backend/shipyard/Martian/assault-carrier/views/skiff-turnaround.jpg)
shows the 22 × 17.6 m Chariot with its lift jets exposed and shielded.
The [Marine cabin plan](backend/shipyard/Martian/assault-carrier/views/skiff-marine-cabin.jpg)
shows the wider aisle behind the 3.50 m airlock. The [side overlay](backend/shipyard/Martian/assault-carrier/views/skiff-overlay.jpg)
shows where the cabin and 4.80 m extended ramp fit within the hull profile.
Compare the [airframe](backend/shipyard/Martian/assault-carrier/index.html#airframe),
[cutaway](backend/shipyard/Martian/assault-carrier/index.html#boat),
[cabin](backend/shipyard/Martian/assault-carrier/index.html#cabin)
and [landing scene](backend/shipyard/Martian/assault-carrier/index.html#landing).
The [top view](backend/shipyard/Martian/assault-carrier/index.html#skiff-plan)
shows the closed hatch. Choose **Deploy PDC** to raise the Chariot’s six-barrel head
or [inspect the lift up close](backend/shipyard/Martian/assault-carrier/index.html#skiff-mount).

Try the [Goliath Mk II](backend/shipyard/Martian/assault-carrier/README.md#wearing-the-goliath-mk-ii)
at the [D13 rack](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=13&station=goliath).
Press **E** to equip the suit, **V** to switch cameras and **B** to toggle magnetic boots.
Watch the [cinematic](backend/shipyard/Martian/assault-carrier/goliath.html)
or compare the [four views](backend/shipyard/Martian/assault-carrier/views/goliath-turnaround.jpg).

In [Kite](backend/shipyard/Martian/battlecruiser-heavy-v3/index.html#kite),
toggle **Show hull** to see the interior. These are fictional flight models.
Kite's estimated tank load and crew are included in its 2,500 t launch mass.
The [length comparison](backend/shipyard/Martian/battlecruiser-heavy-v3/README.md#exterior-dimensions-and-set-scale)
covers the reference drawings, the 67.5 m hull and the clearances at launch.

**Fly from D01.** Choose **Starship → Kite → Fly → Pilot view** or open the
[pilot seat](http://127.0.0.1:5173/?flight=kite&view=pilot). Kite uses the same
visor, movable instruments and **Free look** as the other four ships. Drag or
swipe to look around without steering. Press **F** to face forward.

**Walk from the cockpit.** Open the **Flight** panel and select **Stand up · Walk inside Kite**.
Choose D02 to descend the inclined ladder to the [command bridge](http://127.0.0.1:5173/?flight=kite&aboard=kite-walk&deck=2).
Cross the aisle to the ventral stairs and choose a lower deck, such as
D08 Magazine or D10 Cargo. Drag to look and move with WASD or the touch
arrows. The ship keeps flying and autopilot stays active if engaged.
Return to D02, take the ladder to D01 and select **Take pilot seat**.

**Inspect Kite’s cabins.** Open the [command bridge](http://127.0.0.1:5173/?flight=kite&aboard=kite-room&deck=2).
Choose **Pilot ladder** to see all four stations from the stairs or **Restraint close-up**
to inspect a harness. The [measured plan](backend/shipyard/Martian/battlecruiser-heavy-v3/kite-bridge.md)
explains how the room fits below the [pilot seat](http://127.0.0.1:5173/?flight=kite&aboard=kite-room&deck=1).
Select **Stairwell** to look down toward D03. Open the [scale drawings](http://127.0.0.1:5173/?flight=kite&aboard=kite-fit)
to compare the 67.5 m and 46 m hulls in two sections. Choose **Flight, Ops and boarding**
to see how the [airlock and armoury](http://127.0.0.1:5173/?flight=kite&aboard=kite-room&deck=3) fit ahead of the stairs. Click a drawing to open it at full size. Use **Draw** for
red or blue marks that clear when you switch views.
Choose **Lower decks · D04–10** to see the [cabin plans](backend/shipyard/Martian/battlecruiser-heavy-v3/views/kite-lower-decks.svg)
from the treatment room to the cargo hatch.
Try the [mess](http://127.0.0.1:5173/?flight=kite&aboard=kite-room&deck=5) for a view of both sides of a lower deck.
Choose **Room view** for an eye-level view or use **Port close-up** and
**Starboard close-up** to look along each bank of fittings. **Walk aboard** starts
on the selected deck. **Inspect** takes you back to the room you reached.

**Use the D03 airlock.** In [inspection](http://127.0.0.1:5173/?flight=kite&aboard=kite-room&deck=3),
choose **Inside airlock** and **Cycle airlock** to watch the 12-second sequence.
In [Walk](http://127.0.0.1:5173/?flight=kite&aboard=kite-walk&deck=3), walk forward between the suits
and rifles to the yellow marks. Select **Decontaminate**. The inner hatch closes and the jets
run with the outer hatch sealed. You can look around during the six-second wash.
Walk back to the stairs once the inner door opens.

**Mark a view.** The [exterior](http://127.0.0.1:5173/?flight=kite&aboard=kite-hull)
shows which side faces you as you orbit. Select **Draw** to mark the view in red or
blue. Use **Undo** or **Clear** to revise a mark. Moving the camera, changing views
or resizing the canvas clears the overlay.

**Try the railguns.** Open **Railgun practice range** while flying Hyperion or select
**Range** in the [offline shipyard](backend/shipyard/Martian/battlecruiser-heavy-v3/index.html).
Select [**Rails**](backend/shipyard/Martian/battlecruiser-heavy-v3/range.html#rails) and press **Fire** to watch the two-second charge, launch and recoil.
Choose **Show inner face** to inspect the opposite row of ribs. Select **Feed** for the reload cutaway.
Each turret holds 12 rounds. A cassette from its own shipboard reserve refills the empty rack.
Use **Overview** to tap a hull plate, then try **Kinetic hit** or **Missile blast**.
The [range](backend/shipyard/Martian/battlecruiser-heavy-v3/range.html) runs its own clock and ship state.

**Fly to a planet.** In **Starship → Pilot view**, choose a destination on the
bottom row and select **Autopilot**. The ship aims for an offset approach,
flips to brake and enters orbit. The **Flight** panel previews arrival altitude.
Earth, Mars, Mercury and Venus default to a 400 km orbit. The arrival selector
also offers the previous orbit, including geostationary at Earth. Other planets
use their synchronous or parking orbit. The green ring in **Orbit map** marks
the active target.

Changing cruise acceleration updates the flip point. The controller accounts
for closing speed, remaining turn time and available thrust. Braking can exceed
cruise acceleration. Choose **Take control** or press **X** before steering
manually. **Resume autopilot** recalculates from current motion. The ship
coasts after insertion. Switching to Solar System or Earth preserves guidance
and thrust, so pause first if you want the ship to wait.

**Brake now.** Choose **Auto turn** to turn and brake relative to the selected body.
It preserves a local orbit when possible. If you have already passed the planet,
use **Autopilot** for the return and insertion. See the [braking calculations](backend/shipyard/Martian/battlecruiser-heavy-v3/flight-physics.html#autopilot).

**Reverse thrust.** On Hyperion, use **Shoulder brakes** in manual flight. Four shutters
open over 1.2 simulated seconds, then the [braking engines](backend/shipyard/Martian/battlecruiser-heavy-v3/views/shoulder-brakes-positions.png)
push toward the stern. **Brakes** requests 1 g. As fuel burns off, the same engines
can deliver more acceleration. With Kite docked the selectable limit rises from
1.00 g at departure to 1.22 g at half tanks and 1.50 g at 10% fuel. Use **+** or
**−** to adjust braking in 0.1 g steps, with a smaller final step to reach the limit.
The requested acceleration stays fixed unless a refill lowers the limit.
Press **X** to cut thrust. The burn continues through zero speed if left on.
Autopilot uses a flip and the main drives for planned stops.

Open the [shoulder brake calculator](docs/plans/flight-controls/shoulder-brakes.html)
in a browser to compare the installed bank with three hypothetical refits.

**Thrust with the sidebar closed**

In **Pilot view**, the lower-left throttle shows **Requested** and **Actual** axial
acceleration. Choose **Burn** to start at 0.38 g or resume your last forward
setting. **−** and **+** change forward thrust by 0.1 g up to 1 g, then by 1 g. They
also work as keys when the pilot canvas has focus. Choose **Cut thrust** or
press **X** to coast. The exterior flight strip also has throttle buttons.

**Thrust assist** starts on for Hyperion, Pavonis, Acheron and Scirocco.
It shifts thrust between engines for pitch and yaw during a manual burn.
Maneuvering jets handle roll and coasting turns. Kite, autopilot and timed
escape routes use the jets for steering.

During a forward burn, Hyperion can also use its shoulder brakes when they
add turning torque. Try a large yaw at 5 g with full tanks. At 9 g the main
drives can already be delivering all the useful yaw torque. The assist
switch shows **Brakes** and the counterthrust in g. The main drives compensate to keep
the same net forward acceleration. Both sets of engines use CO₂ and produce heat.

Try **Starship → Test engines** to compare all seven layouts, including
Starship Block 3’s six engines. For the diagrams, script walkthrough and
earlier turn measurements, open the [flight controls guide](docs/plans/flight-controls/index.html)
locally in a browser. The [current pilot instructions](docs/plans/2026-12-29-starship-instruments.md)
include a screenshot and a practice turn.

**Pilot view and collision avoidance**

[Try the paused Mars approach](http://127.0.0.1:5173/?flight=arsia&view=pilot&approach=mars)
or choose **Starship → Fly → Pilot view**. Select **Free look** or press **L**
and move the mouse to look all the way around from the pilot seat. Press
**Esc** or **L** to release the mouse and hold that angle relative to the ship.
You can also drag the scene, swipe with one finger or use the arrow keys.
Double-click or press **F** to look forward. Looking around leaves steering
and autopilot alone.

When you face forward, the hologram shows the ship from behind, matching
the default **Aft view**. The mint triangle tracks the top of the hull
as you roll. Free look reveals the sides or nose. The cyan ring tracks
your direction of travel.

Speed and altitude share a translucent readout on the
right. **Shift-drag** either half to move both. **Flight → Reset HUD** restores
the original layout.
The left panel starts closed. Choose **Flight → Motion vector** for signed
forward, starboard and upward speeds and the current momentum magnitude.
**Auto** raises rendering detail for flights and all seven ship inspectors
within your device’s pixel budget. See the [illustrated visor guide](docs/plans/2026-12-29-starship-instruments.md).

The white cross marks the bow. The green diamond shows the direction
you've asked it to face. The cyan **VEL** ring shows your actual direction of
travel relative to the named body. During a manual turn, **TO AIM** measures
the angle from the bow to the diamond. **Drift** measures the angle from the
bow to **VEL**. Drift can grow as the bow turns faster than the flight path
bends, even at +9 g. The amber **RETRO** ring marks the opposite direction.
You can still be closing on Mars with the planet behind you. **Altitude**
gives way to **Range** when tracking a distant destination.

Blue predicts where you'll go under the current controls. Red warns of a
conflict. Dashed green marks a possible escape when the search finds one.
Look for the split on the upper-left chart or select **3D** to rotate the
paths in **Orbit map**. The two paths overlap until the maneuver changes
your velocity.

- **Fly route** accepts a suggested turn and timed burn. If the suggestion says **Cut thrust · coast**, press **X** instead.
- **Level off** automatically uses the nearby planet. It brakes vertical motion and aims for a circular orbit near your present altitude. Use **Autopilot** to change to a selected arrival orbit.
- **Match course** turns and burns to change your direction of travel to the diamond. Leave **Match speed** blank to keep your current speed or enter a target in km/s. Check your path before engaging.

**X** cuts thrust and cancels guidance. The ten-minute forecast changes with
steering and thrust. A separate warning checks for later impact on coast.
See the [Mars approach guide](docs/plans/2026-12-28-pilot-approach.md) for
screenshots, controls and forecast limits.

**Manual flight**

1. Keep **Prograde** selected and choose **0.38 g**. Watch speed, altitude and CO₂ flow.
2. Choose [**Orbit map**](http://127.0.0.1:5173/?flight=hyperion&view=map) to see the orange track relative to Mars. The cyan arrow shows the direction of travel. **Follow ship** returns to the hull.
3. Select **Coast**, choose **Retrograde** and wait for **Turn remaining** to reach zero before burning to slow down. Thrust follows the bow even during a turn.
4. Focus the 3D scene. Tap **W/S** to pitch or **A/D** to turn by 1°. Hold **Shift** for 5° steps. **Q/E** roll by 5°. Touch steering uses the fine steps for pitch and yaw. **X** cuts thrust.
5. Open **Orbit & solar motion** for escape speed, coast periapsis, and both heliocentric speeds. **Engineering telemetry** shows the requested force, sustained acceleration limit, mass, power and cooling.

Watch **Closing** (negative range rate) and **Receding** (positive) when
turning back toward Mars. Inward thrust first cancels outward velocity.
**Speed vs Mars** also includes sideways motion. The [flight equations and
worked return burn](backend/shipyard/Martian/battlecruiser-heavy-v3/flight-physics.html)
cover the moving reference frame, orbital capture and the difference between
requested acceleration and delivered thrust. The standalone HTML guide includes
a burn calculator and the reactor and nozzle cooling curves. With full tanks
Hyperion can hold 15 g for 24 simulation hours under the fictional drive assumptions.

The fleet uses a fictional **10× propellant economy**. For a given impulse,
the main drives, Hyperion’s shoulder brakes and the reaction control system
(RCS) use one tenth of the CO₂ implied by the 32,000 km/s jet speed. The
shipyard, burn calculator and Hyperion mission planner use the same rule.
Power and cooling calculations still use the jet speed. At departure,
Hyperion’s main drives use about 5.06 kg/s at 0.38 g.

Flight uses true scale and the simulator clock, initially at 60×. Hidden tabs
skip elapsed time. A long foreground stall contributes at most one real
second per frame before the time multiplier. Pause freezes
the orbit and propellant use. **Reset orbit** refills the ship at the current
date. **End flight** restores the previous speed and scale. **Jump to now** changes the
solar date and recalculates the surrounding gravity field. Each craft keeps
its position and velocity relative to Mars, or to the destination during local
approach and orbit. The local track and flight clock stay intact. Skipped dates consume
no propellant and add no motion. The [shipyard notes](backend/shipyard/Martian/battlecruiser-heavy-v3/README.md#simulator-flight)
describe the fictional drive and physics assumptions.

#### Launch the corvette

Select **Rear hangar** in the flight strip or [start at the bay doors](http://127.0.0.1:5173/?flight=hyperion&view=bay).
Coast and finish any turn, then select **Recover air → Open doors → Turn Kite**.
The bridge and clamps withdraw. Kite pitches 90° in the bay under its own jets.
Choose **Retrieve Kite** to turn back and dock or **Launch Kite** to fly out nose-first.
Launching is one-way for this flight. Wait for stern clearance before closing the doors.

Use **Follow Kite** to track its independent coast or **Rear hangar** to return to
Hyperion, **Close doors** and **Refill bay**. **Follow ship** restores the normal
clock speed. **Orbit map** shows both tracks. Steering and thrust control Hyperion
until you choose **Pilot Kite · Leave Hyperion** in the hangar controls after
clearance. Disengage Hyperion’s autopilot before transferring. Kite keeps its
trajectory, orientation and clock. Selecting Hyperion again starts a fresh
flight with Kite docked.

#### Launch a Scirocco dropship

Open [Scirocco’s ventral bays](http://127.0.0.1:5173/?flight=scirocco&view=dropships)
or press **Dropships** in flight. Disengage autopilot, cut thrust and finish the turn.
Choose a bay and launch. **Follow dropship** tracks that boat. **View bays** returns
to the cradles. Each uncrewed test launch takes 300 t off the carrier and changes its balance.
A mechanical ejector pushes the boat along 12 m of guide in four seconds. The boat
then coasts at 6 m/s relative to a steady carrier. Steering, thrust and the next launch
normally unlock once the boat is clear, at least 11 simulation seconds after the push starts.
Its roof cannon then deploys automatically. Surface impact ends the launch sequence early.
**Reset orbit** restores the original three boats.

#### Board the ship

Use **Board Scirocco** or [enter the armored bridge on D09](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=9).
Choose a floor from the [deck stack](http://127.0.0.1:5173/?flight=scirocco&aboard=stack&deck=11),
then **Deck plan** or **Walk**. The bridge displays the current acceleration,
propellant and docked boats. Try **Burn 0.38 g** to settle on the deck and **Cut thrust** to drift.

Scirocco starts with **550 people aboard** and a loaded mass of **120,027.424 t**.
The [TV specification card](https://www.projectrho.com/public_html/rocket/images/spacewarship/expanseScirocco.jpg)
lists 430 crew and 120 Marines. The [shipyard notes](backend/shipyard/Martian/assault-carrier/README.md#who-is-aboard)
explain why the simulator assigns 12 of those Marines to Force Recon and how the roleplaying game counts them.
Try these stops on the 20-deck lift.

| View | What to look for |
| --- | --- |
| [D01 · Avionics](http://127.0.0.1:5173/?flight=scirocco&aboard=deck&deck=1) | Inspect the uncrewed racks and receivers that serve the bow sensors. |
| [D02 · Briefing](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=2) | Look for the tactical displays in both briefing rooms and the paired simulators. |
| [D05 · Recreation](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=5) | Look for a cinema, table tennis, chess and private video booths. |
| [D08 · Life support](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=8&station=air) | Inspect ten pleated prefilters in each of the two air treatment lines. |
| [D09 · Bridge / CIC](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=9&station=watch) | Look down from the raised watch over operations, then visit the [port helm](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=9&station=helm) and [Marine prep area](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=9&station=prep). |
| [D10 · Training](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=10) | Find the slatted belts and side anchors on the treadmills, then the flywheel presses and padded courts. |
| [D11 · Marine quarters](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=11&station=bunks) | Each four-person cabin has restrained bunks for sleep and hard burns. Squad tables and lockers line the common areas. |
| [D13 · Force Recon](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=13) | Walk between two banks of six Goliath maintenance racks. Twelve regular Marines and 12 Recon Marines share the deck, leaving 24 spare berths. |
| [D20 · Engineering](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=20) | Choose one of six consoles and **Strap in**. Watch the [main display](backend/shipyard/Martian/assault-carrier/views/readouts.jpg) during a burn, then **Release** and take the [catwalk](http://127.0.0.1:5173/?flight=scirocco&aboard=walk&deck=20&station=catwalk) to the pumps. |

Select **Board Hyperion · Decks & hangar** during flight. In **Deck stack**, select a floor, then choose **Deck plan** to see its layout or **Walk** to enter it. The links below start a new flight in the indicated view.

| View | What to try |
| --- | --- |
| [Deck stack](http://127.0.0.1:5173/?flight=hyperion&aboard=stack) | The 56 × 56 m pressure decks fit inside the 70 m tower. Zoom in on Decks 14–17 to see the three levels of the [armored command hall](backend/shipyard/Martian/battlecruiser-heavy-v3/README.md#command-hall) and the medical receiving room below. |
| [Intelligence gallery](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=14) | Follow the bridge to the balcony and turn left to look down into the hall. |
| [Gunnery and GNC](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=15) | Turn right at the first crossing for guidance, navigation and control (GNC). Past its hatch, turn left onto the center bridge, then right onto the short spur to Gunnery. |
| [Command deck](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=16) | Cross the 8.30 m grated bridge from the lift B platform and enter the combat information center (CIC). Return through the same vestibule to the landing. Either side catwalk leads to lift A. |
| [Medical and triage](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=17) | Choose **Left hatch** or **Right hatch**. Enter medical receiving under the CIC and walk out through the other door. The aisles on either side connect sectors A and E. |
| [EVA suit lockers](http://127.0.0.1:5173/?flight=hyperion&aboard=walk&deck=32) | Drag to look and use WASD to move. Try drifting, then burn at 0.38 g to feel down toward the engines. Space jumps or pulls up. C pulls down. Walk uses real time. |
| [Rear hangar](http://127.0.0.1:5173/?flight=hyperion&aboard=hangar) | Inspect all 12 service levels or operate the doors, clamps and launch from inside. |
| [Catwalk](http://127.0.0.1:5173/?flight=hyperion&aboard=catwalk) | Look across the level boarding bridge from gallery 08 to Kite’s airlock on Deck 03. |
| [Kite](http://127.0.0.1:5173/?flight=hyperion&aboard=kite) | Choose a deck in the [cutaway](backend/shipyard/Martian/battlecruiser-heavy-v3/views/kite.png) or open **Deck detail** for the [pilot station](http://127.0.0.1:5173/?flight=hyperion&aboard=kite-detail&deck=1), [command bridge](http://127.0.0.1:5173/?flight=hyperion&aboard=kite-detail&deck=2) or [magazine](http://127.0.0.1:5173/?flight=hyperion&aboard=kite-detail&deck=8). Eight flights of stairs connect D02–D10. An inclined ladder connects D02 to D01. |
| [Kite side profile](http://127.0.0.1:5173/?flight=hyperion&aboard=kite-profile) | Compare the slopes above and below the missile bays with the short, wide shoulders in **Dorsal** and **Ventral**. Choose **Show cutaway** to see inside. |

**Return to flight** or **Esc** restores the outside view of the same ship. Time, position, remaining CO₂, heat and hangar state carry through.

### Display options

- Orbit lines and labels
- Solar magnetic-field visualization
- Realistic body scale by default, with an option to enlarge bodies
- Camera focus, orbit, zoom and reset controls
- **Moons** shows all 423 moons by default. With **Show orbits** on, the major moons and focused moon have visible paths. Turn on **Minor moon orbits** for every available path in the map. While following a ship, only major moon orbits are drawn.
- Both belt density overlays fade on close approach. Individual objects and their visibility switches remain independent.
- **Asteroid belt** (on by default): the asteroids and a band shaded by their orbit-averaged density
- **Kuiper belt** (on by default): a modelled population, apart from eight named objects
- **Earth satellites** (off by default): downloads current orbits from CelesTrak when switched on: the stations, a geostationary sample, the 100 brightest, and the navigation, weather, science and geodetic groups

### Moon quick views

Three buttons put the camera at a fixed height above Earth's Moon: **Exosphere**
(15 km), **LLO** for low lunar orbit (100 km) and **NRHO** for near-rectilinear halo
orbit (30,000 km). Each switches to realistic scale, follows the Moon and arrives over
its sunlit side. They set a camera height; they do not simulate a spacecraft's orbit.

### Explorer

Search and focus the bodies rendered by the page, including all 423 moons while the Moons switch is on. A catalog entry or retained manifest does not by itself make an object rendered or navigable.

Choose **Explorer → Follow** for a moving moon. New outer-world selections start on the illuminated side. Drag to orbit and use the wheel or pinch to zoom. **Focus** holds a location as time advances. Pause for still inspection.

### Planet visuals

- **Earth**: NASA Blue Marble: Next Generation colour (August 2004, 8192 px), relief shading from NOAA ETOPO 2022, sun glint on water from a Natural Earth mask and NASA's cloud map on a thin shell (cleared over polar ice poleward of 60°, where NASA's composite reads ice as cloud), all preloaded at startup; the default WGS84 ellipsoid uses adaptive patches in the Solar System scene. Append `?earthModel=legacy` to compare the original globe
- **Earth's Moon**: quadtree terrain from NASA's CGI Moon Kit (LROC colour and LOLA elevation), preloaded at startup and uploaded to the GPU on arrival
- **Mars**: a NASA/USGS colour map, preloaded the same way; its terrain stays procedural, because no elevation map ships
- **Outer worlds** use [cloud maps](docs/data/giant-maps.md) on oblate planets. Saturn and Uranus have equatorial rings. The profile colours, fine structure and Uranus cloud enhancements are illustrative. Pluto uses a NASA VTAD map.
- **Moons** use [nineteen bundled maps](docs/data/extra-moon-maps.md) in addition to Earth’s Moon. Missing maps use generated colour and relief. The Uranian moons have simulated northern fill where the source is blank. Pluto and Charon have uneven coverage.
- **Earth satellites**: current CelesTrak orbits when switched on, drawn as dots coloured by orbit until a spacecraft's 3D model would cover a few pixels. Each download is kept in the browser for two hours, because CelesTrak allows one download per update; a reload inside that time reuses it. If the download fails or is incomplete, three built-in sample orbits (or the part that arrived) are drawn and the status bar says so
- **Mercury and Venus** use coloured spheres.
- Axial tilt and spin use the rendered bodies' orientation metadata

[Install the detailed Earth pack](docs/earth-terrain-setup.md) to load measured terrain, higher resolution imagery, inland water and ice automatically in Solar System. The first frame uses the bundled global maps. The display controls report loading progress and offer a retry if loading fails. Use `?earthTerrain=off` to skip all pack requests.

If the optional GLO-90 pack is installed, zooming in streams finer land elevations near the camera. Coverage and available GPU memory determine which detail can be shown. Use `?earthTiles=off` to keep the base terrain and disable finer streaming. There is no change to imagery resolution.

Choose Earth and **Follow** to descend directly in Solar System. Pause time to inspect the surface. Use the wheel, a two-finger pinch, the canvas plus and minus keys or the camera buttons. Below 1,000 km, drag to move over the ground and use Shift or right drag to tilt. Zoom back out above 1,200 km to return to orbit.

**Free flight** in the camera controls lets you look around by dragging. Use the arrow keys to fly and Page Up or Page Down to change altitude. Hold Shift for speed. Close inspection depends on verified data and depth support. Without a local pack the camera stops 400 km above the reference surface. Terrain sample spacing limits the detail you can see.

The night side uses NASA Black Marble lights. Atmospheric scattering and night lights load independently after the first frame. Use `?earthLighting=off` to isolate the base renderer. See [NOTICE.md](NOTICE.md) for data sources.

The **Earth** tab isolates this same 3D surface and keeps the current simulation time. Choose **Solar System** to return to your previous camera and selection. Open `?tab=earth` for the focused view or use `?earthWorkspace=off` to keep direct navigation only. All views share one scene, one clock and the terrain downloads. Surface deformation and impact experiments remain in the separate Earth project.

The retained live cloud module is not assembled by this entry; Earth's clouds come from a fixed NASA map. The page also has no Saturn-ring assembly. Repository assets and alternative renderers are not a claim that the page displays them.

### Satellite physics

With **Earth satellites** switched on, the **Satellite physics** panel lists every loaded object by orbit.

- **Follow 3D model** holds the camera on the selected satellite at true scale with a forward clock of 1× to 3,600×. Each of the 44 models is built in code from published dimensions and mass, keeps its steering law (Earth-pointing, yaw-steering, inertial, spinning or tumbling), turns its arrays to the Sun and goes dark in Earth's shadow. **3D model size** can enlarge every model 1,000× or 10,000× so that many are visible at once from orbit
- **Orbits** chooses between *Catalogue orbits* (published elements with J2 precession, the default) and *Free drift from now*, where every satellite coasts from the current date under Earth's gravity field to degree and order 4, the Sun and Moon, sunlight pressure with Earth's shadow, and drag in the NRLMSISE-00 atmosphere. Nothing thrusts: low orbits decay and re-enter, and the geostationary belt tilts and drifts in longitude
- **Solar activity** sets the upper-air density (low, moderate or high F10.7 and Ap)
- The readout gives altitude, speed, period, sunlight, air density, ballistic coefficient, every acceleration by source in m/s², and the modelled change of the semi-major axis beside the change the tracking data shows

The equations, the checks against known results and the limits are in [docs/satellite-physics.md](docs/satellite-physics.md).

### Solar model

The Sun combines a synthetic solar-state model with a custom Three.js renderer. The surface uses measured limb-darkening curves, a warm display palette and granulation that adapts to zoom. The chromosphere, corona, magnetic field, Parker spiral and localized flare loops use distinct layers. The animated eruptions remain illustrative. The **Solar radiation** inspector separately models heating and cooling in synthetic magnetic loops and estimates incoming soft X-rays and extreme ultraviolet (EUV) at Earth, the Moon and Mars. It reports direct surface limits and a separate daily EUV reference. The model does not solve magnetic reconnection or predict real flares.

[Compare seven before-and-after views of the Sun](docs/articles/inside-the-sun/README.md) directly on GitHub. For the interactive slider, open `docs/articles/inside-the-sun/compare.html` in a browser from a checkout. The illustrated article in the same folder, `index.html`, explains the physics and rendering changes.

Solar forcing is currently synthetic. `hybrid` falls back with `disabled_unvalidated`; `data_driven` is rejected with HTTP 503 (`solar_observed_input_unavailable`). Realtime feeds supply context/source metadata. The AIA proxy supplies raw viewport imagery that is not eligible for Sun-surface rendering. The channel selector does not bypass the validated surface/forcing contracts or enable observation-texture blending.

See [solar eruption modeling and rendering](docs/solar-eruption-modeling.md) for the particle architecture, the repaired square-sprite defect, and the remaining physical-model improvement strategy.
The [delivery contract](docs/solar-render-delivery.md) explains when an old backend state gives way to procedural fallback and how the Sun chip reports epoch separation.
Snapshot transitions use a fixed 1.5-second decorative blend; [rotation and display scope](docs/solar-rotation-and-display.md) describes its timing and magnetic-field attachment.

**Solar System** opens with **Realistic scale** on. Enable **Display → Solar magnetic field** and zoom in to see [bundles of fine strands](docs/solar-magnetic-field.png) around the simulated field lines. The strands fade with height. Observed GONG lines retain their original paths and appearance.

**Display → Solar wind tracers** is off by default at both scales. Turn it on with a running solar backend to see the current tracer count. Bulk plasma moves radially at its launch speed in simulated time. The synthetic magnetic field and estimated density determine launch directions and population. Amber indicates slower wind and blue indicates faster wind. Dots that move almost directly along your line of sight fade out. For a close look, try one simulated hour per second.

**Pilot view** hides the tracers and Parker spiral lines. Switch back to **Solar System** to see your chosen overlays at the flight rate. **Realistic scale** leaves the clock unchanged.

[What leaves the Sun?](docs/articles/solar-wind-and-radiation/index.html) plays both wind views offline and lets you follow a synthetic X-ray pulse and change the angle of sunlight. See the [wind guide](docs/solar-wind-interpretation.md), [radiation calculations](docs/solar-radiation.md), [daily EUV validation](docs/solar-euv-reference.md) and [space weather research priorities](docs/space-weather-priorities.md).

#### Real GONG field lines (opt-in, stage A1)

`scripts/observed_pfss_probe.py` fetches the newest NSO/GONG synoptic map, corrects its flux imbalance the way NASA's WSA does, solves the potential field at degree 90 and writes one file, the observed-PFSS sidecar. The backend serves that file at `GET /solar/observed/pfss`, and a build made with `VITE_SOLAR_OBSERVED_PFSS=1` draws its lines on the Sun under a switch in the Display panel. `/solar/physics` stays synthetic. The decisions and their evidence are in [ADR 0009](docs/adr/0009-observed-gong-admission-and-frame-check.md).

Run it, from a checkout whose toolchain already works:

```bash
export SOLAR_OBSERVED_PFSS_SIDECAR="$HOME/observed-pfss.json"   # an absolute path
python scripts/observed_pfss_probe.py                            # a few seconds; prints one JSON line
VITE_SOLAR_OBSERVED_PFSS=1 npm run dev:full
```

Then open Display, turn on **Observed field (GONG)** and press **Jump to now and pause**. The page starts at today's date and runs at +4 days per second, so the map is in view for only a few seconds unless the clock is paused, at Real time or slow. A smoke test of the route alone is `curl --compressed http://127.0.0.1:8042/solar/observed/pfss`.

What you see: closed lines in white, open lines whose field points outward in orange and inward in blue, with no pulse. The label under the switches gives the map's time and its offset from the simulation date, the degree, the flux correction and the frame check, and says that the map is synoptic (its far side is up to 27 days older) and that it was not checked against NASA's own lines. While the lines are drawn, the Sun chip ends with "real GONG field lines drawn". A map is drawn while the simulation date is within one solar rotation, 27.3 days, of the map's time.

The backend reads `SOLAR_OBSERVED_PFSS_SIDECAR` once at startup, refuses a relative path, and logs the path and whether the file exists; the probe refuses the same values before it fetches anything. It reads the file on every request, so a later probe run needs no restart. `python scripts/observed_pfss_probe.py --help` lists every flag and gives an hourly cron line, in which status 75 means the last run still held the lock. A map is refused when its signed flux is more than 10% of its unsigned flux. A map whose central meridian and the ephemeris disagree by more than 2° fails its frame check: its result is set aside as `<name>.rejected` and the sidecar the backend serves is kept. Have a scheduled run alert on status 3, because the kept map ages toward the end of its window while the check keeps failing.

| Probe exit status | Meaning |
|---|---|
| 0 | Sidecar written and frame check passed |
| 1 | Unexpected error, in the probe or in its download worker; Python's traceback is on stderr |
| 2 | Usage error |
| 3 | The frame check failed: the result was written beside the sidecar as `<name>.rejected`, and the sidecar the backend serves was left as it was |
| 4 | Nothing written: the archive was not reached in time, or the download worker could not start or was stopped; safe to run again |
| 5 | Nothing written: the map was refused (imbalance above the cap, malformed, or none within the provider's 36 h lookback) |
| 6 | Nothing written: a local problem (file over the size limits, a solution the sidecar format refuses, such as one with no drawable field line, or a write failure) |

| Route answer | Code | What to do |
|---|---|---|
| 404 | `solar_observed_sidecar_disabled` | Set `SOLAR_OBSERVED_PFSS_SIDECAR` on the backend and restart it |
| 503 | `solar_observed_sidecar_unavailable` | Run the probe |
| 500 | `solar_observed_sidecar_invalid` | Run the probe again from this checkout |
| 413 | `solar_observed_sidecar_too_large` | Run the probe with a lower `--line-count` |
| 413 | `solar_observed_sidecar_gzip_required` | Retry with `Accept-Encoding: gzip` |
| 400 | `unknown_query_parameters` | Request the route without query parameters |
| 401 | none; the detail is a plain message | Send a key in `x-api-key`, as for the other solar routes |
| 429 | none; the detail is a plain message | Wait for the `Retry-After` seconds |
| 429 | `solar_observed_sidecar_busy` | Retry after the `Retry-After` second |

The route has its own request budget, `SOLAR_OBSERVED_PFSS_RATE_LIMIT_PER_WINDOW` (default 36), counted over the realtime route's window, `SOLAR_REALTIME_RATE_WINDOW_SECONDS` (default 60 s), so changing that window changes this route's budget too. It takes no query parameter. At most two requests read and compress the file at once; a third waits up to half a second for one of them and is then answered `solar_observed_sidecar_busy`, a 429 so the page keeps the map it has.

### SMBH shockwave modeling

Experimental visualization of supermassive black hole transient hypotheses, not a validated prediction of their effects:

- AGN warp-wave engine modeling Sgr A* and nearby AGN (Centaurus A, Maffei 1)
- SMBH propagation physics with compound transient fronts (EM, GW, UHECR)
- Metric frame-dragging slipstream visualization
- Physics constants sourced from published astrophysics literature

### Retained nearby-system modules (not integrated)

Nearby-system catalogs, JSON manifests, proper-motion utilities and renderer/navigation modules are retained for separate use. They are not connected to the default page, which displays procedural background stars. Names in these catalogs do not imply a complete or scientifically validated multi-star-system representation.

### Asteroid belt

- Target of 50,000 displayed asteroids; the Phase 1 loader reads at most 100,000 source rows
- Phase 1 data is accepted only through the existing integrity/admission gates; deterministic procedural generation remains the fallback
- Shared instanced irregular geometry and GPU elliptic orbit propagation
- No shipped adaptive close-up, asteroid-worker or Sun/Jupiter/Saturn detail-force path; those retained interfaces are not evidence of active perturbation physics
- A flat band in the ecliptic shows where the catalogued asteroids spend their time: each orbit is spread along its ellipse by time, so the shading is the orbit-averaged surface density. It is drawn only from the verified catalog. Kirkwood gaps are gaps in semi-major axis and correctly do not appear in position

### Kuiper belt

- A 5,000-object field with named entries and a procedural remainder, using element-driven orbits
- Binary companions propagated with the field when the simulation date changes
- Drawn enlarged with the rest of the scene; with Realistic scale on, every object and companion is sized to its true radius, as the asteroids are. Their positions are 32-bit floats, whose step is about 570 km for coordinates between 32 and 64 AU, and nearly every object is smaller than that, so in Realistic scale almost none of them can be seen
- In Realistic scale a semi-transparent blue band marks the belt instead, from about 33 to 50 AU. It is shaded from where the 5,000 orbits spend their time, so it shows the model population, not a measured density like the asteroid band
- The separate backend Kuiper engine is not connected to this page

The generated population and binary assumptions are visualization models, not a complete measured catalog or a validation of every mutual orbit.

### Trajectory APIs and the mission planner panel

The backend provides direct-transfer and multi-leg gravity-assist planning, including `POST /trajectory/lambert` and `POST /trajectory/porkchop`. The page's Mission planner panel calls these, falling back to the local patched-conic planner for route planning when the backend is unreachable. Porkchop best searches 220 days of departures and flight times from 70 days up to 1.6 Hohmann flight times (900 days at least, 3,720 at most, and no arrival after 2050). It prints the window it searched and says when the best point lies on the longest flight time. The plotted arcs illustrate the computed departure and arrival positions.

**Mission vehicle** selects the backend's default stages, Starship or Hyperion for
**Mission plan**. Planning estimates an impulsive burn budget from full tanks.
Hyperion uses the same 10× propellant economy as in flight. The plan leaves
the ship’s current propellant supply unchanged.

### Mission planner API

- `POST /mission/plan` orchestrates TrajectoryAgent, MiningAgent, LogisticsAgent, and VerifierAgent
- Includes explainability logs, payload-return closure, and Monte Carlo risk envelopes
- Stock-aware risk samples cap the mined stock at the departure manifest, then apply transit survival to that cargo when reporting delivered-yield envelopes.

### Benchmark API

- `GET /benchmark/accuracy` runs reference scenarios
- `POST /benchmark/accuracy/report` writes a markdown report

### Solar physics API

- `GET /solar/physics` — synthetic solar state; `hybrid` reports `disabled_unvalidated`, and `data_driven` returns HTTP 503
- `GET /solar/realtime` — live ingested solar context and source health
- `GET /solar/realtime/aia-tile` — raw viewport AIA tile, not eligible for Sun-surface texture blending
- `GET /solar/observed/pfss` — the observed-PFSS sidecar written by `scripts/observed_pfss_probe.py`; HTTP 404 until `SOLAR_OBSERVED_PFSS_SIDECAR` is set

The AIA tile endpoint accepts a scalar `jd_tdb`, or precise `jd_tdb1` and
`jd_tdb2` components together, such as Astropy's `instant.tdb.jd1` and
`instant.tdb.jd2`. Do not combine the two-part input with scalar aliases.
An ambiguous scalar bin at a UTC leap boundary returns HTTP 400 and requires
the precise input. Genuine UTC leap seconds return HTTP 422
(`unsupported_utc_instant`), because the upstream provider's datetime contract
cannot represent them. Ordinary midnight remains a valid precise input.

## Data Model

- Browser planetary positions use JPL's fitted approximate-element model and
  secular rates. These are visualization-grade approximations, not osculating
  initial conditions for an interacting N-body integration.
- The REBOUND backend starts at JD 2451545.0 TDB from committed geometric JPL
  Horizons Cartesian vectors in the ecliptic J2000/ICRF orientation. It uses
  exact DE440 GM ratios: Earth (`399`) and a hidden Moon (`301`) are separate
  active particles; Mars through Pluto use planetary-system barycenters (`4`–`9`)
  because their moons are not integrated.
- REBOUND output is recentered to the integrated particle barycenter. The input
  JPL SSB frame, output frame, target IDs, fixture version, and approximate
  massless small-body coverage are disclosed in `force_models.initial_conditions`.
- REBOUND Julian dates are TDB, declared as `jd_time_scale: "TDB"`; WebSocket
  `set_julian_date` commands must include the matching scale instead of silently
  treating browser/Unix UTC dates as ephemeris time.
- The 423 unique moon identities and approximate fallback elements come from
  JPL SSD satellite mean-element tables. The newer Puck solution replaces its
  duplicate older row. All active bodies have committed fitted parent-relative
  models: 13 base models plus 410 lazy shards. The historical 424-row oracle
  remains unchanged and is explicitly projected onto active identities. Explicit library
  requests fetch only the required shards from `public/moon-ephemerides/`.
  The page preloads all of them at startup: the 13 base models and all 410 shards
  (60 MB), named moons first, waiting at most 15 s. It keeps every shard that arrived
  by then and retries a failed shard once; a moon whose shard did not arrive uses mean
  elements. Each shard is capped at 500 km and 10 m/s over 2000–2050. Captured numerical-source
  agreement does not establish observational uncertainty or redistribution rights.
  A pinned JPL physical-parameter table supplies 46 mean radii with references
  and uncertainties. The other 377 physical radii are null; their finite display
  estimates never become measured radii. See [moon integrity](docs/moon-catalog-integrity.md).
- Planet entries include axial-tilt, spin-period, and ecliptic pole-longitude metadata for visual spin/orientation.
- Star catalog derived from d3-celestial star catalog data, with optional Gaia DR3 enrichment.

Refresh moon data:

```bash
npm run update:moons
```

Regenerate or independently re-check the fitted moon ephemeris. Both commands read the committed,
hash-checked JPL Horizons responses in `scripts/source-snapshots/catalogs/` and make no network
requests:

```bash
npm run generate:moon-ephemeris
npm run verify:moon-ephemeris
```

New pins are added to that directory only by
`python scripts/capture_catalog_sources.py --kind moons`, which fetches the Horizons responses that
are not yet pinned, using `curl`. It is a separate, explicit maintenance step.

The six-moon extension and 410 lazy models reproduce offline from committed
source pins on Linux x86-64 with glibc 2.39, Python 3.12.13, NumPy 2.5.2 and the
remaining packages pinned in `ci/backend-test-requirements.txt`. The NumPy wheel's
OpenBLAS 0.3.34 kernel is fixed to Nehalem with a 256 KiB cache-size hint before
Python starts:

```bash
export PYTHONHASHSEED=0 OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
export MKL_NUM_THREADS=1 NUMEXPR_NUM_THREADS=1 TZ=UTC
export OPENBLAS_CORETYPE=Nehalem OPENBLAS_L2_SIZE=256
uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt \
  python scripts/ci/catalog_numerical_profile.py --require-core Nehalem --require-l2-kib 256
uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt \
  python scripts/generate_moon_repairs.py --offline --check
uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt \
  python scripts/generate_moon_lazy_ephemerides.py --offline --check
```

Their shared reconstruction uses scalar `math.atan2` for both node and
periapsis angles, avoiding the observed NumPy `arctan2` CPU-dispatch rounding
difference. Pinning the BLAS kernel and cache-size hint prevents the observed
least-squares differences between CPU kernels and OpenBLAS's separate Ryzen
cache override. The hint fixes calculation order; it does not require a physical
256 KiB cache. CI checks these settings and retains strict
byte-equality preflights with native NumPy dispatch and with
`NPY_DISABLE_CPU_FEATURES=X86_V4,AVX512_ICL,AVX512_SPR`, both using Nehalem BLAS. This claim covers this
pinned stack; other platforms, native library builds or libm implementations
require separate verification.

The numerical-runtime rebuild refreshes generated extension/shard bytes and their
SHA-256 filenames or manifest references using the same immutable source pins,
original timestamp qualifications and accuracy caps. Exact byte comparison and
all held-out, endpoint and independent-vector gates remain required. See the
[current rebuild contract](docs/moon-catalog-integrity.md) for publication and
historical migration scope.

Ingest the eleven USGS-hosted moon maps. The [map notes](docs/data/extra-moon-maps.md) cover NASA models and other sources.

```bash
npm run ingest:moon-textures
```

Preview Gaia DR3 acquisition, conversion and nearby-system enrichment without
publishing either catalog. This can contact TAP and populate query caches;
`--save-fallback` separately authorizes saving the fallback dataset:

```bash
python scripts/fetch_gaia_catalog.py
```

To intentionally publish the star catalog and enriched nearby-system CSV, add
`--write`. Selecting data limits alone does not authorize publication:

```bash
python scripts/fetch_gaia_catalog.py --write
```

The legacy SBDB preview (`scripts/fetch_jpl_sbdb.py --dry-run`) is retired. Use
the Phase 1 dataset workflow below for the rendered asteroid catalog.

Verify the committed REBOUND initial states and off-epoch accuracy fixtures
against live JPL Horizons and the pinned DE440 GM kernel:

```bash
python scripts/fetch_jpl_nbody_ephemeris.py --check
```

Use `--write` only when intentionally reviewing an upstream ephemeris update.

Validate and serialize the Phase 1 asteroid dataset offline without publishing:

```bash
npm run phase1:asteroid-dataset
```

Publish the validated bundle only when intended:

```bash
npm run phase1:asteroid-dataset -- --write
```

`--output-dir` selects a destination, including an external directory, but does
not authorize writing. `--write`, `--check` and `--dry-run` are mutually exclusive;
`--check` compares existing bytes and `--dry-run` explicitly selects the default
non-publishing validation mode.

## Physics Notes and Limitations

- Frontend orbital propagation uses Keplerian two-body elements (parent-body centered), not a full N-body integrator.
- Optional backend REBOUND/TudatPy modes provide higher-fidelity integrations for major bodies. REBOUND's `high` designation is scoped to the default, accuracy-gated IAS15 integrator; WHFast and Mercurius are reported as `normal`. REBOUND remains a reduced Newtonian model, not a replacement for DE441: relativity, most asteroids, outer-system satellites, and extended-body terms are outside its present force model.
- Earth satellite propagation uses the mean elements of CelesTrak's element sets with J2 terms (not SGP4: positions are good to 10 or 20 km in low orbit); it runs only while the satellites switch is on. Free drift adds drag and the other forces as orbit averages with no thrust, three fixed levels of solar activity, and steering laws in place of attitude dynamics; see [docs/satellite-physics.md](docs/satellite-physics.md).
- The retained NASA GIBS cloud pipeline is not connected to the page and is not numerical weather-prediction assimilation.
- Retained gravity-vector UI/update hooks do not imply a shipped gravity-vector display.
- The fitted moon ephemerides are validated only inside their declared 2000–2050 JDTDB
  coverage. Outside those years, or when the fits fail to load, 419 moons use mean elements and
  Titan, Iapetus, Phoebe and Cordelia are hidden; the status bar then says how many moons are
  approximate or hidden. Mean elements can be far off for irregular moons: Himalia was
  7–16 million km from JPL Horizons at three dates in 2026–2031.
- The shipped asteroid display uses elliptic element propagation, not close-up N-body perturbations.
- Backend gravity-assist planning uses Lambert legs with hard-constrained flyby turn feasibility; the page's offline fallback is patched-conic.
- Transfer-arc rendering is illustrative, not a finite-burn trajectory integrator.
- Retained Oort UI/update hooks are not connected to the page.
- Literature-inspired solar and AGN models are visualization/hypothesis tools. A separate radiation-pressure module is not evidence of that effect in the shipped local propagation.
- Solar state remains synthetic, and raw AIA viewport imagery is ineligible for surface blending. Upstream availability or a channel selection does not open the validated observed-input gates.
- The default browser display uses elliptic element propagation; it is not a general hyperbolic-comet propagator. Backend solvers and retained modules have separate contracts.

## Data Sources

Repository inputs/assets, not a promise that every asset is currently rendered.
Provenance does not itself establish redistribution permission; see `NOTICE.md`.

| Material | Source and current scope |
|---|---|
| Moon elements and physical radii | NASA/JPL SSD; source pins and qualified optional fitted models |
| Nineteen moon maps | Eleven USGS-hosted products, seven NASA VTAD maps and a Cassini map of Mimas |
| Moon and Mars surface maps | NASA SVS CGI Moon Kit (colour, elevation); Mars colour map whose exact USGS product is unconfirmed |
| Asteroid catalog | Pinned JPL SBDB source, ACBF v2 bundle and SHA-256 metadata |
| Earth surface maps | NASA Blue Marble: Next Generation colour and clouds, NOAA ETOPO 2022 relief, Natural Earth water mask; built by `scripts/build_earth_surface_maps.py` from SHA-256-pinned downloads |
| Outer planet appearance | NASA Goddard Jupiter, Solar System Scope Saturn, Uranus and Neptune, NASA VTAD Pluto |
| Catalog stars and Gaia enrichment | Retained offline/dormant modules; no default catalog-star rendering |
| Earth clouds / satellite elements | Fixed NASA Blue Marble cloud map; the retained live GIBS pipeline is not activated; CelesTrak fetched when the satellites switch is on |
| Satellite forces and models | EGM96 coefficients to degree 4 (NASA/NIMA); NRLMSISE-00 atmosphere ported from the public C translation; spacecraft built in code from published dimensions, no third-party 3D assets |
| Solar observation context | SDO/AIA via Helioviewer, NOAA SWPC and SILSO; source-specific terms apply |

The [distribution policy](docs/distribution-policy.md) covers noncommercial
SILSO use, retired assets, binary retention and build-time notice packaging.
Historical asset inventories are preserved as dated evidence. The current
[solar delivery contract](docs/solar-render-delivery.md) bounds lossless response
bodies and conditionally reuses exact geometry without changing its scientific
qualification.

## Tech Stack

| Layer | Technology |
|---|---|
| 3D engine | [Three.js](https://threejs.org/) r182 |
| Build tool | [Vite](https://vite.dev/) 7 |
| Test runner | [Vitest](https://vitest.dev/) |
| Language | TypeScript |
| Backend | [FastAPI](https://fastapi.tiangolo.com/) + WebSocket |
| N-body integrator | [REBOUND](https://rebound.readthedocs.io/) (IAS15) |
| Optional integrator | [TudatPy](https://docs.tudat.space/) |

## Mission smoke contracts

```bash
PYTHONPATH=backend uv run --python 3.12.13 --with-requirements ci/backend-test-requirements.txt \
  python -m mission.epo.smoke_test --compact
```

The default checks one modeled feasible lossy-return mission and two explicit
negative contracts. Three passing contracts do not mean three feasible missions.
The positive case uses ideal impulsive nuclear-thermal-style propulsion, not a
flight-certified vehicle. The original 30 stress episodes remain available with
`--family mining_core --family outer_reacher --family return_pressure`; they
expose chemical-vehicle infeasibility, missing body masses and bounded Pluto/Eris
searches. Inconclusive results still fail. The public default mission payload
can safely return 422 when no verified recommendation is available.

## Build

```bash
npm run build
npm run preview
```

## Type checking

```bash
npm run typecheck
npm run typecheck:scripts
npm run test:types:ui
```

## Backend Tests

The runtime requirements alone cannot collect the suite: Starlette's
`TestClient` needs `httpx`, which `backend/requirements.txt` deliberately does
not ship. Use the pinned test environment that CI uses (Python 3.12):

```bash
python -m pip install -r ci/backend-test-requirements.txt
python -m pytest -q backend/tests
```

## Copying and distribution

The original code uses a [permission-required notice](LICENSE). Ask the
copyright holder before copying or redistributing it. Third-party code and
assets keep their own terms; see [NOTICE](NOTICE.md) and the
[distribution inventory](agent-notes/DISTRIBUTION_INVENTORY_2026-10-30.md).
