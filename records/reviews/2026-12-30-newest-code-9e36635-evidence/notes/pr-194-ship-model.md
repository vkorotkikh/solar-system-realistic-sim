# PR 194: ship model of Scirocco (`backend/shipyard/Martian/assault-carrier/` without `goliath/`), head 3320e157

**Verdict: fix first, but it is small.** The new rooms, tanks, numbers and built pages hold up, and I found no blocker. Two things mislead: port and starboard are swapped in all texts, and one hit on a small new tank empties the whole ship.

Paths are relative to `backend/shipyard/Martian/assault-carrier/`; those starting with `src/` or `vitest` are relative to the root of the repository.

## Findings, worst first

1. **[important] [CONFIRMED, partly on main already] `README.md:636`, `deckTour.mjs:39`, `sectionLabels.mjs:69`, `viewer.mjs:134` and `:209`: port and starboard are swapped.**
   - The model has +Z to the bow and +Y up, so starboard is −X (forward × up). The texts call +X starboard.
   - The committed pictures show it. `views/freshwater.jpg` looks down on the spine with the bow to the right, so the upper tanks are on the port side. They are labelled "Starboard". `views/port.jpg` has the bow on the right, which is a ship's starboard side.
   - `README.md:636` and the railgun names are on main. This refit adds or changes about 40 more lines with these words: Port lift, "starboard" freight lift, W01 to W04, flight control "to port".
   - It clashes with PR 200, where `pilotTelemetry.ts:19` says "starboard is -X".
   - Smallest fix: leave the geometry, swap the words in one go (`side < 0` is starboard) and correct `README.md:636`.

2. **[important] [CONFIRMED, new effect] `README.md:459-461` against `src/frontend/features/flight/marsFlight.ts:232`: one hit on a nacelle buffer drains all eight tanks.**
   - "Drive 1", the first target in the damage drill, now also pierces buffer N01, which holds 1,142 t.
   - In the flight code that gives a leak of 348 kg/s. After one hour 1,254 t are gone, more than N01 ever held. After 25.5 hours all 31,972 t are gone. The same shot caused no leak before the refit.
   - The README says "Each tank loses its own share of the total flow when punctured". In the code all tanks always share one level ("Equalized tank manifold"). That rule is older, but the refit brings it to the default target.
   - Smallest fix: say in the README that all eight tanks share one open line. Better: limit the loss to what the punctured tank holds.

3. **[minor] [CONFIRMED] `trainerAccess.mjs:32`, `interior.mjs:333`: locks that lead nowhere.**
   - The new D07 trainer lock ends at an unbroken pressure wall (140 of 140 test rays blocked), with infirmary cabinets right behind it. `labelsTrainer.mjs:26` calls this "a sealed hatch".
   - The twelve Mosquito tubes end at the same solid wall. That is older.
   - No door or ladder leads into the flank galleries, spine, magazines, forward stores, repair depot or keel cooling. The README calls them "cutaway models", which is fair.
   - Fix: draw closed hatches in the wall, or call them dead ends.

4. **[minor] [CONFIRMED] `interior-review.md:29`: closed space on D09.** About 640 of 1,113 m² are walled off without a door (737 m² before the refit). The text names only 138 m².

5. **[minor] [CONFIRMED with the label code, not in a browser] `sectionLabels.mjs:93` and `:155`: labels overlap on an upright tablet.** In **Deck stack**, "CO₂ propellant" and "D19" overlap by 14 of D19's 34 px at 768 px width, and up to about 870 px. Fix: raise the limit of 680 to 880.

6. **[minor] [CONFIRMED] Some moves go unnoticed by the tests.** I put in 29 wrong dimensions and 24 were caught. Not caught: bank W01 moved 1 m, W01 on the other side, the damage zone of the aft spine magazine moved 8 m, and the labels "Spine magazines" (40 m) and "Repair depot" (17 m).

7. **[minor] [CONFIRMED, older] `medical.mjs:372` and `:427`:** in the infirmary, two wall cabinets stand inside each other on both sides (1.06 m³ each, x ±18.7, 170.6 m from the stern).

## 2026-12-30 findings rechecked

- Swapped side names: still there, and more of them (finding 1).
- Browser test list without `scirocco-boots`, `scirocco-part-damage` and `scirocco-yard-damage`: still there, now `README.md:730`.
- GitHub runs none of these Node tests (`vitest.config.ts:9`): still there. It now concerns 183 tests.

## Checked and fine

- **Geometry (own script, 111,224 solids):** no new tank, duct, lift, stair, store or machine really overlaps another. Only the trainer's support frames cut slightly into its own mock hull. Nothing sticks out of the hull or through a floor or pressure wall. On all 20 decks a person can walk from each of the three lifts to every room, except the closed parts of D09.
- **Numbers:** 4 × 6,851.2 t + 4 × 1,141.9 t = 31,972.4 t of CO₂, 120,027.4 t at departure, 550 berths used, 527,687 L of water, 60 + 48 + 10 reloads, 514 labels in 54 groups, thrust and power at 8 g. Labels, `layout.json`, READMEs, guide, gallery, PR text and `vehicles.ts` agree with the geometry.
- **Centre of mass:** yes, it moved, and the flight uses the new values. Metres from the stern:

| Load | Before | Now |
| --- | --- | --- |
| Full | 108.51 | 107.07 |
| Half | 109.51 | 109.10 |
| Empty | 114.23 | 114.61 |

- **Damage:** all 9 presets and 24 aimed shots report the equipment that really lies on their path. Fresh water, side lifts, ready rooms, stores and cooling have no damage zone. The PR does not claim one.
- **Labels:** all 514 point at the equipment they name. All 46 label links and 53 README links lead to an existing view.
- **Tests:** 182 of 183 pass. The last one needs a browser build that is missing here.
- **Built pages:** `index.html`, `goliath.html`, `goliath-range.html` and `flight-physics.html` are byte-identical to my rebuild. `scirocco.glb` has the same geometry. Only the last digit of a colour value differs, because of another Node version. Its test compares it with the live model.
- **Viewer in Chromium:** 10 views at 1440, 1280, 1100, 1024 and 390 px: no page errors, no overlapping labels (one touches the scale bar at 1280 and 1440 px). Phones get a list with one label at a time. The committed cutaway and freshwater pictures match the live page.
- **Size:** `index.html` 1.13 → 1.28 MB, GLB 8.69 → 9.18 MB. 19 new pictures take 4.8 MB, 71 replaced ones 27.7 MB. The interior has 23 % more triangles (2.87 million) and takes 145 MB of geometry memory instead of 117 MB.

## Not checked

- `previews.mjs` and the phone test of `flight-physics.html`: no browser slot was free.
- Load time: this machine was overloaded (5.7 s to load, 24 s to the first cutaway), so those numbers say nothing.
- The other views in a browser. Their labels were checked by calculation only.
- Real phones and graphics cards.
