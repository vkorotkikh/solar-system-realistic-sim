import { Vector3 } from 'three';
import { brakingWarning } from './autoTurn';
import type { Command, GuidanceInput } from './guidance';

/** Target closure speed with room to brake at 40% of cruise acceleration. */
export function captureSpeed(distance: number, cruiseAccel: number) {
  return Math.min(distance / 400, Math.sqrt(.8 * cruiseAccel * distance));
}

/** Close on the nearest point of the equatorial ring, matching its prograde velocity. */
export function capture(input: GuidanceInput, entryAltitude = Infinity): Command {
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

  // A low orbit's final speed can exceed local escape speed early in capture.
  // Approach at the local circular speed until reaching the insertion radius.
  const guideRadius = Math.max(radius, range);
  const transverseSpeed = Math.sqrt(target.mu / guideRadius) * Math.min(1, rho / radius);
  const thrust = tangent.multiplyScalar(transverseSpeed)
    .add(displacement.setLength(captureSpeed(distance, cruiseAccel))).sub(velocity).divideScalar(100);
  // Cancel local gravity except for the centripetal acceleration of the desired orbit.
  const gravity = target.mu / range ** 2;
  thrust.addScaledVector(position, gravity / range).addScaledVector(radial, -target.mu / guideRadius ** 2);

  // Braking a coplanar retrograde orbit through zero speed would drop the
  // ship onto the planet. Tilt the plane first to retain angular momentum.
  const bound = velocity.lengthSq() < 2 * target.mu / range;
  if (bound) {
    const retrograde = -position.clone().cross(velocity).normalize().dot(normal);
    if (retrograde > .9) thrust.addScaledVector(normal, (retrograde - .9) * speed / 10);
  }

  // Give surface clearance priority over plane changes. Allow for a turn
  // before braking, then reserve twice the constant deceleration to stop.
  const altitude = range - target.radius;
  const radialSpeed = position.dot(velocity) / range;
  const inward = Math.max(0, -radialSpeed);
  const room = Math.max(1, altitude - inward * input.turnSeconds);
  const brakingLimit = Math.max(cruiseAccel, inward ** 2 / room);
  const clearance = .5 * Math.min(radius - target.radius, target.radius);
  const bias = 1 - Math.min(altitude / clearance, cruiseAccel / brakingLimit);
  if (bias > 0) thrust.lerp(position.clone().setLength(thrust.length()), bias);
  let limit = Math.min(maxAccel, brakingLimit + gravity);

  // Preserve the option to coast past the planet throughout braking. For a
  // miss radius p, angular momentum must exceed p times the speed at p.
  // Under central gravity only thrust changes h² − p² v(p)². Limit its
  // rate of decline to a 100 s time constant, scaling both sides by r².
  // Local plane changes may start below the nominal guard. Choose a reachable
  // floor once at entry so it cannot shrink as the ship descends.
  const miss = target.radius + Math.min(.75 * (radius - target.radius), .1 * target.radius, .8 * entryAltitude);
  if (range > miss && (inward > 0 || bound)) {
    const ratio = (miss / range) ** 2;
    const transverse = velocity.clone().addScaledVector(position, -radialSpeed / range);
    const speedAtMissSq = velocity.lengthSq() + 2 * target.mu * (1 / miss - 1 / range);
    const margin = transverse.lengthSq() - ratio * speedAtMissSq;
    const sensitivity = transverse.addScaledVector(velocity, -ratio);
    const floor = -margin / (2 * 100);
    const correction = floor - thrust.dot(sensitivity);
    if (correction > 0 && sensitivity.lengthSq() > 1e-12) {
      thrust.addScaledVector(sensitivity, correction / sensitivity.lengthSq());
    }
    // The engine follows the actual bow, which can lag the command during a turn.
    const alongBow = input.bow.dot(sensitivity);
    if (margin >= 0 && alongBow < 0) limit = Math.min(limit, floor / alongBow);
  }
  const magnitude = thrust.length();
  const direction = magnitude ? thrust.divideScalar(magnitude) : input.bow.clone();
  return {
    phase: distance < radius * .1 ? 'Circularizing' : 'Orbit capture',
    acceleration: Math.min(limit, magnitude),
    direction, warning: brakingWarning(input, direction, position, velocity),
  };
}
