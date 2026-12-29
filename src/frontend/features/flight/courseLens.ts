import type { PerspectiveCamera, Vector3 } from 'three';
import type { CoursePoint } from './courseTypes';
import { projectPilotCue } from './pilotProjection';

type Bounds = Parameters<typeof projectPilotCue>[2];

/**
 * Project motion from the live mass centre in metres. The virtual eye can
 * be hundreds of metres ahead, putting early samples of a coast behind it.
 * Break the polyline at the edge so a turn aft cannot cross the sight.
 */
export function lensPath(
  path: CoursePoint[], origin: Vector3, referenceVelocity: Vector3, age: number,
  camera: PerspectiveCamera, bounds: Bounds,
) {
  let line = '', gates = '', move = true;
  let previousX = 0, previousY = 0;
  const first = path.findIndex(p => p.time > age);
  if (first < 0) return { line, gates };
  const end = path.at(-1)!.time;
  // Match the forecast's linear interpolation within a step. Extrapolating
  // the initial velocity across elapsed steps can bend a straight track.
  const previous = path[first - 1], next = path[first];
  let centre = previous?.referenceCentre;
  if (centre && age > previous.time) {
    centre = next.referenceCentre && centre.clone().lerp(next.referenceCentre,
      (age - previous.time) / (next.time - previous.time));
  }
  const relativeOrigin = centre && origin.clone().sub(centre);
  const ray = origin.clone();
  for (let i = first; i < path.length; i++) {
    const { position, time, referenceCentre } = path[i];
    if (relativeOrigin && referenceCentre) ray.subVectors(position, referenceCentre).sub(relativeOrigin);
    else ray.subVectors(position, origin).addScaledVector(referenceVelocity, age - time);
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
