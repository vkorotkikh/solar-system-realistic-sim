import { Vector3 } from 'three';
import { courseMargin } from './courseSweep';
import type { Command, GuidanceInput, NavBody } from './guidance';
import { approachRadius } from './orbitTarget';

const STOP_SPEED = 3; // m/s relative to the selected planet

/** Rest-to-rest slew time for the same angular acceleration as a full flip. */
export function slewSeconds({ bow, turnSeconds }: GuidanceInput, direction: Vector3) {
  return turnSeconds * Math.sqrt(bow.angleTo(direction) / Math.PI);
}

// At periapsis all speed is transverse. Compare the angular momentum
// required to graze the surface with the actual value at this energy.
function clears(body: NavBody, offset: Vector3, velocity: Vector3, radius = body.radius) {
  const speedAtRadiusSq = velocity.lengthSq() + 2 * body.mu * (1 / radius - 1 / offset.length());
  return offset.clone().cross(velocity).lengthSq() > radius ** 2 * speedAtRadiusSq;
}

/** Check the remaining turn and a full-power stop in the planet's frame. */
export function brakingWarning(input: GuidanceInput, direction: Vector3, offset: Vector3, velocity: Vector3,
  outwardAccel = input.maxAccel) {
  const range = offset.length();
  const closing = -velocity.dot(offset) / range;
  if (closing <= 0) return;
  const stop = closing * (slewSeconds(input, direction) + closing / (2 * outwardAccel));
  if (stop >= range - input.target.radius && !clears(input.target, offset, velocity)) {
    return 'Impact risk during turn and braking';
  }
}

/** One braking manoeuvre in the selected planet's frame. Close to the
 * planet retain orbital motion in the existing plane. No transfer to the
 * specified radius or plane is attempted here. */
export function autoTurn(input: GuidanceInput, level = false): Command {
  const { target, bow, maxAccel } = input;
  const offset = input.position.clone().sub(target.centre);
  const velocity = input.velocity.clone().sub(target.velocity);
  const range = Math.max(1, offset.length());
  // A gas giant can undo a velocity match during one turn even outside
  // the transfer handoff radius. Keep orbital speed there as well.
  const local = target.mu > 0 && (level || range <= approachRadius(input.orbit)
    || target.mu * input.turnSeconds / range ** 2 > STOP_SPEED);
  const circular = Math.sqrt(target.mu / range);
  const radial = offset.clone().normalize();
  const closing = -velocity.dot(radial);
  const transverse = velocity.clone().addScaledVector(radial, closing);
  const orbitError = Math.hypot(closing, transverse.length() - circular);
  if (orbitError < .02 * circular && clears(target, offset, velocity)) {
    // A fleeting match outside the planet's Hill sphere is not an orbit.
    const sun = input.bodies.find(b => b.name === 'Sun');
    if (!sun || range < target.centre.distanceTo(sun.centre) * Math.cbrt(target.mu / (3 * sun.mu))) {
      // Meeting the velocity tolerance can still leave periapsis inside the advisory margin.
      const guard = target.radius + courseMargin(target.radius);
      const warning = range <= guard || !clears(target, offset, velocity, guard)
        ? 'Low orbit · Check surface clearance' : undefined;
      return { direction: bow.clone(), acceleration: 0, phase: 'Level off complete', complete: true, warning };
    }
  }

  const delta = velocity.clone().negate();
  if (local) {
    // A head-on approach has no defined plane. Prefer prograde unless
    // directly above a pole, where either direction is equally useful.
    if (transverse.lengthSq() < 1) transverse.crossVectors(input.orbit.normal, radial);
    if (transverse.lengthSq() < 1e-12) {
      transverse.crossVectors(Math.abs(radial.x) < .9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0), radial);
    }
    delta.add(transverse.setLength(circular));
  }

  const speed = delta.length();
  if (!speed || (!local && speed < STOP_SPEED)) {
    return { direction: bow.clone(), acceleration: 0, phase: 'Brake complete', complete: true };
  }
  const direction = delta.divideScalar(speed);

  // Matching another planet's velocity while still low over the departure
  // planet can point through it. Let a clear parking orbit carry us around.
  for (const body of input.bodies) {
    if (body.name === target.name || input.position.distanceTo(body.centre) > 3 * body.radius) continue;
    const here = input.position.clone().sub(body.centre);
    const desired = target.velocity.clone().sub(body.velocity);
    const clearance = Math.min(1.1 * body.radius, (body.radius + here.length()) / 2);
    if (here.dot(desired) < 0 && !clears(body, here, desired, clearance)
        && clears(body, here, input.velocity.clone().sub(body.velocity))) {
      return { direction, acceleration: 0, phase: 'Clearing ' + body.name };
    }
  }

  // Auto turn builds orbital speed during the burn. Only the outward
  // component of the commanded thrust brakes the descent.
  const outwardAccel = maxAccel * Math.max(0, Math.min(1, direction.dot(radial)));
  const warning = brakingWarning(input, direction, offset, velocity, outwardAccel);
  // Wait for actual alignment, even if inertia delayed the turn. Taper
  // over more than one maximum integration interval (5 s) to avoid reversal.
  if (bow.dot(direction) < Math.cos(.03) || input.omega > .01) {
    return { direction, acceleration: 0, phase: local ? 'Turning for orbit' : 'Turning retrograde', warning };
  }
  return { direction, acceleration: Math.min(maxAccel, speed / 8), phase: local ? 'Circularizing' : 'Braking', warning };
}
