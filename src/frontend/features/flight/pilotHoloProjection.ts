import { Euler, MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { CourseReference } from './courseTypes';
import type { MarsFlight } from './marsFlight';

// Tilt the pilot's view up, then turn it right so a centered bow shows the hull and engines.
const oblique = new Quaternion().setFromEuler(new Euler(18 * MathUtils.DEG2RAD, -58 * MathUtils.DEG2RAD, 0, 'YXZ'));
const centered = new Quaternion(0, 1, 0, 0).premultiply(oblique); // Body +Z faces camera −Z.

function valid(q: Quaternion) {
  const lengthSq = q.lengthSq();
  return lengthSq > 0 && Number.isFinite(lengthSq);
}

function relativeDirection(value: Vector3, origin: Vector3, view: Quaternion, minimum = 0) {
  const delta = new Vector3().subVectors(value, origin);
  const length = delta.length();
  return Number.isFinite(length) && length > minimum ? delta.divideScalar(length).applyQuaternion(view) : null;
}

/** Orthographic coordinates with +Y up and +Z toward the observer. */
export function projectPilotHolo(f: MarsFlight, camera: PerspectiveCamera, reference: CourseReference) {
  const sight = new Vector3(0, 0, -1).applyQuaternion(oblique);
  const hull = f.attitude.orientation;
  if (!valid(camera.quaternion) || !valid(hull)) {
    return { attitude: centered.clone(), sight, travel: null, up: null };
  }

  const view = camera.quaternion.clone().normalize().conjugate().premultiply(oblique);
  const body = f.navBody(reference.name) ?? reference;
  return {
    attitude: hull.clone().normalize().premultiply(view),
    sight,
    travel: f.impact ? null : relativeDirection(f.velocity, body.velocity, view, .1),
    up: relativeDirection(f.position, body.centre, view),
  };
}
