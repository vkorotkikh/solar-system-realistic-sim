import { type ReadonlyVec3, type Vec3 } from '../physics/vec';

/**
 * The hardware that turns a spacecraft: wheels and gyros that store angular
 * momentum, thrusters that push, and magnetic torquers that lean on the
 * Earth's field. Each has limits, and the limits are the point: a wheel that
 * is full can give no more torque that way until something from outside
 * takes its momentum off.
 *
 * Everything is in the body frame. Torque in N m, momentum in N m s, force in
 * N, magnetic moment in A m², field in tesla.
 */

export const STANDARD_GRAVITY_M_S2 = 9.80665;

// ── Momentum stores ───────────────────────────────────────────────────────────

/** Something inside the spacecraft that holds angular momentum and can trade it with the body. */
export interface MomentumStore {
  /** The momentum held, body components. */
  stored(out: Vec3): Vec3;
  /** How full, 0 to 1: 1 means no more can be taken in the present direction. */
  fill(): number;
  /** The most it can hold along any one direction, N m s. */
  readonly capacityNms: number;
  /** The most torque it gives along one direction, N m. */
  readonly peakTorqueNm: number;
  /**
   * The torque on the body nearest to `wanted` that the limits allow when
   * held for `dtS`. Nothing changes until `commit`.
   */
  plan(achieved: Vec3, wanted: ReadonlyVec3, dtS: number): Vec3;
  /** Take the planned torque for `dtS`: the store loses that much momentum. */
  commit(dtS: number): void;
  reset(): void;
}

/**
 * Reaction wheels: each turns about a fixed body axis, holds up to
 * `capacityNms` either way and gives up to `torqueNm`.
 */
export class ReactionWheels implements MomentumStore {
  /** Momentum of each wheel along its axis, N m s. */
  readonly momenta: number[];
  readonly capacityNms: number;
  readonly peakTorqueNm: number;
  private readonly planned: number[];
  /** Columns of the pseudo-inverse: wheel torques for a unit body torque. */
  private readonly share: number[][];

  constructor(readonly axes: readonly ReadonlyVec3[], readonly wheelCapacityNms: number, readonly torqueNm: number) {
    if (axes.length === 0) throw new RangeError('A wheel set needs at least one wheel');
    this.momenta = axes.map(() => 0);
    this.planned = axes.map(() => 0);
    // A Aᵀ for the 3×n matrix A whose columns are the axes; its inverse spreads a torque over the wheels with least effort.
    const m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const a of axes) {
      for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) m[r * 3 + c] += a[r] * a[c];
    }
    // Fewer than three independent axes leave a direction the wheels cannot reach: a small ridge keeps the inverse finite.
    const determinant = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    if (Math.abs(determinant) < 1e-9) for (let k = 0; k < 3; k += 1) m[k * 4] += 1e-9;
    const inverse = invert3(m);
    this.share = axes.map((a) => [
      a[0] * inverse[0] + a[1] * inverse[3] + a[2] * inverse[6],
      a[0] * inverse[1] + a[1] * inverse[4] + a[2] * inverse[7],
      a[0] * inverse[2] + a[1] * inverse[5] + a[2] * inverse[8]
    ]);
    // Along the direction the set holds least: found by trying the axes and their sums.
    let least = Infinity;
    for (const direction of probeDirections()) {
      let spread = 0;
      for (const row of this.share) spread = Math.max(spread, Math.abs(row[0] * direction[0] + row[1] * direction[1] + row[2] * direction[2]));
      if (spread > 1e-6) least = Math.min(least, wheelCapacityNms / spread);
    }
    this.capacityNms = Number.isFinite(least) ? least : wheelCapacityNms;
    // The same spread limits the torque: in the weakest direction one wheel reaches its limit first.
    this.peakTorqueNm = (this.capacityNms / wheelCapacityNms) * torqueNm;
  }

  stored(out: Vec3): Vec3 {
    out[0] = out[1] = out[2] = 0;
    this.axes.forEach((a, i) => {
      out[0] += a[0] * this.momenta[i];
      out[1] += a[1] * this.momenta[i];
      out[2] += a[2] * this.momenta[i];
    });
    return out;
  }

  fill(): number {
    let most = 0;
    for (const momentum of this.momenta) most = Math.max(most, Math.abs(momentum) / this.wheelCapacityNms);
    return most;
  }

  plan(achieved: Vec3, wanted: ReadonlyVec3, dtS: number): Vec3 {
    // Share the torque out, then shrink the whole command until no wheel exceeds its torque:
    // the direction is kept. A wheel already full the wrong way gives nothing.
    let largest = 0;
    this.share.forEach((row, i) => {
      this.planned[i] = row[0] * wanted[0] + row[1] * wanted[1] + row[2] * wanted[2];
      largest = Math.max(largest, Math.abs(this.planned[i]));
    });
    const shrink = largest > this.torqueNm ? this.torqueNm / largest : 1;
    achieved[0] = achieved[1] = achieved[2] = 0;
    this.axes.forEach((a, i) => {
      let torque = this.planned[i] * shrink;
      // Torque t on the body takes t·dt out of the wheel.
      const next = this.momenta[i] - torque * dtS;
      if (Math.abs(next) > this.wheelCapacityNms) {
        const limit = Math.sign(next) * this.wheelCapacityNms;
        torque = dtS > 0 ? (this.momenta[i] - limit) / dtS : 0;
      }
      this.planned[i] = torque;
      achieved[0] += a[0] * torque;
      achieved[1] += a[1] * torque;
      achieved[2] += a[2] * torque;
    });
    return achieved;
  }

  commit(dtS: number): void {
    this.momenta.forEach((momentum, i) => { this.momenta[i] = momentum - this.planned[i] * dtS; });
  }

  reset(): void {
    this.momenta.fill(0);
    this.planned.fill(0);
  }
}

