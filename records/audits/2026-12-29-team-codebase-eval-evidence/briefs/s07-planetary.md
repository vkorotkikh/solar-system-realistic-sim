# Squad S07 — Planetary features

Goal: satellites, terrain/LOD, planet shaders, moons visuals.

Other owners: S02 catalog IDs, S09 bodyManager.

## Assignments

- **A31** `satellitePropagationCore.ts` and nodal/TLE tests. Hunt J2, TLE epoch, frames, km/AU.
- **A32** `satelliteSystem.ts`, `satellitePropagationWorker.ts` and satellite tests. Hunt main-thread vs worker (README says worker unused), Earth-only, pause/seek.
- **A33** `cloudDataPipeline.ts`, `terrainSynthesis.ts`, `quadtreeLOD.ts`. Hunt disabled-cloud claims vs live code, LOD cracks, body id `moon` vs catalog id.
- **A34** `planetShaders.ts`, `planetView.ts`, `planetSurfaceMaps.ts`, `outerWorlds.ts`, `outerRings.ts` and tests. Hunt lighting, rings, map keys.
- **A35** `moonTextureCatalog.ts`, `moonTexturePipeline.ts`, `moonScale.ts`, `moonRelief.ts`, `bodySpin.ts`, `moonPositionStatus.ts`. Hunt identity, scale, texture cancellation.

Write report to `reports/a31.md` … `reports/a35.md`.
