# Drover Heavy transport shields

Each docked lander has its own fixed, full-length sleeve, an annular closure against the carrier and two sliding nose panels. In transit, four closed panels cover the exposed engines and feet. One berth can open while the other stays covered. All hardware stays on the carrier, including when both berths are empty.

## Section through a berth

Measure forward along +z from the mating plane. The two berth axes are at y = ±6 m. The crew sleeve reaches 9.56 m and the freight sleeve 5.90 m, each 450 mm past its vehicle. Let L denote that distance.

| Layer, outside first | Material | Thickness | Side radii in m | Door z from L in mm | Aft z in mm |
|---|---|---:|---:|---:|---:|
| Bumper | Aluminium | 2 mm | 5.618–5.620 | 148–150 | −62 to −60 |
| Blanket | Ceramic and aramid | 8 mm | 5.560–5.568 | 66–74 | −37 to −29 |
| Catch wall | Aluminium | 3 mm | 5.510–5.513 | 0–3 | −6 to −3 |

Five ring frames space the side layers. Aft annuli span radii 4.50–5.51 m, overlapping the permanent carrier bumper by 122 mm. Two concentric flanges tie the aft layers together. The door extends 60 mm beyond the sleeve rim. The front butt joints stagger across x = 0, +100 and −100 mm respectively. The model assumes flush closed joints and nominal contact geometry. Thermal distortion, manufacturing gaps, vent paths and seal design remain open.

At the front shoulder, two curved 2.2 mm aluminium webs per half-door extend between the catch plate and blanket at radii 5.53 and 5.64 m. The lower ribs terminate at the first web. Of 3,072 deliberately shallow rays around this edge, 2,700 pass through the inner sheet and a return while bypassing both the blanket and outer bumper. **Do not assume a full three-layer strike at the shoulder.** The 613,076 sampled geometric paths register no uncovered path with both doors shut. This finite test gives no penetration threshold, impact probability or radiation rating. See [impact assessment](impact.md).

## Retained mass

The sheets alone total 15.9 kg/m² using assumed aluminium and blanket densities of 2,700 and 300 kg/m³. Mesh volumes include the frames, flanges, ribs and moving returns. Eight drive and brake sets carry an allowance of 55 kg each including their local wiring, seals and encoders.

| Assembly | kg |
|---|---:|
| Fixed sleeves and collars | 10,650.11 |
| Four complete moving panels | 4,031.04 |
| Guides, supports and drives | 1,440.83 |
| **Combined, before ship harness allowance** | **16,121.99** |

The crew and freight installations respectively weigh 9,076.33 and 7,045.65 kg. The ship ledger adds 403.05 kg of wiring separately. Rounded totals use unrounded part masses.

## Deployment and sightlines

Each panel translates 5.82 m along x. Four shoes per panel run in opposed C rails on sleeve-mounted feet. The rails extend to x = ±8.30 m, the parked panels to ±11.50 m. The neighboring guides retain a 68 mm gap. The nearest parked shoe has 105 mm to the drive housing. A 128-sided inner wall gives a minimum clear radius of 5.50834 m, just 8.34 mm over the reserved 5.50 m cylinder. At 96% travel a panel still intrudes into that cylinder. Verify both open stops and brakes independently before authorizing axial motion. A jam inhibits release and capture. No ejection or forced passage is assumed.

All four 206 mm shoulder camera and lidar pupils and eight forward node apertures clear the added hardware along +z at both stops. At 14% simultaneous travel, moving load straps cover all four shoulder boresights. Six of eight node pupils clip at both 14% and 50% travel. The four shoulder axes clear again at 50%. Suspend optical guidance through door motion and reacquire at the stop. These tests do not establish off-axis field of view or a redundant tracking solution.

Keep propulsion inhibited in the sleeve. Use a guided, balanced separation push and confirm full vehicle clearance before enabling jets or closing the doors. The geometric model omits actuator internals, compliant bearings, thermal growth, flexure, plume recirculation and a recovery method for a damaged guide. Structural qualification and departure control remain open. See [flight review](flightaudit.md) and [intersection checks](intersections.md).

From the backend directory run `python -m pytest -q tests/test_heavy_shroud.py tests/test_heavy_coverage.py`, `python -m shipyard.heavy_coverage` and `python -m shipyard.heavy_intersections --vehicle shroud`.
