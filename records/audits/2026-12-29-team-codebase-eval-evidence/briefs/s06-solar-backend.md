# Squad S06 — Solar backend

Goal: solar physics, realtime ingest, PFSS/GONG, API contract, leftover force modules.

Other owners: S05 frontend clients, S10 server routes.

## Assignments

- **A26** `backend/sim/solar_physics.py`, `solar_active_regions.py`, `solar_time.py` and model tests. Hunt Hale/Joy, activity clamps, time scales.
- **A27** `backend/sim/solar_realtime_data.py`, `solar_http_transport.py`, `backend/solar_delivery.py` and cache/transport tests. Hunt SWPC URLs, JD cache keys, unbounded reads.
- **A28** PFSS stack: `pfss_magnetogram.py`, `pfss_tracing.py`, `pfss_evaluation.py`, `spherical_harmonics.py`, `gong_magnetogram.py`, `magnetogram_grid.py`, `observed_pfss_sidecar.py` and PFSS tests. Hunt Schmidt/Neumann, GONG grid, cache keys.
- **A29** solar API contract: `backend/server.py` solar routes, `solar_frames.py`, FE clients. Hunt timeout vs poll vs rate limit, frame labels, API key.
- **A30** `backend/sim/radiation_pressure.py` and any remaining tide/force modules; whether REBOUND/Tudat attach them. Hunt dead flags and formula signs.

Write report to `reports/a26.md` … `reports/a30.md`.
