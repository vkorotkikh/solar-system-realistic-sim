# arcade — Post-flare loops

Inspect the new 23-strand arcade for geometric or shader defects that produce distracting streaks or disconnections. Check close and distant, polar and oblique cases and the scaled shader tangents. Fix concrete geometry or projection errors and add focused tests where necessary. Keep web-facing colors and timing consistent.

## Ownership

Only src/frontend/features/solar/solarFlareArcade.ts and a new solarFlareArcade.test.ts beside it if needed. Coordinate any interface request with events and the coordinator first. Isolated Vite port 5222 if needed.

## Evidence and handoff

Run focused Vitest tests. Examine /tmp/sunchecks/final-arc.png. Check finite geometry, endpoint and width behavior and culling at both scales.

Read [the tracker](tracker.md) first for shared contracts, the defect reproduction and tests. Append findings there using the lock, including exact commands, measurements and remaining limits. Other owners are surface, events, plasma, disc, physics, field, runtime, integration, review. Send any blocking issue directly to the coordinator. Do not spawn additional agents.
