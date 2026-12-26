import { BOUNDARY, boundaryScale } from './magnetopause';
import {
  DIPOLE_SHIELD, FIT, PARTIAL_RING_SHIELD, REGION_1_CONE, REGION_1_SHIELD, REGION_2_CONE, REGION_2_SHIELD,
  RING_SHIELD, TAIL_SHIELD_1, TAIL_SHIELD_2,
} from './tsyganenko05Data';

type Vec3Out = { [index: number]: number };
/** Adds currents outside Earth: field in nT at GSM coordinates in Earth radii of 6,371.2 km. */
export type ExternalField = (x: number, y: number, z: number, out: Vec3Out) => void;

export interface Ts05Drivers {
  /** Solar wind ram pressure, nPa. */
  readonly pressure: number;
  /** Ring current index, nT. */
  readonly dst: number;
  /** Interplanetary field across the wind, GSM nT. */
  readonly by: number;
  readonly bz: number;
  /** W1 to W6: how much each current system has been fed since the storm began. See stormHistory in spaceWeather/solarWind.ts. */
  readonly w: readonly number[];
}

/** Math.hypot and ** are several times slower. */
const sq = (x: number) => x * x;
const length = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z);

const HINGE_RE = 7.5, HINGE_TILT = -5.2, WARP = 35, TAIL_WIDENING = 4.7;

/**
 * The storm-time field of Tsyganenko and Sitnov (2005), doi 10.1029/2004JA010798.
 * Written from Sheng Tian's Python version of the author's Fortran, with sums as loops and
 * the terms whose amplitude is always zero left out. It holds sunward of x = −15.
 */
export function ts05(drivers: Ts05Drivers, tilt: number): ExternalField {
  const { pressure, dst, by, bz, w } = drivers;
  const a = FIT;
  const scale = boundaryScale(pressure), cube = scale ** 3;
  const center = BOUNDARY.center / scale, size = BOUNDARY.size / scale;
  const sinTilt = Math.sin(tilt), cosTilt = Math.cos(tilt);
  const ring = 0.8 * dst - 13 * Math.sqrt(pressure); // Without the magnetopause's own share
  const strength = Math.max(20, ring <= -20 ? -ring : 20);
  const saturating = (value: number, limit: number) => limit * value / length(value, limit);
  const imfY = by * a[19], imfZ = bz * a[19];

  const tailPower = strength ** 0.37;
  const tail = {
    shift1: a[23] - a[24] / tailPower,
    shift2: a[25] - a[26] / tailPower,
    halfThickness: a[35] * Math.exp(-w[0] / a[36]) + a[68],
    amplitude1: a[1] + a[2] * (pressure / 2) ** a[20] + a[3] * saturating(w[0], a[38]) + a[4] * ring,
    amplitude2: a[5] + a[6] * (pressure / 2) ** a[21] + a[7] * saturating(w[1], a[39]) + a[8] * ring,
  };
  const tailShield1 = tailShield(TAIL_SHIELD_1, tail.shift1), tailShield2 = tailShield(TAIL_SHIELD_2, tail.shift2);

  const symmetricAmplitude = a[9] + a[10] * saturating(w[2], a[40]) + a[11] * ring;
  const partialAmplitude = a[12] + a[13] * saturating(w[3], a[41]) + a[14] * ring;
  const ringSize = a[27] * (20 / strength) ** a[28] * scale, partialSize = a[29] * (20 / strength) ** a[30] * scale;
  const ringShield = currentShield(RING_SHIELD, tilt, ringSize - 1, ringSize ** 3);
  const partialShield = currentShield(PARTIAL_RING_SHIELD, tilt, partialSize - 1, partialSize ** 3);
  const cosPhase = Math.cos(a[37]), sinPhase = Math.sin(a[37]);

  const region1Amplitude = a[15] + a[16] * saturating(w[4], a[42]);
  const region2Amplitude = a[17] + a[18] * saturating(w[5], a[43]);
  const region1Scale = a[31] * (strength / 20) ** a[32], region2Scale = a[33] * (strength / 20) ** a[34];
  const region1Shield = currentShield(REGION_1_SHIELD, tilt, region1Scale - 1.1, 1);
  const region2Shield = currentShield(REGION_2_SHIELD, tilt, region2Scale - 1, 1);
  const dipole = dipoleShield(tilt);
  const part = [0, 0, 0];

  return (x, y, z, out) => {
    const sigma = boundarySigma(x, y, z, sinTilt, center, size);
    const outside = sigma >= BOUNDARY.sigma + BOUNDARY.halfWidth;
    let bx = 0, bby = 0, bbz = 0;
    const add = (amplitude: number) => { bx += amplitude * part[0]; bby += amplitude * part[1]; bbz += amplitude * part[2]; };
    if (!outside) {
      const xx = x * scale, yy = y * scale, zz = z * scale;
      dipole(xx, yy, zz, part); add(a[0] * cube);
      bentTail(xx, yy, zz, sinTilt, tail, tailShield1, tailShield2, part); add(1);

      const xt = xx * cosTilt - zz * sinTilt, zt = zz * cosTilt + xx * sinTilt; // Solar magnetic axes
      azimuthal(ringPotential, xt / ringSize, yy / ringSize, zt / ringSize, part);
      untilt(part, sinTilt, cosTilt); add(symmetricAmplitude);
      ringShield(xx, yy, zz, part); add(symmetricAmplitude);
      const xp = xt / partialSize, yp = yy / partialSize, zp = zt / partialSize;
      azimuthal(partialPotential, xp, yp, zp, part);
      untilt(part, sinTilt, cosTilt); add(partialAmplitude);
      quadrupole(xp * cosPhase - yp * sinPhase, xp * sinPhase + yp * cosPhase, zp, part);
      const px = part[0];
      part[0] = px * cosPhase + part[1] * sinPhase;
      part[1] = part[1] * cosPhase - px * sinPhase;
      untilt(part, sinTilt, cosTilt); add(partialAmplitude);
      partialShield(xx, yy, zz, part); add(partialAmplitude);

      fieldAligned(REGION_1_CONE, 0.055, 0.06, region1Scale, tilt, xx, yy, zz, part); add(region1Amplitude);
      region1Shield(xx, yy, zz, part); add(region1Amplitude);
      fieldAligned(REGION_2_CONE, 0.03, 0.09, region2Scale, tilt, xx, yy, zz, part); add(region2Amplitude);
      region2Shield(xx, yy, zz, part); add(region2Amplitude);
      bby += imfY; bbz += imfZ;
    }
    if (outside || sigma >= BOUNDARY.sigma - BOUNDARY.halfWidth) {
      // Outside, the total is the wind's own field, so the external part cancels the dipole.
      const share = outside ? 1 : 0.5 * (1 + (sigma - BOUNDARY.sigma) / BOUNDARY.halfWidth);
      dipoleField(x, y, z, sinTilt, cosTilt, part);
      bx = (bx + part[0]) * (1 - share) - part[0];
      bby = (bby + part[1]) * (1 - share) + imfY * share - part[1];
      bbz = (bbz + part[2]) * (1 - share) + imfZ * share - part[2];
    }
    out[0] = bx; out[1] = bby; out[2] = bbz;
  };
}

