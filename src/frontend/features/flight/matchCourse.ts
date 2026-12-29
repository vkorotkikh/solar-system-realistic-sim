import type { Vector3 } from 'three';
import type { Command, GuidanceInput } from './guidance';

/** Match one velocity in the target's non-rotating frame. A different course
 * at the same speed still costs impulse. Never rotate the velocity directly. */
export function matchCourse(state: GuidanceInput, goal: Vector3): Command {
  const { bow, velocity, target, gravity, maxAccel, omega } = state;
  const error = goal.clone().sub(velocity).add(target.velocity);
  const residual = error.length();
  // Cut on the velocity error, even with a remaining gravitational load.
  const tolerance = Math.min(.4, Math.max(.05, gravity.length()));
  if (residual < tolerance) {
    return { phase: 'Course matched', direction: bow.clone(), acceleration: 0, complete: true };
  }
  // Feed forward relative gravity and taper over several integration steps.
  const correction = error.multiplyScalar(1 / 12).sub(gravity);
  const acceleration = Math.min(maxAccel, correction.length());
  const direction = acceleration ? correction.normalize() : bow.clone();
  // Blend the drive in as the hull settles to avoid switching full thrust
  // on and off when the desired acceleration drifts during the turn.
  const gain = Math.max(0, Math.min(1, 2 - bow.angleTo(direction) / .03, 2 - omega / .008));
  return {
    direction, acceleration: gain * acceleration,
    phase: gain > 0 ? 'Matching velocity' : 'Turning to burn',
    warning: residual > (state.remainingDv ?? Infinity) ? 'Insufficient propellant for this velocity change' : undefined,
  };
}
