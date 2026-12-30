import {
  EARTH_EQUATORIAL_RADIUS_KM,
  EARTH_PRIME_MERIDIAN_RA_J2000_DEG,
  EARTH_ROTATION_DEG_PER_DAY,
  J2000_JD,
  OBLIQUITY_J2000_RAD,
  WGS84_FLATTENING
} from './constants';
import { set, type ReadonlyVec3, type Vec3 } from './vec';

const TWO_PI = Math.PI * 2;
const COS_OBLIQUITY = Math.cos(OBLIQUITY_J2000_RAD);
const SIN_OBLIQUITY = Math.sin(OBLIQUITY_J2000_RAD);
const E2 = WGS84_FLATTENING * (2 - WGS84_FLATTENING);

export interface Geodetic {
  latitudeRad: number;
  /** East longitude in (-pi, pi]. */
  longitudeRad: number;
  altitudeKm: number;
}

/**
 * Right ascension of Greenwich in the J2000 equator, in [0, 2 pi).
 * "ECI" in this folder is that Earth-centred equatorial J2000 frame.
 */
export function earthRotationAngleRad(jd: number): number {
  const days = jd - J2000_JD;
  // Reduce whole turns first: 360.98 deg/day over decades would cost digits.
  const turns = (EARTH_PRIME_MERIDIAN_RA_J2000_DEG + EARTH_ROTATION_DEG_PER_DAY * days) / 360;
  return (turns - Math.floor(turns)) * TWO_PI;
}

/** Rotate about the pole by a given Greenwich angle. */
export function eciToEcefAtAngle(out: Vec3, rEci: ReadonlyVec3, angleRad: number): Vec3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return set(out, c * rEci[0] + s * rEci[1], -s * rEci[0] + c * rEci[1], rEci[2]);
}

export function ecefToEciAtAngle(out: Vec3, rEcef: ReadonlyVec3, angleRad: number): Vec3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return set(out, c * rEcef[0] - s * rEcef[1], s * rEcef[0] + c * rEcef[1], rEcef[2]);
}

export function eciToEcef(out: Vec3, rEci: ReadonlyVec3, jd: number): Vec3 {
  return eciToEcefAtAngle(out, rEci, earthRotationAngleRad(jd));
}

export function ecefToEci(out: Vec3, rEcef: ReadonlyVec3, jd: number): Vec3 {
  return ecefToEciAtAngle(out, rEcef, earthRotationAngleRad(jd));
}

/** Equatorial J2000 to ecliptic J2000, the scene's frame. */
export function eciToEcliptic(out: Vec3, rEci: ReadonlyVec3): Vec3 {
  return set(
    out,
    rEci[0],
    COS_OBLIQUITY * rEci[1] + SIN_OBLIQUITY * rEci[2],
    -SIN_OBLIQUITY * rEci[1] + COS_OBLIQUITY * rEci[2]
  );
}

export function eclipticToEci(out: Vec3, rEcliptic: ReadonlyVec3): Vec3 {
  return set(
    out,
    rEcliptic[0],
    COS_OBLIQUITY * rEcliptic[1] - SIN_OBLIQUITY * rEcliptic[2],
    SIN_OBLIQUITY * rEcliptic[1] + COS_OBLIQUITY * rEcliptic[2]
  );
}

/**
 * Geodetic latitude, longitude and height above the WGS84 ellipsoid. The pole
 * is the frame's Z axis, so an ECI position gives the same latitude and height.
 */
export function geodeticFromEcef(rEcefKm: ReadonlyVec3, out: Geodetic = { latitudeRad: 0, longitudeRad: 0, altitudeKm: 0 }): Geodetic {
  const [x, y, z] = rEcefKm;
  const a = EARTH_EQUATORIAL_RADIUS_KM;
  const p = Math.hypot(x, y);
  out.longitudeRad = p > 0 ? Math.atan2(y, x) : 0;
  if (p < 1e-9) {
    out.latitudeRad = z >= 0 ? Math.PI / 2 : -Math.PI / 2;
    out.altitudeKm = Math.abs(z) - a * (1 - WGS84_FLATTENING);
    return out;
  }
  let latitude = Math.atan2(z, p * (1 - E2));
  let altitude = 0;
  // Fixed-point iteration; five rounds reach 1e-9 km from the surface to GEO.
  for (let i = 0; i < 5; i += 1) {
    const sinLat = Math.sin(latitude);
    const cosLat = Math.cos(latitude);
    const primeVertical = a / Math.sqrt(1 - E2 * sinLat * sinLat);
    altitude = Math.abs(cosLat) > 0.5 ? p / cosLat - primeVertical : z / sinLat - primeVertical * (1 - E2);
    latitude = Math.atan2(z, p * (1 - (E2 * primeVertical) / (primeVertical + altitude)));
  }
  out.latitudeRad = latitude;
  out.altitudeKm = altitude;
  return out;
}

/** Height above the WGS84 ellipsoid alone. Works for ECI and Earth-fixed positions. */
export function geodeticAltitudeKm(rKm: ReadonlyVec3): number {
  return geodeticFromEcef(rKm, ALTITUDE_SCRATCH).altitudeKm;
}
const ALTITUDE_SCRATCH: Geodetic = { latitudeRad: 0, longitudeRad: 0, altitudeKm: 0 };

/** Apparent local solar time in hours, [0, 24): noon where the Sun's meridian is overhead. */
export function localSolarTimeHours(rKm: ReadonlyVec3, sunKm: ReadonlyVec3): number {
  const hourAngle = Math.atan2(rKm[1], rKm[0]) - Math.atan2(sunKm[1], sunKm[0]);
  const hours = 12 + (hourAngle * 12) / Math.PI;
  return ((hours % 24) + 24) % 24;
}