/** Whether a GSM position in Earth radii is inside this model's magnetopause. */
export function insideTs05(pressure: number, tilt: number, x: number, y: number, z: number): boolean {
  const scale = boundaryScale(pressure);
  return boundarySigma(x, y, z, Math.sin(tilt), BOUNDARY.center / scale, BOUNDARY.size / scale) < BOUNDARY.sigma;
}

/** An ellipsoid sunward and a cylinder tailward, bent with the dipole. The magnetopause is sigma = 1.196. */
function boundarySigma(x: number, y: number, z: number, sinTilt: number, center: number, size: number) {
  const r = length(x, y, z);
  let xs = x, zs = z;
  for (let step = 0, change = 1; change > 1e-6 && step < 50; step++) {
    const hinge = 8 + HINGE_TILT * sq(zs / r);
    const s = sinTilt / Math.cbrt(1 + (r / hinge) ** 3), c = Math.sqrt(1 - s * s);
    const nextX = x * c - z * s, nextZ = x * s + z * c;
    change = Math.abs(nextX - xs) + Math.abs(nextZ - zs);
    xs = nextX; zs = nextZ;
  }
  const along = sq(Math.max(0, size + xs - center)), square = size * size;
  const sum = square + y * y + zs * zs + along;
  return Math.sqrt((sum + Math.sqrt(sum * sum - 4 * square * along)) / (2 * square));
}

/** From solar magnetic to GSM axes. */
function untilt(b: number[], sin: number, cos: number) {
  const x = b[0];
  b[0] = x * cos + b[2] * sin;
  b[2] = b[2] * cos - x * sin;
}

/** The centered dipole of epoch 2000 that the model was fitted with. */
function dipoleField(x: number, y: number, z: number, sin: number, cos: number, out: number[]) {
  const xx = x * x, yy = y * y, zz = z * z, cross = 3 * z * x;
  const q = 30_115 / Math.sqrt(xx + yy + zz) ** 5;
  out[0] = q * ((yy + zz - 2 * xx) * sin - cross * cos);
  out[1] = -3 * y * q * (x * sin + z * cos);
  out[2] = q * ((xx + yy - 2 * zz) * cos - cross * sin);
}

