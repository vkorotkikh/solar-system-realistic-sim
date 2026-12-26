import type { ReadonlyVec3, Vec3 } from '../physics/vec';
import type { Thruster } from './actuators';

/** The jet of one thruster as a cone to draw: its tip at the nozzle, widening the way the gas goes. */
export interface ThrusterPlume {
  /** The nozzle, body frame, m. */
  apexM: Vec3;
  /** The way the gas goes: opposite to the push. Unit vector, body frame. */
  axis: Vec3;
  /** Two unit vectors square to the axis and to each other, for the cone's base. */
  across: Vec3;
  over: Vec3;
  /** Length at full thrust and the radius of the base, m. */
  lengthM: number;
  radiusM: number;
}

/** Share of a plume's full length drawn at the least throttle that shows. */
export const PLUME_LEAST_SHARE = 0.4;
/** Throttle below which a thruster's plume is not drawn. */
export const PLUME_LEAST_LEVEL = 0.02;

/**
 * A plume's length grows with the cube root of the thrust: 1.8 m for a
 * station's 130 N attitude thruster, 1 m for a 22 N one, 15 cm for a Hall
 * thruster. It marks which thrusters fire and which way; it is not a model of
 * the exhaust.
 */
export function plumeLengthM(thrustN: number): number {
  return Math.min(6, Math.max(0.15, 0.35 * Math.cbrt(thrustN)));
}

export function thrusterPlumes(thrusters: readonly Thruster[]): ThrusterPlume[] {
  return thrusters.map((thruster) => {
    const axis: Vec3 = [-thruster.direction[0], -thruster.direction[1], -thruster.direction[2]];
    const across = squareTo(axis);
    const over: Vec3 = [
      axis[1] * across[2] - axis[2] * across[1], axis[2] * across[0] - axis[0] * across[2], axis[0] * across[1] - axis[1] * across[0]
    ];
    const lengthM = plumeLengthM(thruster.thrustN);
    return { apexM: [thruster.positionM[0], thruster.positionM[1], thruster.positionM[2]], axis, across, over, lengthM, radiusM: lengthM * 0.18 };
  });
}

/** Length of a plume drawn at a throttle `level`, m: zero when it is not drawn. */
export function plumeDrawnLengthM(plume: ThrusterPlume, level: number): number {
  if (!(level >= PLUME_LEAST_LEVEL)) return 0;
  return plume.lengthM * (PLUME_LEAST_SHARE + (1 - PLUME_LEAST_SHARE) * Math.min(1, level));
}

/** A unit vector square to `axis`. */
function squareTo(axis: ReadonlyVec3): Vec3 {
  // Cross with whichever coordinate axis the vector leans on least.
  const least = Math.abs(axis[0]) <= Math.abs(axis[1]) && Math.abs(axis[0]) <= Math.abs(axis[2]) ? 0 : Math.abs(axis[1]) <= Math.abs(axis[2]) ? 1 : 2;
  const other: Vec3 = [0, 0, 0];
  other[least] = 1;
  const out: Vec3 = [axis[1] * other[2] - axis[2] * other[1], axis[2] * other[0] - axis[0] * other[2], axis[0] * other[1] - axis[1] * other[0]];
  const length = Math.hypot(out[0], out[1], out[2]);
  return [out[0] / length, out[1] / length, out[2] / length];
}
