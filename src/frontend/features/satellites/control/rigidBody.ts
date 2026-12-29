import type { MassProperties } from '../models/spacecraftModel';
import { type ReadonlyVec3, type Vec3 } from '../physics/vec';
import {
  conjugate, normalizeQuaternion, quaternionFromAxes, rotateByInverse, rotateByQuaternion, type Quaternion, type ReadonlyQuaternion
} from './quaternion';

/**
 * Rigid-body rotation of a spacecraft that carries angular momentum inside it
 * (wheels, gyros) and whose inertia may change (deploying arrays).
 *
 * The state is the attitude q (body to inertial) and H, the whole angular
 * momentum about the centre of mass in body components: H = I w + h, with w the
 * body's angular velocity and h the momentum stored in wheels or gyros. Euler's
 * equation in that form is
 *
 *     dH/dt = T - w × H,        dq/dt = ½ q (0, w),        w = I⁻¹ (H - h).
 *
 * T is the torque from outside. A wheel torque moves momentum between h and
 * the body and does not appear in dH/dt at all, so what the wheels take the
 * body gives, exactly. A change of inertia changes w at constant H, which is
 * how a spinning body slows as its arrays go out. The momentum the moving
 * parts carry while they move is left out: deployment is slow.
 *
 * Units: N m for torque, N m s for momentum, kg m² for inertia, rad/s.
 */

/** A symmetric 3×3 inertia tensor, row by row, kg m². */
export type InertiaTensor = [number, number, number, number, number, number, number, number, number];

/** The tensor of a model's mass properties: the off-diagonal entries are minus the products of inertia. */
export function inertiaTensor(properties: MassProperties): InertiaTensor {
  const [ixx, iyy, izz, pxy, pxz, pyz] = properties.inertiaKgM2;
  return [ixx, -pxy, -pxz, -pxy, iyy, -pyz, -pxz, -pyz, izz];
}

export function invertTensor(m: Readonly<InertiaTensor>): InertiaTensor {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = f * g - d * i;
  const C = d * h - e * g;
  const determinant = a * A + b * B + c * C;
  if (!(Math.abs(determinant) > 0) || !Number.isFinite(determinant)) throw new RangeError('The inertia tensor cannot be inverted');
  return [
    A / determinant, (c * h - b * i) / determinant, (b * f - c * e) / determinant,
    B / determinant, (a * i - c * g) / determinant, (c * d - a * f) / determinant,
    C / determinant, (b * g - a * h) / determinant, (a * e - b * d) / determinant
  ];
}

export function applyTensor(out: Vec3, m: Readonly<InertiaTensor>, v: ReadonlyVec3): Vec3 {
  const [x, y, z] = v;
  out[0] = m[0] * x + m[1] * y + m[2] * z;
  out[1] = m[3] * x + m[4] * y + m[5] * z;
  out[2] = m[6] * x + m[7] * y + m[8] * z;
  return out;
}

export interface AttitudeState {
  /** Body to inertial. */
  q: Quaternion;
  /** Whole angular momentum about the centre of mass, body components, N m s. */
  momentumBody: Vec3;
}

export function createAttitudeState(): AttitudeState {
  return { q: [1, 0, 0, 0], momentumBody: [0, 0, 0] };
}

/** The body's angular velocity, rad/s, body components: w = I⁻¹ (H - h). */
export function bodyRate(out: Vec3, inverseInertia: Readonly<InertiaTensor>, momentumBody: ReadonlyVec3, storedBody: ReadonlyVec3): Vec3 {
  out[0] = momentumBody[0] - storedBody[0];
  out[1] = momentumBody[1] - storedBody[1];
  out[2] = momentumBody[2] - storedBody[2];
  return applyTensor(out, inverseInertia, out);
}

/** Set H for a body turning at `rate` with `stored` momentum inside it. */
export function setBodyRate(state: AttitudeState, inertia: Readonly<InertiaTensor>, rate: ReadonlyVec3, storedBody: ReadonlyVec3): void {
  applyTensor(state.momentumBody, inertia, rate);
  state.momentumBody[0] += storedBody[0];
  state.momentumBody[1] += storedBody[1];
  state.momentumBody[2] += storedBody[2];
}

/** The whole angular momentum in inertial components: what no internal torque can change. */
export function inertialMomentum(out: Vec3, state: AttitudeState): Vec3 {
  return rotateByQuaternion(out, state.q, state.momentumBody);
}

/** Kinetic energy of the body's own rotation, J: ½ w · I w. Wheels are not counted. */
export function rotationalEnergyJ(inertia: Readonly<InertiaTensor>, rate: ReadonlyVec3): number {
  const [x, y, z] = rate;
  return 0.5 * (
    x * (inertia[0] * x + inertia[1] * y + inertia[2] * z)
    + y * (inertia[3] * x + inertia[4] * y + inertia[5] * z)
    + z * (inertia[6] * x + inertia[7] * y + inertia[8] * z)
  );
}

