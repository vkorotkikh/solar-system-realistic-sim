# Flight time and solar inspection

## Local simulation

**Flight → Time scale** sets the rate for the ship, planets, Sun’s rotation and solar wind. Choose **Real time** for **Flight 1×**, one simulated second per second of playback. The default 60× advances one minute per second. The maximum 3,600× advances one hour per second. The regular solar speed slider stays disabled until you hold or end the flight.

Switching from **Starship** to **Solar System** or **Earth** releases the camera, instruments and steering keys. The flight rate, burn, requested turn and autopilot carry on. Pause first if you want the ship to wait. Returning to **Starship** restores your view.

**Pilot view** hides the [solar wind tracers](solar-wind-interpretation.md) and faint Parker spiral lines at either scale. Your tracer setting still applies in **Solar System**. At 1×, the Sun’s rotation and the wind can look nearly still at planetary distances. **Realistic scale** changes the size of the Sun on screen and leaves the rate alone. The wind display has no effect on ship motion.

## Inspect the Sun at a different speed

**Hold flight & explore Sun** saves the flight date, view and pause setting, hides the ship and opens **Solar System**. The browser keeps the craft, fuel, guidance, shutter positions and any released Kite. The solar speed slider regains its previous setting. You can jump to other dates or run time backward.

**Return to Hyperion** (or your ship’s name) restores the flight date and opens **Starship**. No flight time passes during inspection. An active burn resumes with the flight. Reloading the browser tab discards the flight.

An impact in **Starship** pauses the clock. Opening another workspace, holding, resetting or ending the flight runs it again. Returning to a held wreck restores the pause.

## What uses the simulation date?

The browser samples planetary positions and calls `MarsFlight.advanceTo` with the same Julian date (TDB) before drawing each frame. Gravity and guidance can sample the ephemeris at intervening steps. Camera updates only read the resulting ship state.

Solar data requests use the simulation date and poll at intervals in real time. A [snapshot lag warning](solar-render-delivery.md) reports how far the loaded state is from that date. Parker spiral lines hold still between snapshots. [Decorative effects](solar-rotation-and-display.md) such as the surface texture and flare animations use a bounded animation clock that stops on pause, reverse playback or reduced motion.

## Proposed multiplayer service

This section describes a future deployment. The current browser needs no flight server.

* The solar service owns the catalog, ephemeris version and shared simulation epoch. A flight room has one clock. The host controls pause and rate. Pilots control only their assigned ships. Camera choices, private date changes, hangar views and walking speeds cannot alter the room clock.
* A separate flight process owns all ship instances in the room. Use an instance ID independent of the hull type, with distinct starting positions. Run the existing TypeScript dynamics headlessly to keep the same handling, CO₂ accounting, guidance and launch sequences. Pin the same catalog and flight manifests as the solar service. Sample the common gravity field at the requested substep dates. A missing planetary state should pause the room with a visible error.
* Use a room endpoint on the existing gateway. The current `/ws/sim` creates a simulation per connection, so two clients cannot use that endpoint as a shared authority. Route all clients of a room to the same process. Authenticate ownership, sequence commands per pilot, reject duplicates, and acknowledge the tick on which each command took effect.
* Begin testing at 1× with 50 ms steps and 10 snapshots per second. Derive each tick date from an epoch and integer tick number. Slow the room on overload. Send the room generation, tick, date, input acknowledgements and ship states in nonrotating Mars-relative metres and metres per second. Interpolate ship poses and planetary positions at the same display date. Freeze the display if snapshots stop and resynchronize from a fresh snapshot on reconnect.
* In a shared room, a private solar inspection leaves the other players flying. A proposed default is to cancel the departing pilot’s burn and coast until control returns. Show that policy before entering inspection. The local freeze-and-restore behavior applies only to solo flights.

Test two pilots with different frame rates, simultaneous braking and Kite release. Check that a single pilot's camera changes, impact, disconnection and private time travel leave the other ship and room clock intact. Replay duplicate inputs and reconnect across a room restart to verify that fuel and maneuvers apply exactly once.
