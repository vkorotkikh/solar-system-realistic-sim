import { applyTensor, invertTensor, type InertiaTensor } from '../satellites/control/rigidBody';
import type { Hull, ReadonlyVec3, Vec3 } from './hull/hull';

/** How a push changes the way a spacecraft moves, body frame. */
export interface MotionChange {
  velocityMS: Vec3;
  /** Turning rate, rad/s. */
  rateRadS: Vec3;
}

/**
 * What a sudden push (a strike, or a leak's force times a short time) does to
 * a free spacecraft: Δv = J / m and Δω = I⁻¹ L. The result can be added to
 * the state the attitude and orbit physics carry. A hull with no mass,
 * centre of mass and inertia cannot answer this and throws.
 */
export function motionChange(hull: Hull, impulseNs: ReadonlyVec3, angularImpulseNms: ReadonlyVec3): MotionChange {
  if (!hull.massKg || !hull.centreOfMassM || !hull.inertiaKgM2) throw new Error(`${hull.name} was built without its mass properties.`);
  const inverse = invertTensor([...hull.inertiaKgM2] as InertiaTensor);
  return {
    velocityMS: [impulseNs[0] / hull.massKg, impulseNs[1] / hull.massKg, impulseNs[2] / hull.massKg],
    rateRadS: applyTensor([0, 0, 0], inverse, angularImpulseNms)
  };
}
