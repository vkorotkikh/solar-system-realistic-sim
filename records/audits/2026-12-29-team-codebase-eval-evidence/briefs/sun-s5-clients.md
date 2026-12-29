# SUN-S5 — Clients, blending, controller

- **SUN17** `solarPhysicsClient.ts` + tests. Hunt timeout, 429, abort races, schema.
- **SUN18** `solarRealtimeClient.ts`, `solarObservationTexture.ts` + tests. Hunt AIA identity/jd, cache.
- **SUN19** `solarFeatureBlending.ts`, `solarDataStatus.ts` + tests, `sunVisuals.snapshotBlend.test.ts`.
- **SUN20** `sunController.ts` lifecycle: init/dispose, pause clocks, scale, force refresh. Tests: `sunController*.test.ts`.
