import { Vector3 } from 'three';
import { AU_KM } from '../../../constants';
import { CLOUD_LIFT_KM } from './cloudShell';
import { WGS84 } from './terrain/shape';

export const EARTH_RADIUS_KM = 6_371;
const PHYSICAL_RADIUS_AU = EARTH_RADIUS_KM / AU_KM;
const NEAR_KM = 2.5 * EARTH_RADIUS_KM;
const FAR_KM = 12 * EARTH_RADIUS_KM;

/** A presentation transform. Simulation states always use AU_KM, even when the globe is enlarged. */
export interface EarthScale {
  readonly baseKmPerAu: number;
  readonly kmPerAu: number;
  readonly radiusAu: number;
  readonly distanceKm: number;
  readonly distanceAu: number;
  /** Zero at full enlargement, one in the true-scale region or with realistic scale selected. */
  readonly physicalShare: number;
}

function baseConversion(distance: number, baseRadiusAu: number): number {
  if (!Number.isFinite(distance) || distance < 0 ||
      !Number.isFinite(baseRadiusAu) || baseRadiusAu < PHYSICAL_RADIUS_AU) {
    throw new RangeError('Expected a finite eye distance and an Earth radius at least its physical size');
  }
  return baseRadiusAu === PHYSICAL_RADIUS_AU ? AU_KM : EARTH_RADIUS_KM / baseRadiusAu;
}

function enlargementShare(distanceKm: number): number {
  const u = (distanceKm - NEAR_KM) / (FAR_KM - NEAR_KM);
  return u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
}

/** Approach or scale toggle, preserving the local eye and target in parallel, Earth-centred km. */
export function earthScaleAtKm(distanceKm: number, baseRadiusAu: number): EarthScale {
  const baseKmPerAu = baseConversion(distanceKm, baseRadiusAu);
  const t = baseKmPerAu === AU_KM ? 0 : enlargementShare(distanceKm);
  // The end values are exact. Avoid an exp(log(x)) round trip for the true-scale handoff.
  const kmPerAu = t === 0 ? AU_KM : t === 1 ? baseKmPerAu :
    AU_KM * Math.exp(t * Math.log(baseKmPerAu / AU_KM));
  return {
    baseKmPerAu, kmPerAu, distanceKm, distanceAu: distanceKm / kmPerAu,
    radiusAu: t === 1 ? baseRadiusAu : EARTH_RADIUS_KM / kmPerAu,
    physicalShare: 1 - t,
  };
}

/** Inertial flyby. Find the scale for the final eye in AU, leaving that eye fixed. */
export function earthScaleAtAu(distanceAu: number, baseRadiusAu: number): EarthScale {
  const baseKmPerAu = baseConversion(distanceAu, baseRadiusAu);
  if (baseKmPerAu === AU_KM || distanceAu <= NEAR_KM / AU_KM) {
    return { baseKmPerAu, kmPerAu: AU_KM, distanceKm: distanceAu * AU_KM,
      distanceAu, radiusAu: PHYSICAL_RADIUS_AU, physicalShare: 1 };
  }
  if (distanceAu >= FAR_KM / baseKmPerAu) {
    return { baseKmPerAu, kmPerAu: baseKmPerAu, distanceKm: distanceAu * baseKmPerAu,
      distanceAu, radiusAu: baseRadiusAu, physicalShare: 0 };
  }

  // d / b(d) increases strictly across the band, even though b varies almost 800-fold.
  // Bracket it in km, independent of previous frames or the size of a camera jump.
  const logRatio = Math.log(baseKmPerAu / AU_KM);
  let low = NEAR_KM, high = FAR_KM;
  for (let step = 0; step < 54; step++) {
    const mid = (low + high) / 2;
    if (mid === low || mid === high) break;
    const conversion = AU_KM * Math.exp(enlargementShare(mid) * logRatio);
    if (mid < distanceAu * conversion) low = mid;
    else high = mid;
  }
  const scale = earthScaleAtKm((low + high) / 2, baseRadiusAu);
  return { ...scale, distanceAu, distanceKm: distanceAu * scale.kmPerAu };
}

export function earthLocalKm(pointAu: Vector3, centreAu: Vector3, scale: EarthScale, out = new Vector3()): Vector3 {
  return out.subVectors(pointAu, centreAu).multiplyScalar(scale.kmPerAu);
}