/** Two sums of nine Cartesian harmonics, each in axes tilted by its own share of the dipole tilt. */
function dipoleShield(tilt: number) {
  const a = DIPOLE_SHIELD, sin = Math.sin(tilt), cos = Math.cos(tilt);
  const s1 = Math.sin(tilt * a[48]), c1 = Math.cos(tilt * a[48]), s2 = Math.sin(tilt * a[49]), c2 = Math.cos(tilt * a[49]);
  const upright = Array.from({ length: 9 }, (_, i) => a[2 * i] + a[2 * i + 1] * cos);
  const tilted = Array.from({ length: 9 }, (_, i) => (a[18 + 2 * i] + 2 * a[19 + 2 * i] * cos) * sin);
  return (x: number, y: number, z: number, out: number[]) => {
    const x1 = x * c1 - z * s1, z1 = x * s1 + z * c1, x2 = x * c2 - z * s2, z2 = x * s2 + z * c2;
    let fx = 0, fz = 0, gx = 0, gz = 0, by = 0;
    for (let i = 0; i < 3; i++) {
      const p = a[36 + i], q = a[42 + i];
      const cyp = Math.cos(y / p), syp = Math.sin(y / p), cyq = Math.cos(y / q), syq = Math.sin(y / q);
      for (let k = 0; k < 3; k++) {
        const r = a[39 + k], s = a[45 + k], n = 3 * i + k;
        const pr = Math.sqrt(1 / (p * p) + 1 / (r * r)), e = upright[n] * Math.exp(pr * x1);
        const czr = Math.cos(z1 / r), szr = Math.sin(z1 / r);
        if (k < 2) {
          fx -= pr * e * cyp * szr;
          by += e / p * syp * szr;
          fz -= e * cyp / r * czr;
        } else {
          fx -= e * cyp * (pr * z1 * czr + szr / r * (x1 + 1 / pr));
          by += e / p * syp * (z1 * czr + x1 / r * szr / pr);
          fz -= e * cyp * (czr * (1 + x1 / (r * r) / pr) - z1 / r * szr);
        }
        const qs = Math.sqrt(1 / (q * q) + 1 / (s * s)), f = tilted[n] * Math.exp(qs * x2);
        const czs = Math.cos(z2 / s), szs = Math.sin(z2 / s);
        gx -= qs * f * cyq * czs;
        by += f / q * syq * czs;
        gz += f * cyq / s * szs;
      }
    }
    out[0] = fx * c1 + fz * s1 + gx * c2 + gz * s2;
    out[1] = by;
    out[2] = -fx * s1 + fz * c1 - gx * s2 + gz * c2;
  };
}

type Shield = (x: number, y: number, z: number, out: number[]) => void;

/** Two sums of nine harmonics whose amplitudes depend on the tilt and on the size of the shielded current. */
function currentShield(a: readonly number[], tilt: number, growth: number, factor: number): Shield {
  const sin = Math.sin(tilt), cos = Math.cos(tilt);
  const s1 = Math.sin(tilt * a[84]), c1 = Math.cos(tilt * a[84]), s2 = Math.sin(tilt * a[85]), c2 = Math.cos(tilt * a[85]);
  const amplitude = (at: number, weight: number) =>
    factor * (a[at] + a[at + 1] * growth + weight * (a[at + 2] + a[at + 3] * growth));
  const upright = Array.from({ length: 9 }, (_, i) => amplitude(4 * i, cos));
  const tilted = Array.from({ length: 9 }, (_, i) => sin * amplitude(36 + 4 * i, 2 * cos));
  return (x, y, z, out) => {
    const x1 = x * c1 - z * s1, z1 = x * s1 + z * c1, x2 = x * c2 - z * s2, z2 = x * s2 + z * c2;
    let fx = 0, fz = 0, gx = 0, gz = 0, by = 0;
    for (let i = 0; i < 3; i++) {
      const p = a[72 + i], q = a[78 + i];
      const cyp = Math.cos(y / p), syp = Math.sin(y / p), cyq = Math.cos(y / q), syq = Math.sin(y / q);
      for (let k = 0; k < 3; k++) {
        const r = a[75 + k], s = a[81 + k], n = 3 * i + k;
        const pr = Math.sqrt(1 / (p * p) + 1 / (r * r)), e = upright[n] * Math.exp(pr * x1);
        fx -= pr * e * cyp * Math.sin(z1 / r);
        by += e / p * syp * Math.sin(z1 / r);
        fz -= e * cyp / r * Math.cos(z1 / r);
        const qs = Math.sqrt(1 / (q * q) + 1 / (s * s)), f = tilted[n] * Math.exp(qs * x2);
        gx -= qs * f * cyq * Math.cos(z2 / s);
        by += f / q * syq * Math.cos(z2 / s);
        gz += f / s * cyq * Math.sin(z2 / s);
      }
    }
    out[0] = fx * c1 + fz * s1 + gx * c2 + gz * s2;
    out[1] = by;
    out[2] = -fx * s1 + fz * c1 - gx * s2 + gz * c2;
  };
}

