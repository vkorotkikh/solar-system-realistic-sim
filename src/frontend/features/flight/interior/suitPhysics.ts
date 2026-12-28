import { Vector3 } from 'three';
import { scirocco } from '../vehicles';

// Minimum downward m/s² for ordinary walking. Tidal acceleration remains
// even in free fall, where crew use rails and armored Marines need magnets.
export const MIN_DECK_LOAD = .5;
const JET_CLEARANCE = .01; // m. Tiny tidal drifts must not restart a jet against a solid.
const CAPTURE_SPEED = .01; // m/s away from deck. Let a departing boot clear the magnets.

// Simulator estimates in SI. The 140 kg suit and its occupant are already
// aboard, so wearing the kit does not add mass to the carrier.
export const GOLIATH = {
  eyeHeight: 2.08, headClearance: .16, radius: .475,
  dryMassKg: 140 + scirocco.crew.kgPerPerson, fuelKg: 10,
  walkSpeed: 2.6, legForceN: 1500, adhesionN: 1500, friction: .8,
  thrustN: 4000, exhaustMps: 2400, jetSpeed: 3,
  get maxAcceleration() { return this.thrustN / this.dryMassKg; },
} as const;

/** Force and propellant state stays with the suit across changes of wearer. */
export class SuitPhysics {
  boots = true;
  boosting = false;
  fuelKg: number = GOLIATH.fuelKg;
  private readonly command = new Vector3();

  get massKg() { return GOLIATH.dryMassKg + this.fuelKg; }

  private normalForce(g: Vector3) {
    return (this.boots ? GOLIATH.adhesionN : 0) - this.massKg * g.z;
  }

  canStand(g: Vector3) {
    return this.boots ? this.normalForce(g) > 0 : g.z <= -MIN_DECK_LOAD;
  }

  /**
   * One Crew substep, after applying apparent gravity to velocity. Measure
   * clearance above the helmet and below the boots in metres before moving.
   * Return true while supported so Crew can follow descending treads.
   */
  step(
    h: number, input: Vector3, g: Vector3, velocity: Vector3,
    onFloor: boolean, headroom: number, footroom = onFloor ? 0 : Infinity,
  ) {
    this.boosting = false;
    // Re-engaging the soles after a small drift can close the clearance gap.
    // Pull the boots down without granting traction before physical contact.
    if (!onFloor && this.boots && footroom < JET_CLEARANCE && input.z <= 0
      && velocity.z < CAPTURE_SPEED && this.canStand(g)) {
      velocity.z -= h * GOLIATH.adhesionN / this.massKg;
      return false;
    }

    const walking = onFloor && this.canStand(g);
    const command = this.command.copy(input);
    if ((command.z < 0 && footroom < JET_CLEARANCE) || (command.z > 0 && headroom < JET_CLEARANCE)) {
      command.z = 0;
    }

    // Space releases the magnetic soles only if the pack can lift the load.
    if ((!walking || command.z > 0) && this.fuelKg > 0 && command.lengthSq() > 0) {
      const { thrustN, exhaustMps, jetSpeed } = GOLIATH;
      const throttle = Math.min(1, command.length());
      command.normalize();
      // Indoor governor limits added speed along the command. Existing drift
      // persists until a counter-burn, deck contact or collision.
      const availableDv = Math.max(0, jetSpeed - velocity.dot(command));
      const mass = this.massKg;
      // Invert the rocket equation to meter the final pulse at the speed limit.
      const limitKg = -mass * Math.expm1(-availableDv / exhaustMps);
      const burnKg = Math.min(this.fuelKg, throttle * thrustN * h / exhaustMps, limitKg);
      const dv = -exhaustMps * Math.log1p(-burnKg / mass);
      if (burnKg > 0 && (!walking || velocity.z + command.z * dv > 0)) {
        velocity.addScaledVector(command, dv);
        this.fuelKg -= burnKg;
        this.boosting = true;
        return false;
      }
    }
    if (!walking) return false;

    // Drive and braking are limited by the weaker of actuator force and friction.
    velocity.z = 0;
    const grip = Math.min(GOLIATH.legForceN, GOLIATH.friction * this.normalForce(g));
    command.copy(input).setZ(0).clampLength(0, 1).multiplyScalar(GOLIATH.walkSpeed);
    velocity.add(command.sub(velocity).clampLength(0, h * grip / this.massKg));
    return true;
  }
}
