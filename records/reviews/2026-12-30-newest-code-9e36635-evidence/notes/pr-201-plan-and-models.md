# PR 201, substance: plan, numbers, models (head e276a8c8)

**Verdict: fix first.** The arithmetic is clean and the models match the stated sizes, but the first lander is about 4 t too heavy for its rocket and too wide for its nose cone, the survey rovers carry an undisclosed nuclear heat source, and the film breaks the plan's own safety gate. The fixes are mostly text and scene changes.

## Findings, worst first

Model files are in `backend/shipyard/Martian/precursor/`. Notes are in `docs/designs/mars-precursor/`.

1. **[important] [CONFIRMED] `transport/lightflight.md:7`, `Mars-precursor.md:70`, also in the PDF: the first lander, T1, is about 4 t too heavy for the rocket it is sized for.**
   - The plan needs 16.568 t leaving Earth. It says Falcon Heavy's 16.8 t "leaves 232 kg on paper" and asks to verify later. That is SpaceX's headline web figure. I could not read its conditions.
   - NASA rates the expendable version at 14,935 kg for C3 0.264 km²/s², barely escaping Earth ([copy of a NASA launch quote, 28 March 2020](https://westeastspace.com/wp-content/uploads/2020/03/Perf_Quote_2020_03_28.pdf)). A paper quoting NASA's launcher query tool gives 11.88 t at C3 12 ([Table 1](https://arxiv.org/pdf/2305.03065)).
   - The plan's own Mars example needs C3 10.372, so about 12.3 t (my interpolation).
   - Fix: quote these figures, say T1 has no launcher yet, then shrink it or choose a bigger rocket.

2. **[important] [CONFIRMED] `survey.mjs:185` (used at 418): both R1 survey rovers carry a "Radioisotope generator and heat rejection fins".**
   - It is their only modelled power source. No plan page, note, README or panel mentions it. The plan speaks of nuclear only for later orbital tugs.
   - The rovers go to AP-1, chosen with "moderate ice evidence" (`notes/siting.md:7`). `notes/safetycase.md:9` requires ruling out that waste heat creates a Special Region (a place where Earth microbes could grow).
   - Because of the same kind of generator, NASA kept Curiosity away from sites known to have ice within 1 m of the surface ([fact sheet](https://solarsystem.nasa.gov/docs/MSL%20Plan%20Prot%20Fact%20Sheet%20ApprovedRev1%208-3-12.pdf)).
   - Fix: model solar panels, or state the choice with its heat, launch approval and ice limits.

3. **[important] [CONFIRMED] `sequence.mjs:14` and `144-153`, `catalogue.mjs:25-28`: "Make first contact" shows two technicians standing and a helicopter flying during the radio test.**
   - The plan's gate says the opposite: "all four bipeds and eight flyers parked" (`docs/designs/mars-robotic-precursor.md:21`), "latched and unpowered through radio checkout" (`transport/bipeds.md:3`).
   - The helicopter also flies 3 to 5 m from station P's mast, although `transport/fliers.md:7` keeps flights away from arrays and masts. Visible in `views/demo-6.jpg`.
   - Fix: build this shot from rovers, haulers and stations only.

4. **[important] [CONFIRMED] `catalogue.mjs:58-59`, `lander.mjs:154` and `589`: T1 cannot fit its heat shield or a rocket nose cone, even after "Stow hardware".**
   - Measured widths: feet 6.79 m (no state folds the legs), folded wings 4.84 m, folded lifts 4.53 m, deck 4.23 m. So it stays too wide even with folded legs. The panel says "Core diameter 4 m".
   - The NASA study behind T1 stows its shield at 4.0 m inside and 4.6 m outside. Falcon's payload envelope is 4.6 m ([user guide, August 2020](https://sky-brokers.com/wp-content/uploads/2025/08/Falcon-9-Users-Guide-August-2020.pdf)).
   - The plan only says to check this "in a full mockup" (`transport/t1cargo.md:32`). The model already answers it.
   - Fix: add a launch state with everything inside 4 m, or state the misfit beside the model.

5. **[minor] [CONFIRMED] `model.test.mjs:133`, `162`, `179`: the tests mostly check names, not facts.**
   - They can fail: renaming an antenna or removing a leg does it.
   - One copy had five engines instead of eight, flat solar strips, half-width cells, four-wheel haulers, a dish at one-fifth size and an invisible UHF antenna. It passed 10 of 10.
   - Wrong panel figures (2.80 m biped, 400 t orbital load) and wrong hut and tool masses also passed.
   - CI runs none of these tests, as for the other ship models already on main.
   - Fix: assert engine count, 8° tilt, 0.62 m height, wheel count and each row of the cargo table.

6. **[minor] [CONFIRMED] `catalogue.mjs:29`, `transport/topography.md:17`: the radio stations stand too close to T1.** The plan's example hides 11.3° of sky (hull 4 m above an antenna 20 m away). In the scene they stand 8.5 m and 9.3 m from a 7.1 m lander, which hides up to 34°. By the plan's own figures Earth may peak at only 25.2°, and orbiter passes were counted from 10°. T1's winter noon shadow is about 15 m long, and the arrays start 9.7 m from its centre. Fix: move them to 20 m, or say the scene is compressed.

7. **[minor] [CONFIRMED] `lander.mjs:343-367`, `hauler.mjs:374`: packed haulers have four wheels, unpacked ones six.** Packed micro rovers also have other wheels and spacing (0.488 m, then 0.568 m), though the comment says the wheelbase is retained.

8. **[minor] [CONFIRMED] `lander.mjs`, `laneLift`: both lifts open on the same side, 1 cm apart.** `transport/topography.md:13` requires "two independent exits". One boulder or crater could block both.

9. **[minor] [CONFIRMED] PR description, "All 33 GLB exports passed validation": true, but the repository holds no script, dependency or record for it.** Fix: commit the check.

10. **[minor] [CONFIRMED] Two leftovers.** `mars-robotic-precursor.md:59-93` still lists two review findings as "not fixed", although lines 11 and 25 fix them. The same 20 kg helicopter case is 0.47 m wide in `transport/fliers.md:3` and 0.55 m in `notes/scoutwing.md:11`. Three of the wider ones do not fit T1's 1.52 m tier.

## 2026-12-30 findings rechecked

None apply. PR 201 is new.

## Checked and fine

- **Numbers:** about 300 values recomputed, no wrong result. This covers the T1 table (1,130 and 2,260 kg, 240 kg spare, 2,720 of 3,000 kg), 12 spacecraft, 268 robots, 75.22 + 76.32 = 151.54 t, the rocket equation, tanker counts, tugs and packing.
- **Workbook:** all 235 formulas recalculated in LibreOffice, none differs. The PDF and its text edition agree.
- **Landing:** eight engines, 16 t entry, 10.4 m shield and 620 W match the NASA study. Its 3,667 kg of fuel is right at 320 s impulse. The animated descent needs about a third of the available thrust. It is faster than the study's profile (5.9 m/s at 14 m, against 1.5 m/s from 20 m), but the PR labels motion as illustrative.
- **Links and light:** relay gaps of 11.9 h and 7.1 h, no eight-minute pass at 20°, the X-band margin, light time, winter sunlight and battery budgets.
- **Models:** 34 states measured. Nothing sinks below or hovers above the ground, and no model has loose parts (tested to between 1 and 10 cm, by size). No machines overlap in the two field scenes or in the five film shots tested. Tray contents fit their tiers. The freighter lift clears the legs.
- **GLB:** 34 exports, 33 different, 0 errors and 0 warnings in the Khronos validator.
- **Tests:** 10 of 10 pass. All 187 local links in the plan exist.
- **Assumptions** are labelled as such. The plan correctly does not claim that ship-to-ship refuelling has flown.

## Not checked

- The download button in a real browser: about 40 jobs were waiting for the browser. I ran the PR's own export code in Node with stand-in textures.
- NASA's 15,841 kg launch mass: that table is an image in the source.
- NASA's exact Falcon Heavy figure at C3 10.372.

## How it was measured

About 300 values were recomputed with a separate script, and the workbook was recalculated and compared cell by cell. Sizes, ground contact, overlaps, loose parts, the sky blocked at the antennas and the wheel counts were measured on the page's own models in Node. Sabotaged copies show what the tests notice: a copy with six wrong facts passed all ten tests, and so did one with changed panel figures and masses. A renamed antenna and a lander with three legs were caught.
