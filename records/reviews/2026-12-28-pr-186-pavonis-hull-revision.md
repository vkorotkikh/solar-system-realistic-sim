---
title: Pavonis hull revision
date: 2026-12-28
target: 94b1ca3
status: final
---

# Pavonis hull revision

PR 186 redraws the hull of Pavonis. The wings are a tenth thicker at the armored front, where each has two launch bays that lift three missiles at a time. Behind the bays, a closed transfer hull crosses each wing to a docking collar on the beam, for moving ammunition and stores from ship to ship. From there an open frame carries radiators, cargo racks and closed modules, at the full 140 m span, back to the engine collars.

The whole hull wears the plate pattern of Hyperion at the same size in meters, with red orange courses along the corners of the keel. The plates are about 30 cm thick and show no fasteners. One small turret with a single gun stands above the hull and one below, each with its own ammunition bay. The two fixed bow rails and their shutters stay. The twelve large wing cannons and the forward tube openings are gone.

## Whole ship

| Before | After |
| --- | --- |
| ![Pavonis from the port bow quarter, with large cannons standing on both wings, open trusses along the back and tube openings in the front of the wing](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-quarter.jpg) | ![Pavonis from the same side, plated in dark gray tiles, with a red orange course along the hull, an eight-sided cargo port in the near wing and an open frame behind it](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-quarter.jpg) |

Both pictures look from the same direction. The ship is larger in the after picture because it has no viewer bars around it.

## From above

| Before | After |
| --- | --- |
| ![Pavonis from above with the bow to the right, three cannons on the upper face of each wing and pipes and trusses along the hull](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-plan.jpg) | ![Pavonis from above at the same scale. Each wing has two closed launch bays, then a cargo dock that sticks out past the edge, then an open frame at full width back to the engines](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-plan.jpg) |

The bay doors are closed in the after picture.

## Launch bays

| Before | After |
| --- | --- |
| ![Four round tube openings in the front of the port wing, seen from ahead](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-launchers.jpg) | ![Two open launch bays in the top of the port wing, each with three white missiles between its raised doors](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-launchers.jpg) |

The two views differ, because the launchers moved. The before picture looks aft into the front edge of the wing. The after picture looks down on its upper face.

## Cargo docks

![The port cargo dock with its collar run out and its doors open. Pale containers stand in the lit eight-sided tunnel, between the open frame on the left and the armored wing front on the right](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-dock.jpg)

The transfer hull is 22 m long. Its collar is 20 m across, around a clear tunnel of 14 m. Stowed, it stands 6 m off the edge of the wing, and it runs out another 12 m. The dock is new, so it has no before picture.

![A slice across the ship at the cargo docks, seen from the bow. Containers stand in both wings and in the magazine between them](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-cargo.jpg)

## Plates

![Two strips at one scale with a 10 m bar. Above, Hyperion's red orange plates between dark straps. Below, the same on Pavonis, with escape pod covers set between the straps](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-plates.jpg)

Both strips look squarely at a corner of the hull. The tiles come from one surface pattern at one size, 32 by 40 m to a repeat. Pavonis leaves out its small fastener heads, because her plates hang on hidden rails. Her course is 9 m wide, not 12 m, because her corners are narrower.

## Stern

| Before | After |
| --- | --- |
| ![Pavonis from directly astern, with four lit drives, a flat round plug between them and cannons above and below each wing](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-stern.jpg) | ![Pavonis from directly astern, with four lit drives, a paneled round cap with an orange center and a wing of even width on each side](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-stern.jpg) |

## Aft hull

| Before | After |
| --- | --- |
| ![The aft hull from above and behind, with open trusses and pipes running between the drives](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-aft-hull.jpg) | ![The aft hull from the same direction, with tiled engine covers, rows of small panels between the drives and a deep open wing frame](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-aft-hull.jpg) |

As in the first pair, the stern and aft hull are drawn larger in the after pictures.

## Beside Hyperion

| Before | After |
| --- | --- |
| ![Port profiles of Pavonis at 455 m and Hyperion at 563 m on one scale, with cannons along the wing of Pavonis](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-comparison.jpg) | ![The same two profiles, with the new Pavonis hull and today's Hyperion. Both wear the same dark tiles and red orange courses](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-comparison.jpg) |

Both ships in the after picture are drawn fresh at one scale, and both keep their lengths. Hyperion comes from the model on `main` at commit `4f7cbd5f`, with the sealed engine covers merged on December 27. The branch under this PR still holds an older Hyperion model. The ruler and lettering are carried over from the earlier picture.

## Turret

![Close-up of the small turret above the hull, with one gun between two long rails, a boxy housing behind it and staggered gray tiles around it](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-turret.jpg)

The turret above the hull carries one gun, with its ammunition bay in the housing behind. This view is new, so it has no before picture.

## How these pictures were made

The before pictures are the repository's own captures from the offline viewer at commit `9b6e53a`. The bars and buttons in them belong to the viewer. The earlier comparison came from `compare.mjs` instead.

The after pictures are ray traced from the ship's model, using the offline viewer's camera positions. They are not screenshots. In the comparison, both ships are drawn this way. The picture of the plates was drawn for this page. All the others are byte copies of files in the repository. The hashes are in [SHA256SUMS](2026-12-28-pr-186-pavonis-hull-revision-evidence/SHA256SUMS).

This change builds on PR 185, which holds the shared hull modules. It leaves Acheron's model file as it was.

## Checks

| Check | Result |
| --- | --- |
| Ship tests at the target commit | 26 pass |
| Full Vitest run | 4,140 pass, 27 skipped, 1 failed. The failed file, `lazyMoonEphemerides.test.ts`, passes on its own (70 tests) |
| Type checks and production build | Pass |
| Steering jets, stowed, docked and with a supply ship alongside | No pack puts more than 0.3% of its exhaust on the ship |
| Turrets, bow rails and launch bays | Lines of fire clear, also with a supply ship alongside |
| Supply ship of 120 by 24 m on the port collar | Clears the wing frame and the armored front by 20 m and the engines by 50 m |
| Radiators | Engine panels keep 99.6% of their view of space. Panels on the wings gain 5% |

The supply ship is a stand-in for the check and is not in the repository. The roll jets in the wings moved, because the new docks lay in their exhaust.

No flight figure changed. By a rough estimate, the docks and the longer frames add 14,000 t, or 10% of the simulated dry mass of 142,519 t. The plausible range is 9,000 to 30,000 t. That estimate comes on top of an earlier one, which put the hull roughly 20,000 t above the simulated figure. The model file `pavonis.glb` grew from 5.6 MB to 14.4 MB.

## Not checked

- The live 3D viewer was not opened in a real browser with this hull.
- `previews.mjs`, `profiles.mjs` and `compare.mjs` were not run. On this branch, `compare.mjs` would draw the older Hyperion.
- `views/fleet.jpg` and `views/flight.jpg` still show the earlier hulls.
