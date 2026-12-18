# events — Event timing and identity

Inspect SolarFlareManager and the change to the CME front for duplicate automatic launches, discontinuities when changing scale or time direction, event expiry, malformed features, cross-frame errors and resource ownership. Verify whether synchronized launches can still create a misleading artifact. Fix evidenced defects with tests. Keep automatic events bound to admitted data, preserve procedural fallback and existing four-slot and clock policy.

## Ownership

Only src/frontend/features/solar/solarFlares.ts and solarFlares.test.ts. Coordinate interfaces with arcade and the coordinator. No new scheduling or backend contract without a written agreement. Isolated port 5223.

## Evidence and handoff

Run solarFlares.test.ts and targeted relevant controller tests. Check repeated snapshots, source loss, pause, and the fixed-front versus rotating-roots distinction.

Read [the tracker](tracker.md) first for shared contracts, the defect reproduction and tests. Append findings there using the lock, including exact commands, measurements and remaining limits. Other owners are surface, arcade, plasma, disc, physics, field, runtime, integration, review. Send any blocking issue directly to the coordinator. Do not spawn additional agents.
