import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { arsia, driveImpulsePerKg, type FlightVehicle } from './vehicles';

const BRAKING_MARGIN_S = 4;
const maxFlow = (vehicle: FlightVehicle) => 2 * vehicle.rcs.jetN / driveImpulsePerKg(vehicle);
export const MAX_RCS_FLOW = maxFlow(arsia);

// Opposed pairs use the forward banks’ effective distance from the nacelles for pitch and yaw,
// and the distance across the aft banks for roll.
const jetForce = (torque: Vector3, rcs: FlightVehicle['rcs']) =>
  Math.hypot(torque.x, torque.y) / rcs.pitchArmM + Math.abs(torque.z) / rcs.rollArmM;

export type SteeringObserver = (torque: Vector3, dt: number) => void;

/** Body (+Z bow, +Y dorsal, +X starboard) to inertial orientation. Vectors are body-frame SI. */
export class Attitude {
  readonly orientation = new Quaternion();
  readonly omega = new Vector3();
  readonly alpha = new Vector3();
  readonly torque = new Vector3();
  readonly angularMomentum = new Vector3();
  readonly maxFlow: number;
  rcsFlow = 0; // Mean propellant consumption (kg/s) over the last step.

  private readonly lastTarget = new Vector3();
  private lastDt = 0;
  private readonly inverse = new Matrix3();
  private readonly half = new Quaternion();
  private readonly midpoint = new Vector3();
  private readonly next = new Vector3();
  private readonly average = new Vector3();

  constructor(bow: Vector3, private readonly vehicle: FlightVehicle = arsia) {
    this.maxFlow = maxFlow(vehicle);
    const forward = bow.clone().normalize();
    const north = Math.abs(forward.z) < 1 - 1e-12 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
    this.orientation.setFromRotationMatrix(new Matrix4().lookAt(forward, new Vector3(), north));
  }

  /** Independent steering state, including the previous sample used to track orbital drift. */
  clone() {
    const copy = new Attitude(new Vector3(0, 0, 1), this.vehicle);
    copy.orientation.copy(this.orientation);
    copy.omega.copy(this.omega);
    copy.alpha.copy(this.alpha);
    copy.torque.copy(this.torque);
    copy.angularMomentum.copy(this.angularMomentum);
    copy.rcsFlow = this.rcsFlow;
    copy.lastTarget.copy(this.lastTarget);
    copy.lastDt = this.lastDt;
    return copy;
  }

