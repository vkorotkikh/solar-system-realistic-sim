# transfer

Research and implement conservative direct surface transmission bounds for Earth and Mars vs airless Moon in bands 0.1–0.8 nm and 10–91.2 nm. Source opacity bounds at hardest photons and atmospheric columns, distinguish negligible from exact zero, no fake precision. API surface_flux(body: str, band: str, normal_w_m2: float, mu: float=1.0) -> dict keys upper_w_m2 float, kind str ('upper_bound' or 'airless'), transmission_upper float. Earth/Mars/Moon lowercase, bands 'xray','euv'. Specify attenuation vs projection and any numerical floor, day/night boundaries. Cite strong references, test at mu -1,0,0.5,1. Coordinate opacity research.

Own backend/sim/solar_transmission.py plus new tests. Other owners, project rules, commands and shared interface are in [the tracker](tracker.md). Begin and finish with a locked append to docs/prompts/solar-physics/tracker.md. Work only in the assigned checkout. Send parent paths and proof with limitations. No staging or committing.
