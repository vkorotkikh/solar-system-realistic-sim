# integrationqa

Implement end-to-end Chromium regression for the new app wind switch and on-demand radiation inspector, consistent with fixtures and browser guard. Validate default-off real scale, toggles, loading, synthetic/invalid/unavailable response, angle change and sunlight/night/Moon. Tracker contains contract. Parent supplies index.html and src/main.ts. Use temporary Playwright-managed ports 5367/5368 only when code ready. Report console/accessibility errors and stop test servers.

Own tests/browser/solar-radiation.spec.ts only. Other owners, project rules, commands and shared interface are in [the tracker](tracker.md). Begin and finish with a locked append to /home/nomad/ai/projects/worktrees/solar-physics-20261218/docs/prompts/solar-physics/tracker.md. Work only in /home/nomad/ai/projects/worktrees/solar-physics-20261218. Send parent paths and proof with limitations. No staging or committing.
