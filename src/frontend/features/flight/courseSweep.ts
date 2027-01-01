import { Vector3 } from 'three';
import type { CourseBurn } from './coursePropagation';
import type { CourseHazard, CoursePoint, CourseReference } from './courseTypes';

// Advisory buffer above the surface, from 500 m for traffic to 100 km.
export const courseMargin = (radius: number) => Math.min(100_000, Math.max(500, .02 * radius));

/** Sweep each leg in the moving body's frame. References keep their order across samples. */
export function sweepCourse(path: CoursePoint[], frames: CourseReference[][], target?: string, trial?: CourseBurn) {
  const start = new Vector3(), delta = new Vector3(), nearest = new Vector3();
  let hazard: CourseHazard | undefined;
  let clearance = Infinity;
  let stillClosing = false;

  for (let j = 0; j < frames[0].length; j++) {
    const body = frames[0][j];
    const { radius } = body;
    const margin = courseMargin(radius);
    let minimum = Infinity;
    let time = Infinity;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      start.subVectors(a.position, frames[i - 1][j].centre);
      delta.subVectors(b.position, frames[i][j].centre).sub(start);
      const closing = -start.dot(delta);
      const lengthSq = delta.lengthSq();
      const fraction = closing > 0 ? Math.min(1, closing / lengthSq) : 0;
      const gap = nearest.copy(start).addScaledVector(delta, fraction).length() - radius;
      if (body.name === target) {
        if (gap < clearance) clearance = Math.max(0, gap);
        // A craft can turn back toward the surface while still higher than it started.
        if (i === path.length - 1) stillClosing = closing > lengthSq;
      }

      if (gap <= 0) {
        // First root of |start + t delta|² = radius², including existing overlap.
        const c = start.lengthSq() - radius * radius;
        const entry = c <= 0 ? 0 : c / (closing + Math.sqrt(Math.max(0, closing * closing - lengthSq * c)));
        time = a.time + (b.time - a.time) * Math.min(1, entry);
        minimum = 0;
        break;
      }
      // A powered turnabout can dip inside even an opening chord. Reserve
      // the maximum displacement from that chord when screening a trial.
      const padding = trial && b.time > trial.delay && a.time < trial.delay + trial.duration
        ? trial.acceleration * (b.time - a.time) ** 2 / 8 : 0;
      if ((closing > 0 || padding > 0) && gap <= margin + padding && gap < minimum) {
        minimum = gap;
        time = a.time + (b.time - a.time) * fraction;
      }
    }
    if (minimum === Infinity) continue;
    // Zero clearance wins over any near miss. Break ties by time to first contact.
    if (!hazard || minimum < hazard.clearance || (minimum === hazard.clearance && time < hazard.time)) {
      hazard = { body, time, clearance: minimum, kind: minimum === 0 ? 'impact' : 'proximity' };
    }
  }
  return { hazard, clearance, stillClosing };
}
