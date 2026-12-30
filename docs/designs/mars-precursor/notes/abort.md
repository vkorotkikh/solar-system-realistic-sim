# Can either battery fail during unloading?

**Yes, under the assumed load schedule.** Start with two equally loaded packs at 42 kWh usable each. Credit no sunlight. Let h count Earth hours from touchdown and N(h) be cumulative nonessential energy in kWh. Spread 6 kWh of startup over hours 2–14, 2.5 of hoisting over 14–24, 10 of robot work over 24–28 and 4.8 of controls over 24–72.

Each pack holds 42 − [0.5h + N(h)]/2 kWh. While both work, each must retain at least max(12, 1 + 0.5 × (72 − h)) kWh. On either failure, immediately shed nonessential loads. Release the 12 kWh floor. Allow 1 kWh for shutdown plus 0.5 kWh per remaining hour for the core.

Both margins change linearly between hours 0, 2, 14, 24, 28, 50 and 72. Hour 50 marks the reserve crossover. Checking those endpoints covers every failure instant.

- With both packs healthy, each finishes at 12.35 kWh, only **0.35 kWh above its floor**.
- The worst failure occurs at hour 28. The surviving pack holds 25.55 kWh and needs 23 kWh, leaving **2.55 kWh**.

The constant core limits are approximately 509.72 W for normal reserves and 543.97 W for survival alone. A 510 W core leaves only 11.99 kWh per healthy pack. At 550 W, failure at hour 28 leaves a 0.35 kWh deficit. These are energy calculations. Test with actual hoist timing, heater loads, pack imbalance and switching transients.
