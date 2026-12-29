# SUN-S2 — Spots, rotation, frames, scale

- **SUN05** sunspot umbra/penumbra/Wilson/faculae and `updateSunspotUniforms`. Tests: `sunVisuals.sunspots.test.ts`, `sunVisuals.reorder.test.ts`.
- **SUN06** `solarRotation.ts` vs shader Snodgrass vs mesh spin vs backend rotation. Tests: `solarRotation.test.ts`, `backend/tests/test_solar_rotation_profile.py`.
- **SUN07** `solarFrame.ts`, `solarGeometryContract.ts`, `sunVisuals.frames.test.ts`, `sunController.frameReview.test.ts`. Hunt Y-up vs Z-up.
- **SUN08** `solarDisplayScale.ts` and both realistic/display radii through Parker/CME/corona. Tests: `solarDisplayScale.test.ts`.
