# integration — Application replay

Confirm backend-driven changes in the actual app using the existing local payload and a deterministic controlled camera. Compare admitted backend vs procedural fallback, at least one activated CME, moving and paused, scale toggles and the absence of any four-way split. Report provenance, visual evidence and any residual issue at actual default settings.

## Ownership

Read only. Save scripts and PNGs in /tmp/sun-team/integration. Use Vite port 5229 with its own cacheDir. Use the controller and do not weaken frame or admission checks.

## Evidence and handoff

Adapt /tmp/sunchecks/replay.cjs with an isolated Vite server and ensure the clock and camera are actually controlled. Repeat with one simulated failure. Send direct paths to the coordinator.

Read [the tracker](tracker.md) first for shared contracts, the defect reproduction and tests. Append findings there using the lock, including exact commands, measurements and remaining limits. Other owners are surface, arcade, events, plasma, disc, physics, field, runtime, review. Send any blocking issue directly to the coordinator. Do not spawn additional agents.