/** Twenty-five harmonics that confine one tail mode, shifted along x with it. */
function tailShield(a: readonly number[], shift: number): Shield {
  const amplitude = Array.from({ length: 25 }, (_, i) => a[2 * i] + a[2 * i + 1] * shift);
  return (x, y, z, out) => {
    let bx = 0, by = 0, bz = 0;
    for (let i = 0; i < 5; i++) {
      const p = 1 / a[50 + i], cy = Math.cos(y * p), sy = Math.sin(y * p);
      for (let k = 0; k < 5; k++) {
        const r = 1 / a[55 + k], pr = Math.sqrt(p * p + r * r), e = amplitude[5 * i + k] * Math.exp(x * pr);
        const sz = Math.sin(z * r);
        bx -= pr * e * cy * sz;
        by += p * e * sy * sz;
        bz -= r * e * cy * Math.cos(z * r);
      }
    }
    out[0] = bx; out[1] = by; out[2] = bz;
  };
}

interface Tail { shift1: number; shift2: number; halfThickness: number; amplitude1: number; amplitude2: number }

/** Both tail modes, bent toward the dipole's equator near Earth and warped across the tail. */
function bentTail(
  x: number, y: number, z: number, sinTilt: number, tail: Tail, shield1: Shield, shield2: Shield, out: number[],
) {
  const r = length(x, y, z), zr = z / r;
  const hinge = HINGE_RE + HINGE_TILT * zr * zr;
  const dHingeR = -2 * HINGE_TILT * zr * zr / r, dHingeZ = 2 * HINGE_TILT * zr / r;
  const ratio = r / hinge, f = 1 / Math.cbrt(1 + ratio * ratio * ratio);
  const dfR = -ratio * ratio * sq(f * f) / hinge, dfHinge = -ratio * dfR;
  const s = sinTilt * f, c = Math.sqrt(1 - s * s);
  const xs = x * c - z * s, zs = x * s + z * c;
  const factor = sinTilt / c * (dfR + dfHinge * dHingeR) / r;
  const angleX = factor * x, angleY = factor * y, angleZ = factor * z + sinTilt / c * dfHinge * dHingeZ;
  const xx = c - zs * angleX, xy = -zs * angleY, xz = -s - zs * angleZ;
  const zx = s + xs * angleX, zy = xs * angleY, zz = c + xs * angleZ;

  // Warp. y and z become polar in the plane across the tail.
  const rho2 = y * y + zs * zs, rho = Math.sqrt(rho2);
  const cosPhi = rho ? y / rho : 1, sinPhi = rho ? zs / rho : 0, phi = rho ? Math.atan2(zs, y) : 0;
  const length4 = 20 ** 4, near = rho / (rho2 * rho2 + length4);
  const angle = phi + WARP * rho2 * near * cosPhi * sinTilt;
  const dAnglePhi = 1 - WARP * rho2 * near * sinPhi * sinTilt;
  const dAngleRho = WARP * near * near * (3 * length4 - rho2 * rho2) * cosPhi * sinTilt;
  const cosA = Math.cos(angle), sinA = Math.sin(angle), yw = rho * cosA, zw = rho * sinA;

  let bx = 0, by = 0, bz = 0;
  const mode = (alpha: number, offset: number, widening: number, shift: number, amplitude: number, shield: Shield) => {
    tailDisk(tail.halfThickness * alpha, widening, (xs - offset - shift) * alpha + 12 * (alpha - 1), yw * alpha, zw * alpha, disk);
    bx += amplitude * disk[0]; by += amplitude * disk[1]; bz += amplitude * disk[2];
    shield(xs, yw, zw, disk);
    bx += amplitude * disk[0]; by += amplitude * disk[1]; bz += amplitude * disk[2];
  };
  mode(1.1, 6, 1, tail.shift1, tail.amplitude1, shield1);
  mode(0.25, 4, 0, tail.shift2, tail.amplitude2, shield2);

  const radial = by * cosA + bz * sinA, around = bz * cosA - by * sinA;
  const warpedRadial = radial * dAnglePhi, warpedAround = around - rho * radial * dAngleRho;
  const wx = bx * dAnglePhi, wy = warpedRadial * cosPhi - warpedAround * sinPhi, wz = warpedRadial * sinPhi + warpedAround * cosPhi;
  out[0] = wx * zz - wz * xz + wy * (xz * zy - xy * zz);
  out[1] = wy * (xx * zz - xz * zx);
  out[2] = wz * xx - wx * zx + wy * (zx * xy - xx * zy);
}
const disk = [0, 0, 0];

const DISK_F = [-71.09346626, -1014.308601, -1272.939359, -3224.935936, -44546.86232];
const DISK_B = [10.90101242, 12.68393898, 13.51791954, 14.86775017, 15.12306404];
const DISK_C = [0.7954069972, 0.6716601849, 1.174866319, 2.56524992, 10.0198679];

