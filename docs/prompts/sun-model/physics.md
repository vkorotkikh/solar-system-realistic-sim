# physics — Backend dynamics and cadence

Check the existing offline worker and M0 probes for accuracy. Verify the live-region counts, eruption gate semantics, event sampling calculation, epochs and uncertainties. Trace relevant backend validation, observational vs synthetic data and event delivery limits. Flag any discrepancy with reproducible numerical evidence. Distinguish this tree, origin/main and the separate M0 branch.

## Ownership

Read only, including other worktrees. Use /tmp/sun-team/physics for any probes. No external downloads. Use ~/.venvs/solar-sim/bin/python.

## Evidence and handoff

Use /tmp/sunchecks/physics-probe.py and hybrid.json, m0.json. Check event counts and model drivers against source, rerun calculations where useful. Provide a concise ranked list for the audit.

Read [the tracker](tracker.md) first for shared contracts, the defect reproduction and tests. Append findings there using the lock, including exact commands, measurements and remaining limits. Other owners are surface, arcade, events, plasma, disc, field, runtime, integration, review. Send any blocking issue directly to the coordinator. Do not spawn additional agents.