const k1q: Quaternion = [0, 0, 0, 0];
const k2q: Quaternion = [0, 0, 0, 0];
const k3q: Quaternion = [0, 0, 0, 0];
const k4q: Quaternion = [0, 0, 0, 0];
const k1h: Vec3 = [0, 0, 0];
const k2h: Vec3 = [0, 0, 0];
const k3h: Vec3 = [0, 0, 0];
const k4h: Vec3 = [0, 0, 0];
const stageQ: Quaternion = [1, 0, 0, 0];
const stageH: Vec3 = [0, 0, 0];
const rate: Vec3 = [0, 0, 0];
const stored: Vec3 = [0, 0, 0];

function derivative(
  qDot: Quaternion, hDot: Vec3, q: ReadonlyQuaternion, momentum: ReadonlyVec3, inverseInertia: Readonly<InertiaTensor>,
  storedStart: ReadonlyVec3, torqueOnBodyFromStore: ReadonlyVec3, externalBody: ReadonlyVec3, elapsedS: number
): void {
  // The store gives the body a steady torque over the step, so its own momentum falls in a straight line.
  stored[0] = storedStart[0] - torqueOnBodyFromStore[0] * elapsedS;
  stored[1] = storedStart[1] - torqueOnBodyFromStore[1] * elapsedS;
  stored[2] = storedStart[2] - torqueOnBodyFromStore[2] * elapsedS;
  bodyRate(rate, inverseInertia, momentum, stored);
  const [w, x, y, z] = q;
  qDot[0] = 0.5 * (-x * rate[0] - y * rate[1] - z * rate[2]);
  qDot[1] = 0.5 * (w * rate[0] + y * rate[2] - z * rate[1]);
  qDot[2] = 0.5 * (w * rate[1] + z * rate[0] - x * rate[2]);
  qDot[3] = 0.5 * (w * rate[2] + x * rate[1] - y * rate[0]);
  hDot[0] = externalBody[0] - (rate[1] * momentum[2] - rate[2] * momentum[1]);
  hDot[1] = externalBody[1] - (rate[2] * momentum[0] - rate[0] * momentum[2]);
  hDot[2] = externalBody[2] - (rate[0] * momentum[1] - rate[1] * momentum[0]);
}

/**
 * Carry the attitude forward by `dtS` with fourth-order Runge-Kutta steps.
 *
 * `storedStart` is the momentum inside wheels or gyros at the start of the
 * step, body components. `torqueOnBodyFromStore` is the steady torque they
 * give the body during it, so at the end they hold storedStart minus that
 * torque times dtS: the caller keeps that account. `externalBody` is the
 * steady outside torque (thrusters, gravity gradient, magnetic), body
 * components.
 */
export function stepAttitude(
  state: AttitudeState, inverseInertia: Readonly<InertiaTensor>, storedStart: ReadonlyVec3,
  torqueOnBodyFromStore: ReadonlyVec3, externalBody: ReadonlyVec3, dtS: number
): void {
  const { q, momentumBody: h } = state;
  const half = dtS / 2;
  derivative(k1q, k1h, q, h, inverseInertia, storedStart, torqueOnBodyFromStore, externalBody, 0);
  for (let i = 0; i < 4; i += 1) stageQ[i] = q[i] + half * k1q[i];
  for (let i = 0; i < 3; i += 1) stageH[i] = h[i] + half * k1h[i];
  derivative(k2q, k2h, stageQ, stageH, inverseInertia, storedStart, torqueOnBodyFromStore, externalBody, half);
  for (let i = 0; i < 4; i += 1) stageQ[i] = q[i] + half * k2q[i];
  for (let i = 0; i < 3; i += 1) stageH[i] = h[i] + half * k2h[i];
  derivative(k3q, k3h, stageQ, stageH, inverseInertia, storedStart, torqueOnBodyFromStore, externalBody, half);
  for (let i = 0; i < 4; i += 1) stageQ[i] = q[i] + dtS * k3q[i];
  for (let i = 0; i < 3; i += 1) stageH[i] = h[i] + dtS * k3h[i];
  derivative(k4q, k4h, stageQ, stageH, inverseInertia, storedStart, torqueOnBodyFromStore, externalBody, dtS);
  for (let i = 0; i < 4; i += 1) q[i] += (dtS / 6) * (k1q[i] + 2 * k2q[i] + 2 * k3q[i] + k4q[i]);
  for (let i = 0; i < 3; i += 1) h[i] += (dtS / 6) * (k1h[i] + 2 * k2h[i] + 2 * k3h[i] + k4h[i]);
  normalizeQuaternion(q);
}

/**
 * Gravity-gradient torque on a body, N m, body components:
 * T = 3 mu / r³ · (u × I u), with u the unit vector from the Earth's centre
 * to the spacecraft in body components. `rKm` is the distance to the centre.
 */
