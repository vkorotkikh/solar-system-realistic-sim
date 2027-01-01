# Scirocco power and cable budget

**The two [dorsal cable runs](index.html#section/cables) and their four magazine taps take 2.23% of the former gallery volume.** The largest loads bypass the spine. Each [reactor](index.html#reactor) feeds all four drives directly through the thrust frame. That leaves the center of the [tank bay](index.html#section/tanks) available for the lift and five service decks.

## Where the feeds go

The two rings sit 30.475 and 49.025 m from the stern. In the [power cutaway](index.html#section/power), follow orange from the aft ring and blue from the forward ring. Each drive receives two feeds at separate winding packs. The two feeds to each [railgun](index.html#railgun) enter the bearing 1.10 m apart.

The aft ring also supplies the port service line and the forward ring supplies starboard. Each line branches to a dorsal tray at 81.5 m and to the [D23 transfer breakers](index.html#plan/D23) at 101 m, then reaches a disconnect at 113 m under [D20](index.html#plan/D20).

| Destination | Runs | Jacket diameter | Combined length | Nominal volume |
| --- | ---: | ---: | ---: | ---: |
| Four drives | 8 | 0.46 m | 84.39 m | 14.03 m³ |
| Two railgun mounts | 4 | 0.28 m | 331.36 m | 20.40 m³ |
| D20 service lines | 2 | 0.32 m | 158.79 m | 12.77 m³ |
| Branches to dorsal trays | 2 | 0.22 m | 11.53 m | 0.44 m³ |
| Branches to D23 | 2 | 0.32 m | 15.87 m | 1.28 m³ |
| **Total** | **18** | | **601.94 m** | **48.91 m³** |

The [route model](powerFeeds.mjs) uses metres. For each straight segment, multiply its centerline length by π times the squared outer radius. The total uses unrounded values. The eight short drive runs, for example, contribute 4 × (9.182 + 11.917) × π × 0.23² ≈ 14.03 m³.

A more conservative estimate encloses each jacket, elbow, support band and disconnect in its own box aligned with the part. Summing these boxes counts overlaps and gives about **79.16 m³** for the whole table including fittings. For comparison, the former central trunk's straight jacket alone enclosed π × (13.515 / 2)² × 41.075 ≈ **5,893 m³** before its bands and tapered head. These estimates exclude the equipment at either end, local wiring inside the decks and clearance for maintenance.

## How the spine meets the 10% limit

The [hull scale](scale.mjs) is 265 / 200 = 1.325 metres per drawing unit. At revision `3320e157`, the gallery measured 5.4 × 5.4 × 72 drawing units, or **4,883.91 m³** after multiplying by 1.325³. Its 10% allowance is 488.39 m³.

- Each [covered tray](dorsalPlant.mjs) runs from 79.5 to 222.6 m, centered 3.869 m to either side of the ship axis. Together they occupy 2 × 0.583 × 0.636 × 143.1 ≈ 106.1195 m³.
- Four taps rise from the trays to the light magazines. Their bounding boxes add 4 × 0.583 × 1.802 × 0.689 ≈ 2.8954 m³, giving **109.01 m³** in total.
- Even reserving the full tap height along both trays gives 2 × 0.583 × 2.438 × 143.1 ≈ **406.79 m³**, or **8.33%**. Both estimates leave the space between the trays out of the cable budget. The [interior study](interior-review.md) accounts for usable floors separately.

## What the flight model can size

The [flight model](../../../../src/frontend/features/flight/vehicles.ts) rates each ring at 82.5 petawatts (PW), for **165 PW** combined. Try the [burn calculator](flight-physics.html#burn) with full tanks, all three launchable boats aboard, 8 g and zero elapsed time.

1. At 120,027,424 kg, initial thrust is 120,027,424 × 8 × 9.80665 ≈ 9.41654 GN.
2. The [thermal model](../../../../src/frontend/features/flight/thermal.ts) multiplies thrust by half the exhaust speed of 32,000,000 m/s. This gives 150.665 PW of jet power. Dividing by 0.95 efficiency and adding 10 MW for auxiliaries gives **158.594 PW**, or 96.12% of the combined rating. The fictional 10× propellant economy only changes tank depletion.
3. Equal sharing assigns 79.297 PW to each ring and **19.824 PW per drive feed** after removing the auxiliary load. The installed thrust rating of 9.6 GN would require 161.684 PW including auxiliaries. These calculations cover a straight burn. Steering and railgun firing are outside this budget.

The diameters above describe the cutaway. The simulator specifies no line voltage, conductor material, insulation, return path or allowable loss. For a sense of scale, even a hypothetical 1 GV supply would need 19.824 million amperes per drive feed. Using the entire 0.166 m² jacket section as conductor gives about 119 A/mm². Using half that area doubles the required current density. A transmission loss of just one part per million across the drive feeds would release 159 GW, compared with **375 MW** entering both simulated coolant loops at departure. The game assumes most conversion losses leave in the exhaust. It does not establish a feasible physical conductor size or cooling design.

## Loss of supply

The [damage model](damage.mjs) multiplies each ring's health by its feed's health, then averages the two results for each drive and gun. Loss of one ring leaves half the drive output before hull and drive damage. Losing both cuts thrust. Each service line has one source. The four short branches have no separate damage state. The game tracks power availability at the guns without assigning shot energy or recharge time.

Four [local battery cabinets](index.html#section/reserve) serve pump controls on D20, boarding locks on D13, life support on D08 and avionics on D01. Each has six drawers. The [keel heat exchangers](index.html#section/cooling) handle cooling. The simulation assigns no stored energy or duration to the batteries. A hypothetical 100 kW local load for 30 minutes would need 50 kWh of usable energy before allowing for conversion losses.

To reproduce the checks, run `node --test powerBudget.test.mjs` from this directory. The [tests](powerBudget.test.mjs) use the live flight equations, trace the feeds to their terminals and measure the cable meshes in metres.
