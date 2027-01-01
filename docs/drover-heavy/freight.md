# F20 freight lander

The vehicle carries no people. The dry roof interface leaves the carrier pressure gate closed. Its physical opening through the roof clears a 1.56 m gauge. The 5.45 m vehicle fits a 5.2611 m approach radius. The unpressurized cargo lane opens on +x.

## What can reach the ground

The design fits **20,000 kg useful**. It requires **23,627.10 kg gross** at the surface including the handling system. A hard 20,000 kg gross limit leaves **16,372.90 kg useful** with unchanged containers and lift, by reducing the two machinery loads equally. That alternative requires rechecking flight trim. Under the current dispatch gates **0 kg is cleared for delivery**. See [flight](flight.md) and [independent review](flightaudit.md) for transport and entry constraints.

| Item | kg | Basis |
| --- | ---: | --- |
| Autonomous rover | 5,000 | Assembly allowances, empty bed |
| Two machines | 9,000 | 4,500 kg each |
| Consumables | 6,000 | 120 sealed 50 kg fills |
| Containers, pressure racks and integral drives | 2,291.15 | Solids and purchased hardware allowances |
| Powered lift and tracks overhead | 1,335.95 | Remain on lander |
| Remaining bus including 65 kg of service nitrogen | 11,387.15 | Excludes entry system and descent load |
| Disposable entry system | 4,811.59 | 12 kg/m² over 22 m disk plus 250 kg |
| Descent methalox | 22,000 | 3.5 oxidizer to fuel mass ratio |
| **Loaded** | **61,825.84** | 32,305.03 integrated from solid volumes and 29,520.81 allocated |

The dry figure of 19,825.84 kg includes packaging, lift, shield and service gas. The 8% residual illustration retains 1,760 kg of methalox. Ground mass is then 36,774.25 kg before offload and 14,483.10 kg on the legs after offload. Each diagonal pair of tanks has 13.717 m³ **per vessel**, filled to 7.505 m³ oxygen or 5.820 m³ methane. At assumed 280 kPa differential the 4 mm cylinders see 82.6 MPa hoop stress. At 100 kPa the 2 mm supply cans see 14.0 MPa. With a 1.5 proof multiplier the screens fit assumed 135 and 85 MPa limits. Each 131.25 L can holds two shaped bags totalling 109.59 L. End stresses, closures, insulation, slosh control and pressure tests remain open.

## Unloading and reaction loads

Use **Unload step by step** in the viewer. The 2.60 m aperture clears the 2.28 m lift. Its bridge extends 4.53 m before lowering 1.30 m. Four independently braked winches lower the cradle with the wheels locked, including a disabled rover. A disabled rover needs repair or a tug to clear the cradle afterwards. The operable rover drives straight to x = 16.9 m. The 2.82 m wheelbase spans the 0.40 m toe and its 70 mm drop on a 9.93° slope. The independent suspension has 90 mm travel. Allow a 5.05 m swept radius around the turn centre and turn before parking the racks.

With the lift locked flush against the sill, each 4,769.91 kg powered sled boards separately. Then ten racks come out sideways, travel down the lane and descend in batches of three, three, three and one. Each carries six cans. Ceiling of 120 bags divided by 36 bags per lift gives **four bag trips** and seven total loaded descents. The ball drives require 70 mm active stroke at the toe. Staging requires firm, level, clear ground and powered bogies. There is no external crane.

* The maximum hanging load is 5,463.64 kg. At 3.71 m/s², 1.5 times dynamic loading and 10% unequal sharing, the most loaded line sees 8.71 kN. Slow boarding raises the bound to 10.95 kN per line with 1.10 dynamic and 1.10 imbalance factors. Each winch is specified at 12 kN. Require a 15 kN sill lock in the rail assembly for the 10.71 kN leading axle load before the rear bogies board. The lock mechanism and synchronization remain unqualified.
* Two 180 × 300 mm hollow aluminium spars with 12 mm walls carry 134.04 kN·m in the conservative 1.5 load case. This places the hanging load on the outer pickups and remaining hoist mass at the tip. An assumed 120 MPa bending limit gives 210.69 kN·m combined. Require 55.85 kN retention across the 2.40 m overlap. At 70 GPa modulus the simple cantilever bound gives 49 mm deflection and 1.03° pitch including 10 mm levelling mismatch. Joint, brake, wire, actuator and deck qualification remain open.
* All 66 waypoints keep positive leg reactions with four equal vertical spring rates, 5° adverse grade plus 0.10 g lateral demand on both axes. The minimum tipping margin is 1.92 m during pickup of the second sled. Quasi-static peak pad pressure is 51.62 kPa. Halfway through rover extension the mass centre moves from x = −0.326 m to +0.084 m and the pitch moment shifts from −44.54 to +11.52 kN·m. Soil strength, traction, landing shock and wind remain unverified.

The split inflatable must clear the engines before ignition. Two breakaway sectors include the central shoe. Neither release impulse nor thermal performance is qualified. Sixteen transverse nitrogen jets are inhibited near the carrier and during unloading. Their clear 1.50 m geometric cones assume 15° half-angle. Main engine flexible joints, propellant routing and plume heating remain unqualified.

## Reproduce from backend

Run `python -m shipyard.heavy_freight` for the machine-readable lifting, ground balance and mass ledger. Run `python -m pytest -q tests/test_heavy_freight.py tests/test_heavy_rover.py tests/test_heavy_rigging.py` for focused checks. The independent modules `shipyard.heavy_motion` and `shipyard.heavy_intersections` check continuous travel and static solids respectively. All engineering limits here are design assumptions or calculations from them.