/** Five current disks with a sheet that thickens toward the Sun and the flanks. */
function tailDisk(thickness: number, widening: number, x: number, y: number, z: number, out: number[]) {
  const rho = Math.sqrt(x * x + y * y), rx = rho ? x / rho : 0, ry = rho ? y / rho : 0;
  const e = widening * Math.exp(x / 7);
  const d = thickness + TAIL_WIDENING * sq(y / 20) + e;
  const zeta = Math.sqrt(z * z + d * d);
  const zetaX = d * e / 7 / zeta, zetaY = d * TAIL_WIDENING * y * 0.005 / zeta, zetaZ = z / zeta;
  let bx = 0, by = 0, bz = 0;
  for (let i = 0; i < 5; i++) {
    const b = DISK_B[i], c = DISK_C[i], up = zeta + c;
    const s1 = length(rho + b, up), s2 = length(rho - b, up);
    const s1r = (rho + b) / s1, s2r = (rho - b) / s2, s1z = up / s1, s2z = up / s2;
    const sum = s1 + s2, root = Math.sqrt(sum * sum - 4 * b * b), as = root / (s1 * s2 * sum * sum);
    const d1 = (1 / (root * s2) - as / sum * (s2 * s2 + s1 * (3 * s1 + 4 * s2))) / (s1 * sum);
    const d2 = (1 / (root * s1) - as / sum * (s1 * s1 + s2 * (3 * s2 + 4 * s1))) / (s2 * sum);
    const asX = d1 * (s1r * rx + s1z * zetaX) + d2 * (s2r * rx + s2z * zetaX);
    const asY = d1 * (s1r * ry + s1z * zetaY) + d2 * (s2r * ry + s2z * zetaY);
    const asZ = (d1 * s1z + d2 * s2z) * zetaZ;
    bx -= DISK_F[i] * x * asZ;
    by -= DISK_F[i] * y * asZ;
    bz += DISK_F[i] * (2 * as + x * asX + y * asY);
  }
  out[0] = bx; out[1] = by; out[2] = bz;
}

/** One pair of cones of current along field lines, stretched into the shape of a day-night asymmetric oval. */
function fieldAligned(
  a: readonly number[], dayNight: number, halfWidth: number, scale: number, tilt: number,
  x: number, y: number, z: number, out: number[],
) {
  const xs = x * scale, ys = y * scale, zs = z * scale;
  const rho = Math.sqrt(xs * xs + zs * zs), r = length(xs, ys, zs);
  const phi = rho ? Math.atan2(-zs, xs) : 0, sinPhi = Math.sin(phi), cosPhi = Math.cos(phi);
  const push = dayNight + 0.5 * 49 / 50 * (rho * rho - 1) / (49 + rho * rho);
  const reach = (r - 1) / 10, bend = 1 + reach ** 3;
  const turn = 0.9 * tilt * reach * reach / (10 * r * bend ** (4 / 3));
  const angle = phi - push * sinPhi - 0.9 * tilt / Math.cbrt(bend);
  const dPhi = 1 - push * cosPhi, dRho = -49 * rho / sq(49 + rho * rho) * sinPhi + turn * rho, dY = turn * ys;
  const sinA = Math.sin(angle), cosA = Math.cos(angle), xc = rho * cosA, zc = -rho * sinA;
  cone(a, halfWidth, xc, ys, zc, coneA);
  cone(a, halfWidth, xc, -ys, -zc, coneB);
  const bx = coneA[0] - coneB[0], by = coneA[1] + coneB[1], bz = coneA[2] + coneB[2];
  const radial = bx * cosA - bz * sinA, around = -bx * sinA - bz * cosA;
  const outRadial = radial * dPhi * scale, outAround = (around - rho * (by * dY + radial * dRho)) * scale;
  out[0] = outRadial * cosPhi - outAround * sinPhi;
  out[1] = by * dPhi * scale;
  out[2] = -outRadial * sinPhi - outAround * cosPhi;
}
const coneA = [0, 0, 0], coneB = [0, 0, 0];

const coneR = (a: readonly number[], r: number, theta: number) => {
  const rr = r * r;
  return r + a[1] / r + a[2] * r / Math.sqrt(rr + sq(a[10])) + a[3] * r / (rr + sq(a[11]))
    + (a[4] + a[5] / r + a[6] * r / Math.sqrt(rr + sq(a[12])) + a[7] * r / (rr + sq(a[13]))) * Math.cos(theta)
    + (a[8] * r / Math.sqrt(rr + sq(a[14])) + a[9] * r / sq(rr + sq(a[15]))) * Math.cos(2 * theta);
};
const coneTheta = (a: readonly number[], r: number, theta: number) => {
  const rr = r * r;
  return theta + (a[16] + a[17] / r + a[18] / rr + a[19] * r / Math.sqrt(rr + sq(a[26]))) * Math.sin(theta)
    + (a[20] + a[21] * r / Math.sqrt(rr + sq(a[27])) + a[22] * r / (rr + sq(a[28]))) * Math.sin(2 * theta)
    + (a[23] + a[24] / r + a[25] * r / (rr + sq(a[29]))) * Math.sin(3 * theta);
};

