# Squad S09 — App runtime

Goal: main loop, time/state, scene/bodies, camera/input, UI/labels/textures.

Other owners: S01 model, S05 sun, S10 workers/WS.

## Assignments

- **A41** `src/main.ts` (read in chunks), `frameLifecycle.ts`, `animationLoop.ts`, `runtimeLifetime.ts`, `runtimeConfig.ts`. Hunt dual loops, dispose, worker vs local fork.
- **A42** `stateStore.ts`, `timeController.ts` and their tests. Hunt JD UTC vs TDB, pause, warp clamp, Now control.
- **A43** `bodyManager.ts`, `sceneSetup.ts`, `rendererRecovery.ts`, `rendererWarmup.ts`, `localSystemRenderer.ts`, `nearbySystemsRenderer.ts`. Hunt scale, lights, nearby-system retained-but-disabled claims.
- **A44** `cameraController.ts`, `viewportCameraController.ts`, `camera/transitions.ts`, `inputHandler.ts`, `experimentController.ts`. Hunt clip planes, follow, NaN camera.
- **A45** `uiBindings.ts`, `labelSystem.ts`, `textureManager.ts`, `src/textures.ts`, `explorerController.ts`, `panelController.ts`, `bodyPickerPresentation.ts`, `sceneAnnotations.ts`, `index.html`. Hunt DOM/state desync, label scale, missing fallbacks.

Write report to `reports/a41.md` … `reports/a45.md`.
