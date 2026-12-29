# Squad S04 — Kuiper belt

Goal: 12,000-primary Kuiper stack, binaries, backend Kuiper, build scripts.

Other owners: S01 math, S03 belt renderer, S10 backend.

## Assignments

- **A16** `src/sim/kuiperBelt.ts` and binary tests. Hunt mutual-orbit phase, barycenter composition, Neptune crossing.
- **A17** `src/sim/kuiperPopulation.ts`, `kuiperEphemeris.ts`, `kuiperPrimaries.ts`, `kuiperSizeDistribution.ts` and tests. Hunt counts, units, named vs statistical mix.
- **A18** frontend Kuiper: `kuiperBeltUpdater.ts`, `kuiperDensityBand.ts`, `kuiperUnresolved.ts`, `kuiperControls.ts` and tests. Hunt scale, LOD, stale JD.
- **A19** `backend/sim/kuiper.py`, `backend/sim/kuiper_subscription.py`, `backend/tests/test_kuiper_*.py`. Hunt velocity units, massless binaries, get_state contract.
- **A20** Kuiper data/scripts: `src/data/kuiperEphemeris.json`, `src/data/kuiperPrimaries.json`, `scripts/build-kuiper-*.mjs` and tests, `src/sim/kuiperBelt.horizons.test.ts`. Hunt fixture vs runtime drift.

Write report to `reports/a16.md` … `reports/a20.md`.