export function earthWorldAu(pointKm: Vector3, centreAu: Vector3, scale: EarthScale, out = new Vector3()): Vector3 {
  const b = scale.kmPerAu;
  return out.set(centreAu.x + pointKm.x / b, centreAu.y + pointKm.y / b, centreAu.z + pointKm.z / b);
}

/** Other solar bodies follow the same smooth, logarithmic transition as Earth. */
export function earthBodyRadiusAu(scale: EarthScale, displayRadiusAu: number, realRadiusAu?: number | null): number {
  if (realRadiusAu == null || scale.physicalShare === 0) return displayRadiusAu;
  if (scale.physicalShare === 1) return realRadiusAu;
  return displayRadiusAu * Math.pow(realRadiusAu / displayRadiusAu, scale.physicalShare);
}

/** Blend the Moon's size in the same local km frame as its Earth-relative orbit. */
export function earthMoonRadiusAu(scale: EarthScale, baseMoonRadiusAu: number): number {
  if (scale.physicalShare === 0) return baseMoonRadiusAu;
  const enlargedKm = baseMoonRadiusAu * scale.baseKmPerAu;
  const radiusKm = enlargedKm * (1 - scale.physicalShare) + 1_737.4 * scale.physicalShare;
  return radiusKm / scale.kmPerAu;
}

// One km of extra clearance also keeps 256-segment low orbit chords above the cloud shell.
const CLEAR_RADIUS_KM = WGS84.equatorialKm + CLOUD_LIFT_KM + 1;

/** Feed the raw geocentric range to this function once for each marker, Moon and orbit vertex. */
export function earthOrbitRadiusAu(scale: EarthScale, rawOrbitRadiusAu: number, drawnObjectRadiusAu = 0): number {
  if (scale.physicalShare === 1) return rawOrbitRadiusAu;
  const altitudeAu = Math.max(0, rawOrbitRadiusAu - PHYSICAL_RADIUS_AU);
  // Keep true AU altitude where possible. Enlarging Earth compresses this to local km.
  const nominalAu = scale.radiusAu + altitudeAu;
  const clearAu = CLEAR_RADIUS_KM / scale.kmPerAu + drawnObjectRadiusAu;
  // A low marker may be lifted only as high as its actual altitude in local km.
  const capAu = rawOrbitRadiusAu * (AU_KM / scale.kmPerAu);
  return Math.min(capAu, Math.max(nominalAu, clearAu));
}

/**
 * Centred dolly, factor = 0.95 ** signedSteps. Above 2R multiply range by the factor,
 * below 2R multiply clearance by its square. The coordinate 2 sqrt(R * clearance)
 * joins range with unit slope at 2R, so a large gesture crosses continuously either way.
 */
export function dollyDistanceKm(distanceKm: number, factor: number, minimumKm = EARTH_RADIUS_KM): number {
  const r = EARTH_RADIUS_KM;
  const range = distanceKm >= 2 * r ? distanceKm : 2 * Math.sqrt(r * Math.max(0, distanceKm - r));
  const next = range * factor;
  return Math.max(minimumKm, next >= 2 * r ? next : r + next * next / (4 * r));
}

/**
 * For an off-centre hit, scale both points about the same local anchor. This preserves roll,
 * view direction and the anchor pixel across changes of display scale. Stop at the first
 * crossing of the safety sphere, even if the requested endpoint has emerged on its far side.
 */
export function dollyAboutEarthHit(
  eyeKm: Vector3, targetKm: Vector3, hitKm: Vector3, factor: number, minimumKm = EARTH_RADIUS_KM,
): { eyeKm: Vector3; targetKm: Vector3 } {
  const ray = new Vector3().subVectors(hitKm, eyeKm);
  const length = ray.length();
  let amount = 1 - factor;
  if (length > 0 && amount !== 0) {
    ray.multiplyScalar(Math.sign(amount) / length);
    const toward = -eyeKm.dot(ray);
    const outside = eyeKm.lengthSq() - minimumKm * minimumKm;
    const discriminant = toward * toward - outside;
    if (toward > 0 && discriminant >= 0) {
      const stop = Math.max(0, outside) / (toward + Math.sqrt(discriminant));
      amount = Math.sign(amount) * Math.min(Math.abs(amount), stop / length);
    }
  }
  return { eyeKm: eyeKm.clone().lerp(hitKm, amount), targetKm: targetKm.clone().lerp(hitKm, amount) };
}

