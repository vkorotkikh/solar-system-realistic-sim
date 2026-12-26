import { massProperties, type SpacecraftModel } from '../models/spacecraftModel';
import { bodyAxes, createBodyAxes, tumbleAxisFromSeed } from '../physics/attitude';
import { DAY_SECONDS, EARTH_MU_KM3_S2, J2000_JD } from '../physics/constants';
import { eciToEcef, ecefToEci } from '../physics/frames';
import { cross, type ReadonlyVec3, type Vec3 } from '../physics/vec';
import {
  GyroCluster, ReactionWheels, WHEEL_LAYOUT, allocateThrusters, magneticTorque, propellantUsedKg, thrusterEffects,
  thrusterOutput, unloadingDipole, type GeomagneticField, type MomentumStore, type Thruster, type ThrusterEffects
} from './actuators';
import type { ControlHardware } from './controlHardware';
import {
  angleBetween, multiplyQuaternions, quaternionFromAxes, quaternionFromAxisAngle, rotateByInverse, rotateByQuaternion,
  rotationVectorBetween, slerp, type Quaternion
} from './quaternion';
import {
  applyTensor, bodyRate, createAttitudeState, gravityGradientTorque, inertiaTensor, invertTensor, principalAxesOffset, setBodyRate,
  stepAttitude, type AttitudeState, type InertiaTensor
} from './rigidBody';

/**
 * A spacecraft's attitude as its hardware can hold it. The steering laws of
 * `physics/attitude.ts` say where a spacecraft aims; this says where it is:
 * a rigid body turned by wheels or gyros with limits, pulled by the gravity
 * gradient, unloaded by thrusters or magnetic torquers, pushed by a reboost.
 *
 * The controller is a textbook one, not any spacecraft's flight software: a
 * rate-limited proportional and rate law on the attitude error, the wheels
 * or gyros giving the torque, and a momentum manager that fires thrusters
 * when the store passes four fifths full and stops at one fifth, or leans on
 * the magnetic field all the time where torquers and a field model are there.
 */

/** Where the spacecraft is, at the moment the simulation is carried up to. Equatorial J2000. */
export interface AttitudeContext {
  jd: number;
  rKm: ReadonlyVec3;
  vKmS: ReadonlyVec3;
  sunKm: ReadonlyVec3;
  /** The state of the model's drives, for the mass properties. */
  driveStates: readonly number[];
  /** The Earth's field, for spacecraft with magnetic torquers. Without one they are not used. */
  field?: GeomagneticField | null;
}

/**
 * `holding`: on target. `slewing`: more than a degree off and turning to it.
 * `unloading`: thrusters are taking momentum off the store. `reboost`: the
 * orbit engines are firing. `saturated`: the store is full and nothing can
 * unload it. `free`: no control, the body turns as it will.
 */
export type ControlMode = 'holding' | 'slewing' | 'unloading' | 'reboost' | 'saturated' | 'free';

const UNLOAD_ABOVE = 0.8;
const UNLOAD_BELOW = 0.2;
/** Seconds over which thrusters aim to empty the store. */
const UNLOAD_TIME_S = 120;
/** Rate at which torquers work the stored momentum down, 1/s. */
const MAGNETIC_GAIN_PER_S = 1 / 3_000;
const DAMPING = 1;
/** The momentum-seeking lean: its loop's rate as a share of the orbit's, its damping, and the most it leans. */
const SEEK_RATE_SHARE = 1 / 3;
const SEEK_DAMPING = 0.7;
const SEEK_MOST_RAD = (3 * Math.PI) / 180;
const PITCH_AXIS: Vec3 = [0, 1, 0];
/** Share of the store's torque a slew counts on for stopping; the rest is margin for disturbances. */
const BRAKING_SHARE = 0.6;
/** Most steps taken in one call: beyond this the caller should fall back on the steering law. */
export const MAX_STEPS_PER_ADVANCE = 800;
const NANOTESLA = 1e-9;
/** A usual field strength in low orbit, tesla, and the distance from the Earth's centre it is quoted for, km. */
const USUAL_FIELD_T = 2.5e-5;
const USUAL_FIELD_RADIUS_KM = 6_878;

