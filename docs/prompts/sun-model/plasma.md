# plasma — Coronal emission and trajectories

Trace density through normalized feature sets, interpolation, re-materialization, line opacity and particle colors. Independently check that changing only density changes both actual buffers or materials and leaves geometry unchanged. Cover zero-weight fade, invalid input and unsupported data. Add behavior-based tests for gaps, then report any implementation errors directly to the coordinator.

## Ownership

Only src/frontend/features/solar/sunVisuals.eruptionAppearance.test.ts or a sibling new sunVisuals.emission.test.ts. Coordinator owns the shared production code.

## Evidence and handoff

Run focused Vitest tests on real scene objects. Include controlled density values, mid-blend and low feature counts.

Read [the tracker](tracker.md) first for shared contracts, the defect reproduction and tests. Append findings there using the lock, including exact commands, measurements and remaining limits. Other owners are surface, arcade, events, disc, physics, field, runtime, integration, review. Send any blocking issue directly to the coordinator. Do not spawn additional agents.
