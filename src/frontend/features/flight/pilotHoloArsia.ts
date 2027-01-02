import type { HoloBuilder, Station } from './pilotHoloModel';
import type { FlightVehicle } from './vehicles';

/** Hyperion, in metres from the nozzle plane of the shipyard's Heavy V3 export. */
export function buildArsia(vehicle: FlightVehicle, { loft, shell, point, rim, flat }: HoloBuilder) {
  const { nozzles, nozzleRadiusM: r, nozzleStationM = 0, lengthM } = vehicle;

  for (const [i, [x, y]] of nozzles.entries()) {
    const sx = Math.sign(x), sy = Math.sign(y);
    const bell: Station = [nozzleStationM, r, r, x, y];
    loft('armor', [bell, [20, 18, 18, x, y]], rim, 'drive');

    // Each mantle has a narrow outboard crest and a deep cut against the hangar.
    // Reflect the first quadrant, preserving the winding of the section.
    function mantle(z: number, outer: number, inner: number) {
      const ring = [
        [outer, outer - 6], [outer - 6, outer], [inner + 20, outer], [inner, outer - 20],
        [inner, inner + 24], [inner + 24, inner], [outer - 20, inner], [outer, inner + 20],
      ];
      if (sx !== sy) ring.reverse();
      return ring.map(([u, v]) => point(sx * u, sy * v, z));
    }
    shell('hull', [mantle(18, 86, 20), mantle(33, 86, 20), mantle(164, 82, 22), mantle(178, 77, 26)], 'inset');

    // The strut ends at the brake mouth used by pilotHoloDrive.
    const brake = vehicle.brakes?.mountsM[i];
    if (brake) {
      const [bx, by, bz] = brake;
      loft('detail', [[174, 14, 14, 43 * sx, 43 * sy], [bz, 7.5, 7.5, bx, by]], rim);
    }

    // Paired radiator webs splay out from the crest, above the two heat shields.
    for (const vertical of [false, true]) {
      const blade = (offset: number) => [[82, 37], [103.85, 41], [102, 97], [81, 109]].map(([u, z]) => {
        const v = 77 + (u - 82) * .5 + offset;
        return vertical ? point(sx * v, sy * u, z) : point(sx * u, sy * v, z);
      });
      // Extrude in the opposite direction after an odd number of reflections.
      const halfThickness = (vertical ? -1 : 1) * sx * sy * 1.1;
      shell('detail', [blade(halfThickness), blade(-halfThickness)]);
    }
    loft('armor', [[34, 1.8, 3, 86 * sx, 61 * sy], [157, 1.8, 3, 82 * sx, 61 * sy]], flat);
    loft('armor', [[34, 3, 1.8, 61 * sx, 86 * sy], [157, 3, 1.8, 61 * sx, 82 * sy]], flat);
  }

  // Hangar, reactor trunk, octagonal tower and the root of the fork.
  const belt = (z: number, radius: number, halfFlat: number) => {
    const a = radius, b = halfFlat;
    return [[a, b], [b, a], [-b, a], [-a, b], [-a, -b], [-b, -a], [b, -a], [a, -b]]
      .map(([x, y]) => point(x, y, z));
  };
  // arsia._tower after station conversion. Deep aft cuts clear the brakes,
  // then the flats reach their full 52 m width on the 70 m tower.
  shell('hull', [belt(45, 44, 25), belt(65, 49, 25), belt(184, 49, 25), belt(204, 34, 13),
    belt(290.125, 35, 17), belt(326.125, 35, 26), belt(415.57, 35, 26),
    belt(420.68, 29.25, 14.625), belt(431, 22, 13)]);
  loft('inset', [[40, 22, 22], [46, 22, 22]], rim);
  loft('inset', [[116, 19, 2, 0, -49], [179, 19, 2, 0, -49]], flat);

  for (const s of [-1, 1]) {
    // Side casemates and long outboard rails. The raised docking trunks sit
    // above and below them and carry the approach lights.
    loft('detail', [[345, 8, 10, 37 * s], [364, 12, 12, 40 * s], [417, 7, 10, 36 * s]], flat);
    loft('armor', [[349, 4, 5, 55 * s], [371, 5.5, 10, 55 * s], [450, 3, 5, 55 * s]], flat);
    loft('detail', [[343, 13, 7, 0, 37 * s], [417, 13, 7, 0, 37 * s]], flat);
    loft('glass', [[357, 6, 1.5, 0, 44 * s], [396, 6, 1.5, 0, 44 * s]], flat);
  }

  // Taper each jaw away from the slot. Their raked faces lean back in
  // opposite directions above and below the sensor rack.
  function jaw(z: number, inner: number, outer: number, w: number, rake = 0) {
    const top = w - Math.abs(outer - inner) * .25;
    const ring = [point(w, inner, z), point(top, outer, z - rake),
      point(-top, outer, z - rake), point(-w, inner, z)];
    return outer > inner ? ring : ring.reverse();
  }
  shell('hull', [jaw(426, 6, 25, 20), jaw(474, 6, 25, 20), jaw(488, 8, 38, 22), jaw(547, 8, 38, 22, 8)]);
  shell('detail', [jaw(426, -7, -25, 19), jaw(458, -7, -34, 20), jaw(496, -7, -30, 20, 8)]);
  loft('inset', [[427, 17, 7], [487, 17, 7]], flat);
  loft('armor', [[485, 18, 3, 0, 6], [542, 18, 3, 0, 6]], flat);
  loft('glass', [[540, 5, 2, 0, 6], [lengthM, 1.5, 1.5, 0, 6]], flat);
}
