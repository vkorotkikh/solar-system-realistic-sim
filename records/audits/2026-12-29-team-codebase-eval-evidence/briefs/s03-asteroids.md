# Squad S03 — Asteroids

Goal: belt generation, catalog load, GPU display, Phase 1 integrity.

Other owners: S01 orbit math, S09 main.ts wiring.

## Assignments

- **A11** `src/sim/asteroidBelt.ts`, `src/data/namedAsteroidOrbits.ts`. Hunt named-body elements, PRNG, periods.
- **A12** `src/data/asteroidCatalogLoader.ts`, `src/sim/phase1AsteroidCatalog.ts`, `src/sim/sha256.ts` and tests. Hunt checksum fail-open, NaN substitution, cache pairing.
- **A13** `src/frontend/features/asteroids/beltRenderer.ts`, `beltDensityBand.ts`, `startupBelt.ts`, `catalogSourceStatus.ts`. Hunt vertex colors, JD float32, catalog vs procedural swap.
- **A14** GPU/orbit shaders and `scripts/verify-asteroid-gpu.mjs`, `scripts/verify-asteroid-residuals.mjs`. Hunt instancing, period=0, perturbation formula.
- **A15** asteroid scripts: `scripts/asteroid/*`, `scripts/build_asteroid_phase1_dataset.py`, related tests. Hunt writer/reader mismatch, path escape.

Write report to `reports/a11.md` … `reports/a15.md`.
