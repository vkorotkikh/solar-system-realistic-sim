# Pilot view · flight

Read [index](index.md) and [group log](flight.md) before work. All groups share the same mission and dependencies stated there. Start from /?flight=arsia and read src/frontend/features/flight, tests/browser/arsia-flight.spec.ts or related sources as needed. Current external views lack a pilot option. Support all five independently flyable craft. No extra simulation, unverified telemetry, or commands from an overlay. Use public, unclassified sources if researching current displays. Focus on flight, no weapon systems.

## Individual briefs
- 08 Frame math. Derive the attitude-locked first-person camera and clipping, scale and control restoration with test cases.
- 09 Orbital navigation. Define scientifically honest motion, horizon, roll and vertical reference and cues in orbit, transit, at poles, and impact.
- 10 Steering. Evaluate seated forward view vs helmet look-around, mouse, keyboard, touch, overlays and interaction conflicts.
- 11 Targeting for navigation. Specify target cue projection under roll, extreme angles, rear hemisphere, edge, arrival and target changes.
- 12 Power and warnings. Derive minimal truthful acceleration, propellant, phases, command, warnings from actual flight fields across modes.
- 13 Rendering. Evaluate HUD rendering options against the actual loop, camera, DOM and performance, propose a lean integration.
- 14 Lifecycle. Identify controller transitions, camera release, hidden overlays, concurrency and the compatibility path for #188 cc3894d4.

## First handoff
Own only your assigned research and your append to flight.md. No code or other file edits, no other agents, no commits, no browser or heavy test runs for now. Read current code or public evidence, brainstorm independently and recommend a specific concept, one tradeoff, at least one failure and a reproducible test with exact file, field or source references. Log a start and a concise handoff using ./note flight "ID → coordinator | status | message" from this directory. For cross-group proposals also use ./note index "unique-id | IDs affected | proposed change | see flight.md" and notify root. Return short, actionable findings. Follow the user preference for an immersive modern helmet display.
