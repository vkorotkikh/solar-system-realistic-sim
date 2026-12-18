# review — Independent integration review

Review all changed Sun production files as an independent reviewer. Identify important defects the other streams might miss, especially startup and lifecycle, view-space transforms, data validity, API compatibility and temporal artifacts. Compare to HEAD. Check for scientific overclaims that would mislead the user. Propose minimal fixes with evidence.

## Ownership

Read only. Use /tmp/sun-team/review for any local probes. Avoid repeating the full suite or anyone else's render timing.

## Evidence and handoff

Report confirmed problems first with locations and a reproduction or failure argument. Identify residual risk even if clean. No speculative refactors.

Read [the tracker](tracker.md) first for shared contracts, the defect reproduction and tests. Append findings there using the lock, including exact commands, measurements and remaining limits. Other owners are surface, arcade, events, plasma, disc, physics, field, runtime, integration. Send any blocking issue directly to the coordinator. Do not spawn additional agents.
