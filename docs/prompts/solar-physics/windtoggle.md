# windtoggle

Wire independent opt-in wind, off by default in both scales including Realistic. Read simState.showSolarWind === true, pass simState.julianDate as 6th argument of updateSolarWindLayer only when enabled. Hide safely immediately when off, honor reduced motion and pause, no interference with magnetic lines or scale changes, no leaked resources. Parent wires checkbox and sets simState. Test using existing fixtures. Check with windflow.

Own src/sunController.ts and new src/sunController.wind.test.ts only. Other owners, project rules, commands and shared interface are in [the tracker](tracker.md). Begin and finish with a locked append to /home/nomad/ai/projects/worktrees/solar-physics-20261218/docs/prompts/solar-physics/tracker.md. Work only in /home/nomad/ai/projects/worktrees/solar-physics-20261218. Send parent paths and proof with limitations. No staging or committing.