function buildStore(hardware: ControlHardware | null): MomentumStore | null {
  const momentum = hardware?.momentum;
  if (!momentum) return null;
  if (momentum.kind === 'gyros') {
    return new GyroCluster(momentum.clusterNms?.value ?? momentum.count * momentum.momentumNms.value, momentum.count * momentum.torqueNm.value);
  }
  // Wheels whose places are modelled spin about the axes they are drawn on.
  const axes = momentum.axes ? momentum.axes.map((axis): Vec3 => [axis[0], axis[1], axis[2]])
    : momentum.layout === 'orthogonal' ? WHEEL_LAYOUT.orthogonal()
      : momentum.layout === 'hexagonal' ? WHEEL_LAYOUT.hexagonal() : WHEEL_LAYOUT.pyramid();
  return new ReactionWheels(axes.slice(0, Math.max(1, momentum.count)), momentum.momentumNms.value, momentum.torqueNm.value);
}

export class AttitudeSimulation {
  readonly state: AttitudeState = createAttitudeState();
  readonly store: MomentumStore | null;
  readonly thrusters: readonly Thruster[];
  /** Throttle of each thruster in the last step taken, 0 to 1. */
  readonly thrusterLevels: number[];
  /** Share of the last call to `advance` that each thruster was firing, 0 to 1: what to draw. */
  readonly thrusterDuty: number[];
  /** The body's angular velocity, rad/s, body components. */
  readonly rate: Vec3 = [0, 0, 0];

  mode: ControlMode = 'free';
  /** Angle between where the spacecraft points and where it aims, radians. */
  pointingErrorRad = 0;
  propellantUsedKg = 0;
  /** Velocity gained from thrusters since the start, m/s. */
  deltaVMS = 0;
  /** True when the last call had to cover more time than its steps could: the state was set on target instead. */
  coarse = false;

  private readonly controlled: boolean;
  private controlSwitch = true;
  private started = false;
  private unloading = false;
  private unloadAsked = false;
  private reboostLeftMS = 0;
  private readonly pendingDeltaV: Vec3 = [0, 0, 0];
  /** The turn asked for with `slew`, and the turn that sets the principal axes on the law's frame. */
  private readonly slewOffset: Quaternion = [1, 0, 0, 0];
  private readonly balance: Quaternion = [1, 0, 0, 0];
  /** Where the principal axes stand now. `balance` follows it slowly: see `settleBalance`. */
  private readonly balanceGoal: Quaternion = [1, 0, 0, 0];
  /** The lean about the pitch axis that bleeds stored pitch momentum, radians, and the running sum behind it, N m s². */
  private seekAngleRad = 0;
  private seekSum = 0;
  private readonly offset: Quaternion = [1, 0, 0, 0];
  /** Throttle settings kept from one step to the next while the demand has not moved. */
  private readonly lastDemand = [Number.NaN, 0, 0, 0, 0, 0];
  private inertia: InertiaTensor = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  private inverse: InertiaTensor = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  private largestInertia = 1;
  private effects: ThrusterEffects | null = null;
  private massStamp: number[] | null = null;
  private lastStates: number[] | null = null;
  private naturalFrequency = 0.01;
  /** Angular acceleration the store's torque gives about the stiffest axis, rad/s². */
  private peakAcceleration = 1e-6;
  private slewLimit = 0.01;
  private stepLimitS = 1;

  constructor(readonly model: SpacecraftModel, readonly hardware: ControlHardware | null, private readonly seed = 0) {
    this.store = buildStore(hardware);
    this.thrusters = hardware?.thrusters ?? [];
    this.thrusterLevels = this.thrusters.map(() => 0);
    this.thrusterDuty = this.thrusters.map(() => 0);
    this.controlled = this.store !== null && model.attitude !== 'spin' && model.attitude !== 'tumbling';
  }

  /** Propellant left for the thrusters, kg; NaN where the hardware lists none. */
  get propellantLeftKg(): number {
    const loaded = this.hardware?.propellantKg?.value;
    return loaded === undefined ? Number.NaN : Math.max(0, loaded - this.propellantUsedKg);
  }

  /** How full the momentum store is, 0 to 1; NaN without one. */
  get storeFill(): number {
    return this.store ? this.store.fill() : Number.NaN;
  }

  /**
   * How magnetic torquers are unloading the store: against a field model
   * (`field`), taken on trust because no field model was given (`assumed`),
   * or not at all because the spacecraft has none (`none`).
   */
  magneticUnloading: 'field' | 'assumed' | 'none' = 'none';

  /** True while the hardware is steering. */
  get steering(): boolean {
    return this.controlled && this.controlSwitch;
  }

  get reboosting(): boolean {
    return this.reboostLeftMS > 0;
  }

  /** Switch the control system off (the body then turns freely) or back on. */
  setControl(on: boolean): void {
    this.controlSwitch = on;
  }

