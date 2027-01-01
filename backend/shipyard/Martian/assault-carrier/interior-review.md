# Scirocco interior study

The [25-deck refit](index.html#stack/D21) adds **2,463 m² of enclosed floor** without reducing propellant capacity. Five service decks fit between the CO₂ tanks and four existing decks extend into the spine. On D09, three new doors open up 443 m² of existing floor beside the armored command center.

In the [cutaway](index.html#section), stations run from the stern at 0 m to the bow at 265 m. Positive X points starboard and positive Y points dorsal. Multiply [drawing dimensions](scale.mjs) by 1.325 for metres. Add 28 m to [deck elevations](deckTour.mjs) to get stern stations.

| Enclosed floor | Area | Volume between slabs |
| --- | --- | --- |
| Original D01–D20 | 22,084.66 m² | 89,719 m³ |
| Five aft decks | +2,160.01 m² | +8,018 m³ |
| Four spine extensions | +302.78 m² | +1,138 m³ |
| **Total** | **24,547.45 m²** | **98,875 m³** |

The **11.15% gain** includes aisles, partitions and equipment footprints. Each original floor spans 1,129.41 m² inside the walls before deducting the 4 × 4 m lift opening. Six [D20 inspection wells](engineering.mjs) subtract another 183.57 m². Most decks have 3.76 m between slabs. D01 and D09 have 6.76 m. The survey excludes the raised watch platform, outer lift shafts and unpressurized stores.

## How did the new decks fit?

Each [main tank](index.html#section/tanks) moved 2.55 m diagonally outward. The four axes now lie at X ±14.244 m and Y ±11.660 m. Five hoops per tank carry paired shoes to the hull lining. Pipes over the lids connect to the original [D20](index.html#plan/D20) pump positions at X ±9 m and Y ±8 m.

Opposing hoops of radius 8.4535 m leave 11.5805 m across X and 6.413 m across Y. The [cross-shaped floors](aftHull.mjs) have clear arm widths of 10.50 m and 5.70 m. With 0.32 m walls, the margins per side are **220 mm across X and 36.5 mm across Y**. The tighter gap leaves no maintenance access and little room for deflection or manufacturing tolerances.

| Deck | Station | Clear height | Dorsal equipment | Ventral equipment |
| --- | --- | --- | --- | --- |
| [D21 Repair stores](index.html#plan/D21) | 107 m | 3.52 m | 42 hull patches | 20 shoring jacks |
| [D22 Filter stores](index.html#plan/D22) | 103 m | 3.76 m | 16 water cartridges | 30 air filter drawers |
| [D23 Power switching](index.html#plan/D23) | 99 m | 3.76 m | 6 transfer breakers | 6 feeder disconnects |
| [D24 Pump service](index.html#plan/D24) | 95 m | 3.76 m | 2 pump test stands | 6 spare impellers |
| [D25 Recovery](index.html#plan/D25) | 91 m | 3.76 m | 6 sealed return drums | 6 washdown sinks |

Each cross measures 39.36 × 5.70 + 10.50 × (27 − 5.70) ≈ 448 m², leaving **432 m² after the lift opening**. D21 has a separate 0.24 m roof ending at 110.76 m. This leaves 3 m for machinery below D20. All three lifts reach all five levels in Walk. Two cabinets on each level carry fire extinguishers and first aid supplies.

### How the hull carries the new equipment

The [flank section](index.html#section/flanks) shows the [internal girders](structure.mjs) between the pressure rooms and the armor. Four longitudinal members per side run from 78.84 to 227.90 m. Sixteen transverse ties and 15 diagonals brace each lower flank. Three outer stringers on each side reinforce the upper armor, lower flank and keel. The upper pair ends before the forward steering jets.

These are geometric checks. Hull stresses, joint strength under thrust and radiation shielding remain unverified.

### Fuel retained

The four blue mains span 79.5–111.3 m. Their 31.8 m cylinders of radius 8.28125 m hold 27,404.93 m³ of CO₂. Four [nacelle buffers](index.html#section/buffers) add 4,567.49 m³. At the simulator's 1 t/m³ loading this gives **31,972.42 t of propellant** for the drives and steering jets. Cutting 1 m from each main would cost 861.79 t in total. The four smaller orange-banded outboard vessels hold reactor deuterium, included in fixed mass.

## What replaced the central trunk?

The old orange rings braced a 13.515 m diameter power trunk between the tanks. Its straight jacket spanned 41.075 m and enclosed 5,893 m³. No simulated conductor rating required that size. The braces blocked the lift approaches.

The [two toroidal reactors](index.html#reactor) sit in the thrust frame at 30.475 and 49.025 m. Each winding envelope measures 15.9 m across with a 6.1 m central opening. The two 82.5 petawatt rings supply **165 PW** combined. At departure mass, 8 g draws 158.594 PW, or 79.297 PW per ring with equal sharing. Losing one ring halves drive output before other damage.

Follow the orange and blue [power feeds](index.html#section/power) from either ring to all four drives and both shoulder railgun mounts. The eight drive feeds each carry about 19.824 PW at that setting. The four gun feeds have no simulated firing load. Two ship feeds reach the D20 switchgear, with four branches to the dorsal cables at 81.5 m and the D23 breakers at 101 m.

The 18 [routes](powerFeeds.mjs) total 589.11 m. Round jackets occupy 48.12 m³. Bounding boxes around all parts, including bends and clamps, total 77.81 m³, excluding loads, switchgear, spine trays and access space. The [power budget](power-budget.md) explains how the missing voltage, conductor properties and loss limits prevent physical cable sizing.

## What changed in the spine?

The [two protected runs](index.html#section/cables) follow the dorsal liner from 79.5 to 222.6 m. Each tray measures 0.583 × 0.636 m. Including four short taps to the [light magazines](index.html#section/spine), they occupy **109 m³, or 2.23%** of the former gallery's 4,884 m³ envelope.

From [D14](index.html#plan/D14), [D15](index.html#plan/D15), [D18](index.html#plan/D18) or [D19](index.html#plan/D19), pass through a 2.40 m wide hatch into the spine. Each [extension](dorsalLayout.mjs) has a 3 × 11.68 m passage and a 6.72 × 6.05 m room with 18 sealed cases and a cable bench. The four rooms hold 72 cases in total.

## How does D09 serve its neighbors?

On the [D09 plan](index.html#plan/D09) at 158 m, flight control remains to port of the armored CIC. Three openings off the lift lobby serve command and give [D08 life support](index.html#plan/D08) and [D10 training](index.html#plan/D10) local backup air and water.

| Lobby entrance | Equipment | Floor in use |
| --- | --- | --- |
| Starboard at X +10.4 m | Communications and damage control desks, data racks | 137.90 m² |
| Port at X −12.8 m | Three potable water buffers, filters and booster pumps | 152.45 m² |
| Starboard at X +12.8 m | Three compressed air vessels, blowers and filter packs | 152.45 m² |

The L-shaped annex covers two surveyed rectangles of 7.10 × 15.60 m and 4.02 × 6.75 m. Each utility room takes in at least 16.79 × 9.08 m. Together these areas use **39.8% of D09's 1,113.41 m²**, including service aisles. D08 retains two primary treatment lines. Four [freshwater banks](index.html#section/water) at 120, 135, 151 and 167 m provide about 528,000 L in 16 straight bores. Flight omits water consumption.

## What sits under the tanks?

The finned stacks are [secondary heat exchangers](index.html#section/cooling). One pair of banks remains under the tanks at 99.4 m. Two pairs flank the Chariot transfers at 132.5 and 148.4 m. The last pair flanks the forward stores at 210.7 m. Eight pumps each serve three stacks on the keel circuit.

The [emergency batteries](index.html#section/reserve) occupy separate shoulder pockets outside the pressure rooms. The port cabinets serve D20 pumps at 116 m and D08 life support at 167 m. The starboard pair serves D13 boarding locks at 144 m and D01 avionics at 196 m. Each has six drawers, a power conditioner, a disconnect and a local feed. The simulation assigns no battery endurance or individual heat rejection rating to these fittings.

## What lies forward of the repair depot?

Follow the keel toward the bow. Two heavy frames separate the [repair depot](index.html#section/repairs) from the first [cargo racks](index.html#section/stores). The long opening between the rows carries a rail hoist. The [magazines](index.html#section/ammo) occupy a separate space above them.

| Station | Visible equipment |
| --- | --- |
| 189.5–197.8 m | Twelve skids with 48 hull patches opposite 24 telescoping shores |
| 198.8 and 201.4 m | Keel frames between the depot and the forward stores |
| 202.1–219.2 m | Four tiers of 12 strapped cargo cases, picking aisles and the hoist at 212.9 m |
| 221.0 m | Workshop benches, six rotary fixtures, diagnostic panels and tool drawers |
| 227.6–234.1 m | Two inspection drones on charging cradles and service cabinets |

Separate stores on [D19](index.html#plan/D19) include 48 pallet loads, 108 hand cases and ten cold lockers beside the freight lift. Six [Chariot ready rooms](index.html#section/ready) have another 120 cases below them. The hoists are static. The model does not simulate moving cargo between these spaces.

## Does a spare Chariot fit?

Yes. The [spare](index.html#section/spare) fits nose forward inside the gondola at stations 171–193 m. This puts its 8.83 m height across the 13.24 m depth of the guard and its 22 m length along the hull. The [fit study](reserve-fit.md) found at least 0.40 m between the airframe and guard, and 8.72 m between the airframe and [trainer](index.html#trainer/hull). A yard crane lowers the removable fairing plug, cradle and lander together. Only the three active boats can launch in flight.

The 300 t spare counts against the 88,000 t dry mass allowance. With 430 crew, 120 Marines, all three active boats and full CO₂ tanks, [departure mass](../../../../src/frontend/features/flight/vehicles.ts) remains 120,027.42 t.

## How does pressure isolation work?

The [damage drill](index.html#damage) divides the ship into **eight pressure zones and 79 sectors**. The zones cover D01–04, D05–07, D08–10, D11–13, D14–16, D17–19, D20–22 and D23–25. Every deck has three sectors, plus a fourth for each spine extension. Extra collars surround the three lift shafts at zone boundaries. Shutter tracks mark sector crossings. The aft boundary follows the cross, so a hit confined to a tank recess misses the pressure room.

Select **CO₂ tanks** and **Railgun**, leave **Auto-seal** on and press **Fire** once on an intact hull. The shot crosses two tanks and the D24 pump test stands. After 15 seconds the test sector has about **14% air** while the ship still reads **99%**. D23 and D25 retain full pressure.

Choose **Open sector** to share the leak with other open sectors in the same zone. **Seal sector** protects the neighbors while the damaged compartment keeps venting. Closing a sector before a blast reduces secondary blast damage to one quarter. A railgun shot can still penetrate it. Walk still allows passage.

The [pressure model](compartments.mjs) weights sector readings by gross volume within each deck and zone, using full deck heights including slabs and shafts. The ship gauge averages the 25 deck readings equally.