function cone(a: readonly number[], halfWidth: number, x: number, y: number, z: number, out: number[]) {
  const step = 1e-6;
  const rho = Math.sqrt(x * x + y * y), r = length(x, y, z), theta = Math.atan2(rho, z);
  const cosPhi = x / rho, sinPhi = y / rho;
  const rs = coneR(a, r, theta), ts = coneTheta(a, r, theta);
  const sinT = Math.sin(ts), cosT = Math.cos(ts), sinTheta = rho / r, cosTheta = z / r;

  // Current flows radially in the layer center ± halfWidth. First harmonic in local time.
  const tan = sinT / (1 + cosT), cot = sinT / (1 - cosT), center = a[30];
  let t: number, dt: number;
  if (ts < center - halfWidth) {
    t = tan;
    dt = 0.5 * tan * (tan + cot);
  } else {
    const high = Math.tan((center + halfWidth) / 2), low = Math.tan((center - halfWidth) / 2), inner = low ** 3;
    if (ts < center + halfWidth) {
      t = (tan * (high - tan) + (tan * tan - inner / tan) / 3) / (high - low);
      dt = 0.5 * (1 + tan * tan) * (high - tan - (tan - inner / (tan * tan)) / 3) / (high - low);
    } else {
      t = (high ** 3 - inner) / (3 * (high - low) * tan);
      dt = -0.5 * t * (tan + cot);
    }
  }
  const bTheta = 800 * t * cosPhi / (rs * sinT), bPhi = -800 * dt * sinPhi / rs;

  const rr = (coneR(a, r + step, theta) - coneR(a, r - step, theta)) / (2 * step);
  const rt = (coneR(a, r, theta + step) - coneR(a, r, theta - step)) / (2 * step);
  const tr = (coneTheta(a, r + step, theta) - coneTheta(a, r - step, theta)) / (2 * step);
  const tt = (coneTheta(a, r, theta + step) - coneTheta(a, r, theta - step)) / (2 * step);
  const ratio = rs / r, spread = sinT / sinTheta;
  const br = -ratio / r * spread * bTheta * rt, bt = ratio * spread * bTheta * rr, bp = ratio * bPhi * (rr * tt - rt * tr);
  const across = br * sinTheta + bt * cosTheta;
  out[0] = a[0] * (across * cosPhi - bp * sinPhi);
  out[1] = a[0] * (across * sinPhi + bp * cosPhi);
  out[2] = a[0] * (br * cosTheta - bt * sinTheta);
}

type Potential = (r: number, sin: number, cos: number) => number;
const NEAR_AXIS = 1e-2, NEAR_AXIS_COS = 0.99994999875;

/** Field of a current that circles the dipole, from the derivatives of its vector potential. */
function azimuthal(potential: Potential, x: number, y: number, z: number, out: number[]) {
  const d = 1e-4, half = 5e3; // half = 1 / (2 d)
  const rho2 = x * x + y * y, r2 = rho2 + z * z, r = Math.sqrt(r2), sin = Math.sqrt(rho2) / r, cos = z / r;
  if (sin < NEAR_AXIS) {
    const value = potential(r, NEAR_AXIS, NEAR_AXIS_COS) / NEAR_AXIS;
    const slope = ((r + d) * potential(r + d, NEAR_AXIS, NEAR_AXIS_COS) - (r - d) * potential(r - d, NEAR_AXIS, NEAR_AXIS_COS)) * half;
    const across = z * (2 * value - slope) / (r * r2);
    out[0] = across * x;
    out[1] = across * y;
    out[2] = (2 * value * cos * cos + slope * sin * sin) / r;
    return;
  }
  const theta = Math.atan2(sin, cos), above = theta + d, below = theta - d;
  const sinAbove = Math.sin(above), sinBelow = Math.sin(below);
  const br = (sinAbove * potential(r, sinAbove, Math.cos(above)) - sinBelow * potential(r, sinBelow, Math.cos(below))) / (r * sin) * half;
  const bt = ((r - d) * potential(r - d, sin, cos) - (r + d) * potential(r + d, sin, cos)) / r * half;
  const across = (br + bt * cos / sin) / r;
  out[0] = across * x;
  out[1] = across * y;
  out[2] = br * cos - bt * sin;
}

