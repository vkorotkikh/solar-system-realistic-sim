# Earth renderer integration

The host owns one canvas, renderer, simulation clock and planetary system. The visual port adds a measured Earth in that scene. Opening a focused workspace is independent of descending to the surface. The host retains the original mapped sphere for rollback and comparison. No impact, editing, climate or deformation engine belongs to this port.

## Source pins

| Component | Origin | Host boundary |
|---|---|---|
| Solar model, other bodies and four global Earth maps | Simulator `40a702b0` | Keep the shared map loader, historical imagery and attribution in NOTICE.md |
| WGS84, cube faces, instanced geometry, surface sampling, camera math and data readers | [Earth fa58c92](https://github.com/vkorotkikh/solar-system-realistic-earth/tree/fa58c9233ca4581925ff8be6d32b3ea1003c717e) | Adapt the original TypeScript and shader sources in src/frontend/features/earth. Replace the standalone application with the host lifecycle |
| Night lights and scattering | [Earth 7757b81](https://github.com/vkorotkikh/solar-system-realistic-earth/tree/7757b81acc26a4de777f3b4b706ff97d2d3a25ab) | Separate visual resources and checks |
| Finer land | Earth `261f7dd` T20 builder and decode fixtures | Indexed local tiles and a bounded cache |

The two repositories share the original author. Earth’s PROVENANCE.md traces the first extraction back to simulator `83c1a55a`. Retain the project LICENSE and each product’s own notices. No external terrain data is included in the repository.

## Review sequence

1. Pin the four orbital textures and isolate diagnostic controls.
2. Adopt ellipsoid geometry in the host and retain a legacy comparison.
3. Stage and serve verified local data.
4. Attach terrain, colour and reference water.
5. Preserve precision and orbit visibility at close range.
6. Enable descent, ground controls, picking and free flight.
7. Add night lighting and atmosphere.
8. Add a shared Earth workspace.
9. Validate the combined view and failure paths.
10. Decode finer local land tiles.
11. Maintain resident tiles near the eye.
12. Refine coasts and verify agreement with reference samples.

For comparisons use a 58° vertical FOV, a camera 2.3 mean radii along normalized (0.35, 0.32, 1), and local illumination along normalized (−0.24, 0.35, 1). Check both scales. A change in lighting cannot demonstrate relief. Verify that a known peak actually occludes a marker.
