# Squad S02 — Catalogs and Horizons

Goal: planet/moon data integrity and verification gates.

Other owners: S01 sim core, S07 planetary visuals, S10 backend bodies.

## Assignments

- **A06** `src/data/planets.ts`, `src/data/planetaryRotation.ts`. Hunt Standish rates, Pluto, spin/obliquity, radii.
- **A07** moon catalogs/data consumed by `src/sim/catalog.ts` and moon JSON/ephemeris fixtures under `src/data/` and `scripts/fixtures/`. Hunt duplicates, phase, GM, radii.
- **A08** `src/sim/planetPositionCheck.ts`, planet Horizons tests, `scripts/verify-planet-positions.mjs`, fixtures. Hunt frame, tolerance, velocity unused.
- **A09** `src/sim/moonFrameCheck.ts`, moon Horizons/ephemeris tests, `scripts/verify-moon-frames.mjs`. Hunt gates that cannot fail, off-epoch dates.
- **A10** FE vs BE body data: `backend/data/bodies.py`, `backend/data/initial_conditions.py`, `backend/data/secular_planets.py`, `backend/data/moon_gm.json`. Hunt ID/mass/epoch splits.

Write report to `reports/a06.md` … `reports/a10.md`.
