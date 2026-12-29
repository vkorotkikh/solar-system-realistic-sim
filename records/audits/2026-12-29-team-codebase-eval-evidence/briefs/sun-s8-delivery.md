# SUN-S8 — Ingest, delivery, API, test honesty

- **SUN29** `solar_realtime_data.py` + SWPC/SILSO/AIA cache tests. Hunt URLs, JD keys, unbounded reads.
- **SUN30** `solar_http_transport.py`, `solar_process_worker.py`, `solar_delivery.py`, process supervisor tests.
- **SUN31** `backend/server.py` solar routes only (`/solar/capabilities`, `/solar/realtime`, AIA tile, `/solar/physics`, `/solar/observed/pfss`) plus `test_solar_physics_api.py`, `test_solar_security.py`, `test_solar_query_parameters.py`.
- **SUN32** Cross-cut Sun claims: README Sun section, `docs/articles/inside-the-sun/`, browser specs `tests/browser/solar-*.spec.ts` if present, and whether unit tests would catch a broken limb-darkening/rotation/frame law. Independently re-check any P0/P1 Sun finding already on the tracker.
