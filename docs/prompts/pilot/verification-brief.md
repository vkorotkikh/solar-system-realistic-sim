# Pilot view · verification

Read [index](index.md) and [group log](verification.md) before work. All groups share the same mission and dependencies stated there. Start from /?flight=arsia and read src/frontend/features/flight, tests/browser/arsia-flight.spec.ts or related sources as needed. Current external views lack a pilot option. Support all five independently flyable craft. No extra simulation, unverified telemetry, or commands from an overlay. Use public, unclassified sources if researching current displays. Focus on flight, no weapon systems.

## Individual briefs
- 15 Independent safety review of control conflicts, pause, thrust, focus, boards, off-tab stale input and egress. Prioritize falsification scenarios.
- 16 Browser test strategy for pilot camera, visibility, hulls and regressions. Identify existing useful fixtures and minimal robust acceptance tests.
- 17 Independent visual QA. Design a simple qualitative and quantifiable visual rubric at Mars day/night, roll, open panels and phone.
- 18 Scientific review. Independently test the assumptions for starship forward, prograde, heading and reference frames. Find one deceiving case.
- 19 Product challenge. Compare three viable scope cuts with implementation cost and fun, identify one thing worth shipping beyond the obvious and one to omit.
- 20 Integration review. Investigate existing roadmap, #188 and current main for landing plan and risks. Identify real dependencies and verification checks.

## First handoff
Own only your assigned research and your append to verification.md. No code or other file edits, no other agents, no commits, no browser or heavy test runs for now. Read current code or public evidence, brainstorm independently and recommend a specific concept, one tradeoff, at least one failure and a reproducible test with exact file, field or source references. Log a start and a concise handoff using ./note verification "ID → coordinator | status | message" from this directory. For cross-group proposals also use ./note index "unique-id | IDs affected | proposed change | see verification.md" and notify root. Return short, actionable findings. Follow the user preference for an immersive modern helmet display.
