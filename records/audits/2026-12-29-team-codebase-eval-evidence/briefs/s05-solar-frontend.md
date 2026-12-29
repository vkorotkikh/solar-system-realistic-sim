# Squad S05 — Solar frontend

Goal: Sun visuals, flares, magnetics, observation clients, clocks/frames.

Other owners: S06 solar backend, S09 sunController wiring.

## Assignments

- **A21** `src/frontend/features/solar/sunVisuals.ts`, `src/sunController.ts`, `solarFrame.ts`, `solarGeometryContract.ts`, `solarDisplayScale.ts` and related tests. Hunt limb darkening, pause clocks, Y-up vs Z-up.
- **A22** `solarFlares.ts`, `solarFlareArcade.ts`, `solarProminences.ts` and tests. Hunt CME lifetime, longitude mirror, pause.
- **A23** `solarMagnetics.ts`, `solarWind.ts`, `solarRotation.ts` and tests. Hunt harmonic Bθ, Parker polarity, units.
- **A24** `solarObservationTexture.ts`, `solarFeatureBlending.ts`, `solarPhysicsClient.ts`, `solarRealtimeClient.ts`, `solarDataStatus.ts` and tests. Hunt AIA jd, 429, abort races.
- **A25** `gravitationalWaves.ts` plus solar tests that claim physics (`sunVisuals.*.test.ts`, frame review tests). Hunt enabled-flag, strain, test honesty.

Write report to `reports/a21.md` … `reports/a25.md`.
