# Static interference check

Run from `backend` with the dependencies in `shipyard/requirements-heavy.txt`.

```sh
python -m pytest -q tests/test_heavy_intersections.py
python -m shipyard.heavy_intersections --out intersections.json
python -m shipyard.heavy_intersections --vehicle shroud --out shroud.json
python -m shipyard.heavy_intersections --vehicle freight --state racks-8-off --state racks-9-off
```

The full run compares all mission poses with the original Drover and checks each freight unloading waypoint in local coordinates. A nonzero exit status flags invalid geometry or a new penetration. Inherited penetrations remain visible in the report.

## Reading the report

* `states` contains physical assemblies in model coordinates, including actual terrain in surface missions. The mutually exclusive, hidden, zero-mass stowed port is listed under `references`. Viewer cuts, group toggles and masks have no effect on the calculation.
* `shells` counts connected solids after instancing. A cavity stays with its enclosing solid. Each pair of disconnected members in a grouped mesh is eligible for testing, including members of the same part or copy.
* `candidates` counts pairs that survive a sweep of axis-aligned bounding boxes. A 64-bit solid Boolean measures intersection volume even in complete containment. `cached` counts results reused when both meshes and their relative pose match.
* `overlaps` lists every new penetration above 10⁻¹⁰ m³ (0.1 mm³), with zero-based copy and component indices, volume and centroid. A centroid may lie outside a ring-shaped intersection. `contacts` counts pairs within 10 nm or with residual Boolean volume at or below the threshold. `interface_contacts` groups those touches between vehicles, with the shrouds or with the site. These tolerances screen numerical noise. Mechanical clearances require separate margins.
* `inherited_pairs` gives counts and the largest example per original key pair. An unchanged pair can match directly by geometry and placement. When hardware changes, the check subtracts old overlap solids for that key pair in world coordinates. The remaining volume must fall below the reporting threshold. Python callers can use `Auditor.audit(parts, baseline=True)` followed by `audit` on that same instance for unabridged overlap rows.

## Surrounding armor

The `shroud` run checks every candidate pair involving an `sg-` component. Both sleeves, captive sliding doors, support rails and aft closures are checked against one another and the installed hardware. The broad phase can discard a part if its entire axial span, including all placements, misses the span of the shields. `shroud_placements` counts the shield hardware alone. `--vehicle carrier` includes the shields and removes the local landers from each orbital pose.

The orbital cases cover both doors shut (`both`), both half open (`parting`), either pair open independently (`release-crew`, `release-freight`) and all open (`exposed`). Each lander also moves 12 m beyond its berth in `depart-crew` or `depart-freight`. Further cases cover one occupied berth (`crew`, `freight`), vacant berths with outer doors open or shut (`empty`, `sealed`) and capture before and after closing the crew doors (`recover`, `redocked`).

The 50 shield placements comprise 240 connected solids, including two reinforcement webs on each door leaf. In 13 orbital poses the audit found 175,104 candidate pairs involving a shield. The only external contacts were the two aft outer annuli touching the carrier bumper. No lander touched its enclosure, and the two enclosures stayed separate.

A supplemental test with both vehicles docked set the crew and freight doors independently from 0% to 100% travel in 10% increments. All 121 combinations were clear of penetrations across 2,483,547 candidate pairs. To repeat the test, run this from `backend`.

```python
from itertools import product
from shipyard import heavy, heavy_intersections as ix

parts, dims = heavy.assembly("both")
fixed = [part for part in parts if not part.key.startswith("sg-")]
audit = ix.Auditor()
for i, j in product(range(11), repeat=2):
    panels = heavy.shroud.build(dims["port_z"], i / 10, j / 10)
    row = ix._summary(audit, fixed + panels, shroud_only=True)
    assert not row["invalid"] and not row["overlaps"], (i, j, row)
```

These checks address static fit. See `heavy_coverage` for the door sweep and geometric shielding checks. A grazing trajectory near the sleeve lip can bypass layers even with intact reinforcing webs. Debris penetration, fragment clouds, drive loads and impact survival remain unqualified.

## Findings and limits

Revision 1 passed all 25 mission states and 66 separate freight unloading waypoints with zero invalid solids and zero new penetrations above the reporting threshold. The closed two-lander assembly has 524 active part keys, 1,237 placements and 28,404 connected solids. Its 203,874 candidate pairs yielded 26,118 contacts and 71,020 inherited overlaps.

The original Drover at `f8d2c4ea` has 72,449 overlapping component pairs. The retained carrier has 71,020, including 68,256 between components of the same part key. The other 2,764 include the shelter floor intersecting its water layer by about 34.1 L per side, tank wall against insulation and tank frames inside the hydrogen volume. Pair volumes can double-count the same region. The collision check assigns no mass or shielding credit to these regions.

The audit exposed a seat cutting into the sanitation housing, a carrier adapter crossing the pressure skin and rack wheels cutting into the transition wedge during the final two transfers. Their revisions are checked against the actual meshes. The docking and grade regressions require contact at both ports, then at all eight crew and four freight pads.

Individual mesh checks cover topology, winding, collapsed faces and positive volume. Edge rays probe transverse self-crossings away from endpoints. Coplanar folds, joint load capacity, installation tolerances, elastic deformation and manufacturing variation require separate assessment. See `heavy_motion` for swept envelopes and plumes and `heavy_review.approach()` for axial docking.