  /** Aim away from the steering law by a turn of `angleRad` about a body axis. Zero angle returns to the law. */
  slew(axis: ReadonlyVec3, angleRad: number): void {
    quaternionFromAxisAngle(this.slewOffset, axis, angleRad);
    if (angleRad === 0) {
      this.slewOffset[0] = 1;
      this.slewOffset[1] = this.slewOffset[2] = this.slewOffset[3] = 0;
    }
    multiplyQuaternions(this.offset, this.balance, this.slewOffset);
  }

  /** True while a turn asked for with `slew` stands. */
  get slewed(): boolean {
    return this.slewOffset[0] !== 1;
  }

  /** True when the control system is switched on, whether or not there is hardware for it to use. */
  get controlOn(): boolean {
    return this.controlSwitch;
  }

  /** Radians between the steering law's frame and where this spacecraft aims with no slew asked: its balance attitude. */
  get balanceAngleRad(): number {
    return 2 * Math.acos(Math.min(1, Math.abs(this.balance[0])));
  }

  /** Moment of inertia about a unit body axis, kg m². */
  inertiaAbout(axis: ReadonlyVec3): number {
    const turned = applyTensor([0, 0, 0], this.inertia, axis);
    return turned[0] * axis[0] + turned[1] * axis[1] + turned[2] * axis[2];
  }

  /** Give the body an extra angular velocity, rad/s, body components: a knock. */
  disturb(rateBody: ReadonlyVec3): void {
    const extra = applyTensor([0, 0, 0], this.inertia, rateBody);
    for (let k = 0; k < 3; k += 1) this.state.momentumBody[k] += extra[k];
  }

  /** Have the thrusters take the stored momentum off now, whatever its level. */
  unloadNow(): void {
    this.unloadAsked = true;
  }

  /** True when the spacecraft has thrusters that push it along body +X. */
  get canReboost(): boolean {
    return this.controlled && this.thrusters.length > 0 && this.reboostThrustN() > 0;
  }

  /** True when thrusters can take momentum off the store. */
  get canUnload(): boolean {
    return this.controlled && this.store !== null && this.thrusters.some((thruster) => thruster.role === 'attitude');
  }

  /** Fire the orbit thrusters along body +X until the velocity has changed by `deltaVMS`. Zero stops a burn. */
  reboost(deltaVMS: number): void {
    this.reboostLeftMS = this.canReboost ? Math.max(0, deltaVMS) : 0;
  }

  /** The velocity change the thrusters have given since this was last asked, m/s, equatorial J2000. */
  takeDeltaV(out: Vec3): Vec3 {
    out[0] = this.pendingDeltaV[0];
    out[1] = this.pendingDeltaV[1];
    out[2] = this.pendingDeltaV[2];
    this.pendingDeltaV.fill(0);
    return out;
  }

  /** Steps a call to `advance` over `dtS` would take: above MAX_STEPS_PER_ADVANCE it will not follow the dynamics. */
  stepsFor(dtS: number): number {
    return Math.ceil(Math.abs(dtS) / this.stepLimitS);
  }

  /** Put the spacecraft on its steering law, turning with it, its store empty. */
  start(context: AttitudeContext): void {
    this.refreshMass(context.driveStates, true);
    this.balance[0] = this.balanceGoal[0];
    this.balance[1] = this.balanceGoal[1];
    this.balance[2] = this.balanceGoal[2];
    this.balance[3] = this.balanceGoal[3];
    this.seekAngleRad = 0;
    this.seekSum = 0;
    targetAttitude(this.state.q, this.model, context, this.seed, 0);
    const turning: Vec3 = [0, 0, 0];
    if (this.model.attitude === 'spin' || this.model.attitude === 'tumbling') {
      turning[2] = (2 * Math.PI) / (this.model.spinPeriodS ?? 60);
    } else {
      targetRate(turning, this.model, context, this.seed);
    }
    this.store?.reset();
    setBodyRate(this.state, this.inertia, turning, [0, 0, 0]);
    this.rate[0] = turning[0];
    this.rate[1] = turning[1];
    this.rate[2] = turning[2];
    this.slewOffset[0] = 1;
    this.slewOffset[1] = this.slewOffset[2] = this.slewOffset[3] = 0;
    multiplyQuaternions(this.offset, this.balance, this.slewOffset);
    if (this.steering) {
      // On the commanded attitude, turning as the law's frame turns: that turning seen from the body's axes.
      commandedAttitude(this.state.q, this.model, context, this.seed, 0, this.offset);
      rotateByInverse(turning, this.offset, turning);
      setBodyRate(this.state, this.inertia, turning, [0, 0, 0]);
      this.rate[0] = turning[0];
      this.rate[1] = turning[1];
      this.rate[2] = turning[2];
    }
    this.unloading = false;
    this.unloadAsked = false;
    this.reboostLeftMS = 0;
    this.pendingDeltaV.fill(0);
    this.thrusterLevels.fill(0);
    this.thrusterDuty.fill(0);
    this.pointingErrorRad = 0;
    this.mode = this.steering ? 'holding' : 'free';
    this.started = true;
    this.tune();
  }

