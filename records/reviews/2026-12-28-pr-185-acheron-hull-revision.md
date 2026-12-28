---
title: Acheron hull revision
date: 2026-12-28
target: 79a9b24
status: final
---

# Acheron hull revision

Pull request 185 rebuilds the outside of Acheron, one of the two older Martian battlecruisers. She now has a wide nose over a shorter lower jaw, six engines instead of four, four radiator wings, eighteen maneuvering thruster packs and thin armor plates with no visible fasteners. Pavonis is unchanged. The before pictures come from commit `9b6e53a5`, and the after pictures show commit `79a9b24`.

## Before and after

Each pair looks at the ship from the same direction. The before pictures include the viewer's menu and footer. The after pictures use the whole frame, so the ship looks about a fifth larger in the first, fourth and fifth pairs. The second and third pairs are at the same scale.

### Whole ship

| Before | After |
| --- | --- |
| ![Acheron before, from ahead and above: a blunt split bow, thick raised plates, open frames along the hull, three gun mounts on top of the wing and four engines](2026-12-28-pr-185-acheron-hull-revision-evidence/before-quarter.jpg) | ![Acheron after, from the same side: a wide flat nose, flush gray plates with orange bands, a closed wing marked 02, a radiator wing on each side and four of the six engines in view](2026-12-28-pr-185-acheron-hull-revision-evidence/after-quarter.jpg) |

Her name moved from the hull between the engines to the outer engine casing. Four of the six engines are in view from this side.

### From above

| Before | After |
| --- | --- |
| ![Acheron before, from above with the bow to the right: open frames in the wings and along the spine, three gun mounts on each wing and two engines in view](2026-12-28-pr-185-acheron-hull-revision-evidence/before-plan.jpg) | ![Acheron after, from above with the bow to the right: a broad tapered nose, plated wings with small guns at the front edge, and a radiator wing reaching out from the engines on each side](2026-12-28-pr-185-acheron-hull-revision-evidence/after-plan.jpg) |

The nose is 100 m wide. The radiator wings reach 221 m from tip to tip. The lower pair is hidden under the upper pair here.

### Bow

| Before | After |
| --- | --- |
| ![The bow before: four missile tubes in one row between the jaws, two round sensors in the middle, exposed pipes at the side and a ribbed lower jaw](2026-12-28-pr-185-acheron-hull-revision-evidence/before-bow.jpg) | ![The bow after: two square packs of four missile tubes under a thin wide upper jaw, with a deck of lenses and closed panels below them and two small guns above](2026-12-28-pr-185-acheron-hull-revision-evidence/after-bow.jpg) |

One row of four missile tubes became two packs of four. The sensors moved to a deck below the tubes, and the exposed pipes are gone.

### Forward turret

| Before | After |
| --- | --- |
| ![The forward turret before, with its gun ports open: two guns, each ending in a tall square frame around a pair of rails](2026-12-28-pr-185-acheron-hull-revision-evidence/before-turret.jpg) | ![The forward turret after: two guns, each with an upper and a lower swept rail that narrow toward the muzzle, and a box-shaped ammunition bay behind](2026-12-28-pr-185-acheron-hull-revision-evidence/after-turret.jpg) |

Each gun now fires along an open slot between two swept rails, so the shutters shown open in the before picture were removed. The new bay behind the guns holds the ammunition and has blow-off panels.

### Wing

| Before | After |
| --- | --- |
| ![The port wing before: an open frame with three rotary gun mounts on top, more below and an opening for the launchers in the front edge](2026-12-28-pr-185-acheron-hull-revision-evidence/before-wings.jpg) | ![The port wing after: flat layered plates marked 02, a strip of equipment panels and a front edge with two small guns, lenses and two square arrays](2026-12-28-pr-185-acheron-hull-revision-evidence/after-wings.jpg) |

The six large gun mounts and the launchers on each wing are gone. The front edge now holds sensors, radio arrays and two small guns.

## New close-ups

These three views are new, so they have no earlier picture to compare with.

![Acheron from directly astern: six round exhausts in two groups of three, with four long thin radiator wings seen edge-on](2026-12-28-pr-185-acheron-hull-revision-evidence/after-stern.jpg)

The stern, with three engines on each side of the hull and a radiator wing in each gap between neighbors.

![The port engines from the side: thruster packs of four round nozzles near both ends of the casings, clear of a large radiator wing below the name Acheron](2026-12-28-pr-185-acheron-hull-revision-evidence/after-thrusters.jpg)

The port engines, with six of the eighteen maneuvering thruster packs in view. Five of the six sit ahead of the radiator wings and one sits behind them.

![The front edge of the port wing: a small rotary gun at each end, two blue lenses around a red one, and two square grid panels](2026-12-28-pr-185-acheron-hull-revision-evidence/after-wing-edge.jpg)

The front edge of the port wing, with telescopes and two flat radio arrays between the two small guns.

## Six plumes in flight

![Acheron under thrust from behind and to one side, with six blue-white plumes trailing from six engines](2026-12-28-pr-185-acheron-hull-revision-evidence/after-plumes.jpg)

All six engines at a 1 g burn.

![Acheron under thrust from directly astern: six white exhausts with a blue glow, three on each side of the hull](2026-12-28-pr-185-acheron-hull-revision-evidence/after-plumes-astern.jpg)

The same burn from astern. The glare hides the engine rims.

The simulation lit only four engines before. The two outer engines were added to the list that places the plumes and glare. Thrust, mass and steering figures did not change.

## How these pictures were made

- The before pictures are the repository's own captures from the offline viewer at commit `9b6e53a5`, copied unchanged.
- The after pictures are ray traced from the ship's model, using the offline viewer's camera positions. They are not screenshots.
- The plume pictures are drawn from the ship's model with the simulation's own plume and glare formulas. They are not screenshots.
- [SHA256SUMS](2026-12-28-pr-185-acheron-hull-revision-evidence/SHA256SUMS) lists a checksum for every picture.

## Checks

| Check | Result |
| --- | --- |
| Ship tests at `79a9b24` | 22 pass |
| Flight tests at `79a9b24` | 224 pass |
| Full Vitest run at `b47454f5`, one commit earlier | 4,141 pass, 27 skipped |
| Type checks and production build | Pass |

## Not checked

- The live 3D viewer was not opened in a real browser. `previews.mjs`, `profiles.mjs` and `compare.mjs` were not run.
- `views/fleet.jpg` and `views/flight.jpg` still show the earlier hulls.
- The simulation's turning figure predates the eighteen-pack thruster layout.
- Acheron's simulated mass is 171,023 t. That is roughly 40,000 t below a volume estimate for the new hull.
- `ascraeus.glb` grew from 6.6 MB to 23 MB.
