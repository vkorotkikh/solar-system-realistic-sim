# Squad S10 — Backend, planner, integration

Goal: N-body/server/WS, trajectory, planner, mission/flight, tests/docs/security.

Other owners: all squads. A50 is the cross-cut verifier.

## Assignments

- **A46** Trajectory: `backend/trajectory/*`, `src/frontend/features/trajectory/*`, porkchop/Lambert tests. Hunt units, 900-day vs 2050 cap, fallback after abort.
- **A47** Planner: `backend/planner/*`, FE `src/frontend/features/planner/*`, `plannerController.ts`. Hunt DEC04 course perihelion, torch zero-cost, agent deadline, prompt box.
- **A48** Mission + flight: `backend/mission/*`, `backend/flight/*` and tests. Hunt mass/fuel accounting, dormant vs live reachability.
- **A49** Runtime backend: `backend/server.py`, `http_ingress.py`, `server_launcher.py`, `backend/sim/rebound_nbody.py`, `tudatpy_hooks.py`, `base.py`, `contracts.py`, `process_supervisor.py`, `src/workers/modelWorker*.ts`, `modelWorkerController.ts`, `simulationClient.ts`. Hunt IAS15, WS units, worker ACK holes, CORS.
- **A50** Cross-cut: README vs live features, `docs/supported-product-policies.md`, test/CI honesty (`package.json` scripts, typecheck ratchet), security tests, scripts that write outside intended dirs. Independently re-check any P0/P1 claimed in the tracker if already posted; otherwise list unverified high-severity tracker claims.

Write report to `reports/a46.md` … `reports/a50.md`.
