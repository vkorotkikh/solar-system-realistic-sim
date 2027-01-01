import { Vector3 } from 'three';
import { MU_SUN_AU3_DAY2 } from '../../../constants';

export interface SolvedLeg {
  fromId: string;
  toId: string;
  departureJd: number;
  arrivalJd: number;
  startPosition: Vector3;
  endPosition: Vector3;
  departureVelocityApprox: Vector3;
  arrivalVelocityApprox: Vector3;
}

const ROOT_MU = Math.sqrt(MU_SUN_AU3_DAY2);
const MAX_ITERATIONS = 200;
const MAX_ENDPOINT_ERROR_AU = 1e-5;
const LAMBERT_ROOT_TOLERANCE_DAYS = 1e-4; // backend/trajectory/lambert.py

/** Check components before Three.js arithmetic can coerce malformed values to zero. */
export function nonzeroVector(value: unknown): value is Vector3 {
  if (!(value instanceof Vector3) || !Number.isFinite(value.x) ||
      !Number.isFinite(value.y) || !Number.isFinite(value.z)) return false;
  const lengthSq = value.lengthSq();
  return Number.isFinite(lengthSq) && lengthSq > 0;
}

// Stumpff functions for the universal Kepler equation in backend/planner/course.py.
function stumpff(z: number): [number, number] {
  if (Math.abs(z) < 1e-3) {
    // Use the series near parabolic escape to avoid subtracting nearly equal values.
    return [
      1 / 2 - z * (1 / 24 - z * (1 / 720 - z / 40320)),
      1 / 6 - z * (1 / 120 - z * (1 / 5040 - z / 362880))
    ];
  }
  const root = Math.sqrt(Math.abs(z));
  if (z > 0) return [(1 - Math.cos(root)) / z, (root - Math.sin(root)) / root ** 3];
  return [(Math.cosh(root) - 1) / -z, (Math.sinh(root) - root) / root ** 3];
}

function universalAnomaly(radius: number, radial: number, alpha: number, days: number): number {
  function kepler(chi: number) {
    const z = alpha * chi * chi;
    const [c, s] = stumpff(z);
    const value = radial * chi ** 2 * c + (1 - alpha * radius) * chi ** 3 * s +
      radius * chi - ROOT_MU * days;
    const slope = radial * chi * (1 - z * s) + (1 - alpha * radius) * chi ** 2 * c + radius;
    if (!Number.isFinite(value) || !Number.isFinite(slope) || slope <= 0) {
      throw new RangeError('Invalid Kepler equation or orbital radius');
    }
    return { value, slope };
  }

  // The derivative is the positive orbital radius. Keep the root bracketed
  // even on long eccentric arcs where a Newton step can leave the interval.
  let low = 0;
  let high = Math.max(ROOT_MU * days / radius, 1e-12);
  for (let i = 0; kepler(high).value < 0; i++) {
    if (i >= MAX_ITERATIONS) throw new RangeError('Could not bracket the universal anomaly');
    low = high;
    high *= 2;
  }
  let chi = (low + high) / 2;
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const { value, slope } = kepler(chi);
    if (value === 0) return chi;
    if (value > 0) high = chi;
    else low = chi;
    const step = chi - value / slope;
    if (!Number.isFinite(step)) throw new RangeError('Invalid Kepler step');
    const next = step > low && step < high ? step : (low + high) / 2;
    if (Math.abs(next - chi) < 1e-15 * Math.max(1, next)) return next;
    chi = next;
  }
  throw new RangeError('Universal anomaly did not converge');
}

/** Heliocentric ecliptic J2000 state in AU and AU/day after elapsed days. */
export function twoBodyState(position: Vector3, velocity: Vector3, days: number) {
  if (!Number.isFinite(days) || days < 0 || !nonzeroVector(position) || !nonzeroVector(velocity) ||
      !nonzeroVector(new Vector3().crossVectors(position, velocity))) {
    throw new RangeError('Expected a finite orbital state and nonnegative elapsed days');
  }
  if (days === 0) return { position: position.clone(), velocity: velocity.clone() };

  const r0 = position.length();
  const radial = position.dot(velocity) / ROOT_MU;
  const alpha = 2 / r0 - velocity.lengthSq() / MU_SUN_AU3_DAY2;
  const chi = universalAnomaly(r0, radial, alpha, days);
  const z = alpha * chi * chi;
  const [c, s] = stumpff(z);
  const f = 1 - chi ** 2 * c / r0;
  const g = days - chi ** 3 * s / ROOT_MU;
  const nextPosition = position.clone().multiplyScalar(f).addScaledVector(velocity, g);
  const r = nextPosition.length();
  const fDot = ROOT_MU * chi * (z * s - 1) / (r * r0);
  const gDot = 1 - chi ** 2 * c / r;
  const nextVelocity = position.clone().multiplyScalar(fDot).addScaledVector(velocity, gDot);
  if (!nonzeroVector(nextPosition) || !nonzeroVector(nextVelocity)) {
    throw new RangeError('Invalid propagated state');
  }
  return { position: nextPosition, velocity: nextVelocity };
}

function planningEpoch(value: unknown): value is number {
  return typeof value === 'number' && value >= 2_447_892.5 && value <= 2_469_807.5;
}

function matchesStateContract(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const contract = value as Record<string, unknown>;
  return contract.frame_id === 'heliocentric_ecliptic_j2000_geometric' &&
    contract.origin === 'sun_center' && contract.orientation === 'ecliptic_j2000' &&
    contract.jd_time_scale === 'TDB' && contract.position_unit === 'AU' &&
    contract.velocity_unit === 'AU/day' && contract.corrections === 'NONE';
}

/** Qualify a hydrated planner leg and capture its state independently of the route. */
export function solvedLeg(raw: unknown): SolvedLeg | null {
  if (!raw || typeof raw !== 'object') return null;
  const {
    fromId, toId, departureJd, arrivalJd, startPosition, endPosition,
    departureVelocityApprox, arrivalVelocityApprox, stateContract
  } = raw as Record<string, unknown>;
  if (
    typeof fromId !== 'string' || !fromId.trim() || typeof toId !== 'string' || !toId.trim() ||
    !planningEpoch(departureJd) || !planningEpoch(arrivalJd) || arrivalJd <= departureJd ||
    !nonzeroVector(startPosition) || !nonzeroVector(endPosition) ||
    !nonzeroVector(departureVelocityApprox) || !nonzeroVector(arrivalVelocityApprox) ||
    !matchesStateContract(stateContract)
  ) return null;

  try {
    const arrival = twoBodyState(startPosition, departureVelocityApprox, arrivalJd - departureJd);
    if (arrival.position.distanceTo(endPosition) > MAX_ENDPOINT_ERROR_AU) return null;
    // The solver reports velocity at its computed time of flight. Allow the
    // local acceleration over its time tolerance plus numerical roundoff.
    const acceleration = MU_SUN_AU3_DAY2 / endPosition.lengthSq();
    const tolerance = acceleration * LAMBERT_ROOT_TOLERANCE_DAYS + 1e-10;
    if (arrival.velocity.distanceTo(arrivalVelocityApprox) > tolerance) return null;
  } catch {
    return null;
  }
  return {
    fromId, toId, departureJd, arrivalJd,
    startPosition: startPosition.clone(), endPosition: endPosition.clone(),
    departureVelocityApprox: departureVelocityApprox.clone(),
    arrivalVelocityApprox: arrivalVelocityApprox.clone()
  };
}
