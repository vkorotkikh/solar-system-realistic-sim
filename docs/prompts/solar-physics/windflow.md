# windflow

Implement physically timed radial ballistic tracer mode for the app. Extend updateSolarWindLayer with optional sixth argument jdTdb?: number. Omitted preserves existing illustrative API tests. Supplied uses deterministic samples, physical km/s in AU per simulation day with a stable domain independent of camera, launch lat/lon and constant inertial azimuth through a flight. Handle reverse/seek/pause, arm readmission, zoom and invalid state. Do not change the Parker lines. Coordinate with windtoggle. Test deterministic speed, camera invariance and non-spiraling parcel.

Own sunVisuals.ts and new wind tests in src/frontend/features/solar. Other owners, project rules, commands and shared interface are in [the tracker](tracker.md). Begin and finish with a locked append to docs/prompts/solar-physics/tracker.md. Work only in the assigned checkout. Send parent paths and proof with limitations. No staging or committing.
