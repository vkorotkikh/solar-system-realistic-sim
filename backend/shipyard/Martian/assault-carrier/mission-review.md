# Goliath mission review

Start [Earth](goliath-range.html#earth) or [Ship](goliath-range.html#ship). After deployment, select **Diagnostics** or press **F2**. On Earth this starts live combat. On the ship the blast alerts the watch. Watch the solid shot traces, dashed paths and the Cover column. A defender can have a covering assignment while still exposed. Compare the role with the cover reading as partners move. Click or press a gameplay key to hear the radio.

The interactive [architecture diagram](../../../../docs/goliath/architecture.html) traces shared controls, the carrier and mission systems. The [workflow](../../../../docs/goliath/workflow.html) follows both deployments. Open the HTML files in a browser to inspect source locations.

## Boarding drill

[Inspect the bay](index.html#trainer) · [Show in hull](index.html#trainer/hull) · [Start the drill](goliath-range.html#trainer)

This design puts a 43 × 10 × 16 m compartment beside Chariot 03, 165–181 m from the stern. The service pit aligns with D08 and the three training floors align with D07–D05. Inside it, a UNN training hull stands three decks tall above a service pit. The pit gives the pod cradle and floor supports room under the course. It stays outside the playable area. The mock hull and the cutaway use the same partitions and lift position.

Open **Boarding drill** from D10, D11, D12 or D13. The access lock at D07 is closed. The separate exercise starts at the carrier end of the gangway, about 11 m from the boarding mark. Mosquito 01 is a retired training pod mounted in a fixed cradle. Its drives are disabled. The twelve operational pods remain in their berths.

1. Follow the arrows into the cabin. Press **F** or tap **Seal & start drill**. Check that firing stays disabled while the rear hatch closes. The collar clamps, a simulated blast opens the training wall, and the forward doors slide apart.
2. Move into the transverse corridor with Goliaths 2, 3 and 4. Clear the five Hull Watch defenders and follow either side passage toward the lift.
3. Press **F** at the lift to load Sickbay. Clear four defenders and return to the lift. On Command, move around the inner bulkhead on either side and clear the last five. Each ride loads one floor, replaces the armor plates and preserves health, remaining squad members, fuel and ammunition.

[Ship](goliath-range.html#ship) still starts aboard a pod approaching a full-size ship. Select **Drill** for the shorter onboard course.

## Inside the Chariot

In [Earth](goliath-range.html#earth), wait for the ramp to deploy. Back up with **S** along the center aisle for about three seconds, or turn around and walk toward the orange ladder rungs. The [ladder shortcut](goliath-range.html#chariot) starts you facing them. Press **F** or tap **Open hatch & climb**. Watch the two latch strips separate as the gloves move from the rungs to the grab rails.

Move and look around behind the side-by-side seats. The instruments are for inspection. The rifle stays lowered and the jets stay off. Press **F** to descend. The hatch reseals behind you and you face the ramp, ready to advance with **W**. The Earth mission stays live throughout the trip.

## Inside the Mosquito

You and Goliath 2 start in the aisle by two empty jump seats. Three reserve Marines sit along each wall. Two release their restraints and join the boarding team. Four stay aboard under the grab rails. The solid inner doors separate the cabin from the breaching collar and conceal the target hull during approach and detonation.

At **0.82 s** the clamps catch. At **2.30 s** the outer plating blows inward while both pressure doors are still shut. The four corridor guards turn toward the noise at the hull. They have no sightline into the pod. The lock starts releasing at **3.06 s** and clears at **4.05 s**. The fireteam can now cross, and both sides can fire through the opening. Hold **W** and tap **Space** near the sill to jump. No interaction key is required.

The breach enters the side of a 33.6 m hull passage. The four sentries can engage from both directions. Follow the amber Maintenance or blue Planning route to the lift. When the first watch falls, the reserve takes up separate firing positions near the lift. A casualty in the reserve or sustained contact can also trigger the withdrawal. One survivor briefly covers the others before moving. Check the [squad tests](goliath/missionSquad.test.mjs) and use **F2** to compare the defenders' assigned roles with their movements.

These times are simulation settings. The seal check is timed. The exercise assumes the collar holds pressure and the ship maintains 0.38 g. Debris and swinging cables are visual effects. The traced ceiling follows the low passage and the door frame, with smaller recesses left to the renderer.

## What changed in the squad

I measured the number of UNN shots from positions where scenery blocked a line between the shooter's chest and the player's eye but left the muzzle line clear. The last column counts those shots while the assigned partner moved faster than 0.55 m/s.

| Site | Protected shots / total before | Protected shots / total now | Of those, partner moving now |
| --- | ---: | ---: | ---: |
| Earth plaza | 0 / 26 | 11 / 25 | 5 |
| Ship D1 | 11 / 27 | 27 / 27 | 18 |
| Ship D2 | 2 / 21 | 5 / 19 | 5 |
| Ship D3 | 5 / 27 | 13 / 27 | 5 |

Run `node goliath/coverStudy.mjs` from the assault-carrier directory. To repeat the baseline, copy just that script into the same location in a checkout of [3846e26c](https://github.com/vkorotkikh/solar-system-realistic-sim/tree/3846e26c6a1b9ac6a76ace19e1223e4476c8c55b). Use the project's installed dependencies in each checkout.

Each row is one deterministic ten-second run at 120 Hz. A stationary observer stands at the map's starting position with an eye height of 2.048 m. The ship sample starts with the opening clear. Deck 1 now has a lateral passage and seven defenders. Its old five-person layout gave 13 protected shots out of 25 with the updated planner. The current Deck 1 comparison includes the change in layout and squad size. The player does not shoot and friendly Marines are absent to isolate defender behavior. These counts measure line of sight at the moment of firing. They cannot establish performance across arbitrary approaches, especially once the fireteam is moving. Deck 2 still offers less protected fire from this angle. The [handoff tests](goliath/firingPosts.test.mjs) separately check whether the moving partner reaches shelter and returns fire.

In a separate Chromium playthrough on Earth, Goliath 2 fired 13 times while the player's rifle stayed at 50. E leaned at the gate. F opened it. In separate boarding runs, jumping at door clearance, on approach and at the threshold all reached the passage. Automated movement, aiming and firing on an instrumented build reached both victory screens and exercised both ship lifts. The captures use software WebGL. Playback rate is independent of real hardware frame rate.

## Breach and first-shot timing

On the fast preset in Chromium with software WebGL at 512 × 288, the renderer spent 729 ms on the breach and 511 ms on the first rifle shot in the baseline. A run with effects prepared before play measured 6.6 ms and 10.8 ms respectively, with no new shader programs during those events. This shifts work to loading. These numbers measure CPU time in the render call, excluding the wait for the GPU to finish. They do not predict frame rate on a player's device.

## Art and behavior references

- [Clint Hocking on Far Cry 2](https://www.gamedeveloper.com/design/the-making-of-i-far-cry-2-i-) discusses combat that responds to changing conditions. [Jeff Orkin on F.E.A.R.](https://www.madwomb.com/tutorials/gamedesign/prototyping/gdc2006_JeffOrkin_AI_FEAR.pdf#page=13) describes squad coordination. The boarding exercise uses its own rules for covering, moving and defending the lift.

- In the [production script for *The Expanse*, “Gaugamela,” scenes 4.38 and 4.40](https://assets.scriptslug.com/live/pdf/scripts/the-expanse-504-guagmela-2020.pdf?v=1729115015#page=36), a ruptured bulkhead exposes the pod door at Tycho. Guards fire when the door opens. The first arrival there is a construction mech. [“Doors & Corners”](https://www.syfy.com/the-expanse/photos/doors-corners-season-2-episode-2) shows a human assault team coming under fire as they leave their pod at Thoth.
- [“Severed Dreams” from *Babylon 5*](https://pages.astro.umd.edu/~mhayesge/Reviews/B5/s3-severeddreams.html) shows defenders responding to pods on the hull. The Goliath mission uses its own UNN corridor, watch assignments and escape routes.

- The [Bodycam gallery](https://store.steampowered.com/app/2406770/Bodycam/) informed the close sight picture, light falloff and differences in finish between metal, cloth and glass. The maps, characters and weapon geometry are original to this simulation.
- The Scirocco model supplies the pod's visual proportions. [Ryan Dening's pod art](https://deningart.artstation.com/projects/xOR4X) and [SYFY's episode stills](https://www.syfy.com/the-expanse/photos/doors-corners-season-2-episode-2) provide boarding references. Cabin layout, docking sequence and timing are interpretations for play.
- [OpenJK](https://github.com/JACoders/OpenJK/blob/master/code/game/AI_Stormtrooper.cpp#L1744) and [Quake III Arena](https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/ai_team.c#L802) informed the distinction between a squad order, actual movement and a spoken report. This project implements its own [team planner](goliath/teamPlan.mjs).

## Eleven development skills installed

The installations live in the user's Codex skills directory. Each installed directory matched its reviewed source. Existing geometry and interaction skills were left in place. Game dependencies are unchanged.

| Installed skill | Use in this project |
| --- | --- |
| threejs-animation | Check weapon handling, rig transitions and animation timing. |
| threejs-materials | Tune glass, coatings and worn surfaces. |
| threejs-lighting | Balance cabin lights, interiors and bright exits. |
| threejs-shaders | Review custom visor and surface effects. |
| threejs-physics | Check step timing and collision assumptions. |
| threejs-performance | Investigate draw calls and GPU resource use. |
| threejs-textures | Review mapping, texture color spaces and resolution. |
| game-ai | Design and test coordination, perception and responses to lost contact. |
| physics-tuning | Compare contact, landing and movement behavior at different frame rates. |
| game-feel | Tune recoil, transitions and input response. |
| web-game-playtest | Exercise browser input sequences and capture visual regressions. |

The first seven come from [CloudAI-X/threejs-skills at 9dd1234](https://github.com/CloudAI-X/threejs-skills/tree/9dd1234d3a3bbc23be6d0d46bce63c2962b940c6) under MIT. The final four come from [gamedev-skills at 07bce98](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/07bce98d05ba2a91b191a1e5fc543d9ea53dc6d1) under Apache-2.0. Both projects showed activity in December 2026 when reviewed.

The Three.js guidance targets r188. Check examples against this project's r182 APIs. The simulation retains its own motion solver. The installed web-game-playtest runner passed its command-line help check. Mission verification used the project's Playwright suite.
