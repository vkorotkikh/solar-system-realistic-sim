import { Quaternion, Vector3 } from 'three';
import { routeAligned, steeringStep } from './courseDynamics';
import type { DriveMixer } from './driveMixer';
import type { NavBody } from './guidance';
import type { MarsFlight } from './marsFlight';

/** Follow the current steering order on a detached hull. A director's current
 * aim is held without issuing any future guidance commands. */
export class CourseForecastAttitude {
  private readonly attitude;
  private readonly heading;
  private readonly reference;
  private readonly inertia;
  private readonly manual;
  private readonly aim;
  private readonly bow;
  private readonly offset = new Vector3();
  private readonly relative = new Vector3();
  private readonly target = new Vector3();
  private readonly middle = new Quaternion();
  private readonly thrust = new Vector3();
  private bearingSamples = 0;

  constructor(f: MarsFlight, target?: Quaternion) {
    this.attitude = f.attitude.clone();
    // At 5 g over the entire ten-minute horizon Hyperion sheds <0.01% of its mass.
    this.inertia = f.properties.inertia.clone();
    this.heading = target ? 'manual' : f.pilot?.active ? undefined : f.heading;
    this.reference = f.pilot?.target.name;
    this.manual = target ?? (this.heading === 'manual' ? f.manualAttitude : undefined);
    this.aim = f.aim.clone();
    this.bow = f.bow.clone();
  }

  get maxFlow() { return this.attitude.maxFlow; }
  get extraThrustN() { return this.attitude.extraThrustN; }
  get rcsFlow() { return this.attitude.rcsFlow; }
  get aligned() {
    return this.manual && routeAligned(this.attitude.orientation.angleTo(this.manual), this.attitude.omega.length());
  }

  /** Refresh the tracking direction before choosing the burn substep. */
  interval(position: Vector3, velocity: Vector3, sources: NavBody[], requestedAccel: number, mixed: boolean) {
    const { heading, attitude, manual, offset, relative, target, aim } = this;
    let bearingStep = Infinity;
    if (heading && heading !== 'manual') {
      offset.copy(position);
      relative.copy(velocity);
      if (this.reference) {
        const body = sources.find(s => s.name === this.reference);
        if (!body) throw new Error('Missing steering reference');
        offset.sub(body.centre);
        relative.sub(body.velocity);
      }
      const tracking = heading === 'prograde' || heading === 'retrograde';
      if (heading === 'normal' || heading === 'antinormal') target.crossVectors(offset, relative);
      else target.copy(tracking ? relative : offset);
      if (heading === 'retrograde' || heading === 'inward' || heading === 'antinormal') target.negate();
      if (target.lengthSq() > 1e-12) aim.copy(target).normalize();

      // Use flight's 0.5% velocity steps through reversal. If speed stays low,
      // fall back to the normal turn cadence after 800 samples.
      if (tracking && requestedAccel) {
        const minimum = this.bearingSamples++ < 800 ? .05 : .5;
        bearingStep = Math.max(minimum, .005 * relative.length() / requestedAccel);
      }
    }
    const angle = manual ? attitude.orientation.angleTo(manual) : this.bow.angleTo(aim);
    return Math.min(bearingStep, steeringStep(angle, attitude.omega.length(), mixed));
  }

  /** Midpoint acceleration for this impulse. The returned vector is reused each step. */
  step(dt: number, canSteer: boolean, axial: number, mass: number, mixer?: DriveMixer) {
    const { attitude, middle } = this;
    middle.copy(attitude.orientation);
    attitude.step(dt, this.manual ?? this.aim, this.inertia, canSteer, undefined, mixer);
    this.bow.set(0, 0, 1).applyQuaternion(attitude.orientation);
    this.thrust.set(0, 0, axial);
    if (mixer) this.thrust.addScaledVector(attitude.driveLateral, 1 / mass);
    return this.thrust.applyQuaternion(middle.slerp(attitude.orientation, .5));
  }
}
