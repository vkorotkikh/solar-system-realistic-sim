// Coordinates on one nacelle in metres, measured from its nozzle centre.
// +x runs outboard along the diagonal. The second side mirrors across xz.
// Keep the basis right-handed on both sides and follow the taper of each flat.
function facet(turn, side, [x, y, z], azimuth, slope) {
  const radians = Math.PI / 180;
  const u = Math.cos(turn * radians), v = Math.sin(turn * radians);
  const radius = 49.5 * Math.SQRT2 + x;
  const origin = [u * radius - v * y * side, v * radius + u * y * side, z];
  const angle = (turn + side * azimuth) * radians;
  const c = Math.cos(angle), s = Math.sin(angle), k = 1 / Math.hypot(1, slope);
  const normal = [c * k, s * k, -slope * k];
  const across = [-s, c, 0];
  const along = [c * slope * k, s * slope * k, k];
  return (emit, finish, [depth, offset, station], size) => {
    const centre = origin.map((n, i) =>
      n + depth * normal[i] + side * offset * across[i] + station * along[i]);
    emit(finish, centre, size, [normal, across, along]);
  };
}

export function driveLights({box, lamp}) {
  for (const turn of [45, 135, 225, 315]) for (const side of [-1, 1]) {
    // Follow the long bevel at (y - x) / sqrt(2) = -12.7 in the pod template.
    // The two narrow ribs before each lens leave the dark vent channels open.
    const mantle = facet(turn, side, [30.334, 10.128, 88.586], 45, -.036538);
    mantle(box, 'graphite', [.04, 0, 0], [.32, 4.68, 124.5]);
    function plate(aft, fore, offset, width, height) {
      mantle(box, 'copper', [.14 + height / 2, offset, (aft + fore) / 2],
        [height, width, fore - aft]);
    }
    const joints = [8.8, 5.5, 9.6, 6.9];
    for (let i = 0; i < joints.length; i++) {
      const z = (i - 2) * 24.9 - 2.5;
      const seam = z + joints[i];
      const step = i % 2 ? -.22 : .22;
      plate(z - 9.5, z - 4.84, 0, 3.56, .29);
      plate(z - 4.2, z - 3.4, step, 3.12, .36);
      plate(z - 2.76, z - 1.56, step, 3.12, .36);
      plate(z + 1.56, seam, -step, 3.64, .34);
      plate(seam + .84, z + 14.5, step, 3.28, .25);
      // Narrow transverse vents alternate sides with the panel steps.
      for (const dz of [2.25, 2.96, 3.67, 4.38]) {
        mantle(box, 'shadow', [.48, -2 * step, z + dz], [.1, 2.16, .27]);
      }
      mantle(box, 'shadow', [.3, 0, z], [.36, 4.26, 1.72]);
      mantle(lamp, 'ice', [.51, 0, z], [.2, 3.54, .72]);
    }
    plate(37.8, 49.6, 0, 3.58, .32);
    plate(50.5, 61.8, -.36, 2.86, .24);

    // Fourth access plate, forward of the three painted recognition stripes.
    // Two separate beds sit below the rails and transverse guard ribs.
    const flank = facet(turn, side, [-5.12, 22.665, 122.982], 90, -.034156);
    flank(box, 'graphite', [.07, 0, 0], [.32, 6.7, 15.5]);
    flank(box, 'shadow', [.27, 0, -2.52], [.24, 4.8, 5.98]);
    flank(box, 'shadow', [.27, 0, 3.72], [.24, 4.8, 4.02]);
    for (const z of [-4.6, -2.52, -.44, 2.68, 4.76]) {
      flank(lamp, 'ice', [.46, 0, z], [.2, 3.9, .72]);
    }
    for (const y of [-2.78, 2.78]) {
      flank(box, 'steel', [.38, y, 0], [.48, .34, 13.9]);
      flank(box, 'copper', [.63, y, -4.16], [.14, .27, 3.28]);
    }
    for (const z of [-6.12, 1.08, 6.32]) {
      flank(box, 'graphite', [.43, 0, z], [.55, 5.22, .57]);
    }

    // The neck markers sit midway down the hood bevel at template station 130.5.
    const neck = facet(turn, side, [17.916, 17.916, 162.843], 45, -.149675);
    neck(box, 'graphite', [.05, 0, 0], [.34, 11.5, 3.2]);
    neck(box, 'shadow', [.26, -3.04, 0], [.24, 4.48, 1.85]);
    neck(box, 'shadow', [.26, 3.94, 0], [.24, 2.96, 1.85]);
    for (const y of [-4.08, -2]) neck(lamp, 'port', [.45, y, 0], [.21, 1.15, .88]);
    neck(lamp, 'port', [.45, 3.94, 0], [.21, 2.08, .76]);
    for (const y of [.08, .94, 1.8]) neck(box, 'steel', [.33, y, 0], [.34, .35, 2.64]);

    // The paired markers sit flush on the solid shoulder plate. Cycle the
    // facet axes so the face normal of each lens points toward the bow.
    const shoulder = facet(turn, side, [8.45, 8.45, 175.906], 45, 0);
    const forward = emit => (finish, centre, [r, t, z], [radial, tangent, axial]) =>
      emit(finish, centre, [z, r, t], [axial, radial, tangent]);
    shoulder(forward(box), 'shadow', [0, 0, .09], [3.96, 5.28, .34]);
    for (const y of [-1.58, 1.58]) shoulder(forward(lamp), 'ice', [0, y, .28], [2.76, .85, .24]);

    // A small shoe on the leading end of each radiator web. Its aft tip
    // already carries the amber position light.
    const fin = facet(turn, side, [58.507, 11.605, 78.828], 18, -.049144);
    fin(box, 'steel', [-.1, 0, 0], [.84, .82, 4.6]);
    fin(box, 'shadow', [.27, 0, 0], [.38, .76, 3.1]);
    fin(lamp, 'port', [.52, 0, 0], [.25, .65, 1.96]);

    // Straddle the raked rear lip at 45 degrees so the warnings read both
    // abeam and from astern. The inboard facets carry single cream dashes.
    const outer = facet(turn, side, [16.76, 16.197, 16.543], 45, 1);
    const inner = facet(turn, side, [-15.241, 16.816, 18.943], 135, 1);
    for (const rim of [outer, inner]) {
      rim(box, 'graphite', [-.4, 0, 0], [1.8, 5.18, 1.56]);
      rim(box, 'shadow', [.54, 0, 0], [.34, 4.09, 1.33]);
    }
    for (const y of [-1, 1]) outer(lamp, 'red', [.8, y, 0], [.27, .98, .8]);
    inner(lamp, 'warm', [.8, 0, 0], [.27, 2.66, .68]);
  }
}