/**
 * A cluster of control moment gyros taken as one store: it can hold up to
 * `capacityNms` in any direction and give up to `torqueNm` in any direction.
 * That is the outer envelope of a cluster of double-gimbal gyros. The gimbal
 * angles, and the directions inside the envelope where a real cluster loses
 * torque, are not modelled.
 */
export class GyroCluster implements MomentumStore {
  private readonly momentum: Vec3 = [0, 0, 0];
  private readonly planned: Vec3 = [0, 0, 0];

  readonly peakTorqueNm: number;

  constructor(readonly capacityNms: number, readonly torqueNm: number) {
    this.peakTorqueNm = torqueNm;
  }

  stored(out: Vec3): Vec3 {
    out[0] = this.momentum[0];
    out[1] = this.momentum[1];
    out[2] = this.momentum[2];
    return out;
  }

  fill(): number {
    return Math.hypot(this.momentum[0], this.momentum[1], this.momentum[2]) / this.capacityNms;
  }

  plan(achieved: Vec3, wanted: ReadonlyVec3, dtS: number): Vec3 {
    const size = Math.hypot(wanted[0], wanted[1], wanted[2]);
    const shrink = size > this.torqueNm ? this.torqueNm / size : 1;
    for (let k = 0; k < 3; k += 1) this.planned[k] = wanted[k] * shrink;
    // Where the step would carry the momentum outside the envelope, stop on it.
    const next: Vec3 = [
      this.momentum[0] - this.planned[0] * dtS, this.momentum[1] - this.planned[1] * dtS, this.momentum[2] - this.planned[2] * dtS
    ];
    const length = Math.hypot(next[0], next[1], next[2]);
    if (length > this.capacityNms && dtS > 0) {
      for (let k = 0; k < 3; k += 1) this.planned[k] = (this.momentum[k] - (next[k] * this.capacityNms) / length) / dtS;
    }
    achieved[0] = this.planned[0];
    achieved[1] = this.planned[1];
    achieved[2] = this.planned[2];
    return achieved;
  }

  commit(dtS: number): void {
    for (let k = 0; k < 3; k += 1) this.momentum[k] -= this.planned[k] * dtS;
  }

  reset(): void {
    this.momentum.fill(0);
    this.planned.fill(0);
  }
}

function invert3(m: readonly number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = f * g - d * i;
  const C = d * h - e * g;
  const determinant = a * A + b * B + c * C;
  return [
    A / determinant, (c * h - b * i) / determinant, (b * f - c * e) / determinant,
    B / determinant, (a * i - c * g) / determinant, (c * d - a * f) / determinant,
    C / determinant, (b * g - a * h) / determinant, (a * e - b * d) / determinant
  ];
}

function probeDirections(): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < 400; i += 1) {
    // Evenly spread over the sphere (a Fibonacci spiral).
    const z = 1 - (2 * (i + 0.5)) / 400;
    const ring = Math.sqrt(1 - z * z);
    const angle = i * 2.399963229728653;
    out.push([ring * Math.cos(angle), ring * Math.sin(angle), z]);
  }
  return out;
}

