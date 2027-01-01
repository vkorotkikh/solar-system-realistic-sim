import { Vector3 } from 'three';
import type { FlightVehicle } from './vehicles';

export type DriveLayout = Pick<FlightVehicle, 'nozzles' | 'nozzleStationM' | 'thrustN' | 'brakes' | 'standardGravity'>;

export type DriveMixer = {
  /** Baseline primary nozzle force in N and extra primary N per opposing N. */
  readonly netN?: number;
  readonly compensation?: number;
  /** Available torque in N·m along a unit pitch/yaw axis. Roll uses steering jets. */
  capacity(axis: Vector3): number;
  /** Requested and applied body torque in N·m, net transverse force in N and shares of this burn. */
  allocate(request: Vector3): {
    torque: Vector3; lateral: Vector3; fractions: readonly number[];
    /** Opposing bank force before axial projection and its split across the bank. */
    counterThrustN?: number; counterFractions?: readonly number[];
  };
};

// Advance along the requested change in effective arm (x, y) up to limit.
// Subtracting the mean over the free engines keeps their total thrust
// unchanged. At each bound, freeze that nozzle and redistribute across
// the remainder. Return the multiple achieved along this direction.
function redistribute(arms: Vector3[], shares: number[], cap: number, x: number, y: number, limit: number) {
  const free = arms.map((_, i) => i);
  const delta = new Array<number>(arms.length);
  let moved = 0;
  while (free.length > 1 && moved < limit) {
    let mx = 0, my = 0;
    for (const i of free) {
      mx += arms[i].x;
      my += arms[i].y;
    }
    mx /= free.length;
    my /= free.length;
    // Minimum change of nozzle output for this increment of pitch and yaw
    // is d = Aᵀ (A Aᵀ)⁻¹ [x, y], with centred arms as the columns of A.
    let xx = 0, xy = 0, yy = 0;
    for (const i of free) {
      const a = arms[i].x - mx, b = arms[i].y - my;
      xx += a * a;
      xy += a * b;
      yy += b * b;
    }
    const det = xx * yy - xy * xy;
    const trace = xx + yy;
    if (!trace) break;
    let u: number, v: number;
    if (det > 1e-12 * trace ** 2) {
      u = (x * yy - y * xy) / det;
      v = (y * xx - x * xy) / det;
    } else {
      // Collinear engines can continue only along their single torque axis.
      if (Math.hypot(xx * y - xy * x, yy * x - xy * y) > 1e-10 * trace * Math.hypot(x, y)) break;
      u = x / trace;
      v = y / trace;
    }
    let step = limit - moved, stop = -1;
    for (const i of free) {
      const d = (arms[i].x - mx) * u + (arms[i].y - my) * v;
      delta[i] = d;
      if (!d) continue;
      const room = d > 0 ? (cap - shares[i]) / d : -shares[i] / d;
      if (room < step) {
        step = room;
        stop = i;
      }
    }
    for (const i of free) shares[i] = Math.min(cap, Math.max(0, shares[i] + step * delta[i]));
    moved += step;
    if (stop < 0) break;
    free.splice(free.indexOf(stop), 1);
  }
  return moved;
}

export type DriveBank = { axes: Vector3[]; arms: Vector3[]; rating: number; braking: boolean };

/** A fixed-force bank delivers more axial acceleration as propellant is spent. */
export function brakeCapacityG({ brakes }: DriveLayout, massKg: number) {
  if (!brakes || !(massKg > 0)) return 0;
  const g = brakes.maxG * ((brakes.ratedMassKg ?? massKg) / massKg);
  return Number.isFinite(g) && g > 0 ? g : 0;
}

export function driveBank(vehicle: DriveLayout, com: Vector3, braking: boolean, massKg: number): DriveBank | undefined {
  const brakes = braking ? vehicle.brakes : undefined;
  const mounts = braking ? brakes?.mountsM : vehicle.nozzles;
  if (!mounts || mounts.length < 2) return;
  const rating = brakes ? massKg * vehicle.standardGravity * brakeCapacityG(vehicle, massKg) / brakes.axialFraction : vehicle.thrustN;
  if (!(rating > 0) || !Number.isFinite(rating)) return;
  const axes = mounts.map(([x, y]) => {
    if (!brakes) return new Vector3(0, 0, 1);
    // Exhaust goes forward and out. The reaction is inward and aft.
    const axial = brakes.axialFraction;
    return new Vector3(x, y, 0).setLength(-Math.sqrt(1 - axial ** 2)).setZ(-axial);
  });
  const arms = mounts.map(([x, y, z = vehicle.nozzleStationM ?? 0], i) =>
    new Vector3(x, y, z).sub(com).cross(axes[i]));
  return { axes, arms, rating, braking };
}

/** Canted nozzles produce transverse force and, with an offset COM, incidental roll. */
export function nozzleReaction(bank: DriveBank, fractions: readonly number[], thrustN: number) {
  const lateral = new Vector3();
  let roll = 0;
  if (bank.braking) fractions.forEach((share, i) => {
    roll += bank.arms[i].z * share * thrustN;
    lateral.addScaledVector(bank.axes[i], share * thrustN);
  });
  lateral.z = 0;
  return { roll, lateral };
}

/** Split already delivered nozzle thrust. Thermal, power and propellant limits apply to the total. */
export function createDriveMixer(
  vehicle: DriveLayout, com: Vector3, thrustN: number, braking: boolean, massKg: number,
): DriveMixer | undefined {
  if (!(thrustN > 0)) return;
  const bank = driveBank(vehicle, com, braking, massKg);
  return bank && mixDriveBank(bank, thrustN);
}

export function mixDriveBank(bank: DriveBank, thrustN: number): DriveMixer | undefined {
  const { arms, rating } = bank;
  if (!(thrustN > 0 && thrustN < rating * (1 - 1e-14))) return;
  const cap = Math.min(1, rating / arms.length / thrustN);
  const trim = arms.map(() => 1 / arms.length);
  const bias = new Vector3();
  arms.forEach((arm, i) => bias.addScaledVector(arm, trim[i]));
  // A heavily loaded off-axis hull can run out of headroom just balancing
  // the burn. In that case retain the normal centred burn and RCS steering.
  if (redistribute(arms, trim, cap, -bias.x, -bias.y, 1) < 1 - 1e-12) return;

  return {
    capacity(axis) {
      if (axis.z || !(axis.x || axis.y)) return 0;
      return thrustN * redistribute(arms, trim.slice(), cap, axis.x, axis.y, Infinity);
    },
    allocate(request) {
      const fractions = trim.slice();
      const scale = redistribute(arms, fractions, cap, request.x / thrustN, request.y / thrustN, 1);
      // Use the attained increment directly to avoid cancellation between
      // opposing GN·m moments during fine pointing.
      const { roll, lateral } = nozzleReaction(bank, fractions, thrustN);
      const torque = new Vector3(scale * request.x, scale * request.y, roll);
      return { torque, lateral, fractions };
    },
  };
}
