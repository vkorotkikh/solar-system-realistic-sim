import { Vector3 } from 'three';
import type { FlightVehicle } from './vehicles';

type Tone = 'hull' | 'detail' | 'glass' | 'drive';
type Station = [z: number, halfBeam: number, halfHeight: number, x?: number, y?: number];
type Model = { points: Vector3[]; faces: { indices: number[]; tone: Tone }[] };
const models = new WeakMap<FlightVehicle, Model>();

// Transverse sections run counterclockwise viewed from the bow.
function chine(w: number, h: number) {
  // A common slope keeps the side panels planar as the keel deepens.
  const top = w - h * .5;
  return [[w, 0], [top, h], [-top, h], [-w, 0], [-top, -h], [top, -h]];
}
const flat = (w: number, h: number) => [[w, h], [-w, h], [-w, -h], [w, -h]];
const rim = (w: number, h: number) => Array.from({ length: 8 }, (_, i) =>
  [w * Math.cos(i * Math.PI / 4), h * Math.sin(i * Math.PI / 4)]);

/** Simplified shipyard silhouettes, in body metres about the hull midpoint. */
export function pilotHoloModel(vehicle: FlightVehicle): Model {
  const cached = models.get(vehicle);
  if (cached) return cached;

  const { lengthM, id, nozzles, nozzleRadiusM: r, nozzleStationM = 0 } = vehicle;
  const points: Vector3[] = [];
  const faces: Model['faces'] = [];
  const point = (x: number, y: number, z: number) => points.push(new Vector3(x, y, z - lengthM / 2)) - 1;

  // Connect stern-to-bow sections with outward-facing panels and close both ends.
  function shell(tone: Tone, rings: number[][], aft = tone) {
    faces.push({ tone: aft, indices: [...rings[0]].reverse() });
    for (let k = 1; k < rings.length; k++) {
      const a = rings[k - 1], b = rings[k];
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length;
        faces.push({ tone, indices: [a[i], a[j], b[j], b[i]] });
      }
    }
    faces.push({ tone, indices: rings[rings.length - 1] });
  }

  function loft(tone: Tone, stations: Station[], section = chine, aft = tone) {
    shell(tone, stations.map(([z, w, h, x = 0, y = 0]) =>
      section(w, h).map(([u, v]) => point(x + u, y + v, z))), aft);
  }

  // Use the actual lip positions and sizes so the jets stay attached through a flip.
  for (const [x, y] of nozzles) {
    const bell: Station = [nozzleStationM, r, r, x, y];
    if (id === 'kite') {
      loft('detail', [bell, [5.65, 4.1, 4.1], [9, 5.5, 5.5]], rim, 'drive');
    } else if (id === 'scirocco') {
      loft('detail', [bell, [10, 12, 12, x, y], [53, 12, 12, x, y], [78, 9, 9, x * .64, y * .64]], rim, 'drive');
    } else if (id === 'arsia') {
      const sx = Math.sign(x), sy = Math.sign(y);
      const offset = 44 / Math.SQRT2; // Diagonal brake mouths on the strut tips.
      loft('detail', [bell, [22, 28, 28, x, y], [154, 24, 24, x, y],
        [283.25, 10, 10, offset * sx, offset * sy]], rim, 'drive');
      // Paired radiator blades project from each diagonal nacelle.
      loft('hull', [[40, 17, 2, 87 * sx, 60 * sy], [105, 16, 2, 84 * sx, 60 * sy]], flat);
      loft('hull', [[40, 2, 17, 60 * sx, 87 * sy], [105, 2, 16, 60 * sx, 84 * sy]], flat);
    } else {
      loft('detail', [bell, [21, 19, 19, x, y], [117, 18, 18, x, y], [165, 10, 10, x * .6, y * .6]], rim, 'drive');
      loft('hull', [[35, 2, 8, x * 1.2, 56 * Math.sign(y)], [91, 2, 5, x * 1.2, 54 * Math.sign(y)]], flat);
    }
  }

  if (id === 'arsia') {
    // Hyperion has a deep hangar, a long armored waist and an offset split bow.
    const belt = (w: number, h: number) => {
      const cut = w * .43;
      return [[w, h - cut], [w - cut, h], [cut - w, h], [-w, h - cut],
        [-w, cut - h], [cut - w, -h], [w - cut, -h], [w, cut - h]];
    };
    loft('hull', [[45, 45, 45], [168, 46, 46], [288, 33, 33], [415, 33, 33], [462, 21, 23]], belt);
    for (const s of [-1, 1]) {
      loft('detail', [[333, 14, 10, s * 44], [400, 16, 13, s * 50], [433, 10, 7, s * 49]], flat);
    }
    loft('hull', [[429, 22, 12, 0, 12], [488, 23, 15, 0, 22], [547, 20, 12, 0, 20]], flat);
    loft('detail', [[429, 20, 10, 0, -14], [506, 16, 8, 0, -16]], flat);
    loft('glass', [[455, 11, 4], [lengthM, 4, 2]], flat);
  } else if (id === 'kite') {
    // Kite's stepped pressure shell and six external mounts around its single bell.
    const hull = [[8.9, 6], [15, 6.75], [26, 6.6], [31, 8.69], [37.75, 8.69], [40, 6], [48, 5.6], [58, 1.1]];
    loft('hull', hull.map(([z, w]) => [z, w, w * .865]), rim);
    for (const s of [-1, 1]) {
      loft('detail', [[0, .65, .65, 5.2 * s], [9, .65, .65, 5 * s]], flat);
      loft('detail', [[17, 1.6, 2.6, 0, 7.58 * s], [21, 1.2, 2, 0, 7.58 * s]], flat);
      loft('detail', [[32, 2.1, 1.5, 10 * s], [37, 2.1, 1, 10 * s]], flat);
      loft('detail', [[48, 1.8, 1.1, 6.6 * s], [52, 1.5, .8, 6.6 * s]], flat);
    }
    loft('glass', [[41, 2.2, 1, 0, 5], [49, 1.6, .8, 0, 4]], flat);
    loft('detail', [[56, 1, 1], [lengthM, .4, .4]], flat);
  } else if (id === 'scirocco') {
    // The carrier's six flats meet a raked bow. Its drawing uses a 200-unit keel.
    const scale = lengthM / 200;
    const section = [[31, -4], [16.5, 17], [-16.5, 17], [-31, -4], [-21, -20], [21, -20]];
    shell('hull', [51, 59, 87, 143, 184].map(z => section.map(([x, y]) => {
      const width = z === 51 ? .8 : 1;
      return point(x * width * scale, y * width * scale, (z === 184 ? z + .32 * y : z) * scale);
    })));
    // Dorsal spine, ventral docking cradles and forward glazing.
    loft('detail', [[85, 17, 9, 0, 31], [138, 20, 9, 0, 31], [241, 14, 9, 0, 31], [lengthM, 9, 5, 0, 27]], flat);
    loft('detail', [[110, 12, 6, 0, -30], [126, 15, 12, 0, -36],
      [164, 15, 12, 0, -36], [177, 12, 6, 0, -30]], flat);
    loft('glass', [[240, 15, 6, 0, 13], [253, 12, 4, 0, 14]], flat);
    for (const s of [-1, 1]) {
      loft('detail', [[78, 10, 7, 36 * s, 22], [104, 13, 9, 37 * s, 22], [122, 7, 4, 32 * s, 17]], flat);
    }
  } else {
    // Both 455 m precursors carry the same 140 m swept wings and four drives.
    loft('hull', [[35, 28, 42], [133, 28, 42], [190, 28, 24], [313, 29, 24], [356, 27, 25]]);
    for (const s of [-1, 1]) {
      loft('detail', [[138, 12, 6, 39 * s], [195, 22, 6, 48 * s], [269, 22, 6, 48 * s], [303, 4, 6, 30 * s]], flat);
    }
    if (id === 'ascraeus') {
      // Acheron's stepped dorsal battery and hammerhead distinguish it from Pavonis.
      loft('detail', [[189, 15, 2, 0, 24], [263, 23, 12, 0, 34], [308, 23, 12, 0, 34], [326, 17, 5, 0, 25]], flat);
      loft('glass', [[269, 11, 6, 0, 50], [302, 10, 4, 0, 49]], flat);
      loft('hull', [[340, 30, 12, 0, 17], [395, 46, 12, 0, 17], [439, 46, 11, 0, 17], [lengthM, 36, 8, 0, 14]]);
      loft('detail', [[340, 25, 10, 0, -15], [432, 26, 10, 0, -16], [448, 20, 8, 0, -13]], flat);
    } else {
      loft('hull', [[348, 27, 24], [393, 27, 18, 0, 3], [lengthM, 15, 8, 0, 6]]);
      loft('glass', [[355, 12, 4, 0, 24], [424, 8, 3, 0, 17]], flat);
      loft('detail', [[358, 20, 8, 0, -14], [417, 14, 6, 0, -12]], flat);
    }
  }

  const model = { points, faces };
  models.set(vehicle, model);
  return model;
}