/** Wheel axes for the usual layouts. */
export const WHEEL_LAYOUT = {
  /** Three wheels along the body axes. */
  orthogonal: (): Vec3[] => [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  /** Four wheels leaning in from the corners of a pyramid about +Z: any three still cover every direction. */
  pyramid: (leanDeg = 54.7356): Vec3[] => {
    const lean = (leanDeg * Math.PI) / 180;
    const s = Math.sin(lean) * Math.SQRT1_2;
    const c = Math.cos(lean);
    return [[s, s, c], [-s, s, c], [-s, -s, c], [s, -s, c]];
  },
  /** Six wheels on the faces of a pyramid about +Z. */
  hexagonal: (leanDeg = 54.7356): Vec3[] => {
    const lean = (leanDeg * Math.PI) / 180;
    return Array.from({ length: 6 }, (_, i): Vec3 => {
      const angle = (Math.PI / 3) * i;
      return [Math.sin(lean) * Math.cos(angle), Math.sin(lean) * Math.sin(angle), Math.cos(lean)];
    });
  }
} as const;

// ── Thrusters ─────────────────────────────────────────────────────────────────

export type ThrusterRole = 'attitude' | 'translation' | 'main';

export interface Thruster {
  label: string;
  /** Where the nozzle is, body frame, m. */
  positionM: ReadonlyVec3;
  /** The way the spacecraft is pushed: opposite to the jet. Unit vector. */
  direction: ReadonlyVec3;
  thrustN: number;
  /** Specific impulse, s: thrust for each kilogram a second of propellant, divided by standard gravity. */
  ispS: number;
  role: ThrusterRole;
}

/** What each thruster does at full thrust: force, N, and torque about the centre of mass, N m. */
export interface ThrusterEffects {
  force: Vec3[];
  torque: Vec3[];
}

export function thrusterEffects(thrusters: readonly Thruster[], centreOfMassM: ReadonlyVec3): ThrusterEffects {
  const force: Vec3[] = [];
  const torque: Vec3[] = [];
  for (const thruster of thrusters) {
    const f: Vec3 = [thruster.direction[0] * thruster.thrustN, thruster.direction[1] * thruster.thrustN, thruster.direction[2] * thruster.thrustN];
    const r: Vec3 = [
      thruster.positionM[0] - centreOfMassM[0], thruster.positionM[1] - centreOfMassM[1], thruster.positionM[2] - centreOfMassM[2]
    ];
    force.push(f);
    torque.push([r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]);
  }
  return { force, torque };
}

export interface ThrusterDemand {
  /** Force wanted, N, or null to ask only that the net force be small. */
  force: ReadonlyVec3 | null;
  /** Torque wanted, N m, or null to ask only that the net torque be small. */
  torque: ReadonlyVec3 | null;
  /** Which thrusters may fire. Default: all. */
  allowed?: (index: number) => boolean;
  /**
   * How much an unwanted newton counts against an unwanted newton metre.
   * A force error of 1 N costs as much as a torque error of `armM` N m.
   */
  armM?: number;
  /** Cost of a force or torque nobody asked for, relative to missing what was asked: default 0.3. */
  sideEffect?: number;
}

/**
 * Throttle settings, 0 to 1 each, that come nearest to a wanted force and
 * torque. A thruster only pushes, so the settings cannot go negative: this is
 * a bounded least-squares fit, solved one thruster at a time until it settles.
 * An on-off thruster realises its setting as the share of the time it is open.
 */
export function allocateThrusters(levels: number[], effects: ThrusterEffects, demand: ThrusterDemand): number[] {
  const count = effects.force.length;
  const arm = demand.armM ?? 1;
  const side = demand.sideEffect ?? 0.3;
  // Six rows: force scaled by the arm so both halves are in N m, each weighted by whether it was asked for.
  const forceWeight = (demand.force ? 1 : Math.sqrt(side)) * arm;
  const torqueWeight = demand.torque ? 1 : Math.sqrt(side);
  const columns = new Float64Array(count * 6);
  const squares = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    if (demand.allowed && !demand.allowed(i)) continue;
    let sum = 0;
    for (let k = 0; k < 3; k += 1) {
      const f = effects.force[i][k] * forceWeight;
      const t = effects.torque[i][k] * torqueWeight;
      columns[i * 6 + k] = f;
      columns[i * 6 + 3 + k] = t;
      sum += f * f + t * t;
    }
    squares[i] = sum;
  }
  const residual = [0, 0, 0, 0, 0, 0];
  for (let k = 0; k < 3; k += 1) {
    residual[k] = (demand.force?.[k] ?? 0) * forceWeight;
    residual[k + 3] = (demand.torque?.[k] ?? 0) * torqueWeight;
  }
  levels.length = count;
  levels.fill(0);
  // A small cost on every newton fired keeps opposed thrusters from both burning to no effect.
  // It leaves the result about a thousandth short of what was asked.
  const wanted = 1e-3 * Math.hypot(...residual);
  for (let sweep = 0; sweep < 200; sweep += 1) {
    let moved = 0;
    for (let i = 0; i < count; i += 1) {
      const square = squares[i];
      if (square <= 0) continue;
      const at = i * 6;
      const along = columns[at] * residual[0] + columns[at + 1] * residual[1] + columns[at + 2] * residual[2]
        + columns[at + 3] * residual[3] + columns[at + 4] * residual[4] + columns[at + 5] * residual[5];
      const next = Math.min(1, Math.max(0, (along + square * levels[i] - wanted * Math.sqrt(square)) / square));
      const change = next - levels[i];
      if (change === 0) continue;
      for (let row = 0; row < 6; row += 1) residual[row] -= columns[at + row] * change;
      levels[i] = next;
      moved = Math.max(moved, Math.abs(change));
    }
    if (moved < 1e-7) break;
  }
  return levels;
}

