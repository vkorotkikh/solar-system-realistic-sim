# runtime — Runtime cost and recovery

Measure render cost for current and original surface and flare shaders on a reproducible local WebGL workload. Check for performance or resource regressions at close and distant zoom. Investigate expensive cases and show what is known versus uncertain. Do not optimize from a noisy result alone.

## Ownership

Read only. Isolated cacheDir inside /tmp/sun-team/runtime and port 5228 if using Vite. Use local synthetic state. No writes to product files.

## Evidence and handoff

Warm up, use multiple samples and a synchronization boundary, record setup, timings, and limits of SwiftShader. A compact JSON result in your scratch folder is welcome.

Read [the tracker](tracker.md) first for shared contracts, the defect reproduction and tests. Append findings there using the lock, including exact commands, measurements and remaining limits. Other owners are surface, arcade, events, plasma, disc, physics, field, integration, review. Send any blocking issue directly to the coordinator. Do not spawn additional agents.
