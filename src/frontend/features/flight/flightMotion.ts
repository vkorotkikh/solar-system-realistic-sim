import type { CourseReference } from './courseTypes';
import type { MarsFlight } from './marsFlight';

// Do not amplify roundoff in radial flight or an already circular orbit into a steering cue.
const MIN_DIRECTION_SPEED = 1e-6; // m/s

/** Instantaneous centre-of-mass motion relative to the indicated body, in m/s.
 * Level points along the impulse needed to circularize at the current radius. */
export function flightMotion(f: MarsFlight, reference: CourseReference) {
  // A forecast can outlive its frame while the body moves.
  const body = f.navBody(reference.name);
  const { centre, velocity: originVelocity } = body ?? reference;
  const velocity = f.velocity.clone().sub(originVelocity);
  const outward = f.position.clone().sub(centre);
  const range = outward.length();
  if (!(range > 0) || !Number.isFinite(range)) {
    return { radial: 0, across: 0, circular: null, velocity, tangent: null, level: null };
  }

  outward.divideScalar(range);
  const radial = velocity.dot(outward);
  const transverse = velocity.clone().addScaledVector(outward, -radial);
  const across = transverse.length();
  const tangent = across > MIN_DIRECTION_SPEED ? transverse.divideScalar(across) : null;

  const mu = body?.mu ?? 0;
  const circular = mu > 0 && Number.isFinite(mu) ? Math.sqrt(mu / range) : null;
  const delta = tangent && circular !== null ? tangent.clone().multiplyScalar(circular).sub(velocity) : null;
  const level = delta && delta.length() > MIN_DIRECTION_SPEED ? delta.normalize() : null;
  return { radial, across, circular, velocity, tangent, level };
}
