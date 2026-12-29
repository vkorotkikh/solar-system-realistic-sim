# Goliath mission review

Start [Earth](goliath-range.html#earth) or [Ship](goliath-range.html#ship). After deployment, select **Squad** or press **F2**. This starts live combat. Watch the solid shot traces, dashed paths and the Cover column. A defender can have a covering assignment while still exposed. Compare the role with the cover reading as partners move. Click or press a gameplay key to hear the radio.

The interactive [architecture diagram](../../../../docs/goliath/architecture.html) traces shared controls, the carrier and mission systems. The [workflow](../../../../docs/goliath/workflow.html) follows both deployments. Open the HTML files in a browser to inspect source locations.

## What changed in the squad

I measured the number of UNN shots from positions where scenery blocked a line between the shooter's chest and the player's eye but left the muzzle line clear. The last column counts those shots while the assigned partner moved faster than 0.55 m/s.

| Site | Protected shots / total before | Protected shots / total now | Of those, partner moving now |
| --- | ---: | ---: | ---: |
| Earth plaza | 0 / 26 | 11 / 25 | 5 |
| Ship D1 | 11 / 27 | 13 / 25 | 13 |
| Ship D2 | 2 / 21 | 5 / 19 | 5 |
| Ship D3 | 5 / 27 | 13 / 27 | 5 |

Run `node goliath/coverStudy.mjs` from the assault-carrier directory. To repeat the baseline, copy just that script into the same location in a checkout of [3846e26c](https://github.com/vkorotkikh/solar-system-realistic-sim/tree/3846e26c6a1b9ac6a76ace19e1223e4476c8c55b). Use the project's installed dependencies in each checkout.

Each row is one deterministic ten-second run at 120 Hz. A stationary observer stands at the map's original combat spawn with an eye height of 2.048 m. The first ship opening is clear. The player does not shoot and the friendly Marine is absent to isolate defender behavior. These counts measure line of sight at the moment of firing. They cannot establish performance across arbitrary approaches, especially once both Marines are moving. Deck 2 still offers less protected fire from this angle. The [handoff tests](goliath/firingPosts.test.mjs) separately check whether the moving partner reaches shelter and returns fire.

In a separate Chromium playthrough on Earth, Goliath 2 fired 13 times while the player's rifle stayed at 50. E leaned at the gate. F opened it. The boarding playthrough crossed the automatically ruptured hull. Automated movement, aiming and firing on an instrumented build reached both victory screens and exercised both ship lifts. The captures use software WebGL. Playback rate is independent of real hardware frame rate.

## Art and behavior references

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
