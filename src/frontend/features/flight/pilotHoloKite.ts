import { KITE } from './bayDynamics';
import type { HoloBuilder, Station } from './pilotHoloModel';
import type { FlightVehicle } from './vehicles';

export function buildKite(vehicle: FlightVehicle, { loft, shell, point, flat }: HoloBuilder) {
  // The berth drawing measures from midships, the flight model from the feet.
  const mid = vehicle.lengthM / 2;
  const sides = [-1, 1];

  // Keep the shipyard's eight corners, omitting the seams on its flat panels.
  const corners = [1, 2, 5, 6].map(i => KITE.halfSection[i]);
  shell('hull', KITE.stations.map(([z, width]) => sides.flatMap(s =>
    corners.map(([x, y]) => point(s * width * x, s * width * y, mid + z)))));

  const rotatedFlat = (angle: number) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    return (w: number, h: number) => flat(w, h).map(([u, v]) => [c * u - s * v, s * u + c * v]);
  };

  // Twelve facets seat all six landing feet on the bell at equal radii.
  const bellRim = (radius: number) => Array.from({ length: 12 }, (_, i) =>
    [radius * Math.cos(i * Math.PI / 6), radius * Math.sin(i * Math.PI / 6)]);
  const { nozzleStationM = 0, nozzleRadiusM: r } = vehicle;
  for (const [x, y] of vehicle.nozzles) {
    loft('detail', [[nozzleStationM, r, r, x, y], [mid - 29.57, 5.19, 5.19],
      [mid - 26.85, 4.15, 4.15]], bellRim, 'drive');
  }
  loft('inset', [[mid - 26.85, 3.7, 3.7], [mid - 23.6, 3.7, 3.7]], bellRim);
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    const x = Math.sin(angle), y = -Math.cos(angle);
    loft('armor', [[0, .52, .28, 5.18 * x, 5.18 * y],
      [mid - 30.8, .64, .24, 5.09 * x, 5.09 * y]], rotatedFlat(angle));
    loft('armor', [[mid - 26.85, .23, .21, 4 * x, 4 * y],
      [mid - 23.6, .23, .21, 5 * x - y, 5 * y + x]], rotatedFlat(angle));
  }

  // Three pairs of mounts. The aft pair is clocked 90° around the keel.
  function mount(x: number, y: number, z: number, root: number, reach: number) {
    const station = (offset: number, radius: number, depth: number, width: number): Station =>
      [mid + z + offset, x ? depth : width, y ? depth : width, radius * x, radius * y];
    loft('inset', [station(-2.07, root, .35, 1.36), station(2.07, root, .35, 1.36)], flat);
    const centre = (root + reach) / 2, span = (reach - root) / 2;
    loft('armor', [station(-.75, centre, span, .67), station(.66, centre, span, .67)], flat);
    loft('detail', [station(.66, reach - 1.26, .37, .37), station(2.42, reach - 1.26, .25, .25)], flat);
  }

  for (const s of sides) {
    mount(s, 0, 17.05, 5.08, 8.53);
    mount(s, 0, 2.26, 8.67, KITE.radiusM);
    mount(0, s, -13.17, 5.49, 10.18);

    // Shoulder vents on the dorsal chines, plating below and four coolant trunks aft.
    for (const t of sides) {
      const x = 6.16 * s, y = 5.18 * t;
      loft(t > 0 ? 'inset' : 'armor', [[mid - .66, 2.38, .15, x, y], [mid + 4.85, 2.38, .15, x, y]],
        rotatedFlat(-s * t * Math.atan2(.545, .59)));
      loft('detail', [[mid - 17.32, .35, .41, 4.15 * s, 4.04 * t],
        [mid - 9.98, .35, .41, 4.15 * s, 4.04 * t]], flat);
    }

    // The longer port antenna marks the extreme bow, above the tapered forepeak.
    const port = s < 0;
    const x = port ? -2.54 : 1.94, w = port ? 1.37 : 1.015;
    const cap = port ? 28.42 : 26.25, tip = vehicle.lengthM - (port ? 0 : 2.18);
    shell('armor', [19, cap].map(z => flat(w, .53).map(([u, v]) =>
      point(x + u, 2.75 + v, mid + z - (z === cap ? .91 * s * u / w : 0)))));
    loft('glass', [[mid + cap - .2, .24, .24, x, 2.75], [tip, .16, .16, x, 2.75]], flat);
  }

  const hatch = mid + KITE.deckBaseM + 7 * KITE.pitchM;
  loft('inset', [[hatch, 1.87, .43, 0, 5.31], [hatch + 2.98, 1.87, .43, 0, 5.31]], flat);
  loft('glass', [[hatch + 2.52, 1.25, .15, 0, 5.83], [hatch + 2.86, 1.25, .15, 0, 5.83]], flat);
}