  /**
   * Carry the attitude forward by `dtS` seconds to the moment `context`
   * describes. Returns false, with `coarse` set, when that is more time than
   * the steps allowed can follow: the caller then draws the steering law.
   */
  advance(context: AttitudeContext, dtS: number): boolean {
    if (!this.started) this.start(context);
    if (!(dtS > 0)) return true;
    this.refreshMass(context.driveStates, false);
    const rLength = Math.hypot(context.rKm[0], context.rKm[1], context.rKm[2]);
    this.settleBalance(context, dtS, rLength);
    const steps = this.stepsFor(dtS);
    if (steps > MAX_STEPS_PER_ADVANCE) {
      // Too long a jump to follow. A steered craft is taken to have held its target; a free one keeps its state.
      if (this.steering) {
        const kept = this.store ? this.store.stored([0, 0, 0]) : [0, 0, 0] as Vec3;
        commandedAttitude(this.state.q, this.model, context, this.seed, 0, this.offset);
        const turning = targetRate([0, 0, 0], this.model, context, this.seed);
        rotateByInverse(turning, this.offset, turning);
        setBodyRate(this.state, this.inertia, turning, kept);
        this.pointingErrorRad = 0;
      }
      this.thrusterLevels.fill(0);
      this.thrusterDuty.fill(0);
      this.coarse = true;
      return false;
    }
    this.coarse = false;
    const h = dtS / steps;
    const targetTurning = targetRate(scratchRate, this.model, context, this.seed);
    const fieldBody = this.fieldInBody(context);
    this.magneticUnloading = !this.hardware?.torquerAm2 ? 'none' : fieldBody ? 'field' : 'assumed';
    this.thrusterDuty.fill(0);
    for (let step = 0; step < steps; step += 1) {
      // Seconds from the start of this step, where the state stands, to the moment the context describes.
      const before = dtS - step * h;
      this.step(context, h, before, rLength, targetTurning, fieldBody);
      for (let i = 0; i < this.thrusterDuty.length; i += 1) this.thrusterDuty[i] += this.thrusterLevels[i] / steps;
    }
    return true;
  }

