# Squad S01 — Sim core

Goal: Keplerian math, model stepping, catalog ingest, units, moon ephemerides.

Other owners: S02 catalogs, S04 Kuiper, S09 app, S10 workers.

## Assignments

- **A01** `src/sim/orbitMath.ts` and its tests (`orbitMath.test.ts`, `orbitMath.accuracy.test.ts`). Hunt Kepler solvers, anomaly maps, e-domain, NaNs.
- **A02** `src/sim/solarSystemModel.ts`, `src/sim/sourceFrameOrbit.ts`, `src/sim/catalogParentGraph.ts` and their tests. Hunt seek vs sample, parent composition, reverse time, NaN JD.
- **A03** `src/sim/catalog.ts` and catalog tests (identity, display, moon names, parent graph). Hunt ID collisions, silent drops, mass/radius invention.
- **A04** `src/constants.ts` vs `src/sim/*` vs `backend/data/bodies.py` / `backend/sim/contracts.py` / `backend/sim/epoch_contract.py`. Hunt AU, GM, day/year, DEG2RAD, JD.
- **A05** `src/sim/moonEphemeris.ts`, `src/sim/lazyMoonEphemerides.ts`, `src/sim/loadMoonEphemerides.ts`, `src/sim/moonDisplayName.ts` and tests. Hunt interpolation, checksum, epoch window 2000–2050, fallback Kepler.

Write report to `reports/a01.md` … `reports/a05.md`.
