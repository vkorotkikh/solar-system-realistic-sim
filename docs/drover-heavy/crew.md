# D16 crew lander · staged revision

The model seats two pilots and fourteen passengers for both legs. Dispatch remains unavailable pending flight, entry and system qualification. No surface propellant production or additional flight is credited. Another descent needs a replacement landing base and entry system.

## Departure ledger

| Item | kg | Basis |
| --- | ---: | --- |
| Return hardware and onboard services | 9,099.87 | Mesh weights plus installed allowances including dedicated attitude gas |
| Occupants with worn flight suits | 2,080.00 | 16 × (85 + 45) |
| Carried ascent LOX and methane | 44,000.00 | Seven enclosed tanks |
| Landing base and medical lift | 7,191.62 | Mesh weights plus installed allowances |
| Descent LOX and methane | 34,000.00 | Sixteen enclosed tanks |
| Entry system | 6,140.49 | 12 kg/m² projected at 25 m diameter plus 250 kg |
| **Docked** | **102,511.98** | Calculated before rounding |

The two tank sets use a 3.6 oxygen-to-fuel mass ratio and 5% additional volume over liquid load. The landing pose retains 8% descent propellant and all ascent propellant. The redocked pose retains 1.5% ascent propellant for illustration. Flight estimates and uncertainty belong to the common mission analysis. All unsourced sizes and subsystem budgets are design assumptions.

## Crew and recovery

The pressure cabin is 6.48 m across opposite flats with 2.36 m headroom. The 78.48 m³ gross interior contains about 57.07 m³ of free volume after excluding the lock, equipment, empty locker interiors, chairs and occupants. This includes interstitial space. The sixteen overhead cells each have 0.274 m³ for a folded suit. Utility cassettes sit behind the seats. The hygiene recess occupies the spare facet between pilots.

The 350 kg medical lift extends 2.02 m over the fixed bridge, then lowers a 2.04 m deck to an 80 mm lip. An attendant loads from grade and rides separately. The guided litter moves through the outer door while the inner door is sealed. Close, clean and repressurize the lock before opening the inner door. The tests sweep a 2.00 × 0.80 × 0.90 m loaded envelope. In the cabin the litter can pivot upright before moving axially through the overhead port after docking. The displayed litter is empty. A casualty still needs transfer to one of the sixteen restraints for launch. Human handling, independent recovery, pressure seals, dust removal and dynamic lift loads need physical trials.

## Eight-hour independent limit per leg

Assumed loads give the following upper bounds on a single fresh charge. No overnight stay, failed-string endurance or independent surface habitat is credited.

| Resource | Assumptions | Hours |
| --- | --- | ---: |
| Batteries | 84 kWh × 80% usable at 6.5 kW | 10.34 |
| Expendable cooling | 140 kg at 2 MJ/kg, 8.4 kW | 9.26 |
| Oxygen | 24 kg at 0.05 kg/person/h | 30.00 |
| CO₂ removal | 12 kg at 0.063 kg/person/h | 11.90 |
| Drinking water | 64 kg at 0.25 kg/person/h | 16.00 |

A 2.26 × 1.00 × 2.10 m lock at 0.83 kg/m³ and assumed 95% gas recovery needs about 6.30 kg makeup over 32 single-person cycles. The budget carries 12 kg. A powered surface station must keep cryogens conditioned, verify both return fluids and the rendezvous window, recharge, replenish water and gases, service filters, cooling and waste, and shelter the party before launch. A separate depot option needs measured, reserved and transferable oxidizer and fuel with independent backup before dispatch.

## Mechanical limits

The roof mates at 9.11 m. The 5.423 m packed radius stays inside the 5.45 m approach envelope. The two entry halves must clear the legs axially before moving sideways. The geometry supports a 2.20 m drop followed by 6 m outward travel per half. Drag, impulse, heating and no-recontact remain unproven. Six ascent engines rise through a 3.05 m radius well. At the displayed 7 m rise even the nominal exhaust cone reaches the disposable base. Blast, heating, ejecta, pressure loads, joint strength, plumbing and control transients need qualification.

From `backend`, run `python -m pytest -q tests/test_heavy_crew.py` and use the independent intersection and motion audits for combined geometry. The nine camera presets in `shipyard/heavy_crew.py` inspect the actual posed parts.
