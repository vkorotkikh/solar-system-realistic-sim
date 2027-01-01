# Flight time and solar inspection

## Local simulation

The browser advances one physical date per frame. The model samples planetary positions for that date. A dedicated flight stage passes the same Julian date (TDB) to `MarsFlight.advanceTo` before drawing. Gravity and guidance can then sample the ephemeris at each intervening integration step. Camera updates only read the resulting ship state. Solar HTTP requests follow their own wall clock.

Flight supports 1× through 3,600×. The default 60× advances one minute per second. The usual solar display advances four days per second, 5,760 times faster. At the flight rate the solar wind and the Sun's rotation would look frozen, so the drawn Sun keeps the speed the slider had before the flight. The header shows both, for example "Flight 60× · Sun +4.0 d/s".

This is an illustrative time-lapse of the Sun alone. The surface, magnetic field, loops, eruptions and wind tracers turn and flow together, ahead of the date shown. The ship, planets, sunlight direction, radiation panel and solar data requests stay on the simulation date, so a tracer that passes the ship does not mark a real arrival. The time-lapse runs on the bounded decorative clock (SCN-038): pause and reduced motion hold it, and it discards catch-up. It adds nothing if the slider was stopped, in reverse or slower than the flight. While real GONG field lines are drawn, the Sun stays on the simulation date. Ending or holding the flight returns the Sun to that date.

Focusing on the Sun with the camera still leaves the pilot flying. A solar snapshot that was fresh enough before the flight stays on screen until its replacement arrives or five refreshes in a row fail. The faint Parker spiral lines hold still between snapshots, with or without a ship.

The **Solar System**, **Starship** and **Earth** tabs show one scene on one clock. Leaving **Starship** releases the camera, the instruments and the pilot's keys. In **Solar System** the ship, its burn and its autopilot carry on and the clock keeps the flight rate. **Earth** also cuts the thrust. Returning to **Starship** restores the camera view you left.

**Hold flight & explore Sun** saves the flight date, view and pause setting, detaches the ship from the simulation, hides its overlays and opens **Solar System**. The browser retains the same craft, fuel, guidance, shutter positions and any released Kite. The solar clock regains its previous rate and allows date jumps and reverse time. **Return to Hyperion** restores the flight date before reattaching the craft and opens **Starship**. A held ship never integrates the inspection interval. An active burn resumes on return. An impact in **Starship** pauses the clock. Opening another tab, or holding, resetting or ending the flight, runs it again, and returning to a held wreck restores the pause. Reloading the tab discards the flight.

## Proposed multiplayer service

This section describes a future deployment. The current browser needs no flight server.

* The solar service owns the catalog, ephemeris version and shared simulation epoch. A flight room has one clock. The host controls pause and rate. Pilots control only their assigned ships. Camera choices, private date changes, hangar views and walking speeds cannot alter the room clock.
* A separate flight process owns all ship instances in the room. Use an instance ID independent of the hull type, with distinct starting positions. Run the existing TypeScript dynamics headlessly to keep the same handling, CO₂ accounting, guidance and launch sequences. Pin the same catalog and flight manifests as the solar service. Sample the common gravity field at the requested substep dates. A missing planetary state should pause the room with a visible error.
* Use a room endpoint on the existing gateway. The current `/ws/sim` creates a simulation per connection, so two clients cannot use that endpoint as a shared authority. Route all clients of a room to the same process. Authenticate ownership, sequence commands per pilot, reject duplicates, and acknowledge the tick on which each command took effect.
* Begin testing at 1× with 50 ms steps and 10 snapshots per second. Derive each tick date from an epoch and integer tick number. Slow the room on overload. Send the room generation, tick, date, input acknowledgements and ship states in nonrotating Mars-relative metres and metres per second. Interpolate ship poses and planetary positions at the same display date. Freeze the display if snapshots stop and resynchronize from a fresh snapshot on reconnect.
* In a shared room, a private solar inspection leaves the other players flying. A proposed default is to cancel the departing pilot’s burn and coast until control returns. Show that policy before entering inspection. The local freeze-and-restore behavior applies only to solo flights.

Test two pilots with different frame rates, simultaneous braking and Kite release. Check that a single pilot's camera changes, impact, disconnection and private time travel leave the other ship and room clock intact. Replay duplicate inputs and reconnect across a room restart to verify that fuel and maneuvers apply exactly once.