/** Vector potential of two loops of current in stretched dipole coordinates alpha and gamma. */
function loops(alpha: number, gamma: number, a1: number, r1: number, d1: number, a2: number, r2: number, d2: number) {
  const gamma2 = gamma * gamma, half = alpha * alpha / 2, root = Math.cbrt(gamma2);
  const q = Math.cbrt(Math.sqrt(64 / 27 * gamma2 + half * half) + half);
  const c = Math.max(0, q - 4 * root / (3 * q)), g = Math.sqrt(c * c + 4 * root);
  const r = 4 / ((Math.sqrt(2 * g - c) + Math.sqrt(c)) * (g + c));
  const cos = gamma * r * r, rho = r * Math.sqrt(1 - cos * cos), z = r * cos;
  const loop = (radius: number, thickness: number) => {
    const k2 = 4 * radius * rho / (sq(radius + rho) + z * z + thickness * thickness), m = 1 - k2, l = Math.log(1 / m);
    // Complete elliptic integrals K and E, by Hastings' polynomials.
    const k = 1.38629436112 + m * (0.09666344259 + m * (0.03590092383 + m * (0.03742563713 + m * 0.01451196212)))
      + l * (0.5 + m * (0.12498593597 + m * (0.06880248576 + m * (0.03328355346 + m * 0.00441787012))));
    const e = 1 + m * (0.44325141463 + m * (0.0626060122 + m * (0.04757383546 + m * 0.01736506451)))
      + l * m * (0.2499836831 + m * (0.09200180037 + m * (0.04069697526 + m * 0.00526449639)));
    return ((1 - k2 / 2) * k - e) / Math.sqrt(k2 * rho);
  };
  return a1 * loop(r1, d1) + a2 * loop(r2, d2);
}

/** Dipole coordinates of a point, moved off the axis where they lose precision. */
function dipolar(r: number, sin: number, cos: number, use: (alpha: number, gamma: number, cos: number) => number) {
  if (sin >= NEAR_AXIS) return use(sin * sin / r, cos / (r * r), cos);
  return use(NEAR_AXIS * NEAR_AXIS / r, NEAR_AXIS_COS / (r * r), NEAR_AXIS_COS) * sin / NEAR_AXIS;
}

const ringPotential: Potential = (r, sin, cos) => dipolar(r, sin, cos, (alpha, gamma, c) => {
  const bump = (at: number, width: number, height: number) => Math.exp(-sq((r - at) / width) - sq(c / height));
  const stretched = alpha * (1 - 0.2291904607 * bump(3.74606474, 1.508802177, 0.5873525737)
    + 0.1556236119 * bump(4.993638842, 3.324180497, 0.4368407663) + 0.1855957207 * bump(2.969226745, 2.243367377, Infinity));
  return loops(stretched, gamma, -456.5289941, 4.27468495, 2.439528329, 375.9055332, 3.367557287, 3.146382545);
});

const partialPotential: Potential = (r, sin, cos) => dipolar(r, sin, cos, (alpha, gamma) => {
  const wide = (at: number, width: number, power: number) => (1 + sq((alpha - at) / width)) ** power;
  const tall = (width: number, power: number) => (1 + sq(gamma / width)) ** power;
  const stretchedAlpha = alpha * (1
    + 0.3058309043 / wide(0.1817139853, 0.1257532909, 3.422509402) * Math.exp(-sq(gamma / 0.04742939676))
    - 4.800458958 * (alpha + 0.02845643596) / wide(-0.02845643596, 0.2188114228, 2.545944574) / tall(0.00813272793, 0.35868244)
    + 103.1601001 * sq(alpha + 0.00764731187) / wide(-0.00764731187, 0.1046487459, 2.958863546) / tall(0.01172314188, 0.4382872938));
  const stretchedGamma = gamma * (1 + 0.0113490815
    + 14.51339943 * (alpha - 0.2647095287) * Math.exp(-sq((alpha - 0.2647095287) / 0.07091230197) - sq(gamma / 0.01512963586))
    + 6.861329631 * (alpha - 0.1677400816) / wide(0.1677400816, 0.04433648846, 0.7665599464) / tall(0.05553741389, 0.7277854652));
  return loops(stretchedAlpha, stretchedGamma, -80.11202281, 6.560486035, 1.930711037, 12.58246758, 3.827208119, 0.7789990504);
});