/**
 * Test only the segment to a label or light. A nearer foreground point must remain visible.
 * Supplying Earth's unit north in world axes tests the oblate ellipsoid by stretching its
 * polar axis in the dot products. Without it the supplied radius is used as a sphere.
 */
export function earthOccludes(
  eyeAu: Vector3, pointAu: Vector3, centreAu: Vector3, radiusAu: number, north?: Vector3,
): boolean {
  const x = eyeAu.x - centreAu.x, y = eyeAu.y - centreAu.y, z = eyeAu.z - centreAu.z;
  const dx = pointAu.x - eyeAu.x, dy = pointAu.y - eyeAu.y, dz = pointAu.z - eyeAu.z;
  const polar = north ? (WGS84.equatorialKm / WGS84.polarKm) ** 2 - 1 : 0;
  const eyeNorth = north ? x * north.x + y * north.y + z * north.z : 0;
  const rayNorth = north ? dx * north.x + dy * north.y + dz * north.z : 0;
  const approach = -(x * dx + y * dy + z * dz + polar * eyeNorth * rayNorth);
  if (approach <= 0) return false;
  const t = Math.min(1, approach / (dx * dx + dy * dy + dz * dz + polar * rayNorth * rayNorth));
  const closestSq = (x + t * dx) ** 2 + (y + t * dy) ** 2 + (z + t * dz) ** 2 +
    polar * (eyeNorth + t * rayNorth) ** 2;
  const equator = north ? radiusAu * (WGS84.equatorialKm / EARTH_RADIUS_KM) : radiusAu;
  return closestSq < equator * equator;
}

export interface EarthBlocker {
  name: string;
  centreAu: Vector3;
  radiusAu: number;
}

/**
 * Sweep a straight local dolly. The corresponding AU path bends as the scale changes.
 * Supply the same bodies in stable order throughout a gesture, including both endpoints.
 * In local km their centres move along a fixed bearing and their radii vary monotonically
 * with scale (including the corrected Moon). Split at closest approach to keep b monotone.
 */
export function sweepEarthZoom(
  startKm: Vector3, endKm: Vector3, centreAu: Vector3, baseRadiusAu: number,
  blockers: (scale: EarthScale) => readonly EarthBlocker[],
): { fraction: number; name?: string } {
  const sample = (fraction: number) => {
    const eye = new Vector3().lerpVectors(startKm, endKm, fraction);
    const scale = earthScaleAtKm(eye.length(), baseRadiusAu);
    const bodies = blockers(scale).map(body => ({
      name: body.name, centre: earthLocalKm(body.centreAu, centreAu, scale),
      radius: body.radiusAu * scale.kmPerAu,
    }));
    return { fraction, eye, bodies };
  };

  type Sample = ReturnType<typeof sample>;
  let budget = 256;
  const visit = (a: Sample, b: Sample, depth: number): { fraction: number; name: string } | undefined => {
    // Each centre stays on its endpoint chord. Project both chords onto the line
    // between their midpoints. Separation there certifies the full interval clear,
    // even for a long and nearly tangent dolly.
    const axis = new Vector3();
    for (let i = 0; i < a.bodies.length; i++) {
      const left = a.bodies[i], right = b.bodies[i];
      axis.addVectors(a.eye, b.eye).sub(left.centre).sub(right.centre);
      const nearEye = Math.min(axis.dot(a.eye), axis.dot(b.eye));
      const farBody = Math.max(axis.dot(left.centre), axis.dot(right.centre));
      if (nearEye - farBody > axis.length() * Math.max(left.radius, right.radius)) continue;
      // Stop conservatively on the near side even for a grazing path or exhausted work budget.
      if (depth >= 36 || --budget < 0) return { fraction: a.fraction, name: left.name };
      const mid = sample((a.fraction + b.fraction) / 2);
      return visit(a, mid, depth + 1) ?? visit(mid, b, depth + 1);
    }
  };

  const delta = new Vector3().subVectors(endKm, startKm);
  const closest = -startKm.dot(delta) / delta.lengthSq();
  const start = sample(0), end = sample(1);
  if (closest > 0 && closest < 1) {
    const turn = sample(closest);
    return visit(start, turn, 0) ?? visit(turn, end, 0) ?? { fraction: 1 };
  }
  return visit(start, end, 0) ?? { fraction: 1 };
}
