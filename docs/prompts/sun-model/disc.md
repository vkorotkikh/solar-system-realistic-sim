# disc — WebGL verification

Cross-check the new browser regression and improve its sensitivity where justified. Exercise actual compiled shader pixels for a rotated view with four launches and dim patches or bright faculae. Guard against false passes if a layer is missing, time is frozen or the silhouette splits. Retain the existing comparable metrics and stable fixture data. Keep the suite lightweight.

## Ownership

Only tests/browser/solar-disc.spec.ts and tests/browser/fixtures/solar-disc.ts. Use UI_TEST_PORT=5225, Vite default cache is reserved for you until you finish.

## Evidence and handoff

Run Chromium test and npm run test:types:ui. Report before/after and the exact measurements. Use a temporary intervention to confirm failure if helpful. Do not change production to fit tests.

Read [the tracker](tracker.md) first for shared contracts, the defect reproduction and tests. Append findings there using the lock, including exact commands, measurements and remaining limits. Other owners are surface, arcade, events, plasma, physics, field, runtime, integration, review. Send any blocking issue directly to the coordinator. Do not spawn additional agents.
