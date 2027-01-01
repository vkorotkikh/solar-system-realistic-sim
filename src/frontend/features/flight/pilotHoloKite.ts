import { KITE } from './bayDynamics';
import type { HoloBuilder } from './pilotHoloModel';
import type { FlightVehicle } from './vehicles';

export function buildKite(vehicle: FlightVehicle, { loft, shell, point, flat, rim }: HoloBuilder) {
  // The berth drawing measures from midships, the flight model from the feet.
  const mid = vehicle.lengthM / 2;
  const sides = [-1, 1];

  // Keep the shipyard's eight corners, omitting the seams on its flat panels.
  const corners = [1, 2, 5, 6].map(i => KITE.halfSection[i]);
  const ring = (z: number, width: number, offset: number) => sides.flatMap(s =>
    corners.map(([x, y]) => point(s * width * x, s * (width * y + offset), mid + z)));
  // The chine translates in depth independently of the flare in beam.
  const hull = KITE.stations.map(([z, w], i) => ring(z, w, KITE.depthOffsetsM[i]));
  const [nose, width] = KITE.stations[KITE.stations.length - 1];
  hull.push(ring(nose + .4, width - .3, 0));
  shell('hull', hull);

  const rotatedFlat = (angle: number) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    return (w: number, h: number) => flat(w, h).map(([u, v]) => [c * u - s * v, s * u + c * v]);
  };

  // Twelve facets seat all six landing feet on the bell at equal radii.
  const bellRim = (radius: number) => Array.from({ length: 12 }, (_, i) =>
    [radius * Math.cos(i * Math.PI / 6), radius * Math.sin(i * Math.PI / 6)]);
  const { nozzleStationM = 0, nozzleRadiusM: r } = vehicle;
  const throat = nozzleStationM + 4.52, cap = mid + KITE.stations[0][0];
  for (const [x, y] of vehicle.nozzles) {
    loft('detail', [[nozzleStationM, r, r, x, y], [nozzleStationM + .17, 5.3, 5.3],
      [throat - 2, 4.91, 4.91], [throat, 4.1, 4.1]], bellRim, 'drive');
  }
  loft('inset', [[throat, 3.52, 3.52], [cap, 3.52, 3.52]], bellRim);
  for (let i = 0; i < 6; i++) {
    const angle = (i + .5) * Math.PI / 3;
    const x = Math.sin(angle), y = -Math.cos(angle);
    loft('armor', [[0, .91, .19, 4.86 * x, 4.86 * y],
      [1.9, .24, .18, 5.36 * x, 5.36 * y]], rotatedFlat(angle));
    loft('armor', [[throat, .23, .21, 4 * x, 4 * y],
      [cap, .23, .21, 5 * x - y, 5 * y + x]], rotatedFlat(angle));
  }

  // Three pairs of mounts. The aft pair is clocked 90° around the keel.
  function mount(x: number, y: number, z: number, root: number, reach: number, base = root - .23) {
    // One miniature coaming, carriage and barrel stand in for the full
    // linkage. When folded, the shutter above the coaming sets the profile.
    function section(offset: number, inner: number, outer: number, w: number, low: number, high: number) {
      return flat(1, w).map(([u, v]) => {
        const r = u > 0 ? outer : inner, folded = u > 0 ? high : low;
        return point(x * r - y * v, y * r + x * v, mid + z + offset,
          [x * folded - y * v, y * folded + x * v]);
      });
    }
    shell('inset', [-2.605, 2.605].map(h => section(h, base, root + .791, 1.54, base, root + 1.791)));
    shell('armor', [-.8, .66].map(h => section(h, root, reach, .67, root, root + 1.55)));
    const gun = reach - 1.21;
    shell('detail', [.66, 2.5].map(h => section(h, gun - .24, gun + .24, .24, root + .67, root + 1.15)));
  }

  for (const s of sides) {
    // The forward coaming runs into the narrower bevel at its bow end.
    mount(s, 0, 17.55, 5.9, 8.53, 4.22);
    mount(s, 0, 2.16, 8.85, KITE.radiusM);
    mount(0, s, -13.17, 7.06, 10.18);

    // Both launch collars face forward from the dorsal side of the shoulder.
    const tubeX = 7.44 * s;
    loft('armor', [[mid + 6.16, 1, 1, tubeX, 2.12], [mid + 7.22, .72, .72, tubeX, 2.12],
      [mid + 7.55, .63, .63, tubeX, 2.12]], rim);
    loft('inset', [[mid + 7.55, .52, .52, tubeX, 2.12], [mid + 7.60, .52, .52, tubeX, 2.12]], rim);

    // Shoulder vents on the dorsal chines, plating below and four coolant trunks aft.
    for (const t of sides) {
      const x = 6.16 * s, y = 5.18 * t;
      loft(t > 0 ? 'inset' : 'armor', [[mid - .66, 2.38, .15, x, y], [mid + 4.85, 2.38, .15, x, y]],
        rotatedFlat(-s * t * Math.atan2(.545, .59)));
      loft('detail', [[mid - 17.13, .59, .25, 4.86 * s, 5.26 * t],
        [mid - 9.83, .59, .25, 4.86 * s, 5.26 * t]], rotatedFlat(-s * t * Math.atan2(.545, .59)));
    }

    // The longer port antenna marks the extreme bow, above the tapered forepeak.
    const port = s < 0;
    const x = port ? -2.54 : 2.1, w = port ? 1.37 : 1.03;
    const shield = port ? 28.4 : 26.2;
    shell('armor', [19.03, shield].map(z => flat(w, .52).map(([u, v]) =>
      point(x + u, 3.55 + v, mid + z - (z === shield ? .65 * s * u : 0)))));
    for (const primary of [true, false]) {
      const dx = s * w * (primary ? .17 : .72);
      const root = mid + shield - .65 * s * dx - .26;
      const tip = vehicle.lengthM - (port ? 0 : 2.1) - (primary ? 0 : 1.04);
      const radius = primary ? .124 : .081;
      loft('glass', [[root, .18, .18, x + dx, 3.55], [tip, radius, radius, x + dx, 3.55]], flat);
    }
  }

  // The separate ventral railgun runs forward from the D08 magazine.
  const breech = mid + KITE.deckBaseM + 3 * KITE.pitchM - .06;
  loft('detail', [[breech, .46, .54, 2.18, -6.09], [mid + 28.35, .31, .51, 2.18, -6.09]], flat);

  const hatch = mid + KITE.deckBaseM + 7 * KITE.pitchM;
  loft('inset', [[hatch - .13, 1.87, .43, 0, 5.31], [hatch + 2.85, 1.87, .43, 0, 5.31]], flat);
  loft('glass', [[hatch + 2.825, .53, .03, 0, 5.96], [hatch + 2.875, .53, .03, 0, 5.96]], flat);
  const cargo = mid + KITE.deckBaseM + 1.27;
  loft('inset', [[cargo - 1.16, .2, 1.41, 7.04], [cargo + 1.16, .2, 1.41, 7.04]], flat);
}
