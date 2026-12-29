import { Vector3 } from 'three';
import { slewSeconds } from './autoTurn';
import { captureSpeed } from './capture';
import type { Command, GuidanceInput } from './guidance';
import { approachRadius } from './orbitTarget';

const ARRIVAL_SPEED = 10_000;
const RESERVE_DV = 250_000;

// For a constant-acceleration outbound leg and an equal braking leg, the
// peak closing speed obeys peak² = a * distance + closing² / 2. Reserve
// some Δv for steering losses, local gravity and the orbit insertion burns.
function cruise(input: GuidanceInput, distance: number, closing: number) {
  const nominal = Math.min(input.maxAccel, input.cruiseAccel);
  if (input.remainingDv === undefined) return nominal;
  const peak = Math.max(0, input.remainingDv - RESERVE_DV + closing) / 2;
  return Math.min(nominal, Math.max(.01, (peak * peak - closing * closing / 2) / distance));
}

// Divert before a straight-line intercept with another moving body. The
// projected miss distance changes at (time to closest pass) × (acceleration
// along the miss vector). Re-evaluate this constraint as the ship turns.
function clearPath(input: GuidanceInput, acceleration: Vector3, emergency: boolean) {
  const { target } = input;
  const cruiseAccel = Math.min(input.cruiseAccel, input.maxAccel);
  for (const body of input.bodies) {
    const destination = body.name === target.name;
    if (destination && !emergency) continue;
    const offset = input.position.clone().sub(body.centre);
    const velocity = input.velocity.clone().sub(body.velocity);
    const range = offset.length();
    // Stay beyond the radius where gravity alone would take half the
    // normal drive acceleration to counteract, especially near the Sun.
    const clearance = destination ? 1.5 * body.radius
      : Math.max(2 * body.radius, Math.sqrt(2 * body.mu / cruiseAccel));
    let normal: Vector3, floor: number;
    if (!destination && range < clearance) {
      // On departure, gain altitude before allowing a burn back over the limb.
      normal = offset.normalize();
      const inward = Math.max(0, -normal.dot(velocity));
      floor = .3 * cruiseAccel + inward ** 2 / (2 * Math.max(1, range - body.radius));
    } else {
      const time = -offset.dot(velocity) / velocity.lengthSq();
      if (!(time > 0 && time < 5 * Math.sqrt(clearance / cruiseAccel))) continue;
      const miss = offset.addScaledVector(velocity, time);
      const distance = miss.length();
      if (distance > 2 * clearance) continue;
      if (distance < 1) {
        // A head-on pass needs a deterministic side to turn toward.
        miss.crossVectors(velocity, Math.abs(velocity.z) < .9 * velocity.length()
          ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0));
      }
      normal = miss.normalize();
      floor = 3 * (clearance - distance) / time ** 2;
    }
    const correction = floor - acceleration.dot(normal);
    if (correction > 0) {
      acceleration.addScaledVector(normal, correction);
      return 'Clearing ' + body.name;
    }
  }
}

/** Replan in the destination's moving frame, including coast during the flip. */
export function transfer(input: GuidanceInput, committed = false): Command & { braking: boolean } {
  const { target, maxAccel, turnSeconds } = input;
  const bearing = target.centre.clone().sub(input.position);
  const range = Math.max(1, bearing.length());
  bearing.normalize();
  const relative = input.velocity.clone().sub(target.velocity);
  const closing = relative.dot(bearing);
  const handoff = approachRadius(input.orbit);
  const distance = range - handoff;
  // A ship already braking needn't flip a second time.
  const slew = slewSeconds(input, relative.clone().negate());
  const fullStop = closing * (slew + closing / (2 * maxAccel));
  const emergency = closing > 0 && fullStop >= range - 1.5 * target.radius;
  let acceleration: Vector3;
  let braking = emergency || distance <= 0;
  if (braking) {
    // Already local but too fast to capture. Brake the actual velocity.
    // If a full-power stop may be too late, also divert around the planet.
    acceleration = relative.clone().setLength(-maxAccel);
  } else {
    const nominal = cruise(input, distance, closing);
    // Leave steering and gravity headroom when cruise saturates the drive.
    // Plan for a complete flip plus any turn back to prograde if the pilot
    // increases cruise while we're already braking.
    const brake = Math.min(nominal, .98 * maxAccel);
    const coast = turnSeconds + slewSeconds(input, bearing);
    const arrival = Math.min(ARRIVAL_SPEED, captureSpeed(handoff - input.orbit.radius, nominal));
    const speedSqToLose = closing ** 2 - arrival ** 2;
    braking = closing > arrival && (committed || closing * coast + speedSqToLose / (2 * brake) >= distance);

    // Recompute v² − v_arrival² = 2ad using the room actually left after
    // the turn. A late reduction in cruise can still require harder braking.
    // Close to handoff, ease up to the arrival speed instead of alternating
    // full thrust and flips when most of the motion is transverse.
    const limit = Math.max(arrival, distance / coast);
    const radial = braking ? -speedSqToLose / (2 * distance) : Math.min(nominal, (limit - closing) / coast);

    // The bearing rotates at |lateral| / range. Compensate this change in
    // closing speed while damping transverse velocity faster than it grows.
    const lateral = relative.clone().addScaledVector(bearing, -closing);
    const gain = 4 * Math.max(relative.length(), Math.sqrt(nominal * range)) / range;
    acceleration = bearing.multiplyScalar(radial + lateral.lengthSq() / range).addScaledVector(lateral, -gain);
  }

  const diversion = clearPath(input, acceleration, emergency);
  acceleration.sub(input.gravity);
  const magnitude = acceleration.length();
  const direction = magnitude ? acceleration.normalize() : input.bow.clone();
  let phase = 'Accelerating';
  if (braking) phase = input.bow.dot(direction) < .99 ? 'Flip to brake' : 'Braking';
  const warning = emergency ? 'Impact risk during turn and braking' : undefined;
  return { direction, acceleration: Math.min(maxAccel, magnitude), phase: diversion ?? phase, warning,
    braking: braking && !diversion };
}
