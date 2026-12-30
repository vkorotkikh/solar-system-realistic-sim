# Braking a 319 t ship at Mars

**Adding 50 t to a 100 t load puts another 70.9 t through entry**, including 20.9 t of descent propellant. A booster discarded after Earth departure contributes zero braking thrust at Mars. For the same arrival trajectory and payload, it saves zero entry mass.

With 120 t dry, 5 t trapped and x tonnes of packaged freight, touchdown mass is 125 + x. Entry mass in tonnes is `m = (125 + x) exp[1200/(350 × 9.80665)]` for a 1.2 km/s descent allowance and 350 s specific impulse. Assume 400 m² reference area and drag coefficient 1.25. Effective drag area is then 500 m² and ballistic coefficient β = 1000m/500.

| Freight (t) | Entry (t) | β (kg/m²) | Entry at 1.8 km/s descent allowance (t) |
|---|---|---|---|
| 25 | 212.8 | 426 | 253.4 |
| 40 | 234.1 | 468 | 278.8 |
| 100 | 319.2 | 638 | 380.1 |
| 150 | 390.1 | 780 | 464.6 |
| 200 | 461.0 | 922 | 549.1 |

[JPL studied supersonic retropropulsion around β = 600 kg/m² and above](https://ntrs.nasa.gov/citations/20210008813). Treat 600 as a comparison point only. Matching it requires 532 m² of effective drag area at 100 t and 650 m² at 150 t.

At fixed speed and area, matching drag deceleration `ρV²/(2β)` after that increase requires 22% denser air. At unchanged nose radius, [Sutton–Graves convective heating](https://ntrs.nasa.gov/api/citations/20080013535/downloads/20080013535.pdf#page=4) scales as √ρ V³, implying 10.6% more local heat flux under those conditions. Peak heating and total exposure depend on trajectory.

For a vertical stop from 300 m/s over 4 km, ignoring drag, initial thrust for constant deceleration is `1000m × (3.71 + 300²/8000)` N using [Mars gravity](https://solarsystem.nasa.gov/mars-by-the-numbers/). That rises from 4.77 to 5.84 MN. Test ignition altitude, horizontal braking, thermal margins and divert reserves across density and wind extremes before committing freight.
