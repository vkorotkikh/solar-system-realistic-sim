# Two insulated radio huts

Each tray carries a terminal on a **170 kg wheeled skid**, targeting 1.00 × 0.75 × 0.80 m folded. Allow 95 kg for radios, mast, pointing hardware and cables. Split the 75 kg hut estimate into 25 kg for shell, seals and insulation, 15 kg for heaters and a switchable radiator, and 35 kg for skid, restraints, jacks and anchors. Verify fit with the backup’s 0.60 m dish.

## Install without lifting

A hauler tows the skid clear, levels four feet on a 1 m square and drives captive screw anchors. Proof-load each anchor to 150 N with a jack and load cell. Relocate if any slips. Connect power through a shrouded socket. Keep the gasketed service door latched and vent through a dust filter. Interlock mast deployment until both outer doors open. A jam keeps it folded.

Using [NASA’s wind table](https://ntrs.nasa.gov/api/citations/20170006908/downloads/20170006908.pdf#page=35), assume 24 Pa at 45 m/s. A 0.5 m² antenna assembly with drag coefficient 1.25 at 2 m produces 30 N·m. Apply 60 N·m about each axis in weak soil with the skid offloaded to Mars weight. Require ≤0.25° foundation rotation. Check shell drag and stronger gusts separately.

## Dust storm procedure

Stop exposed work. Park the dish, lower the mast and close both outer doors before dust blocks the hinges. Confirm the latches and check filter pressure drop. A jam or closed antenna counts as lost contact. Preserve the [restart reserve](poweraudit.md), then inspect anchors, seals and pointing after the storm. Verify closure and reopening in blowing dust with the other tray disconnected. Return idle robots to their cases for storms. The [larger depots](../notes/shelters.md) travel with heavy freight.

## Heat only the electronics

Wrap a 35 × 25 × 20 cm core in 80 mm aerogel. Ignore waste heat. Across 90 K, assumed conductivity 0.010 W/(m·K) over 1.081 m² outer area gives 12.2 W, leaving 2.8 W for penetrations. [JPL’s prototype](https://doi.org/10.4271/951523) measured 0.0126 at −27 °C, implying 15.3 W before cables. Cycle each isolated hut in dusty CO₂. Hold −20 °C inside at −110 °C outside with ≤15 W heating. Verify transmitter cooling and autonomous restart after cold soak. Rewarming an assumed 10 kg core at 0.9 kJ/(kg·K) takes 0.225 kWh or 15 hours at 15 W before losses.