  private step(context: AttitudeContext, h: number, beforeS: number, rLength: number, targetTurning: ReadonlyVec3, fieldTesla: Vec3 | null): void {
    const { state, store } = this;
    const stored = store ? store.stored(scratchStored) : zero(scratchStored);
    bodyRate(this.rate, this.inverse, state.momentumBody, stored);

    // Where the Earth is: the orbit carried back to this step along its own plane.
    orbitDirectionBefore(scratchToCraft, context, beforeS);
    rotateByInverse(scratchToCraft, state.q, scratchToCraft);
    gravityGradientTorque(scratchExternal, this.inertia, scratchToCraft, rLength, EARTH_MU_KM3_S2);

    zero(scratchStoreTorque);
    this.thrusterLevels.fill(0);
    let mode: ControlMode = 'free';
    if (this.steering && store) {
      targetAttitude(scratchLaw, this.model, context, this.seed, beforeS);
      multiplyQuaternions(scratchTarget, scratchLaw, this.offset);
      rotationVectorBetween(scratchError, state.q, scratchTarget);
      const errorAngle = Math.hypot(scratchError[0], scratchError[1], scratchError[2]);
      this.pointingErrorRad = errorAngle;
      // The rate wanted: the target's own turning, plus an approach that closes the error no faster than the slew
      // limit, and no faster than the store's torque can still stop before the target is reached.
      const gain = this.naturalFrequency / (2 * DAMPING);
      const stoppable = Math.sqrt(2 * BRAKING_SHARE * this.peakAcceleration * errorAngle);
      const approach = errorAngle > 0 ? Math.min(gain * errorAngle, this.slewLimit, stoppable) / errorAngle : gain;
      // The law's turning is given in the law's own axes.
      rotateByQuaternion(scratchWanted, scratchLaw, targetTurning);
      rotateByInverse(scratchWanted, state.q, scratchWanted);
      for (let k = 0; k < 3; k += 1) scratchWanted[k] = 2 * DAMPING * this.naturalFrequency * (scratchWanted[k] + approach * scratchError[k] - this.rate[k]);
      applyTensor(scratchWanted, this.inertia, scratchWanted);
      // Cancel what is known: the gyroscopic term w × H, and the gravity-gradient torque for this attitude.
      cross(scratchGyro, this.rate, state.momentumBody);
      for (let k = 0; k < 3; k += 1) scratchWanted[k] += scratchGyro[k] - scratchExternal[k];
      mode = errorAngle > Math.PI / 180 ? 'slewing' : 'holding';

      // Momentum management.
      const fill = store.fill();
      const hasJets = this.effects !== null && this.propellantLeftKg !== 0;
      if (this.unloadAsked && hasJets) this.unloading = true;
      this.unloadAsked = false;
      if (hasJets && fill > UNLOAD_ABOVE) this.unloading = true;
      if (this.unloading && (fill < UNLOAD_BELOW || !hasJets)) this.unloading = false;
      let torqueDemand: Vec3 | null = null;
      if (this.unloading) {
        const size = Math.hypot(stored[0], stored[1], stored[2]);
        const want = Math.min(size / UNLOAD_TIME_S, 0.5 * store.peakTorqueNm);
        torqueDemand = scratchDemand;
        for (let k = 0; k < 3; k += 1) torqueDemand[k] = size > 0 ? (-stored[k] / size) * want : 0;
        mode = 'unloading';
      }
      let forceDemand: Vec3 | null = null;
      if (this.reboostLeftMS > 0 && hasJets) {
        forceDemand = scratchForce;
        forceDemand[0] = this.reboostThrustN();
        forceDemand[1] = forceDemand[2] = 0;
        torqueDemand ??= zero(scratchDemand);
        mode = 'reboost';
      }
      if (this.effects && (torqueDemand || forceDemand)) {
        this.allocate(forceDemand, torqueDemand);
        thrusterOutput(scratchThrustForce, scratchThrustTorque, this.effects, this.thrusterLevels);
        for (let k = 0; k < 3; k += 1) {
          scratchExternal[k] += scratchThrustTorque[k];
          scratchWanted[k] -= scratchThrustTorque[k];
        }
        this.applyThrust(scratchThrustForce, h);
      }
      if (this.hardware?.torquerAm2) {
        if (fieldTesla) {
          unloadingDipole(scratchDipole, stored, fieldTesla, MAGNETIC_GAIN_PER_S, this.hardware.torquerAm2.value);
          magneticTorque(scratchMagnetic, scratchDipole, fieldTesla);
        } else {
          // No field model to lean on: the torquers are taken to do their work, at no more than their
          // moment gives in a field of usual strength for this height. Its direction is not modelled.
          const size = Math.hypot(stored[0], stored[1], stored[2]);
          const most = this.hardware.torquerAm2.value * USUAL_FIELD_T * (USUAL_FIELD_RADIUS_KM / rLength) ** 3;
          const torque = Math.min(size * MAGNETIC_GAIN_PER_S, most);
          for (let k = 0; k < 3; k += 1) scratchMagnetic[k] = size > 0 ? (-stored[k] / size) * torque : 0;
        }
        for (let k = 0; k < 3; k += 1) {
          scratchExternal[k] += scratchMagnetic[k];
          scratchWanted[k] -= scratchMagnetic[k];
        }
      }
      store.plan(scratchStoreTorque, scratchWanted, h);
      // Asked for more than the store would give, and full: it cannot hold the attitude until it is unloaded.
      if (fill > 0.999 && !this.unloading && mode !== 'reboost') mode = 'saturated';
    }

    stepAttitude(state, this.inverse, stored, scratchStoreTorque, scratchExternal, h);
    store?.commit(h);
    this.mode = mode;
    if (store) store.stored(scratchStored);
    bodyRate(this.rate, this.inverse, state.momentumBody, stored);
  }

  /** Throttle settings for a demand; the last answer is kept while the demand stays within a hundredth of it. */
  private allocate(force: ReadonlyVec3 | null, torque: ReadonlyVec3 | null): void {
    if (!this.effects) return;
    const demand = [force?.[0] ?? 0, force?.[1] ?? 0, force?.[2] ?? 0, torque?.[0] ?? 0, torque?.[1] ?? 0, torque?.[2] ?? 0];
    const size = Math.hypot(...demand);
    let moved = 0;
    for (let k = 0; k < 6; k += 1) moved = Math.max(moved, Math.abs(demand[k] - this.lastDemand[k]));
    if (moved <= 0.01 * size && this.keptForce === (force !== null)) {
      for (let i = 0; i < this.keptLevels.length; i += 1) this.thrusterLevels[i] = this.keptLevels[i];
      return;
    }
    allocateThrusters(this.thrusterLevels, this.effects, {
      force, torque, armM: Math.max(1, Math.sqrt(this.largestInertia / this.model.massKg)),
      // A reboost uses whatever pushes; unloading alone keeps the orbit engines shut.
      allowed: force ? undefined : (index) => this.thrusters[index].role === 'attitude'
    });
    for (let k = 0; k < 6; k += 1) this.lastDemand[k] = demand[k];
    this.keptForce = force !== null;
    this.keptLevels = this.thrusterLevels.slice();
  }

