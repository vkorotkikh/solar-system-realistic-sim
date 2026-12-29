# Pilot view · design

Read [index](index.md) and [group log](design.md) before work. All groups share the same mission and dependencies stated there. Start from /?flight=arsia and read src/frontend/features/flight, tests/browser/arsia-flight.spec.ts or related sources as needed. Current external views lack a pilot option. Support all five independently flyable craft. No extra simulation, unverified telemetry, or commands from an overlay. Use public, unclassified sources if researching current displays. Focus on flight, no weapon systems.

## Individual briefs
- 01 Public helmet displays. Research current manufacturer or military sources on helmet-specific visual principles with links and limits, then propose a distinctive civilian space adaptation.
- 02 Information design. Compose a striking helmet graphic system, hierarchy, microtypography, colors and key measurements in two contrasting concepts.
- 03 Human factors. Research reputable public evidence for HUD clutter, contrast and attention. Propose actionable adaptations and tests with citations.
- 04 Art direction. Distill a distinctive sense of helmet depth and in-world ship character from the repository, avoiding panels and gimmicks.
- 05 Interaction narrative. Design the first 60 seconds at Mars and the discovery, entry and exit of pilot view. Include memorable alternatives.
- 06 Accessibility and small screens. Propose a clear mobile, landscape, zoomed and keyboard design, including agency and eye comfort.
- 07 Ship-specific experience. Identify distinctive truthful ship cues across the five hulls and scope an expansion beyond MVP.

## First handoff
Own only your assigned research and your append to design.md. No code or other file edits, no other agents, no commits, no browser or heavy test runs for now. Read current code or public evidence, brainstorm independently and recommend a specific concept, one tradeoff, at least one failure and a reproducible test with exact file, field or source references. Log a start and a concise handoff using ./note design "ID → coordinator | status | message" from this directory. For cross-group proposals also use ./note index "unique-id | IDs affected | proposed change | see design.md" and notify root. Return short, actionable findings. Follow the user preference for an immersive modern helmet display.