export function gravityGradientTorque(out: Vec3, inertia: Readonly<InertiaTensor>, toCraftBody: ReadonlyVec3, rKm: number, muKm3S2: number): Vec3 {
  const length = Math.hypot(toCraftBody[0], toCraftBody[1], toCraftBody[2]) || 1;
  const ux = toCraftBody[0] / length;
  const uy = toCraftBody[1] / length;
  const uz = toCraftBody[2] / length;
  const ix = inertia[0] * ux + inertia[1] * uy + inertia[2] * uz;
  const iy = inertia[3] * ux + inertia[4] * uy + inertia[5] * uz;
  const iz = inertia[6] * ux + inertia[7] * uy + inertia[8] * uz;
  const factor = (3 * muKm3S2) / rKm ** 3;
  out[0] = factor * (uy * iz - uz * iy);
  out[1] = factor * (uz * ix - ux * iz);
  out[2] = factor * (ux * iy - uy * ix);
  return out;
}

/** An inertial vector in body components. */
export function toBody(out: Vec3, q: ReadonlyQuaternion, inertial: ReadonlyVec3): Vec3 {
  return rotateByInverse(out, q, inertial);
}

/**
 * The principal axes of an inertia tensor nearest to the body axes, as unit
 * vectors in body components, with the moments about them. Cyclic Jacobi
 * rotations; each axis is given the sign that points it along its body axis.
 */
export function principalAxes(inertia: Readonly<InertiaTensor>): { axes: [Vec3, Vec3, Vec3]; moments: Vec3 } {
  const a = [...inertia];
  // Columns of v are the eigenvectors as the rotations build up.
  const v = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  for (let sweep = 0; sweep < 30; sweep += 1) {
    const off = Math.abs(a[1]) + Math.abs(a[2]) + Math.abs(a[5]);
    if (off < 1e-14 * (Math.abs(a[0]) + Math.abs(a[4]) + Math.abs(a[8]))) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
      const apq = a[p * 3 + q];
      if (apq === 0) continue;
      const theta = (a[q * 4] - a[p * 4]) / (2 * apq);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      for (let k = 0; k < 3; k += 1) {
        const akp = a[k * 3 + p];
        const akq = a[k * 3 + q];
        a[k * 3 + p] = c * akp - s * akq;
        a[k * 3 + q] = s * akp + c * akq;
      }
      for (let k = 0; k < 3; k += 1) {
        const apk = a[p * 3 + k];
        const aqk = a[q * 3 + k];
        a[p * 3 + k] = c * apk - s * aqk;
        a[q * 3 + k] = s * apk + c * aqk;
      }
      for (let k = 0; k < 3; k += 1) {
        const vkp = v[k * 3 + p];
        const vkq = v[k * 3 + q];
        v[k * 3 + p] = c * vkp - s * vkq;
        v[k * 3 + q] = s * vkp + c * vkq;
      }
    }
  }
  // Give each body axis the eigenvector that leans most along it, largest lean first.
  const column = (j: number): Vec3 => [v[j], v[3 + j], v[6 + j]];
  const taken = [false, false, false];
  const chosen: number[] = [-1, -1, -1];
  for (let pass = 0; pass < 3; pass += 1) {
    let best = -1;
    let bestAxis = -1;
    let bestLean = -1;
    for (let axis = 0; axis < 3; axis += 1) {
      if (chosen[axis] >= 0) continue;
      for (let j = 0; j < 3; j += 1) {
        if (taken[j]) continue;
        const lean = Math.abs(v[axis * 3 + j]);
        if (lean > bestLean) {
          bestLean = lean;
          best = j;
          bestAxis = axis;
        }
      }
    }
    chosen[bestAxis] = best;
    taken[best] = true;
  }
  const axes = chosen.map((j, axis) => {
    const e = column(j);
    const sign = e[axis] < 0 ? -1 : 1;
    return [e[0] * sign, e[1] * sign, e[2] * sign] as Vec3;
  }) as [Vec3, Vec3, Vec3];
  // Keep the set right-handed.
  const [x, y, z] = axes;
  const handed = x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]);
  if (handed < 0) for (let k = 0; k < 3; k += 1) z[k] = -z[k];
  return { axes, moments: [a[chosen[0] * 4], a[chosen[1] * 4], a[chosen[2] * 4]] };
}

/**
 * The turn from a steering law's frame that sets the body's principal axes
 * along that frame's axes. An Earth-pointing body flown this way feels no
 * steady gravity-gradient torque: the gravity-gradient part of what station
 * controllers call a torque equilibrium attitude. Body components.
 */
export function principalAxesOffset(out: Quaternion, inertia: Readonly<InertiaTensor>): Quaternion {
  const { axes } = principalAxes(inertia);
  quaternionFromAxes(out, axes[0], axes[1], axes[2]);
  return conjugate(out, out);
}
