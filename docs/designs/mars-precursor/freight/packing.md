# Can the full shipment fit without a stretched vehicle?

Use [SpaceX’s March 2020 guide, Figure 4](https://www.spacex.com/media/starship_users_guide_v1.pdf#page=3) only as a launch envelope. It does not establish the cargo access or load limits of a Mars lander. Compare the [compact rack](../notes/carrierdeck.md) and [straight rack](unloader.md) separately.

## Below 6.60 m

On each side fit a service kit, two solar grids, one pair of movers, one scout lot and a depot. Each side carries 1.05 + 5.00 + 1.20 + 0.36 + 1.20 = 8.81 t. Put the service equipment at the first exit and a power kit immediately behind it. Three levels at 1.90 m pitch leave a 0.90 m transfer shelf above. The footprint spans 6.20 × 4.70 m with about 110 mm between each corner and the envelope, before services.

## Upper case grid

Use 0.55 × 0.52 × 0.75 m packages at pitches of 0.60, 0.56 and 0.84 m. Fit two independent banks above the cleared lower lanes. The 0.44 m center gap is for structure and wiring. It cannot pass the cases.

At top height z = 6.60 + 0.84 × level, take the guide radius at the next whole metre. Between stations 8 and 15 those radii are 4.00, 3.85, 3.68, 3.49, 3.27, 3.04, 2.78 and 2.51 m. Reduce by 0.25 m. For positive integers i and j count (0.60i)² + (0.56j + 0.22)² ≤ reduced radius squared. Multiply the count by four. This yields 96, 88, 76, 76, 68, 52, 52, 36, 32 and 32 cases. At 263 mm clearance there are 596 positions. At 300 mm there are 580. The estimate depends on these particular pitches and does not prove optimal packing.

| Upper package | Drone load | Utility load |
|---|---:|---:|
| Bulk at 115 kg | 480 | 420 |
| Repair kits at 120 kg | 20 | 20 |
| Structural modules at 100 kg | 0 | 60 |
| Panel trial at 100 kg | 0 | 10 |
| Soil test at 100 kg | 0 | 10 |
| Case count | 500 | 520 |
| Case mass | 57.60 t | 58.70 t |
| Total with lower levels | 75.22 t | 76.32 t |

Use 600 of 608 theoretical locations for planning. At full capacity each upper load must average 137.30 kg. At 30% mass growth, move 200 kg of accessories from each grid to the adjacent service kit before growth. The service pallet reaches 1.885 t, the power pallet 2.99 t. Bulk cases reach 149.5 kg. Repack spare kits into 22 cases across two banks to avoid 156 kg cases. Measure the actual volume, including shock mounts and thermal enclosures.

## Retrieval test

Clear tall loads through front hoists. Index retained cases one at a time downward onto independent shuttles. Carry them to the empty lift shafts, never through the central divider. Test that jammed columns cannot release uncontrolled loads. Drive through a full pack and unload cycle at tilt after vibration. Log maximum pallet load, egress clearance, center of gravity, column draw, cases stranded and all ground transfers. Reject the allocation on a single inaccessible critical tool or any unarrested descent. The internal frame, transfer gear, doors and fixed hoists must all fit the dry mass. Add mass and recalculate flight performance when measured.
