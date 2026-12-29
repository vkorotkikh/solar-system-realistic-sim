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
    // The outer shell is straight between the aft lip and the brow. Seat
    // each vent separately and leave a shadow joint between adjacent plates.
    const mantle = facet(turn, side, [37.526, 11.195, 89], 45, -.025048);
    const pitch = 25.3;
    mantle(box, 'graphite', [.04, 0, 0], [.32, 5.7, 5 * pitch]);
    for (let i = 0; i < 5; i++) {
      const centre = (i - 2) * pitch;
      mantle(box, 'copper', [.34, 0, centre], [.42, 4.98, pitch - 1.34]);
      const z = centre - 8.7;
      for (const dz of [2.3, 3.5, 4.7, 5.9, 14, 15.2, 16.4]) {
        mantle(box, 'shadow', [.56, -.08, z + dz], [.11, 2.9, .25]);
      }
      if (i === 4) continue;
      mantle(box, 'shadow', [.61, -.1, z], [.21, 4.51, 1.4]);
      mantle(lamp, 'ice', [.77, -.1, z], [.2, 3.97, .74]);
    }

    // The marker strip sits inboard of the ribbed sill on the lower return.
    const flank = facet(turn, side, [-3.68, 30.549, 120], 90, -.017711);
    flank(box, 'graphite', [.08, 0, 0], [.3, 6.62, 12.1]);
    flank(box, 'shadow', [.28, 0, 0], [.25, 5.58, 10.86]);
    for (const z of [-4.2, -2.43, -.66, 2.43, 4.2]) {
      flank(lamp, 'ice', [.43, 0, z], [.19, 3.04, .48]);
    }

    // Flush marker block at the last joint before the shoulder wrap.
    const neck = facet(turn, side, [28.992, 17.378, 155.35], 45, -.025048);
    neck(box, 'graphite', [.73, 0, 0], [.43, 7.46, 2.23]);
    for (const y of [-2.46, -.86, 1.94]) neck(lamp, 'port', [1.01, y, 0], [.21, 1, .68]);

    // The two strips face forward on the closed bulkhead at station 143.8.
    const well = facet(turn, side, [8.98, 8.98, 177.83], 45, 0);
    well(box, 'graphite', [0, 0, .13], [4.23, 5.98, .44]);
    for (const y of [-1.46, 1.46]) {
      well(box, 'shadow', [0, y, .37], [3.57, 1.44, .21]);
      well(lamp, 'ice', [0, y, .52], [2.78, .86, .23]);
    }

    // A small shoe on the edge of each swept blade.
    const fin = facet(turn, side, [63.693, 10.771, 89], 18, -.033689);
    fin(box, 'steel', [-.1, 0, 0], [.69, .99, 3.86]);
    fin(box, 'shadow', [.26, 0, 0], [.31, .94, 2.85]);
    fin(lamp, 'port', [.46, 0, 0], [.22, .72, 1.77]);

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
