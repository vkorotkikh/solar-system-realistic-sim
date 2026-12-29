import { Vector3 } from 'three';
import type { Command, GuidanceInput } from './guidance';

/** Target closure speed with room to brake at 40% of cruise acceleration. */
export function captureSpeed(distance: number, cruiseAccel: number) {
  return Math.min(distance / 400, Math.sqrt(.8 * cruiseAccel * distance));
}

/** Close on the nearest point of the equatorial ring, matching its prograde velocity. */
export function capture(input: GuidanceInput): Command {
  const { target, orbit: { normal, radius }, maxAccel } = input;
  const cruiseAccel = Math.min(input.cruiseAccel, maxAccel);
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

  // Inside the braking curve the 400 s position and 100 s velocity gains give
  // critical damping. Fade in transverse speed with distance from the spin axis.
  const thrust = tangent.multiplyScalar(speed * Math.min(1, rho / radius))
    .add(displacement.setLength(captureSpeed(distance, cruiseAccel))).sub(velocity).divideScalar(100);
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
