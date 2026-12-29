# Starship · Approach and collision guidance

**Goal** Design, implement and verify a pilot station inspired by The Expanse, an approach instrument that stays readable when the ship turns to brake, advance warnings and a suggested path through three-dimensional space. Advisory only. It must never issue commands, switch the primary camera, change flight state or modify navigation. Only live flight in Starship owns this overlay. No film assets or replica scenes.

Starting at a5f4e2f8 on feat/starship-pilot-guidance in /dev/shm/flightdeck, on top of Starship PR #188 cc3894d4, simulator main e753c774 and the integrated Pilot feature. Original and adjacent branches are read-only. Coordinator owns interfaces, integration and commits. Each lead dispatches exactly nine new GPT-6.3 Astra agents at Ultra, using model gpt-6.3-astra reasoning_effort ultra fork_turns none. The three leads are also new Ultra agents, for thirty total. No other delegation. All use the named Ultracook skill at /home/nomad/.codex/skills/ultracook/SKILL.md. Team members may write only assigned files and locked tracker entries. Make one concise started and one verified/handoff entry via docs/prompts/guidance/note GROUP 'ID | message'. Use index for interface issues only, contact coordinator. No commits, publishing or external messages. No changes in the original checkout or other worktrees.

Team | Lead and owners | Brief | Log
---|---|---|---
Flight dynamics | 01–10 | [Physics](physics-brief.md) | [Physics log](physics.md)
Pilot instrument | 11–20 | [Display](display-brief.md) | [Display log](display.md)
Evidence | 21–30 | [Verification](verification-brief.md) | [Verification log](verification.md)

## Shared contract 01

All paths relative to src/frontend/features/flight unless specified. Root creates courseTypes.ts now. It is the source of truth. Use read-only data, Mars-relative inertial XYZ metres, m/s and simulated seconds from the snapshot. Bodies are moving. Never confuse display scales with physical radii. Data unavailable or stale means the instrument should say so or hide, never assume safety. Controller calls 01 forecast with live flight and field, once per scheduled prediction, caches the result briefly. Display consumes via 11 and is updated per render. No new frame loops. Coasting and instantaneous held thrust predictions are estimates, not the planned autopilot trajectory. Draw an alternative only if the baseline would violate a guard and an independently propagated maneuver improves clearance without another conflict in the horizon. No predictions on impact. Ship and pilot remain untouched. Route and alert lifecycle and usability are release criteria. Root handles flightController.ts, pilotHud.ts/.css/.svg, host, all existing tests, warning text, settings and projected path in the main lens. 11 owns the separate course scope only. 01 owns physics and supplemental obstacles. 21 owns new end-to-end verification only.

## Environment

All work in /dev/shm/flightdeck, not default cwd. Read this file, assigned brief and log before working. Each command should use cd /dev/shm/flightdeck and export PATH=$HOME/.npm/_npx/f4985f1adc097c41/node_modules/.bin:$PATH TMPDIR=/dev/shm/crew-tmp npm_config_cache=/dev/shm/crew-tmp/npm. Root filesystem full. Only write in /dev/shm/flightdeck or /dev/shm/crew-tmp, with unique scratch names. Use existing node_modules. Node 22.23.2. Only named testers should run focused Vitest or Playwright, avoid repeated global runs. Root owns npm test, npm run typecheck, npm run test:types:ui, npm run build and final browser runs, with shared traces off.

2026-12-29T01:02:46Z | root → all | starting | Contract 01, Starship workspace on cc3894d4 + main e753c774 + Pilot. No remote changes.

2026-12-29T01:05:22Z | 11 | G02 see display.md. 01,05,11,12 request optional CoursePoint.referenceCentre for accelerated bodies, pending root decision.

2026-12-29T01:05:25Z | root → 01 11 12 | C02 approved | CoursePoint.referenceCentre optionally holds the absolute Mars-relative reference centre at the point time (metres). 01 fills both path arrays for the reported reference. Scope and lens use these values with a linear velocity fallback. See courseTypes.ts.

2026-12-29T01:05:43Z | 01 | C02 acknowledged | Will attach actual referenceCentre to all returned path points including physical impact and traffic.

2026-12-29T01:06:11Z | 11 | C02 acknowledged by projectors 11, 12, 13. Sampled relative motion, HOLD / COAST span and live bearing plus radial state.

2026-12-29T01:22:59Z | root → all | integrated | Reviewed all three group logs and integrated all 30 assignments on top of Starship #188 cc3894d4 and main e753c774. C02 complete. In addition to referenceCentre, samples carry mapCentre when a conflict differs from the navigation target. A regression test caught and fixed a four-metre error from using the live centre at the cached epoch. Paused manual steering invalidates powered advice. The chart opens Orbit and returns directly. Short displays give alerts priority.

2026-12-29T01:22:59Z | root → all | verified | At ce89d24e, npm test passed 4427 with 27 skipped. npm run typecheck, npm run test:types:ui and npm run build passed. 21 focused Chromium cases passed across the integration runs. One closed browser during initial clock test navigation passed on rerun with both hazard cases. Rechecked the production inward approach, alternate, map and 5 g flip after moving the velocity caption. Extreme warp can skip warnings. Weather and minor bodies remain outside this forecast. See ../../plans/2026-12-28-starship-course.md for screenshots and limits.
