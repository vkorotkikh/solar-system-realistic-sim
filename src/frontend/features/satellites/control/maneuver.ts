import { EARTH_MU_KM3_S2 } from '../physics/constants';
import { cartesianToClassical, classicalToCartesian, type ClassicalElements } from '../physics/elements';
import type { ReadonlyVec3, Vec3 } from '../physics/vec';

const r: Vec3 = [0, 0, 0];
const v: Vec3 = [0, 0, 0];

/**
 * The orbit after an impulse: the elements whose position is unchanged and
 * whose velocity has gained `deltaVMS` (m/s, the elements' own frame). A burn
 * of a few minutes is short beside an orbit, so it is applied in one piece at
 * the place the elements give.
 */
export function elementsAfterDeltaV(elements: ClassicalElements, deltaVMS: ReadonlyVec3, muKm3S2 = EARTH_MU_KM3_S2): ClassicalElements {
  classicalToCartesian(elements, r, v, muKm3S2);
  v[0] += deltaVMS[0] / 1_000;
  v[1] += deltaVMS[1] / 1_000;
  v[2] += deltaVMS[2] / 1_000;
  return cartesianToClassical(r, v, muKm3S2);
}

/** Rise of the semi-major axis, km, for a small push of `deltaVMS` along the flight direction on a near-circular orbit: 2 a Δv / v. */
export function axisGainKm(aKm: number, deltaVMS: number, muKm3S2 = EARTH_MU_KM3_S2): number {
  const speedKmS = Math.sqrt(muKm3S2 / aKm);
  return (2 * aKm * (deltaVMS / 1_000)) / speedKmS;
}
