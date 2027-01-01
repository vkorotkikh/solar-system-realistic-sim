import type { Vector3 } from 'three';
import { KITE } from './bayDynamics';
import type { CourseFrame } from './coursePropagation';
import type { CourseReference } from './courseTypes';
import { advanceOrbit, type Orbiter } from './courseDynamics';
import type { MarsFlight } from './marsFlight';
import { DROPSHIP_RADIUS_M } from './vehicles';

// Enclose the whole corvette about its offset mass centre in any attitude.
const KITE_RADIUS_M = Math.hypot(KITE.lengthM / 2 + Math.abs(KITE.comOffsetZM), KITE.radiusM);

/** Propagate released craft once, in berth order, for all candidate courses. */
export function courseTraffic(f: MarsFlight, frames: CourseFrame[]): CourseReference[][] {
  const traffic = frames.map((): CourseReference[] => []);

  function track(craft: Pick<MarsFlight, 'position' | 'velocity' | 'impact'>, name: string, radius: number) {
    if (craft.impact) return;
    const orbit: Orbiter = {
      position: craft.position.clone(), velocity: craft.velocity.clone(), impact: null, trail: [],
    };
    let surface: { index: number; offset: Vector3 } | undefined;
    for (let i = 0; i < frames.length; i++) {
      const { time, sources } = frames[i];
      if (i > 0 && !surface) {
        const previous = frames[i - 1];
        const fraction = advanceOrbit(orbit, time - previous.time, previous.sources, sources);
        if (orbit.impact) {
          // Keep this slot on the moving surface after contact, as in Dropship.followImpact.
          const index = sources.findIndex(body => body.name === orbit.impact);
          const centre = previous.sources[index].centre.clone().lerp(sources[index].centre, fraction);
          surface = { index, offset: orbit.position.clone().sub(centre) };
        }
      }
      const { position, velocity } = orbit;
      if (surface) {
        const body = sources[surface.index];
        position.addVectors(body.centre, surface.offset);
        velocity.copy(body.velocity);
      }
      if (!Number.isFinite(position.lengthSq() + velocity.lengthSq())) throw new Error('Invalid trajectory for ' + name);
      traffic[i].push({ name, radius, centre: position.clone(), velocity: velocity.clone() });
    }
  }

  // The launch interlocks end only once each hull clears its bay.
  if (f.kite && f.bay.operation !== 'launch') track(f.kite, 'Kite', KITE_RADIUS_M);
  f.dropships.forEach((craft, i) => {
    if (craft && i !== f.departingDrop) track(craft, 'Dropship ' + (i + 1), DROPSHIP_RADIUS_M);
  });
  return traffic;
}
