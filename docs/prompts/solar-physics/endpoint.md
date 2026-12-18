# endpoint

Implement safe, low-cost GET /solar/radiation?jd_tdb=...&mu=1 using established API conventions. Strict finite required epoch 1990–2050 and optional mu [-1,1], reject unknown/duplicate/ill-formed input. Call sim.solar_radiation.radiation_state(jd_tdb, mu) supplied by parent, no external calls. Keep off asyncio event loop and bound concurrent work to protect main service. Ensure no response of NaNs, graceful failures. Test with fakes, real branch when ready. Check adapters/contracts, coordinate early.

Own backend/server.py and new backend/tests/test_solar_radiation_api.py; optional small dedicated router. Other owners, project rules, commands and shared interface are in [the tracker](tracker.md). Begin and finish with a locked append to /home/nomad/ai/projects/worktrees/solar-physics-20261218/docs/prompts/solar-physics/tracker.md. Work only in /home/nomad/ai/projects/worktrees/solar-physics-20261218. Send parent paths and proof with limitations. No staging or committing.
