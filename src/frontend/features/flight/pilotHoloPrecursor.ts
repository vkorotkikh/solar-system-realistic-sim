import {
  axialScale, bay, forwardZ, plateauHalf, raisedY, raisedZ, ventralZ,
} from '../../../../backend/shipyard/Martian/battlecruiser-precursor/stations.mjs';
import type { HoloBuilder, Station } from './pilotHoloModel';
import type { FlightVehicle } from './vehicles';

// The precursor drawings use 463 units along the keel. Transverse dimensions
// and all nozzle coordinates are already in flight metres.
const at = (z: number, w: number, h: number, x = 0, y = 0): Station => [z * axialScale, w, h, x, y];

function bevel(w: number, h: number) {
  const c = Math.min(8, w * .3, h * .5);
  return [[w, h - c], [w - c, h], [c - w, h], [-w, h - c],
    [-w, c - h], [c - w, -h], [w - c, -h], [w, c - h]];
}

export function buildPrecursor(vehicle: FlightVehicle, { loft, shell, point, rim, flat }: HoloBuilder) {
  const { nozzles, nozzleRadiusM: r, nozzleStationM = 0, lengthM } = vehicle;
  // The octagonal drive shields have flats on the cardinal axes.
  const a = Math.cos(Math.PI / 8), b = Math.sin(Math.PI / 8);
  const casing = (w: number, h: number) => rim(w, h).map(([x, y]) => [a * x - b * y, b * x + a * y]);
  for (const [x, y] of nozzles) {
    const nx = Math.sign(x) * Math.SQRT1_2, ny = Math.sign(y) * Math.SQRT1_2;
    loft('detail', [[nozzleStationM, r, r, x, y], at(21, 20, 20, x, y), at(117, 20, 20, x, y),
      at(136, 14, 14, x, y), at(187, 8, 8, x - 16.32 * nx, y - 16.32 * ny)], casing, 'drive');

    // The diagonal web carries the casing on the keel's chamfered corner.
    const web = (w: number, h: number) => flat(w, h).map(([u, v]) => [u * nx - v * ny, u * ny + v * nx]);
    loft('inset', [at(42, 7.5, 8, x - 19 * nx, y - 19 * ny),
      at(136, 11.5, 9, x - 15 * nx, y - 15 * ny)], web);

    // Twin cooling blades fan out from each diagonal casing. The shorter
    // outer edge gives each blade its own swept leading and trailing edges.
    for (const side of [-1, 1]) {
      const angle = Math.atan2(ny, nx) + side * .31;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const rootX = x + 17 * nx - side * 5.6 * ny;
      const rootY = y + 17 * ny + side * 5.6 * nx;
      const edge = (root: number, tip: number) => flat(7, 1).map(([u, v]) => point(
        rootX + (u + 6.36) * dx - v * dy, rootY + (u + 6.36) * dy + v * dx,
        (u > 0 ? tip : root) * axialScale,
      ));
      shell('armor', [edge(35, 42), edge(97, 82)]);
    }
  }

  loft('hull', [at(36, 25, 21), at(41, 30, 24), at(187, 30, 28), at(335, 30, 27)], bevel);
  loft('inset', [at(32, 15, 15), at(37, 19, 19)], rim);
  for (const s of [-1, 1]) {
    // The plant and its service spine deepen the keel between the drives.
    loft('detail', [at(42, 19.6, 13, 0, 31.5 * s), at(90, 19.6, 13, 0, 31.5 * s),
      at(143, 19.6, 3, 0, 23 * s)]);

    // Each swept wing carries one launcher trunk and three opposed pairs of mounts.
    const wing = (z: number, edge: number) => at(z, (edge - 27) / 2, 6, (edge + 27) * s / 2);
    loft('hull', [wing(140, 51), wing(198, 70.29), wing(274, 70.29), wing(308, 34.5)], flat);
    loft('armor', [at(bay.aft, 7, 7.5, 40 * s), at(bay.rim, 7, 7.5, 40 * s)], flat);
    for (const [x, z] of [[53, 186], [60, 225], [55, 264]]) {
      loft('detail', [at(z - 6, 5.5, 16, x * s), at(z + 6, 5, 17.5, (x + 2) * s)], flat);
    }
  }

  if (vehicle.id === 'ascraeus') {
    // Acheron's long incline levels off under the raised dorsal battery.
    loft('armor', [at(187, 11, 3, 0, 23), at(224, 23, 7.5, 0, 27.5),
      at(raisedZ - plateauHalf, 23, 13, 0, 33), at(raisedZ + plateauHalf, 23, 13, 0, 33),
      at(328, 17, 5, 0, 24.5)], flat);

    // Wide hammerhead above a narrower jaw. Keep the missile gallery dark
    // and set back from both lips so the split reads even looking aft.
    loft('hull', [at(335, 28, 9, 0, 15), at(378, 30, 11.5, 0, 17.5),
      at(401, 46, 11.5, 0, 17.5), at(451, 46, 10, 0, 16), at(461, 38, 8, 0, 14)], bevel);
    loft('inset', [at(334, 23, 8), at(448, 23, 7)], flat);
    loft('detail', [at(335, 28, 9, 0, -15), at(428, 30, 10, 0, -16), at(457, 27, 7, 0, -13)]);
    loft('glass', [at(460, 8, 6, 0, 14), [lengthM, 7, 5, 0, 14]], flat);

    for (const [z, y] of [[raisedZ, raisedY], [forwardZ, 30], [ventralZ, -27]]) {
      const side = Math.sign(y);
      loft('armor', [at(z - 10, 10, 8, 0, y + 2.2 * side), at(z + 8, 8, 7, 0, y + 2 * side)], flat);
      for (const x of [-4.5, 4.5]) {
        const axis = y + 5.2 * side;
        loft('detail', [at(z + 6, 2.5, 3, x, axis), at(z + 26, 2, 2, x, axis)], flat);
      }
    }
  } else {
    // Pavonis has two fixed rails under the raked brow, a short lower
    // keel and an instrument rack projecting beyond the recessed muzzles.
    loft('armor', [at(335, 29, 25), at(369, 29, 25)], bevel);
    loft('hull', [at(368, 27, 14, 0, 10), at(424, 27, 11, 0, 7), at(451, 21, 9, 0, 5)], bevel);
    loft('detail', [at(368, 26.8, 13, 0, -10), at(399, 23, 8, 0, -16), at(413, 19, 5.5, 0, -15)], bevel);
    loft('armor', [at(369, 9.6, 2.5, 0, 24.7), at(450, 4.4, 2, 0, 14)], flat);
    for (const s of [-1, 1]) {
      loft('inset', [at(369, 3, 2, 13 * s, 23), at(450, 3, 2, 7.5 * s, 13)], flat);
      loft('armor', [at(369, 4, 2, 20 * s, 24), at(450, 3, 2, 14 * s, 13)], flat);
      loft('glass', [at(446, 3, 3, 10 * s, 8), at(451.5, 3, 2, 10 * s, 8)], flat);
    }
    loft('detail', [at(449, 13, 2, 0, -1), [lengthM, 1, 1, 0, -1]], flat);
  }
}
