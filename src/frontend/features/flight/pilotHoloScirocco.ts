import layout from '../../../../backend/shipyard/Martian/assault-carrier/layout.json' with { type: 'json' };
import {
  chine, flankPoint, keel, podSlot, podT, railgunSeat, rake, shoulder,
} from '../../../../backend/shipyard/Martian/assault-carrier/section.mjs';
import type { HoloBuilder, Station } from './pilotHoloModel';
import type { FlightVehicle } from './vehicles';

export function buildScirocco(vehicle: FlightVehicle, { loft, shell, point, rim, flat }: HoloBuilder) {
  // The shipyard draws the carrier on a 200-unit keel. Nozzle axes and
  // apertures already come from the flight model in physical metres.
  const scale = vehicle.lengthM / layout.referenceLengthM;
  const p = (x: number, y: number, z: number) => point(x * scale, y * scale, z * scale);
  const centreline = (z: number, w: number, h: number, y = 0): Station =>
    [z * scale, w * scale, h * scale, 0, y * scale];

  const { nozzleStationM = 0, nozzleRadiusM: lip } = vehicle;
  const radius = layout.driveCaseRadiusM * scale;
  for (const [x, y] of vehicle.nozzles) {
    loft('detail', [
      [nozzleStationM, lip, lip, x, y], [5 * scale, radius, radius, x, y],
      [35 * scale, radius, radius, x, y], [43 * scale, radius * .85, radius * .85, x, y],
      [53 * scale, radius * .36, radius * .36, x * .6, y * .6],
    ], rim, 'drive');
  }
  loft('inset', [centreline(3, 6, 6), centreline(7, 9, 9), centreline(53, 9, 9)], rim);

  // The six flats end on one raked plane, under the overhanging crown.
  const ring = [
    [keel.x, keel.y], [chine.x, chine.y], [shoulder.x, shoulder.y],
    [-shoulder.x, shoulder.y], [-chine.x, chine.y], [-keel.x, keel.y],
  ];
  shell('hull', [51, 59, 87, 143, 184].map(z => ring.map(([x, y]) =>
    z === 51 ? p(x * .81, y * .81, z) : p(x, y, z === 184 ? rake(y) : z))));

  // The roof turns in before the foot of the bevel. Intersect both taper
  // lines so the sloping cheeks stay planar all the way to the lip.
  const crown = (z: number, foot: number, top: number, ridge = z) => [
    p(-foot, 16.9, z), p(foot, 16.9, z), p(top, 30.4, ridge), p(-top, 30.4, ridge),
  ];
  const taper = (z: number) => .054 * (z - 104);
  const knuckle = 192.15, tip = 193.25;
  const width = 17.7 - taper(knuckle);
  const bevel = (width - 7.25) / (200 - knuckle);
  const ridge = tip - (9 - taper(tip) - 2.25) / (bevel - .054);
  shell('armor', [
    crown(47, 13, 4.3), crown(54, 16, 7.3), crown(104, 17.7, 9),
    crown(knuckle, width, 9 - taper(ridge), ridge), crown(200, 7.25, 2.25, tip),
  ]);
  loft('detail', [
    centreline(60, 3.3, 1.45, 31.6), centreline(82, 3.3, 1.45, 31.6), centreline(90, 2.4, .8, 31),
  ], flat);

  for (const side of [-1, 1]) {
    // Roll each turret and pod bank with its sloping hull panel. Mirror
    // the local depth axis on the port side to preserve the winding.
    const flank = (z: number, t: number, depth: number, w: number, h: number) =>
      flat(w, h).map(([u, v]) => {
        const [x, y] = flankPoint(side, t + v, depth + side * u);
        return p(x, y, z);
      });
    const { z, t, depth } = railgunSeat;
    shell('detail', [
      flank(z - 19, t, 4, 4.5, 6), flank(z - 10, t, 5.4, 5.7, 7.5),
      flank(z + 9, t, 5.4, 5.7, 7.5), flank(z + 16, t, 4, 4.5, 6),
    ]);
    shell('armor', [
      flank(z - 7, t, depth + 3, 3, 3.5), flank(z - 4, t, depth + 4.2, 4.5, 4.13),
      flank(z + 2, t, depth + 4.2, 4.5, 4.13), flank(z + 7, t, depth + 5, 2.5, 3.5),
    ]);
    shell('detail', [z + 6, z + 21].map(end => flank(end, t, depth + 5.8, 1.35, 1.65)));
    shell('inset', [podSlot.z0, podSlot.z1].map(end => flank(end, podT, .3, .6, 4.15)));
    for (const station of layout.podStations) {
      shell('armor', [station - 3, station + 3].map(end => flank(end, podT, 1, .6, 2.7)));
    }
  }

  // Three individual ventral cradles between the end fairings.
  loft('detail', [centreline(82, 8, 5, -24), centreline(84, 9, 8, -27), centreline(90, 9, 8, -27)], flat);
  for (const z of layout.dropshipStations) {
    loft('inset', [centreline(z - 5.5, 11, 6, -25), centreline(z + 5.5, 11, 6, -25)], flat);
    loft('armor', [centreline(z - 3, 6.6, 5, -34.8), centreline(z + 3, 6.6, 5, -34.8)], flat);
  }
  loft('detail', [
    centreline(126, 10, 8, -27), centreline(145, 10, 8, -27), centreline(150, 9, 2, -21),
  ], flat);

  // Project the five launcher covers and lower shutter onto the bow rake.
  const bow = (x: number, y: number, w: number, h: number, depth: number) =>
    flat(w, h).map(([u, v]) => p(x + u, y + v, rake(y + v) + depth));
  shell('inset', [-.5, .4].map(d => bow(0, 10.4, 16, 4.7, d)));
  for (let i = -2; i <= 2; i++) {
    shell('glass', [.2, 1.2].map(d => bow(i * 6.5, 9.2, 2.3, 2.3, d)));
  }
  shell('detail', [-.3, 1.6].map(d => bow(0, -15, 9.5, 4, d)));
}
