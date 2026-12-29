import type { PerspectiveCamera, Vector3 } from 'three';
import type { CoursePoint } from './courseTypes';
import { projectPilotCue } from './pilotProjection';

type Bounds = Parameters<typeof projectPilotCue>[2];

/**
 * Rebase the short arc into the moving reference’s frame. Use a linear
 * fallback only for samples without the propagated body position.
 * Break the polyline at the edge so a turn aft cannot cross the sight.
 */
export function lensPath(
  path: CoursePoint[], eye: Vector3, referenceVelocity: Vector3, age: number,
  camera: PerspectiveCamera, bounds: Bounds,
) {
  let line = '', gates = '', move = true;
  let previousX = 0, previousY = 0;
  const end = path.at(-1)?.time ?? 0;
  const ray = eye.clone();
  const base = path[0]?.referenceCentre;
  for (const { position, time, referenceCentre } of path) {
    if (time <= age) continue;
    ray.subVectors(position, eye);
    if (base && referenceCentre) ray.sub(referenceCentre).add(base).addScaledVector(referenceVelocity, age);
    else ray.addScaledVector(referenceVelocity, age - time);
    const point = projectPilotCue(ray, camera, bounds);
    if (!point || point.kind !== 'visible') {
      move = true;
      continue;
    }
    const x = Math.round(point.x * 10) / 10;
    const y = Math.round(point.y * 10) / 10;
    line += (move ? 'M' : 'L') + x + ' ' + y;
    // Broken gates give the pilot a sense of depth without covering the
    // direction of travel. Keep very short and straight tracks uncluttered.
    if (!move && Math.hypot(x - previousX, y - previousY) >= 36) {
      const size = Math.round(5 + 9 * (end - time) / (end - age));
      const half = Math.round(size / 2);
      gates += 'M' + (x - half) + ' ' + (y - size) + 'l' + -half + ' ' + half + 'v' + (half * 2) + 'l' + half + ' ' + half
        + 'M' + (x + half) + ' ' + (y - size) + 'l' + half + ' ' + half + 'v' + (half * 2) + 'l' + -half + ' ' + half;
    } else if (!move) continue;
    previousX = x;
    previousY = y;
    move = false;
  }
  return { line, gates };
}
