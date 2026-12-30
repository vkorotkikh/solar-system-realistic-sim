# Local survey from a movable depot

Use wheels to open routes. Save rotorcraft for seeing past ridges, checking berm gaps and inspecting inaccessible approaches. Keep them clear of arrays, machinery and landing operations. Begin with one short rover loop and recover it before committing another unit.

## First pair, four identical pallets

| Scout | Pair count | Packed kg each | Case dimensions in m | Task |
|---|---:|---:|---|---|
| Tiny rover | 16 | 20 | 0.8 × 0.6 × 0.4 | Stereo terrain strips, wheel slip |
| Probe rover | 8 | 80 | 1.2 × 0.9 × 0.8 | Rut depth, permitted soil tests |
| Coaxial flyer | 24 | 20 | 1.4 × 0.55 × 0.6 | Oblique images, no freight |

Allow **1,440 kg** including restraints, charge hardware and cases. Each lane gets one **360 kg pallet**. Put a row of two probe rovers beside two stacks of two tiny rovers. Arrange six flyers above in two columns of three with blades aligned lengthwise. Verify tray access around the 2.8 × 1.65 × 1.4 m stack. [JPL’s 10.5 kg Sojourner](https://www-robotics.jpl.nasa.gov/what-we-do/flight-projects/pathfinder/) gives scale for a tiny rover.

## One survey shift per clear sol

Assume four tiny and two probe rovers each drive for one hour within a two-hour shift. At 0.01 and 0.02 m/s respectively, out-and-back radii reach 18 and 36 m. Save stereo pairs every metre. On cleared terrain, each probe checks four points 9 m apart for ten minutes each. Eight readings screen weak patches. Heavy routes still need loaded proof runs. Retrace on persistent slip or when predicted return plus 30% battery reserve consumes remaining energy. Stop and request retrieval if localization fails. Move the chargers forward by hauler only after route verification.

Fly two separate sorties from marked ground. At 3 m/s, budget 30 s to fly 45 m out and back, 30 s for ascent and landing, and 30 s contingency. [Ingenuity’s design figures](https://science.nasa.gov/mission/mars-2020-perseverance/ingenuity-mars-helicopter/) give 1.8 kg airborne and 350 W × 90 s = 8.75 Wh. Prove lift margin, autonomous recovery and battery discharge first. Ingenuity’s [battery](https://www.nasa.gov/wp-content/uploads/2024/01/battery-system-design-testing-and-operation-for-the-mars-perseverance-rover-and-ingenuity-helicopter.pdf#page=18) allowed high-rate discharge at 10–25 °C. [Flight 72](https://www.nasa.gov/missions/mars-2020-perseverance/ingenuity-helicopter/nasa-performs-first-aircraft-accident-investigation-on-another-world/) likely lost visual tracking over sand. Keep flyers grounded in dust, gusts or featureless terrain. Divert early to surveyed flats if tracking degrades.

Assume 20 and 80 W average per rover. Recharge needs (480 + 17.5) Wh ÷ 0.80 ≈ 622 Wh. Allocate **0.63 kWh** (250 W for 2.5 h, rounded up), plus heating, standby, retrieval and depot transport. At just 1 W continuous per scout, 48 units add 1.18 kWh/sol. Test cold storage before scaling.
