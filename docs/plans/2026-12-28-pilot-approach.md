# Recovering from a dive toward Mars

See [free look and orbit guidance](2026-12-29-pilot-free-look.md) for the current display and approach logic. These earlier captures show the original flight strip.

[Start the paused Mars approach](http://127.0.0.1:5173/?flight=arsia&view=pilot&approach=mars) with the local dev server running. This opens Hyperion in **Starship → Pilot view**. The exercise uses the ordinary flight model. It spends 180 simulated seconds pointing toward Mars, burns inward at 5 g for 45 seconds and cuts thrust. Other launches keep their normal starting orbit.

![Hyperion pointed at Mars, with the green escape diverging from the red impact track in the upper left](mars-approach.png)

The ship points almost straight at Mars. Its velocity is 55° to the right. **DOWN 2.206** and **ACROSS 3.159** mean you're falling toward Mars at 2.206 km/s while moving sideways at 3.159 km/s. Pointing away from Mars changes neither speed by itself.

## Try three maneuvers

**Avoid an impact.** Look at the upper-left chart. Red runs to the predicted impact. The dashed green path branches away at ignition. Both paths share the initial coast while the ship turns. The green path can be hard to see through the visor when it's edge-on or behind you. Select **3D** to rotate the [Orbit map](mars-escape-map.png), then **Back to pilot**. Pause before inspecting if the clock is running.

In this example, **Fly route** followed by **Resume** turns the ship 175° while coasting, starts the burn 205 simulated seconds after acceptance and applies 5 g for 44 seconds. The main view turns with the hull. Watch the chart and the countdown through the flip. **X** or **Cancel route** stops the maneuver. Use the live values each time. The ship checks the forecast again when you select the route.

Green appears only when the search finds a viable alternative during manual flight. Sometimes cutting thrust is enough. Follow **Cut thrust · coast** with **X**. If a warning has no green path, the forecast may extend beyond the search window or the ship may lack time, thrust or fuel. Once a route is accepted, it becomes the current forecast.

**Fly across Mars.** Reload the exercise and choose **Level off · Mars**, then **Resume**. This aims to remove the downward component and adjust sideways speed toward a circular orbit. The control uses the nearby planet even when the transfer menu previews Earth. Watch **DOWN** decrease. A turn takes time, so expect to lose altitude before the drive can arrest the fall. Level off cannot hold a chosen height or rescue every late dive.

**Change direction.** Start from [normal orbit](http://127.0.0.1:5173/?flight=arsia&view=pilot), pause, focus the scene and tap **D** a few times. The green diamond moves 1° per tap. **Shift** changes the step to 5°. **W/S** pitch, **A/D** turn and **Q/E** roll by 5°. Touch pitch and yaw use 1° steps. White wings show the bow. The cyan **VEL** ring shows actual motion. The blue curve predicts the flight path. The brackets mark the reference body. You don't need to steer through them.

Choose **Match course**, then **Resume**. The controller saves the requested direction and current speed relative to the named body. To change speed too, enter **Match speed** in km/s before engaging. Zero requests a stop relative to that body. The [magenta goal](mars-match.png) stays fixed while the green burn cue shows where the engines need to point. The ship cancels unwanted motion and builds the new velocity, then cuts thrust and, for a nonzero goal, turns prograde. Gravity continues to curve the trajectory. **X** returns control and cuts thrust.

## Why the controls are separate

A ship traveling east at 3 km/s that needs to travel north at 3 km/s must gain 3 km/s north **and** lose 3 km/s east. Ignoring gravity, that takes about 4.24 km/s of velocity change directed northwest. The pilot needs to distinguish three directions during the turn. The bow shows where the engine pushes, the ring shows where the ship travels and the goal shows the requested result. Keeping manual steering independent lets a pilot turn to look or brake without automatically spending propellant on a course change.

1. **Match course** subtracts current relative velocity from the saved goal, compensates for relative gravity and tapers thrust as the hull aligns and the error shrinks. It uses the ship's actual turning jets, drive limits and fuel. It can reach the requested velocity on a path that still hits Mars.
2. **Level off** keeps recomputing the local horizontal as the planet curves away below the ship. This matters when the turn takes minutes. The horizontal at the start of the turn may no longer be level at ignition.
3. **Fly route** checks a limited set of coast and turn-and-burn options. Its priority is clearance. A successful maneuver can leave the planet entirely. If the ship misses alignment, guidance cancels the scheduled burn.

## Forecast and verification

The shared prediction follows steering, rotation, gravity, thrust, heating, brake opening and scheduled burns for up to 600 simulated seconds. It cannot anticipate later pilot decisions. A separate orbital check warns about projected surface crossings on coast. Screening nearby bound returns avoids accepting a turn that only postpones impact past the ten-minute window. The warning system covers the Sun, planets and Pluto. Released craft get proximity warnings. Moons, rings, asteroids, terrain, atmosphere and space weather remain outside the flight collision model. At high warp an encounter can pass between frames. Slow down near a planet.

The [build record](../prompts/approach/index.md) follows the [original pilot station design](2026-12-28-starship-course.md). The checks included the following.

- On five ships, 800 Mars-only velocity changes reached their goals with less than 0.4 m/s residual at cutoff. This measures velocity accuracy. An arbitrary goal can be unsafe.
- Across 120 Mars approaches with five ships and four simulation step sizes, the planner offered 92 burns and withheld 28. All 92 accepted routes avoided contact for the 12,600-second test. Twelve became unbound. These samples cannot guarantee future clearance.
- The [browser exercise](../../tests/browser/pilot-approach.spec.ts) covers cancellation, the [phone layout](mars-phone.png), selecting Mars while Earth is previewed, entering a target speed and the complete timed maneuver at 60×. The [flight tests](../../src/frontend/features/flight/pilotApproach.test.ts) check the underlying controls.
