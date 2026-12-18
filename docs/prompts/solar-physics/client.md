# client

Implement strict small typed fetch client for schema in tracker. export type RadiationSnapshot and async function fetchSolarRadiation(origin:string,jdTdb:number,mu:number,signal:AbortSignal):Promise<RadiationSnapshot>. Use existing backend origin conventions, validate schema, finite nonnegative ranges, epoch and mu match, verify attenuation and physically valid relationships. No silent fallbacks. Support cancellation and bounded response. Coordinate panel and parent.

Own src/frontend/features/solar/solarRadiationClient.ts and matching test. Other owners, project rules, commands and shared interface are in [the tracker](tracker.md). Begin and finish with a locked append to /home/nomad/ai/projects/worktrees/solar-physics-20261218/docs/prompts/solar-physics/tracker.md. Work only in /home/nomad/ai/projects/worktrees/solar-physics-20261218. Send parent paths and proof with limitations. No staging or committing.
