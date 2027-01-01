import { Vector3 } from 'three';
import type { FlightVehicle } from './vehicles';
import { buildArsia } from './pilotHoloArsia';
import { buildKite } from './pilotHoloKite';
import { buildPrecursor } from './pilotHoloPrecursor';
import { buildScirocco } from './pilotHoloScirocco';

type Tone = 'hull' | 'detail' | 'armor' | 'inset' | 'glass' | 'drive';
export type Station = [z: number, halfBeam: number, halfHeight: number, x?: number, y?: number];
type Model = { points: Vector3[]; stowed: Vector3[]; faces: { indices: number[]; tone: Tone }[] };
export type HoloBuilder = {
  point(x: number, y: number, z: number, stowedXY?: [number, number]): number;
  shell(tone: Tone, rings: number[][], aft?: Tone): void;
  loft(tone: Tone, stations: Station[], section?: typeof chine, aft?: Tone): void;
  flat: typeof flat;
  rim: typeof rim;
};
const builders = {
  arsia: buildArsia,
  kite: buildKite,
  pavonis: buildPrecursor,
  ascraeus: buildPrecursor,
  scirocco: buildScirocco,
};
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

  const { lengthM } = vehicle;
  const points: Vector3[] = [];
  const faces: Model['faces'] = [];
  // Only moving fittings supply a second position. Keep these sparse so fixed
  // hulls and the rest of Kite share a single set of points and faces.
  const stowed: Vector3[] = [];
  const point: HoloBuilder['point'] = (x, y, z, stowedXY) => {
    const i = points.push(new Vector3(x, y, z - lengthM / 2)) - 1;
    if (stowedXY) stowed[i] = new Vector3(...stowedXY, z - lengthM / 2);
    return i;
  };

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

  builders[vehicle.id](vehicle, { point, shell, loft, flat, rim });
  const model = { points, stowed, faces };
  models.set(vehicle, model);
  return model;
}
