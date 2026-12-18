# spectrum

Implement physically defensible thermal bremsstrahlung spectral fractions for 0.1–0.8 nm soft X and 10–91.2 nm EUV, using SI Planck/thermal factors, stable in limits. API band_powers(temperature_k, free_free_w) -> dict keys xray_w, euv_w. Tests against independent integration, closure, invalid, extreme. Research reference formulas. Explain continuum excludes lines/instruments. Check compatibility with plasma.

Own backend/sim/solar_spectrum.py plus new test. Other owners, project rules, commands and shared interface are in [the tracker](tracker.md). Begin and finish with a locked append to /home/nomad/ai/projects/worktrees/solar-physics-20261218/docs/prompts/solar-physics/tracker.md. Work only in /home/nomad/ai/projects/worktrees/solar-physics-20261218. Send parent paths and proof with limitations. No staging or committing.