/** The part of the partial ring current that changes sign between day and night. */
function quadrupole(x: number, y: number, z: number, out: number[]) {
  const d = 1e-4, rho2 = x * x + y * y, rho = Math.sqrt(rho2), r = Math.sqrt(rho2 + z * z);
  const onAxis = rho / r <= NEAR_AXIS;
  const sin = onAxis ? NEAR_AXIS : rho / r, cos = onAxis ? (z < 0 ? -NEAR_AXIS_COS : NEAR_AXIS_COS) : z / r;
  const theta = Math.atan2(sin, cos);
  const br = quadrupoleRadial(r, sin, cos), bt = quadrupolePolar(r, sin, cos);
  const slope = r * (quadrupoleRadial(r + d, sin, cos) - quadrupoleRadial(r - d, sin, cos)) / (2 * d)
    + (quadrupolePolar(r, Math.sin(theta + d), Math.cos(theta + d)) - quadrupolePolar(r, Math.sin(theta - d), Math.cos(theta - d))) / (2 * d);
  if (onAxis) {
    const square = sq(r * NEAR_AXIS);
    out[0] = (br * (x * x + 2 * y * y) + slope * y * y) / square + bt * z / r;
    out[1] = -(br + slope) * x * y / square;
    out[2] = (br * z / r / NEAR_AXIS - bt) * x / r;
    return;
  }
  const cosPhi = x / rho, sinPhi = y / rho;
  out[0] = sin * (br + (br + slope) * sinPhi * sinPhi) + cos * bt;
  out[1] = -sin * sinPhi * cosPhi * (br + slope);
  out[2] = (br * cos - bt * sin) * cosPhi;
}

/** Smoothed steps in a dipole coordinate: f, f / a and a bump. */
function step(a: number, at: number, width: number) {
  const s1 = length(a + at, width), s2 = length(a - at, width), fa = 2 / (s1 + s2), f = fa * a;
  return [f, fa, 0.5 * (s1 + s2) / (s1 * s2) * (1 - f * f)] as const;
}
/** k1/q + k2/q² + k3/q³ + k4/q⁴ for q = 1 + ((a − at) / width)². */
function peak(a: number, at: number, width: number, k1: number, k2: number, k3: number, k4: number) {
  const q = 1 / (1 + sq((a - at) / width));
  return q * (k1 + q * (k2 + q * (k3 + q * k4)));
}

function quadrupoleRadial(r: number, sin: number, cos: number) {
  const alpha = sin * sin / r, gamma = cos / (r * r), c2 = cos * cos, r4 = sq(r * r);
  const falls = (radius: number, power: number) => 1 / ((r / radius) ** power + 1);
  return sin * cos * (
    step(alpha, 0.1417519429, 0.006388013110)[0] ** 2.318824273 * falls(5.303934488, 4.213397467) * (-21.2666329 + 32.24527521 * c2)
    + step(alpha, 0.1401142771, 0.02306094179)[2] ** 0.7955534018 * falls(3.462235072, 2.56874301) * (-6.062894078 + 7.515660734 * c2)
    + alpha ** 3.477425908 * step(alpha, 0.1485233485, 0.02319676273)[2] ** 1.92215511 * falls(7.830223587, 8.492933868) * (233.7341288 - 227.1195714 * c2)
    + peak(alpha, 0.1295221828, 0.01753008801, 8.483233889, 16.80642754, -24.63534184, 9.067120578) / (1 + sq(gamma / 0.01125504083))
    + peak(alpha, 0.1811846095, 0.04841237481, -1.052686913, -12.08384538, 18.61969572, -12.71686069) / (1 + sq(gamma / 0.01981805097))
    + 47017.35679 / (r4 + 6.557801891 ** 4) - 50646.71204 * c2 / (r4 + 6.348576071 ** 4) + 7746.058231 * c2 * c2 / (r4 + 5.744436687 ** 4)
    + 1.531069371 * step(alpha, 0.2265212965, 0.1301957209)[2] / (1 + sq((r - 1.2) / 0.5654023158)));
}

function quadrupolePolar(r: number, sin: number, cos: number) {
  const alpha = sin * sin / r, gamma = cos / (r * r), c2 = cos * cos, r4 = sq(r * r);
  return step(alpha, 0.207172136, 0.05030555417)[0] ** 1.243288286 / ((r / 7.471332374) ** 3.180533613 + 1) * (12.74640393 - 7.516393516 * c2)
    + step(alpha, 0.1568504222, 0.02092910682)[1] ** 1.376743507 / r ** 1.985148197 * (-5.476233865 + 3.212704645 * c2)
    + step(alpha, 0.1701395257, 0.101987007)[2] ** 0.315713994 * alpha ** 1.056309517 / ((r / 6.293740981) ** 5.671824276 + 1) * (-59.10926169 + 46.62198189 * c2)
    + peak(alpha, 0.1280772299, 0.02189060799, -0.01644280062, 0.1234229112, -0.08579198697, 0.01321366966) * step(gamma, 0, 0.0104069608)[2]
    + peak(alpha, 0.1648265607, 0.04701592613, 0.8970494003, 9.136186247, -38.19301215, 21.73775846) / (1 + sq(gamma / 0.01526400086))
    - 410.0783424 / (r4 + sq(12.88384229)) - 69.9083269 * c2 / (r4 + sq(3.361775101)) - 848.854344 * c2 * c2 / (r4 + sq(23.44173897));
}