  private keptLevels: number[] = [];
  private keptForce = false;

  private applyThrust(forceBody: ReadonlyVec3, h: number): void {
    this.propellantUsedKg += propellantUsedKg(this.thrusters, this.thrusterLevels, h);
    const mass = Math.max(1, this.model.massKg - this.propellantUsedKg);
    rotateByQuaternion(scratchPush, this.state.q, forceBody);
    const gained: Vec3 = [(scratchPush[0] / mass) * h, (scratchPush[1] / mass) * h, (scratchPush[2] / mass) * h];
    for (let k = 0; k < 3; k += 1) this.pendingDeltaV[k] += gained[k];
    this.deltaVMS += Math.hypot(gained[0], gained[1], gained[2]);
    if (this.reboostLeftMS > 0) this.reboostLeftMS = Math.max(0, this.reboostLeftMS - (forceBody[0] / mass) * h);
  }

  private reboostThrustN(): number {
    if (this.hardware?.reboostThrustN) return this.hardware.reboostThrustN.value;
    let sum = 0;
    for (const thruster of this.thrusters) if (thruster.role !== 'attitude' && thruster.direction[0] > 0.5) sum += thruster.thrustN * thruster.direction[0];
    return sum;
  }

  private fieldInBody(context: AttitudeContext): Vec3 | null {
    if (!context.field || !this.hardware?.torquerAm2) return null;
    eciToEcef(scratchEcef, context.rKm, context.jd);
    context.field.field(scratchEcef, scratchField);
    ecefToEci(scratchField, scratchField, context.jd);
    rotateByInverse(scratchField, this.state.q, scratchField);
    for (let k = 0; k < 3; k += 1) scratchField[k] *= NANOTESLA;
    return scratchField;
  }

  /**
   * Mass properties follow the drives: recomputed when an array has turned
   * half a degree or a mast has moved a hundredth of its length, and once
   * more when the drives have come to rest.
   */
  private refreshMass(driveStates: readonly number[], force: boolean): void {
    const stamp = this.massStamp;
    const previous = this.lastStates;
    let changed = force || !stamp || stamp.length !== driveStates.length;
    if (!changed && stamp) {
      let differs = false;
      let moving = !previous || previous.length !== driveStates.length;
      for (let i = 0; i < stamp.length; i += 1) {
        const off = Math.abs(stamp[i] - driveStates[i]);
        if (off > 0.01) changed = true;
        if (off > 0) differs = true;
        if (previous && previous[i] !== driveStates[i]) moving = true;
      }
      if (differs && !moving) changed = true;
    }
    this.lastStates = driveStates.slice();
    if (!changed) return;
    this.massStamp = driveStates.slice();
    const properties = massProperties(this.model, driveStates);
    // The store's momentum and the body's rate both stay as they are: H is rebuilt for the new inertia only at the start.
    this.inertia = inertiaTensor(properties);
    this.inverse = invertTensor(this.inertia);
    this.largestInertia = Math.max(this.inertia[0], this.inertia[4], this.inertia[8]);
    this.effects = this.thrusters.length ? thrusterEffects(this.thrusters, properties.centreOfMassM) : null;
    this.lastDemand[0] = Number.NaN;
    // An Earth-pointing craft with a momentum store sets its principal axes on the orbit frame, as stations do.
    if (this.controlled && this.model.attitude === 'nadir') principalAxesOffset(this.balanceGoal, this.inertia);
    this.tune();
  }