/** The net force and torque of a set of throttle settings. */
export function thrusterOutput(force: Vec3, torque: Vec3, effects: ThrusterEffects, levels: readonly number[]): void {
  force[0] = force[1] = force[2] = torque[0] = torque[1] = torque[2] = 0;
  for (let i = 0; i < levels.length; i += 1) {
    const level = levels[i];
    if (!level) continue;
    for (let k = 0; k < 3; k += 1) {
      force[k] += effects.force[i][k] * level;
      torque[k] += effects.torque[i][k] * level;
    }
  }
}

/** Propellant burned, kg, by throttle settings held for `dtS`: thrust / (g0 · Isp) each. */
export function propellantUsedKg(thrusters: readonly Thruster[], levels: readonly number[], dtS: number): number {
  let rate = 0;
  for (let i = 0; i < thrusters.length; i += 1) {
    if (levels[i]) rate += (levels[i] * thrusters[i].thrustN) / (STANDARD_GRAVITY_M_S2 * thrusters[i].ispS);
  }
  return rate * dtS;
}

// ── Magnetic torquers ─────────────────────────────────────────────────────────

/**
 * The Earth's magnetic field as the torquers need it. The main-field model of
 * the space-weather work (`mainField(table, jd)` in `geomagnetism/igrf.ts`)
 * has this shape and can be passed as it is.
 */
export interface GeomagneticField {
  /** Field in nanotesla at an Earth-fixed position in km, both along the Earth-fixed axes. */
  field<T extends { [index: number]: number }>(ecefKm: ArrayLike<number>, out: T): T;
}

/**
 * The magnetic moment, A m², that takes momentum off the wheels: the
 * cross-product law m = k (h × B) / |B|², each component held within
 * `limitAm2`. Its torque m × B opposes the part of h that lies across the
 * field; the part along the field cannot be touched until the field has
 * turned, which along an orbit it does.
 */
export function unloadingDipole(out: Vec3, stored: ReadonlyVec3, fieldTesla: ReadonlyVec3, gainPerS: number, limitAm2: number): Vec3 {
  const b2 = fieldTesla[0] ** 2 + fieldTesla[1] ** 2 + fieldTesla[2] ** 2;
  if (!(b2 > 0)) {
    out[0] = out[1] = out[2] = 0;
    return out;
  }
  const k = gainPerS / b2;
  out[0] = k * (stored[1] * fieldTesla[2] - stored[2] * fieldTesla[1]);
  out[1] = k * (stored[2] * fieldTesla[0] - stored[0] * fieldTesla[2]);
  out[2] = k * (stored[0] * fieldTesla[1] - stored[1] * fieldTesla[0]);
  for (let i = 0; i < 3; i += 1) out[i] = Math.min(limitAm2, Math.max(-limitAm2, out[i]));
  return out;
}

/** Torque of a magnetic moment in a field: m × B. */
export function magneticTorque(out: Vec3, dipoleAm2: ReadonlyVec3, fieldTesla: ReadonlyVec3): Vec3 {
  const [mx, my, mz] = dipoleAm2;
  const [bx, by, bz] = fieldTesla;
  out[0] = my * bz - mz * by;
  out[1] = mz * bx - mx * bz;
  out[2] = mx * by - my * bx;
  return out;
}
