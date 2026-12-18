# orbits

Return heliocentric Earth, Moon and Mars distances at reception JDTDB using suitable existing offline orbital data/routines or documented validated low-order orbital model. API receiver_distance_au(body: str, jd_tdb: float)->float, lowercase earth,moon,mars. No downloads at runtime. Include actual lunar offset, test against independent pinned vectors across operating interval 1990–2050 plus finite/unsupported. Explain accuracy. Parent handles retarded time.

Own backend/sim/solar_receiver.py plus focused tests. Other owners, project rules, commands and shared interface are in [the tracker](tracker.md). Begin and finish with a locked append to /home/nomad/ai/projects/worktrees/solar-physics-20261218/docs/prompts/solar-physics/tracker.md. Work only in /home/nomad/ai/projects/worktrees/solar-physics-20261218. Send parent paths and proof with limitations. No staging or committing.