  /** Track an inertial direction or hold a full body orientation. Inertia is about the current COM. */
  step(dt: number, target: Vector3 | Quaternion, inertia: Matrix3, control = true, observe?: SteeringObserver) {
    if (!Number.isFinite(dt) || dt < 0) throw new Error('Attitude requires forward time.');
    if (!dt) return;
    this.inverse.copy(inertia).invert();
    this.angularMomentum.copy(this.omega).applyMatrix3(inertia);

    // Only extrapolate slow orbital motion between consecutive pointing samples.
    const aim = target instanceof Vector3 ? target.clone().normalize() : target;
    const axis = new Vector3();
    let rate = 0;
    if (aim instanceof Vector3) {
      axis.crossVectors(this.lastTarget, aim);
      const drift = this.lastDt ? Math.atan2(axis.length(), this.lastTarget.dot(aim)) / this.lastDt : 0;
      if (drift < .01) rate = drift;
      axis.normalize();
      this.lastTarget.copy(aim);
      this.lastDt = dt;
    } else this.lastDt = 0;

    const body = new Quaternion();
    const desiredRate = new Vector3();
    const turn = new Vector3();
    const gyro = new Vector3();
    const { rcs } = this.vehicle;
    const impulsePerKg = driveImpulsePerKg(this.vehicle);
    let propellant = 0;
    this.torque.set(0, 0, 0);
    for (let time = 0; time < dt;) {
      // Bound the rotation per substep for convergence even during a fast tumble.
      const h = Math.min(dt - time, control ? .5 : 5, .025 / this.omega.length());
      gyro.crossVectors(this.omega, this.angularMomentum);
      if (control) {
        body.copy(this.orientation).conjugate();
        let angle: number;
        if (aim instanceof Quaternion) {
          // q and -q encode the same orientation. Choose the shorter rotation
          // in the current body frame, including twist around the bow.
          desiredRate.set(0, 0, 0);
          const error = body.multiply(aim);
          turn.set(error.x, error.y, error.z);
          const sine = turn.length();
          angle = 2 * Math.atan2(sine, Math.abs(error.w));
          if (sine > 1e-12) turn.multiplyScalar((error.w < 0 ? -1 : 1) / sine);
          else turn.set(0, 0, 0);
        } else {
          const direction = desiredRate.copy(aim).applyQuaternion(body);
          turn.set(-direction.y, direction.x, 0); // +Z cross target
          const sine = turn.length();
          angle = Math.atan2(sine, direction.z);
          if (sine > 1e-12) turn.divideScalar(sine);
          else if (direction.z < 0) turn.set(1, 0, 0); // Deterministic plane for an exact reversal.
          else turn.set(0, 0, 0);

          desiredRate.copy(axis).multiplyScalar(rate).applyQuaternion(body);
          desiredRate.z = 0; // Track the moving target without commanding roll.
          if (rate) aim.applyAxisAngle(axis, rate * h);
        }

        // Reserve 4 seconds of travel beyond the stopping distance. Solve
        // angle = speed² / (2 * accel) + 4 * speed for the desired rate.
        // Coupled with 1/s rate feedback this gives critical damping near zero.
        const inverseAccel = jetForce(this.torque.copy(turn).applyMatrix3(inertia), rcs) / rcs.jetN;
        const speed = 2 * angle / (BRAKING_MARGIN_S + Math.sqrt(BRAKING_MARGIN_S ** 2 + 2 * inverseAccel * angle));
        desiredRate.addScaledVector(turn, speed);
        this.torque.subVectors(desiredRate, this.omega).applyMatrix3(inertia).add(gyro);
        const force = jetForce(this.torque, rcs);
        if (force > rcs.jetN) this.torque.multiplyScalar(rcs.jetN / force);
        observe?.(this.torque, h);
        propellant += 2 * Math.min(force, rcs.jetN) * h / impulsePerKg;
      }
      // Euler's equation I α = τ − ω × (I ω).
      this.alpha.subVectors(this.torque, gyro).applyMatrix3(this.inverse);
      if (!rate && !this.omega.lengthSq() && !this.torque.lengthSq()) break;
      this.integrate(h);
      time += h;
    }
    this.rcsFlow = Math.min(propellant / dt, this.maxFlow);
    gyro.crossVectors(this.omega, this.angularMomentum);
    this.alpha.subVectors(this.torque, gyro).applyMatrix3(this.inverse);
  }

  private integrate(h: number) {
    // Rotate inertial angular momentum into the evolving body axes, applying
    // the torque impulse at half time. Iterate the midpoint rate so a free
    // tumble also conserves kinetic energy for a non-diagonal inertia tensor.
    const { half, midpoint, average, next, angularMomentum } = this;
    midpoint.copy(this.omega).addScaledVector(this.alpha, h / 2);
    for (let i = 0; i < 8; i++) {
      const speed = midpoint.length();
      const angle = -speed * h / 4;
      const scale = speed ? Math.sin(angle) / speed : 0;
      half.set(midpoint.x * scale, midpoint.y * scale, midpoint.z * scale, Math.cos(angle));
      next.copy(angularMomentum).applyQuaternion(half).addScaledVector(this.torque, h).applyQuaternion(half);
      average.addVectors(angularMomentum, next).multiplyScalar(.5).applyMatrix3(this.inverse);
      if (average.distanceToSquared(midpoint) < 1e-30) break;
      midpoint.copy(average);
    }
    half.conjugate();
    this.orientation.multiply(half).multiply(half).normalize();
    angularMomentum.copy(next);
    this.omega.copy(angularMomentum).applyMatrix3(this.inverse);
  }
}
