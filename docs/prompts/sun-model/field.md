# field — Observed-field survey

Independently evaluate GONG/PFSS, coronal holes, WSA wind linkage, AIA and magnetic frame/solar role in the current checkout. Review what changes in origin/main, compare the pasted background against code. Validate existing /tmp/sunchecks/gong-check.json evidence against retained inputs. Explain what the user can actually see and the minimum additional state needed for higher fidelity.

## Ownership

Read only. Use /tmp/sun-team/field for probes and ~/.venvs/solar-sim/bin/python. No live downloads or enabling observation gates.

## Evidence and handoff

Give file and function evidence and prioritize real limitations. Verify any seemingly conflicting results, especially observed vs synthetic data and wind rotation.

Read [the tracker](tracker.md) first for shared contracts, the defect reproduction and tests. Append findings there using the lock, including exact commands, measurements and remaining limits. Other owners are surface, arcade, events, plasma, disc, physics, runtime, integration, review. Send any blocking issue directly to the coordinator. Do not spawn additional agents.
