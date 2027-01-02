import { Vector3 } from 'three';
import { scirocco } from '../vehicles';

// Minimum downward m/s² for ordinary walking. Tidal acceleration remains
// even in free fall, where crew use rails and armored Marines need magnets.
export const MIN_DECK_LOAD = .5;
const JET_CLEARANCE = .01; // m. Tiny tidal drifts must not restart a jet against a solid.
const CAPTURE_SPEED = .01; // m/s. Use magnetic capture only for small drifts.

const JUMP_PULSE = .25; // Seconds of lift on one grounded press.
const APEX_CLEARANCE = .06; // m of helmet clearance at the top of a climb.
const ASSIST_SPEED = 4; // m/s. Let the knees absorb lighter touchdowns unaided.
const TOUCHDOWN_SPEED = 2.5; // m/s residual descent for the leg suspension.

const MPH = .44704; // m/s
const RUN_SPEED = 8 * MPH, SPRINT_SPEED = 12 * MPH;
const SPRINT_RAMP = 3.5; // Seconds of continuous running.
const SLIDE_ENTRY = 3, SLIDE_EXIT = .9; // m/s
const SLIDE_BRAKE = 3.4; // m/s² under full traction.
const SLIDE_LIMIT = 1.35; // Seconds before replanting the boots on slick decks.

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
  throttle = 0;
  sprint = 0;
  slide = 0;
  private running = false;
  private crouching = false;
  private runTime = 0;
  private slideTime?: number;
  impactId = 0;
  impactSpeed = 0;
  private jumpQueued = false;
  private jumpTime = 0;
  private braking = false;
  fuelKg: number = GOLIATH.fuelKg;
  private readonly command = new Vector3();

  get massKg() { return GOLIATH.dryMassKg + this.fuelKg; }

  get boosting() { return this.throttle > 0; }
  get jumpRemaining() { return this.jumpQueued ? JUMP_PULSE : this.jumpTime; }

  requestJump() {
    if (!this.jumpTime) this.jumpQueued = true;
  }

  canSlide(velocity: Vector3) {
    return Math.hypot(velocity.x, velocity.y) > SLIDE_ENTRY;
  }

  /** Sample once before Crew.step. Only the transition into crouch can start a slide. */
  stride(run: boolean, duck: boolean) {
    this.running = run && !duck;
    if (duck !== this.crouching) {
      this.crouching = duck;
      this.slideTime = duck ? 0 : undefined;
      this.slide = 0;
    }
  }

  private endStride() {
    this.running = false;
    this.runTime = this.sprint = this.slide = 0;
    this.slideTime = undefined;
  }

  resetMotion(crouching = false) {
    this.endStride();
    this.crouching = crouching;
    this.jumpQueued = this.braking = false;
    this.throttle = this.jumpTime = 0;
  }

  touchDown(speed: number) {
    this.impactSpeed = speed;
    this.impactId++;
    // A crouch held through landing must not count as a new press.
    this.resetMotion(this.crouching);
  }

  private normalForce(g: Vector3) {
    return (this.boots ? GOLIATH.adhesionN : 0) - this.massKg * g.z;
  }

  canStand(g: Vector3) {
    return this.boots ? this.normalForce(g) > 0 : g.z <= -MIN_DECK_LOAD;
  }

  // Pilot and landing controller share one thrust vector and one cartridge.
  // Work in delta-v, then meter the combined pulse with the rocket equation.
  private fire(h: number, g: Vector3, velocity: Vector3, walking: boolean, footroom: number, headroom: number) {
    const { thrustN, exhaustMps } = GOLIATH;
    const { massKg: mass, command } = this;
    const fullBurn = thrustN * h / exhaustMps;
    const limit = Math.min(this.fuelKg, fullBurn);
    const fullDv = -exhaustMps * Math.log1p(-limit / mass);
    const power = Math.min(1, command.length());
    command.normalize();
    // Govern only the commanded component. Preserve momentum across the burn.
    const governed = Math.max(0, GOLIATH.jetSpeed - velocity.dot(command));
    const pilotDv = -exhaustMps * Math.log1p(-Math.min(limit, power * fullBurn) / mass);
    command.multiplyScalar(Math.min(governed, pilotDv));

    // Coast to the overhead under deck load. Once stationary, held lift
    // only balances gravity, avoiding repeated cutoff and helmet contact.
    if (command.z > 0 && g.z <= -MIN_DECK_LOAD) {
      const rise = Math.max(0, headroom - APEX_CLEARANCE);
      const endSpeed = Math.max(0, Math.sqrt(-2 * g.z * rise) + g.z * h);
      command.z = Math.min(command.z, Math.max(0, endSpeed - velocity.z));
    }

    // Estimate unassisted impact speed from remaining drop and deck load.
    // Once braking, follow v² = v_touch² + 2 a h down to the deck. Leave a
    // little thrust for steering and changing load as the ship manoeuvres.
    const fall = -velocity.z;
    const impactSq = (fall + g.z * h) ** 2 - 2 * g.z * footroom;
    if (!walking && fall > 0 && (this.braking || impactSq > ASSIST_SPEED ** 2)) {
      const decel = .85 * Math.max(0, thrustN / mass + g.z);
      const speed = Math.sqrt(TOUCHDOWN_SPEED ** 2 + 2 * decel * footroom);
      const brakeDv = Math.min(fullDv, fall - Math.max(TOUCHDOWN_SPEED, speed - decel * h));
      if (brakeDv > command.z) {
        this.braking = true;
        const lateral = Math.sqrt(Math.max(0, fullDv ** 2 - brakeDv ** 2));
        command.setZ(0).clampLength(0, lateral).setZ(brakeDv);
      }
    }
    const dv = command.length();
    if (!dv || (walking && velocity.z + command.z <= 0)) return false;
    const burn = dv >= fullDv ? limit : -mass * Math.expm1(-dv / exhaustMps);
    velocity.add(command);
    this.fuelKg -= burn;
    this.throttle = burn / fullBurn;
    return true;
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
    this.throttle = 0;
    if (onFloor || velocity.z >= 0) this.braking = false;
    const walking = onFloor && this.canStand(g);
    if (this.jumpQueued && walking) this.jumpTime = JUMP_PULSE;
    this.jumpQueued = false; // A midair press must not retrigger on landing.
    if (input.z || headroom < JET_CLEARANCE || !this.fuelKg) this.jumpTime = 0;
    if (!walking || input.z || this.jumpTime) this.endStride();

    // Re-engaging the soles after a small drift can close the clearance gap.
    // Pull the boots down without granting traction before physical contact.
    if (!onFloor && !this.jumpTime && this.boots && footroom < JET_CLEARANCE && input.z <= 0
      && Math.abs(velocity.z) < CAPTURE_SPEED && this.canStand(g)) {
      velocity.z -= h * GOLIATH.adhesionN / this.massKg;
      return false;
    }

    const command = this.command.copy(input);
    if (this.jumpTime > 0) {
      // A bounded vertical pulse preserves the run-up's lateral momentum.
      command.set(0, 0, Math.min(1, this.jumpTime / h));
      this.jumpTime -= h;
      if (this.jumpTime < 1e-8) this.jumpTime = 0;
    }
    if ((command.z < 0 && footroom < JET_CLEARANCE) || (command.z > 0 && headroom < JET_CLEARANCE)) {
      command.z = 0;
    }

    // Release the magnetic soles only if the pack can lift the load.
    if ((!walking || command.z > 0) && this.fuelKg > 0) {
      if (this.fire(h, g, velocity, walking, footroom, headroom)) return false;
    }
    if (!walking) return false;
    this.jumpTime = 0;

    // Drive and braking are limited by the weaker of actuator force and friction.
    velocity.z = 0;
    const grip = Math.min(GOLIATH.legForceN, GOLIATH.friction * this.normalForce(g));
    const acceleration = grip / this.massKg;
    const speed = velocity.length();
    const run = this.running && (input.x !== 0 || input.y !== 0);
    // A closed gate removes the inward velocity after every substep.
    // Ignore rounding drift along the wall when measuring the run-up.
    const moving = speed > .001;
    if (!run || !moving) this.runTime = this.sprint = 0;

    // Brake along the incoming velocity. Turning the view cannot redirect a
    // slide, and wall contacts can still shed some or all of its momentum.
    if (this.slideTime !== undefined) {
      const minimum = this.slideTime ? SLIDE_EXIT : SLIDE_ENTRY;
      if (speed > minimum && this.slideTime < SLIDE_LIMIT) {
        this.slideTime += h;
        velocity.multiplyScalar(1 - h * Math.min(acceleration, SLIDE_BRAKE) / speed);
        this.slide = Math.max(0, Math.min(1, this.slideTime / .15,
          (SLIDE_LIMIT - this.slideTime) / .18, (speed - SLIDE_EXIT) / .6));
        return true;
      }
      this.slideTime = undefined;
      this.slide = 0;
    }

    let pace: number = GOLIATH.walkSpeed;
    if (run) {
      this.runTime = Math.min(SPRINT_RAMP, this.runTime + h);
      pace = RUN_SPEED + (SPRINT_SPEED - RUN_SPEED) * this.runTime / SPRINT_RAMP;
    }
    command.copy(input).setZ(0).clampLength(0, 1).multiplyScalar(pace);
    velocity.add(command.sub(velocity).clampLength(0, h * acceleration));
    if (run && moving) this.sprint = Math.min(1, velocity.length() / SPRINT_SPEED);
    return true;
  }
}
