import { Euler, Matrix3, Quaternion, Vector3 } from 'three';
import { hullScale } from '../../../../backend/shipyard/Martian/assault-carrier/scale.mjs';
import { Attitude } from './attitude';
import type { MarsFlight, Source } from './marsFlight';
import { DROPSHIP_BERTH_Y_M, DROPSHIP_MASS_KG, DROPSHIP_RADIUS_M, DROPSHIP_SIZE_M, DROPSHIP_STATIONS } from './vehicles';

// Match bay.mjs. The ramp (+Z) faces inward and the roof (+Y) faces the bow.
const BERTH_ROTATION = new Quaternion().setFromEuler(new Euler(Math.PI / 2, Math.PI, 0));
const [width, length, height] = DROPSHIP_SIZE_M;
const INERTIA = new Matrix3(
  height ** 2 + length ** 2, 0, 0,
  0, width ** 2 + length ** 2, 0,
  0, 0, width ** 2 + height ** 2,
).multiplyScalar(DROPSHIP_MASS_KG / 12);

// A four-second mechanical stroke pushes the boat stern-first through
// 12 m of guide travel, then releases it to coast. Its engines stay cold.
const PUSH_SECONDS = 4;
const ACCELERATION = 450_000 / DROPSHIP_MASS_KG;
// The cradle guides end 39.8 drawing units below the carrier axis. Keep the
// whole boat one length beyond their tips, even if it turns.
const CLEAR_Y_M = -39.8 * hullScale - length - DROPSHIP_RADIUS_M;
// Allow the whole stroke, then round up the coast to the next second.
// The live interlock also checks position and relative speed at release.
const exitSpeed = ACCELERATION * PUSH_SECONDS;
const coastDistance = DROPSHIP_BERTH_Y_M - CLEAR_Y_M - exitSpeed * PUSH_SECONDS / 2;
const EGRESS_SECONDS = PUSH_SECONDS + Math.ceil(Math.max(0, coastDistance) / exitSpeed);
const PDC_TRAVEL_SECONDS = 1.8;

export class Dropship {
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly trail: Vector3[] = [];
  readonly attitude: Attitude;
  impact: string | null = null;
  private elapsed = 0;
  private pdcTravel = 0;
  private impactOffset?: Vector3;

  constructor(carrier: MarsFlight, index: number) {
    const { orientation, omega } = carrier.attitude;
    const arm = new Vector3(0, DROPSHIP_BERTH_Y_M, DROPSHIP_STATIONS[index]).sub(carrier.properties.com);
    this.velocity = new Vector3().crossVectors(omega, arm).applyQuaternion(orientation).add(carrier.velocity);
    this.position = arm.applyQuaternion(orientation).add(carrier.position);
    this.attitude = new Attitude(carrier.bow, carrier.vehicle);
    this.orientation.multiplyQuaternions(orientation, BERTH_ROTATION);
    this.attitude.omega.copy(omega).applyQuaternion(BERTH_ROTATION.clone().invert());
    this.attitude.angularMomentum.copy(this.attitude.omega).applyMatrix3(INERTIA);
  }

  get orientation() { return this.attitude.orientation; }
  get pdcProgress() { return this.pdcTravel / PDC_TRAVEL_SECONDS; }
  get onLauncher() { return !this.impact && this.elapsed < PUSH_SECONDS; }
  get secondsToEvent() {
    if (this.onLauncher) return Math.min(.25, PUSH_SECONDS - this.elapsed);
    return this.elapsed < EGRESS_SECONDS ? EGRESS_SECONDS - this.elapsed : Infinity;
  }

  launchAcceleration(dt: number) {
    if (!this.onLauncher) return;
    // Sample the rotating launch axis at the midpoint of each step.
    const acceleration = new Vector3(0, 0, -ACCELERATION);
    const { omega } = this.attitude;
    if (omega.lengthSq()) acceleration.applyAxisAngle(omega.clone().normalize(), omega.length() * dt / 2);
    return acceleration.applyQuaternion(this.orientation);
  }

  // Apply the reaction impulse at the guide, offset from the carrier COM.
  // Split it around free rotation so the launcher never consumes RCS fuel.
  recoil(carrier: MarsFlight, acceleration: Vector3, seconds: number) {
    const { orientation, omega, angularMomentum } = carrier.attitude;
    const arm = this.position.clone().sub(carrier.position);
    const impulse = arm.cross(acceleration).multiplyScalar(-DROPSHIP_MASS_KG * seconds)
      .applyQuaternion(orientation.clone().invert());
    const { inertia } = carrier.properties;
    angularMomentum.copy(omega).applyMatrix3(inertia).add(impulse);
    omega.copy(angularMomentum).applyMatrix3(inertia.clone().invert());
  }

  step(dt: number, clearOfBay: boolean) {
    // Count only simulated time after the interlock opens, up to contact.
    if (clearOfBay) this.pdcTravel = Math.min(PDC_TRAVEL_SECONDS, this.pdcTravel + dt);
    // Match cutoffs even when a fractional step falls a few ulps short.
    this.elapsed += dt;
    if (Math.abs(this.elapsed - PUSH_SECONDS) < 1e-9) this.elapsed = PUSH_SECONDS;
    if (Math.abs(this.elapsed - EGRESS_SECONDS) < 1e-9) this.elapsed = EGRESS_SECONDS;
    if (this.attitude.omega.lengthSq()) this.attitude.step(dt, this.orientation, INERTIA, false);
  }

  // Contact uses a swept, translating sphere. Retain the hit point in
  // that body's frame even when the hit occurs partway through a step.
  followImpact(sources: Source[], previous = sources, fraction = 1) {
    if (!this.impact) return;
    const i = sources.findIndex(source => source.name === this.impact);
    if (i < 0) return;
    const body = sources[i];
    if (!this.impactOffset) {
      const centre = new Vector3().lerpVectors(previous[i].centre, body.centre, fraction);
      this.impactOffset = this.position.clone().sub(centre);
    }
    this.position.addVectors(body.centre, this.impactOffset);
    if (body.velocity) this.velocity.copy(body.velocity);
    else this.velocity.set(0, 0, 0);
  }

  clearOf(carrier: MarsFlight) {
    if (this.impact) return true;
    if (this.elapsed < EGRESS_SECONDS) return false;
    const inverse = carrier.attitude.orientation.clone().invert();
    const relative = this.position.clone().sub(carrier.position).applyQuaternion(inverse);
    const velocity = this.velocity.clone().sub(carrier.velocity).applyQuaternion(inverse)
      .sub(new Vector3().crossVectors(carrier.attitude.omega, relative));
    return relative.y + carrier.properties.com.y < CLEAR_Y_M && velocity.y < 0;
  }
}
