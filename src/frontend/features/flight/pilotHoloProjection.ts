import { Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { CourseReference } from './courseTypes';
import type { MarsFlight } from './marsFlight';

const screenNormal = new Vector3(0, 0, 1);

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
  const sight = new Vector3(0, 0, -1);
  const hull = f.attitude.orientation;
  if (!valid(camera.quaternion) || !valid(hull)) {
    return { attitude: new Quaternion(0, 1, 0, 0), bow: sight, sight, sternRoll: null, travel: null, up: null };
  }

  // Keep the pilot’s sightline but level it to the same ecliptic up as Aft
  // view. Using the seated camera’s full rotation would cancel hull roll.
  const view = camera.quaternion.clone().normalize().conjugate();
  const north = camera.up.clone().applyQuaternion(view);
  // Looking along the pole has no north bearing. Use the attitude frame’s +Y fallback.
  if (Math.hypot(north.x, north.y) < 1e-12) north.set(0, 1, 0).applyQuaternion(view);
  view.premultiply(new Quaternion().setFromAxisAngle(screenNormal, Math.atan2(north.x, north.y)));
  const attitude = hull.clone().normalize().premultiply(view);
  const bow = new Vector3(0, 0, 1).applyQuaternion(attitude);
  const dorsal = new Vector3(0, 1, 0).applyQuaternion(attitude);
  const sternRoll = bow.z < -1 + 1e-9 ? Math.atan2(dorsal.x, dorsal.y) : null;
  const body = f.navBody(reference.name) ?? reference;
  return {
    attitude, bow, sight, sternRoll,
    travel: f.impact ? null : relativeDirection(f.velocity, body.velocity, view, .1),
    up: relativeDirection(f.position, body.centre, view),
  };
}
