# Hyperion hull damage and deformation

## What the practice range models

In the [Hull view](range.html#damage), choose **Kinetic hit** or **Missile blast** to strike the starboard belt. Tap a fixed surface in **Overview** or **Hull** to choose your own point. **Repeat at last impact** follows that location in ship coordinates and preserves the current inspection angle. The two preset buttons use different belt locations.

| Surface | First hit | Second hit | Third hit |
| --- | --- | --- | --- |
| Belt, kinetic | Buckles | Cracks | Opens a 5.6 m breach |
| Belt, missile | Cracks | Opens a 13 m breach | Already open |
| Selected light panels and grilles | Break away | Already open | Already open |

The diameters describe nominal widths of irregular openings. They and the failure thresholds are fictional gameplay settings. The range uses local cumulative damage and a scripted impulse. It does not calculate material strength, projectile penetration depth, nuclear yield or radiation transport.

[Contact and deformation](range/damage.mjs) use the first visible fixed surface on the rendered model. Moving batteries occlude the surface behind them and are excluded from deformation. The one-second inbound marker tracks the chosen point as the ship moves. A solid contact changes linear momentum and can change spin. A repeat through the same opening transfers no further impulse to that plate.

Only affected mesh copies receive private geometry and materials. Refinement is limited to 32,000 splits per mesh copy. [Fracture](range/fracture.mjs) forms creases and tears, removes triangles across overlapping layers and adds a torn inner edge. [Ejected fragments](range/plates.mjs) approximate the missing material in seven tumbling pieces. They inherit the carrier’s drift and fade after eight seconds. Up to eight fragment groups remain active. A missile hit produces a larger flash and debris spray in vacuum.

The report shows the local stage, peak dent or opening width, and how many mesh sections changed. **Reset** restores the original meshes, materials and motion. The damaged skin remains local to this exercise. Breaches do not propagate through compartments, eject mass from the inertia calculation, vent air or disable systems in [flight](flight-physics.html).

## Proposed next steps

### 1. Identify what was hit

Resolve the first surface contact on a collision mesh that remains active even when the player hides covers or switches views. Record a simulation tick, sequence number, part key, placement number, zone, local point, local normal and preset. Use the current pose to convert the contact to the moving part’s frame. Replay events in tick and sequence order. Use a model revision to detect incompatible placement changes.

```text
Surface contact ──► copy and zone ──► local deformation and scorch
                         │
                         └──────────► integrity and connections
                                               │
                                      available systems
                                               │
                                      flight and instruments
```

Use `mesh.userData.key` and the one-based copy number in `mesh.name` from [makeHull](model.mjs). Preserve this identity when splitting a mesh for animation. A face index can change during subdivision. A group can span many independent systems.

| Existing parts | Proposed zone and consequence |
| --- | --- |
| `tower`, `belt`, `shell`, `floors` | Map shell height to the 32 deck intervals in [flight.json](flight.json). Track the pressure boundary separately from the outer plating. Only a failed seal opens a leak. |
| `hangar-doors`, `door-braces` | Both leaves share a mesh per finish. Use the [door rig](../../../../src/frontend/features/flight/doorRig.ts) to distinguish leaves and locking bars. A jam blocks motion. A failed seal prevents repressurization. |
| `trunnion`, `receiver`, `sensor-trunk` | Distinguish fixed supports, moving carriages and sensing equipment. Isolate a failed mount by side. Keep damage attached through slew and recoil. |
| `radiators`, `pod-radiators`, `cooling-lines` | Track connected cooling area per nacelle and circuit. Losing a panel reduces heat rejection. |
| `tank`, `propellant`, `core`, `jets-throats` | Bind each pod to its own CO₂ supply, drive and steering banks. A leak drains that supply. An isolated drive produces no thrust. |
| `spine`, `drive-shoulders`, `cowling` | Give each shoulder its own structural links to the keel and pod. A dent in a cover leaves these links intact. |

### 2. Separate local flex from permanent damage

Keep an immutable rest surface for each activated patch. Use a fixed simulation mesh for strain and collision, then interpolate the result onto the visible triangles. Add a transient, damped displacement and a bounded residual dent to the rest positions. Stretch along connected edges relative to rest length gives a simple strain estimate. Let small deflections recover completely. Beyond a game threshold, retain part of the deflection and reduce the zone’s integrity once per event. Pause freezes recovery. Reset clears both terms and restores every zone.

Pin patch boundaries. Move coincident vertices on the same plate together while preserving UV seams and sharp normals. Keep adjacent moving parts independent. Apply the door rig’s travel and the local offset together so the next door update cannot erase the dent. Reject folded or degenerate triangles, refresh bounds and test the next contact against the updated surface. Visual detail can vary with distance while integrity stays identical.

### 3. Connect failures to the ship

Begin with one radiator panel. Give its zone an intact, degraded or isolated state. Track coolant and power paths separately from structural attachments. Count a panel’s area once if it has a working path. Recompute the affected loop’s radiation and sustainable thrust in [thermal.ts](../../../../src/frontend/features/flight/thermal.ts) without resetting its temperature. Compare a burn and coast with the same trial on an intact ship. With equal starting temperatures and thrust, the damaged loop should cool more slowly. Restoring a coolant connection should recover capacity only on serviceable panels.

Next, track the CO₂ remaining in each of the four tanks independently. Read each tank’s capacity and location from [flight.json](flight.json) so a change in tank size also updates the mass available to leak. Apply the 10× propellant economy to the main drives, shoulder brakes and steering jets. Account for leaks at the actual mass lost. Use the surviving drives’ combined thrust and torque about the updated centre of mass in [flight](../../../../src/frontend/features/flight/marsFlight.ts) and [attitude](../../../../src/frontend/features/flight/attitude.ts). Limit steering to surviving banks. Show the disabled equipment and the resulting control limit together.

### 4. Separate structures and conserve motion

Build a graph of load-bearing assemblies and their joints. Mesh overlap alone cannot distinguish a support from trim. After a joint fails, follow intact links from the keel. A pod with a second support remains attached. Each disconnected assembly becomes one rigid body. Sever crossing service connections at the same tick.

Export each dry copy’s mass, centre and intrinsic inertia from [`arsia.py`’s `_structure`](../arsia.py). The flight integrator currently receives only their aggregate. Keep propellant, crew and docked Kite separate. In [massProperties.ts](../../../../src/frontend/features/flight/massProperties.ts), sum each assembly’s moments about the nozzle origin and shift to its new centre with the parallel-axis theorem. Remove detached mass exactly once. Cosmetic mesh changes never enter this calculation.

Use the existing Kite release in [marsFlight.ts](../../../../src/frontend/features/flight/marsFlight.ts) as a reference for the split. Preserve the world pose of each part. Each new centre inherits the old centre velocity plus `ω × offset` in a common frame. For passive separation, both bodies inherit the old angular velocity. Account for escaped CO₂ separately when checking momentum.

## Acceptance checks for the proposed work

- **Geometry** — Strike the middle of a large face, a seam and one of four identical nacelles. Verify local recovery, unchanged siblings and exact reset. Repeat with a moving door and carriage.
- **Simulation** — Replay identical events at different render rates and with pauses. Compare zone states, available area, remaining CO₂ and controls. Hide the hull and repeat to catch dependencies on rendering.
- **Flight** — Match the existing [mass snapshots](../../../../src/frontend/features/flight/massProperties.test.ts) with intact equipment. Break one support, then the last one. Check total mass, continuity of the combined centre of mass, symmetric positive-definite tensors and total linear and angular momentum about the same origin.
- **Performance** — Index static bounds once, update moving bounds and refine only active patches. Cap added triangles and temporary effects. Replay 100 strikes, both clustered and scattered. Record peak geometry count, GPU memory and 95th-percentile frame time against a clean run on the same device. Repeat after reset to detect retained buffers. At the detail limit, preserve simulation events and simplify the visible mark.
