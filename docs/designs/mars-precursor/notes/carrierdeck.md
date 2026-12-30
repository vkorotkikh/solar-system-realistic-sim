# Getting robots from the rocket to the ground

This compact fallback predates the [working heavy manifest](../freight/bigmanifest.md). Use the [tapered packing study](../freight/packing.md) for full loads.

Test **16 pallet positions per ship** against a dedicated carrier design. The [GO-LoW study, table 10](https://ntrs.nasa.gov/api/citations/20240003762/downloads/NIAC_2023_PhI_Knapp_GO_LoW.pdf#page=58) assumed 8 m diameter and 8 m before taper for Starship. [NASA tested a lunar elevator mockup](https://www.nasa.gov/image-article/nasa-astronauts-test-spacex-elevator-concept-for-artemis-lunar-lander/). Both Mars doors, hoists and surrounding structure still need design and qualification.

## Stowage and protection

Give each ship two lanes, each two pallets deep and four tiers high. At 3.10 × 2.35 × 1.90 m pitch the rack spans 6.20 × 4.70 × 7.60 m. Its 7.78 m diagonal leaves just 110 mm radial clearance inside an ideal 8 m cylinder. Check moving clearances, plumbing and hoist stowage in the vehicle model. Losing a tier leaves 12 positions. Radial interference requires a narrower rack and repacking. Charge fixed handling gear to dry mass.

Limit each pallet including removable restraints to **3.00 × 2.25 × 1.70 m and 3,000 kg**. Total box volume is 183.6 m³. Two movers occupy 2.90 × 2.20 × 1.30 m. A 2.5 t power pallet has 20% mass headroom. Weigh and balance every tier. An illustrative 6 g launch load gives 177 kN per full pallet before factors. Derive actual [coupled loads](https://standards.nasa.gov/standard/nasa/nasa-std-5002) through landing. Lock pallets to frames, isolate batteries behind propagation barriers, cover joints against dust and qualify unpowered cold storage and monitored restart.

## Two independent exits

Each lane gets separate power, controller, front lift, door, guided hoist, backup restraint, fail-safe brake and landing area. Empty each tier front then rear, bottom up, lowering upper pallets through the cleared front shaft. Lower the service and navigation kit first, then the power island. Drive robots off the leveled basket ramp. Slide ≤150 kg modules from each layer onto the hauler’s height-adjustable roller deck. Break empty restraints down for removal. Keep one lane free while clearing freight.

For 3 t plus a 500 kg basket, Mars static load is 13.0 kN. A 40 m descent dissipates 0.144 kWh. At 0.1 m/s allow 13.3 minutes round trip. The suspended load adds 91 kN·m static moment at 7 m radial offset. Budget one moving basket, 45 minutes and 1 kWh per cycle, 3 kW peak, plus 5 minutes and 0.05 kWh per cassette. Twenty take [four hauling shifts at 100 m or two at 50 m](servicers.md), including transfer time.

At 3° tilt, a 40 m free hang shifts 2.1 m relative to the hull. Test full load, dust, settlement, emergency arrest and a jammed first door. Release the other lane only after verifying clearance and stability. A lost lane strands eight positions. Hull deformation or unstable footing can disable both.
