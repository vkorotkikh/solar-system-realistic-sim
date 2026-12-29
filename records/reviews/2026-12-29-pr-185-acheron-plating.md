---
title: Acheron's plating
date: 2026-12-29
target: bd78e2a
status: final
---

# Acheron's plating

Pull request 185 now gives Acheron the plates of Hyperion, the newer ship. The size and pattern of the tiles, the paint and the red orange courses with dark straps all follow Hyperion's. Her shape, engines, weapons and fittings have not moved.

This also corrects the [record of 28 December](2026-12-28-pr-185-acheron-hull-revision.md). It said that the plates show no fasteners. The surface pattern in the 3D viewer and in flight still drew small screw heads at some corners. They are gone now.

## Before and after

Both sides of each pair use the same camera. The before pictures show commit `38d71a0`.

### Whole ship

| Before | After |
| --- | --- |
| ![Acheron before, from ahead and above: wide plain orange bands on the bow and superstructure, and separate orange tiles along the hull](2026-12-29-pr-185-acheron-plating-evidence/before-quarter.jpg) | ![Acheron after, from the same side: even dark gray plates in staggered rows, with orange courses along the hull, the bow and the raised superstructure](2026-12-29-pr-185-acheron-plating-evidence/after-quarter.jpg) |

### From above

| Before | After |
| --- | --- |
| ![Acheron before, from above with the bow to the right](2026-12-29-pr-185-acheron-plating-evidence/before-plan.jpg) | ![Acheron after, from above with the bow to the right: an orange course runs along each side of the bow and the superstructure](2026-12-29-pr-185-acheron-plating-evidence/after-plan.jpg) |

### Wing and keel

| Before | After |
| --- | --- |
| ![The port wing and keel before: a row of separate orange tiles beside shield panels](2026-12-29-pr-185-acheron-plating-evidence/before-wings.jpg) | ![The port wing and keel after: one orange course with dark straps runs along the corner of the keel above the wing](2026-12-29-pr-185-acheron-plating-evidence/after-wings.jpg) |

### Dorsal turrets

| Before | After |
| --- | --- |
| ![The dorsal turrets before, on a superstructure with a plain orange band](2026-12-29-pr-185-acheron-plating-evidence/before-battery.jpg) | ![The dorsal turrets after: the band on the superstructure is cut into plates by dark straps](2026-12-29-pr-185-acheron-plating-evidence/after-battery.jpg) |

## Beside Hyperion

![The same corner plating on three ships at one scale: Hyperion on top, then Pavonis, then Acheron with a narrower orange course](2026-12-29-pr-185-acheron-plating-evidence/after-plates.jpg)

One scale, seen square on to the corner of the keel. Hyperion's course is 12.2 m wide and Pavonis's 9.2 m. Acheron's is 9.2 m wide below and 5.4 m above, because her superstructure stands on the inner half of the upper corner. The straps sit 5.7 m apart, and Hyperion's 5.6 m.

## What changed

- **Tiles:** the surface pattern repeats every 32 by 40 m, as on Hyperion. It was the older ships' pattern, at 26 by 32 m.
- **Paint:** Hyperion's grays and red orange replace the lighter and brighter ones.
- **Courses:** they run along the corners of the keel, both halves of the bow, the rim of the superstructure, the lower spine and the casings of the four corner engines.
- **Light hull:** the courses and the gray plates beside them close the strip of shield panels along the corners of the keel. Equipment, cables and pipes stay on the wing roots, the walls under the superstructure, the engines and between the jaws.

## Checks

| Check | Result |
| --- | --- |
| Ship tests at `bd78e2a` | 22 pass |
| Flight tests at `bd78e2a` | 224 pass |
| Type checks and production build | Pass |
| Turret arcs | Unchanged: 336°, 360° and 360° |
| Points of the interior outside the hull | None |
| Enclosed volume | 0.1% larger |

## How these pictures were made

They are ray traced from the ship's model and the surface pattern that the viewer uses, from the viewer's camera positions. They are not screenshots. [SHA256SUMS](2026-12-29-pr-185-acheron-plating-evidence/SHA256SUMS) lists a checksum for every picture.

## Not checked

- The live 3D viewer was not opened in a real browser. `previews.mjs`, `profiles.mjs` and `compare.mjs` were not run.
- The simulation still flies Acheron on her earlier figures, for four engines and the old hull.
