---
title: Pavonis hull revision
date: 2026-12-28
target: 571988c
status: final
---

# Pavonis hull revision

PR 186 redraws the hull of Pavonis. The wings are a tenth thicker at the armored front. Each has two launch bays that lift three missiles at a time, and an open frame behind them that holds twelve equipment pods. One small turret with a single gun stands above the hull and one below, each with its own ammunition bay. The two fixed bow rails and their shutters stay. Thin flush plates, about 30 cm thick with no visible fasteners, replace the heavy slabs. The twelve large wing cannons and the forward tube openings are gone.

## Whole ship

| Before | After |
| --- | --- |
| ![Pavonis from the port bow quarter, with large cannons standing on both wings, open trusses along the back and tube openings in the front of the wing](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-quarter.jpg) | ![Pavonis from the same side, with gray plates over the bow and wing fronts, an open frame behind the near wing and one small turret above the hull](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-quarter.jpg) |

Both pictures look from the same direction. The ship is larger in the after picture because it has no viewer bars around it.

## From above

| Before | After |
| --- | --- |
| ![Pavonis from above with the bow to the right, three cannons on the upper face of each wing and pipes and trusses along the hull](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-plan.jpg) | ![Pavonis from above at the same scale, with two closed launch bays outlined in orange on each wing, an open frame behind them and one small turret on the centerline](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-plan.jpg) |

The bay doors are closed in the after picture.

## Launch bays

| Before | After |
| --- | --- |
| ![Four round tube openings in the front of the port wing, seen from ahead](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-launchers.jpg) | ![Two open launch bays in the top of the port wing, each with three white missiles between its raised doors](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-launchers.jpg) |

The two views differ, because the launchers moved. The before picture looks aft into the front edge of the wing. The after picture looks down on its upper face.

## Stern

| Before | After |
| --- | --- |
| ![Pavonis from directly astern, with four lit drives, a flat round plug between them and cannons above and below each wing](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-stern.jpg) | ![Pavonis from directly astern, with four lit drives, a paneled round cap with an orange center and a deeper open frame on each side](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-stern.jpg) |

## Aft hull

| Before | After |
| --- | --- |
| ![The aft hull from above and behind, with open trusses and pipes running between the drives](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-aft-hull.jpg) | ![The aft hull from the same direction, with plates and rows of small panels between the drives and an open wing frame full of equipment](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-aft-hull.jpg) |

As in the first pair, the stern and aft hull are drawn larger in the after pictures.

## Beside Hyperion

| Before | After |
| --- | --- |
| ![Port profiles of Pavonis at 455 m and Hyperion at 563 m on one scale, with cannons along the wing of Pavonis](2026-12-28-pr-186-pavonis-hull-revision-evidence/before-comparison.jpg) | ![The same two profiles, with the new Pavonis hull and today's Hyperion, whose engine covers are rounded and sealed](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-comparison.jpg) |

Both ships in the after picture are drawn fresh at one scale, and both keep their lengths. Hyperion comes from the model on `main` at commit `4f7cbd5f`, with the sealed engine covers merged on December 27. The branch under this PR still holds an older Hyperion model. The ruler and lettering are carried over from the earlier picture.

## Turret

![Close-up of the small turret above the hull, with one gun between two long rails, a boxy housing behind it and flush gray plates around it](2026-12-28-pr-186-pavonis-hull-revision-evidence/after-turret.jpg)

The turret above the hull carries one gun, with its ammunition bay in the housing behind. This view is new, so it has no before picture.

## How these pictures were made

The before pictures are the repository's own captures from the offline viewer at commit `9b6e53a`. The bars and buttons in them belong to the viewer. The earlier comparison came from `compare.mjs` instead.

The after pictures are ray traced from the ship's model, using the offline viewer's camera positions. They are not screenshots. In the comparison, both ships are drawn this way. All the pictures are byte copies of the files in the repository, with their hashes in [SHA256SUMS](2026-12-28-pr-186-pavonis-hull-revision-evidence/SHA256SUMS).

This change builds on PR 185, which holds the shared hull modules. It leaves Acheron's model file as it was.

## Checks

| Check | Result |
| --- | --- |
| Ship tests at the target commit | 24 pass |
| Flight tests, before the comparison picture was redrawn | 224 pass |
| Full Vitest run, before Acheron's plumes were merged in | 4,141 pass, 27 skipped |
| Type checks and production build, before Acheron's plumes were merged in | Pass |

No flight figure changed. The simulated dry mass of 142,519 t is roughly 20,000 t below a volume estimate for the new hull. The model file `pavonis.glb` grew from 5.6 MB to 13 MB.

## Not checked

- The live 3D viewer was not opened in a real browser with this hull.
- `previews.mjs`, `profiles.mjs` and `compare.mjs` were not run. On this branch, `compare.mjs` would draw the older Hyperion.
- `views/fleet.jpg` and `views/flight.jpg` still show the earlier hulls.