  /**
   * Where a nadir-pointing craft with a momentum store aims, as a station's
   * momentum manager would set it.
   *
   * The balance attitude follows the principal axes slowly, over about an
   * orbit. The axes swing a degree or two each orbit as the arrays turn, and
   * jump when the arrays feather at the edge of the Earth's shadow. Chasing
   * them would cost more momentum than the gravity gradient does: the craft
   * holds an average attitude and lets its store take the swing.
   *
   * What the store gathers about the pitch axis does not average out, so the
   * craft leans a little about that axis for the gravity gradient to take it
   * back: a lean of -(kp h + ki ∫h dt) / G, with h the pitch momentum the
   * store would hold with the body on target and G the gravity-gradient
   * torque gained for each radian of lean. The loop is set slower than the
   * orbit, at a third of its rate.
   */
  private settleBalance(context: AttitudeContext, dtS: number, rKm: number): void {
    const orbitRate = Math.sqrt(EARTH_MU_KM3_S2 / rKm ** 3);
    slerp(this.balance, this.balance, this.balanceGoal, 1 - Math.exp((-dtS * orbitRate) / (2 * Math.PI)));
    const seeking = this.steering && this.store !== null && this.model.attitude === 'nadir' && this.slewOffset[0] === 1;
    // While thrusters are at work they see to the momentum: the lean is held as it is.
    const thrusting = this.unloading || this.unloadAsked || this.reboostLeftMS > 0;
    if (seeking && !thrusting && dtS * orbitRate < 0.5) {
      const stiffness = this.pitchStiffness(context, rKm);
      if (Math.abs(stiffness) > 1e-9) {
        // What the store would hold with the body on target: the whole momentum less the body's share there.
        // Momentum the body borrows while it follows the lean is then no part of the reckoning.
        rotateByInverse(scratchLean, this.offset, targetRate(scratchRate, this.model, context, this.seed));
        const stored = this.state.momentumBody[1] - applyTensor(scratchExternal, this.inertia, scratchLean)[1];
        const rate = orbitRate * SEEK_RATE_SHARE;
        const most = Math.abs((SEEK_MOST_RAD * stiffness) / (rate * rate));
        this.seekSum = Math.min(most, Math.max(-most, this.seekSum + stored * dtS));
        const lean = Math.min(SEEK_MOST_RAD, Math.max(-SEEK_MOST_RAD, -(2 * SEEK_DAMPING * rate * stored + rate * rate * this.seekSum) / stiffness));
        // No faster than the whole of its range in most of an orbit: a knock is leaned into, not jumped at,
        // and the body keeps up with the lean to a tenth of a degree.
        const reach = (SEEK_MOST_RAD * orbitRate * dtS) / 5;
        this.seekAngleRad += Math.min(reach, Math.max(-reach, lean - this.seekAngleRad));
      }
    } else if (!seeking) {
      this.seekAngleRad = 0;
      this.seekSum = 0;
    }
    quaternionFromAxisAngle(scratchSeek, PITCH_AXIS, this.seekAngleRad);
    multiplyQuaternions(this.offset, this.balance, scratchSeek);
    multiplyQuaternions(this.offset, this.offset, this.slewOffset);
  }

  /** Gravity-gradient torque about the body's pitch axis gained for each radian the body leans about it, N m. */
  private pitchStiffness(context: AttitudeContext, rKm: number): number {
    const toCraft = rotateByInverse(scratchToCraft, this.state.q, context.rKm);
    const step = 1e-3;
    let slope = 0;
    for (const side of [1, -1]) {
      // Leaning the body by an angle turns the Earth's direction, seen from the body, the other way.
      quaternionFromAxisAngle(scratchSeek, PITCH_AXIS, -side * step);
      rotateByQuaternion(scratchLean, scratchSeek, toCraft);
      slope += side * gravityGradientTorque(scratchExternal, this.inertia, scratchLean, rKm, EARTH_MU_KM3_S2)[1];
    }
    return slope / (2 * step);
  }

  /** Controller settings from the hardware and the inertia. */
  private tune(): void {
    const store = this.store;
    if (!store || !this.controlled) {
      // A free body: steps short enough to follow its own turning.
      const spin = Math.hypot(this.rate[0], this.rate[1], this.rate[2]);
      this.stepLimitS = Math.min(2, Math.max(0.005, 0.2 / Math.max(spin, 1e-3)));
      return;
    }
    // Full torque at a hundredth of a radian off target.
    this.peakAcceleration = store.peakTorqueNm / this.largestInertia;
    this.naturalFrequency = Math.min(0.5, Math.max(0.002, Math.sqrt(this.peakAcceleration / 0.01)));
    const published = this.hardware?.slewRateDegS?.value;
    this.slewLimit = published !== undefined ? (published * Math.PI) / 180
      : Math.min((2 * Math.PI) / 180, (0.4 * store.capacityNms) / this.largestInertia);
    this.stepLimitS = Math.min(2, Math.max(0.02, 0.2 / this.naturalFrequency));
  }
}

