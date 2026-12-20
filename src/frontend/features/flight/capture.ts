import { Vector3 } from 'three';
import type { Command, GuidanceInput } from './guidance';

/** Close on the nearest point of the equatorial ring, matching its prograde velocity. */
export function capture(input: GuidanceInput): Command {
  const { target, orbit: { normal, radius }, cruiseAccel, maxAccel } = input;
  const position = input.position.clone().sub(target.centre);
  const velocity = input.velocity.clone().sub(target.velocity);
  const range = position.length();
  if (range <= target.radius) {
    return { phase: 'Impact', direction: input.bow.clone(), acceleration: 0 };
  }
  const radial = position.clone().projectOnPlane(normal);
  const rho = radial.length();
  if (rho < 1e-9 * range) {
    // At the pole every longitude is equally close. Follow the projected
    // motion if possible, otherwise pick a deterministic equatorial radius.
    radial.copy(velocity).projectOnPlane(normal);
    if (radial.length() < 1e-9) radial.crossVectors(normal, Math.abs(normal.z) < .9
      ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0));
  }
  radial.normalize();
  const speed = Math.sqrt(target.mu / radius);
  const tangent = normal.clone().cross(radial);
  const displacement = radial.clone().multiplyScalar(radius).sub(position);
  const distance = displacement.length();
  const mismatch = tangent.clone().multiplyScalar(speed).sub(velocity);
  if (distance < radius * 1e-4 && mismatch.length() < Math.min(.3, speed * .001)) {
    return { phase: 'Orbit established', acceleration: 0, direction: tangent, complete: true };
  }

  // Reserve braking room (v² = 2ad at 40% cruise acceleration). Inside
  // that curve the 400 s position and 100 s velocity gains give critical
  // damping. Fade in the transverse speed with distance from the spin axis.
  const closure = Math.min(1 / 400, Math.sqrt(.8 * cruiseAccel / Math.max(1, distance)));
  const thrust = tangent.multiplyScalar(speed * Math.min(1, rho / radius))
    .addScaledVector(displacement, closure).sub(velocity).divideScalar(100);
  // Cancel local gravity except for the centripetal acceleration of the desired orbit.
  const gravity = target.mu / range ** 2;
  thrust.addScaledVector(position, gravity / range).addScaledVector(radial, -target.mu / radius ** 2);

  // Give surface clearance priority over plane changes. Allow for a turn
  // before braking, then reserve twice the constant deceleration to stop.
  const altitude = range - target.radius;
  const inward = Math.max(0, -position.dot(velocity) / range);
  const room = Math.max(1, altitude - inward * input.turnSeconds);
  const brakingLimit = Math.max(cruiseAccel, inward ** 2 / room);
  const clearance = .5 * Math.min(radius - target.radius, target.radius);
  const bias = 1 - Math.min(altitude / clearance, cruiseAccel / brakingLimit);
  if (bias > 0) thrust.lerp(position.clone().setLength(thrust.length()), bias);
  return {
    phase: distance < radius * .1 ? 'Circularizing' : 'Orbit capture',
    acceleration: Math.min(maxAccel, thrust.length(), brakingLimit + gravity),
    direction: thrust.lengthSq() ? thrust.normalize() : input.bow.clone(),
  };
}
