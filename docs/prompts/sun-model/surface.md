# surface — Photosphere and zoom

Review the surface GLSL against the original shader, particularly cell seams, contrast, spatial aliasing, rotation, highlight clipping, and poles. Check the coefficients independently and examine existing renders. Give measured evidence of any regressions and a minimal proposed correction.

## Ownership

Read only. Send findings to the coordinator. Use /tmp/sun-team/surface for probes. Only use port 5221 with an isolated Vite cache if needed.

## Evidence and handoff

Check limb and granulation at close and full-disc distances, frozen and running. Review sunVisuals.granulation.test.ts and the WebGL fixture.

Read [the tracker](tracker.md) first for shared contracts, the defect reproduction and tests. Append findings there using the lock, including exact commands, measurements and remaining limits. Other owners are arcade, events, plasma, disc, physics, field, runtime, integration, review. Send any blocking issue directly to the coordinator. Do not spawn additional agents.
