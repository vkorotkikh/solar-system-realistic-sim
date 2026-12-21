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
    // Follow _mantle_edge at v = -12.7 between template stations 14 and 120.
    // The four lit plates leave a plain expansion panel at the forward end.
    const mantle = facet(turn, side, [30.334, 10.128, 88.586], 45, -.036538);
    const pitch = 24.9;
    mantle(box, 'graphite', [.04, 0, 0], [.32, 6.8, 5 * pitch]);
    mantle(box, 'steel', [.2, -3.13, 0], [.24, .24, 5 * pitch - .6]);
    for (let i = 0; i < 5; i++) {
      const centre = (i - 2) * pitch;
      mantle(box, 'copper', [.31, .1, centre], [.34, 5.94, pitch - .47]);
      if (i === 4) continue;
      const z = centre - 2.5;
      for (const dz of [-4, -2.47, 2.47, 4]) {
        mantle(box, 'shadow', [.48, -.59, z + dz], [.12, 3.12, .32]);
      }
      mantle(box, 'shadow', [.49, -.59, z], [.24, 4.5, 1.5]);
      mantle(lamp, 'ice', [.65, -.59, z], [.2, 3.87, .78]);
    }

    // Fourth access plate, forward of the three painted recognition stripes.
    // Two separate beds sit below the rails and transverse guard ribs.
    const flank = facet(turn, side, [-3.714, 19.065, 122.982], 90, -.034156);
    flank(box, 'graphite', [.07, 0, 0], [.32, 10.3, 15.5]);
    flank(box, 'shadow', [.27, 0, -2.52], [.24, 7.48, 5.98]);
    flank(box, 'shadow', [.27, 0, 3.72], [.24, 7.48, 4.02]);
    for (const z of [-4.6, -2.52, -.44, 2.68, 4.76]) {
      flank(lamp, 'ice', [.46, 0, z], [.2, 6.1, .78]);
    }
    for (const y of [-4.28, 4.28]) {
      flank(box, 'steel', [.38, y, 0], [.48, .44, 13.9]);
      flank(box, 'copper', [.63, y, -4.16], [.14, .36, 3.28]);
    }
    for (const z of [-6.12, 1.08, 6.32]) {
      flank(box, 'graphite', [.43, 0, z], [.55, 7.9, .57]);
    }

    // The neck markers follow the bevel of the forward thrust collar.
    const neck = facet(turn, side, [12.153, 12.569, 163.413], 45, -.02992);
    neck(box, 'graphite', [.05, 0, 0], [.34, 11.5, 3.2]);
    neck(box, 'shadow', [.26, -3.04, 0], [.24, 4.48, 1.85]);
    neck(box, 'shadow', [.26, 3.94, 0], [.24, 2.96, 1.85]);
    for (const y of [-4.08, -2]) neck(lamp, 'port', [.45, y, 0], [.21, 1.15, .88]);
    neck(lamp, 'port', [.45, 3.94, 0], [.21, 2.08, .76]);
    for (const y of [.08, .94, 1.8]) neck(box, 'steel', [.33, y, 0], [.34, .35, 2.64]);

    // The shadow liner carries a short inward ledge below the socket rim.
    // Its radial slits face the bow, leaving the arm clear in the middle.
    const well = facet(turn, side, [9, 9, 175.5], 45, 0);
    well(box, 'shadow', [-.1, 0, 0], [3.96, 5.28, .74]);
    for (const y of [-1.58, 1.58]) well(lamp, 'ice', [-.39, y, .45], [2.76, .85, .24]);

    // A small shoe on the leading end of each radiator web. Its aft tip
    // already carries the amber position light.
    const fin = facet(turn, side, [55.298, 11.078, 109.5], 18, -.073603);
    fin(box, 'steel', [-.1, 0, 0], [.84, 1.26, 4.6]);
    fin(box, 'shadow', [.27, 0, 0], [.38, 1.16, 3.1]);
    fin(lamp, 'port', [.52, 0, 0], [.25, .92, 1.96]);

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