const axes = createBodyAxes();
const scratchRate: Vec3 = [0, 0, 0];
const scratchSeek: Quaternion = [1, 0, 0, 0];
const scratchLean: Vec3 = [0, 0, 0];
const scratchStored: Vec3 = [0, 0, 0];
const scratchToCraft: Vec3 = [0, 0, 0];
const scratchExternal: Vec3 = [0, 0, 0];
const scratchStoreTorque: Vec3 = [0, 0, 0];
const scratchTarget: Quaternion = [1, 0, 0, 0];
const scratchLaw: Quaternion = [1, 0, 0, 0];
const scratchError: Vec3 = [0, 0, 0];
const scratchWanted: Vec3 = [0, 0, 0];
const scratchGyro: Vec3 = [0, 0, 0];
const scratchDemand: Vec3 = [0, 0, 0];
const scratchForce: Vec3 = [0, 0, 0];
const scratchThrustForce: Vec3 = [0, 0, 0];
const scratchThrustTorque: Vec3 = [0, 0, 0];
const scratchDipole: Vec3 = [0, 0, 0];
const scratchMagnetic: Vec3 = [0, 0, 0];
const scratchPush: Vec3 = [0, 0, 0];
const scratchEcef: Vec3 = [0, 0, 0];
const scratchField: Vec3 = [0, 0, 0];
const movedR: Vec3 = [0, 0, 0];
const movedV: Vec3 = [0, 0, 0];
const laterQ: Quaternion = [1, 0, 0, 0];
const nowQ: Quaternion = [1, 0, 0, 0];

function zero(v: Vec3): Vec3 {
  v[0] = v[1] = v[2] = 0;
  return v;
}

/** The orbit `beforeS` seconds earlier, to first order in the motion: good for the fraction of a revolution one call covers. */
function stateBefore(context: AttitudeContext, beforeS: number): void {
  const { rKm, vKmS } = context;
  const r = Math.hypot(rKm[0], rKm[1], rKm[2]);
  // Turn position and velocity back about the orbit normal by the angle the craft sweeps in that time.
  const hx = rKm[1] * vKmS[2] - rKm[2] * vKmS[1];
  const hy = rKm[2] * vKmS[0] - rKm[0] * vKmS[2];
  const hz = rKm[0] * vKmS[1] - rKm[1] * vKmS[0];
  const hLength = Math.hypot(hx, hy, hz) || 1;
  const angle = (-hLength / (r * r)) * beforeS;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const n: Vec3 = [hx / hLength, hy / hLength, hz / hLength];
  for (const [out, v] of [[movedR, rKm], [movedV, vKmS]] as const) {
    // Rodrigues' rotation about n, which is square to both.
    out[0] = v[0] * c + (n[1] * v[2] - n[2] * v[1]) * s;
    out[1] = v[1] * c + (n[2] * v[0] - n[0] * v[2]) * s;
    out[2] = v[2] * c + (n[0] * v[1] - n[1] * v[0]) * s;
  }
}

function orbitDirectionBefore(out: Vec3, context: AttitudeContext, beforeS: number): Vec3 {
  stateBefore(context, beforeS);
  out[0] = movedR[0];
  out[1] = movedR[1];
  out[2] = movedR[2];
  return out;
}

/** Where the steering law points `beforeS` seconds before the moment the context describes. */
function targetAttitude(out: Quaternion, model: SpacecraftModel, context: AttitudeContext, seed: number, beforeS: number): Quaternion {
  stateBefore(context, beforeS);
  bodyAxes(axes, model.attitude, {
    rKm: movedR, vKmS: movedV, sunKm: context.sunKm,
    elapsedS: (context.jd - J2000_JD) * DAY_SECONDS - beforeS,
    spinPeriodS: model.spinPeriodS,
    tumbleAxis: model.attitude === 'tumbling' ? tumbleAxisFromSeed(seed) : undefined
  });
  return quaternionFromAxes(out, axes.x, axes.y, axes.z);
}

function commandedAttitude(
  out: Quaternion, model: SpacecraftModel, context: AttitudeContext, seed: number, beforeS: number, offset: Readonly<Quaternion>
): Quaternion {
  targetAttitude(out, model, context, seed, beforeS);
  return multiplyQuaternions(out, out, offset);
}

/** How fast the steering law's frame turns, rad/s, in that frame's own axes. */
function targetRate(out: Vec3, model: SpacecraftModel, context: AttitudeContext, seed: number): Vec3 {
  targetAttitude(nowQ, model, context, seed, 0.5);
  targetAttitude(laterQ, model, context, seed, -0.5);
  return rotationVectorBetween(out, nowQ, laterQ);
}

/** The angle between a simulation's attitude and its steering law, radians. */
export function offLawAngle(simulation: AttitudeSimulation, context: AttitudeContext): number {
  return angleBetween(simulation.state.q, targetAttitude([1, 0, 0, 0], simulation.model, context, 0, 0));
}
