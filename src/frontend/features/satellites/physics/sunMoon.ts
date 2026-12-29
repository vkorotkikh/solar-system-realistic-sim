import { J2000_JD, OBLIQUITY_J2000_RAD } from './constants';
import { set, type Vec3 } from './vec';

const TWO_PI = Math.PI * 2;
const ARCSEC_PER_TURN = 1_296_000;
const ARCSEC_TO_RAD = TWO_PI / ARCSEC_PER_TURN;
const COS_OBLIQUITY = Math.cos(OBLIQUITY_J2000_RAD);
const SIN_OBLIQUITY = Math.sin(OBLIQUITY_J2000_RAD);

function frac(x: number): number {
  return x - Math.floor(x);
}

function eclipticToEquatorial(out: Vec3, x: number, y: number, z: number): Vec3 {
  return set(out, x, COS_OBLIQUITY * y - SIN_OBLIQUITY * z, SIN_OBLIQUITY * y + COS_OBLIQUITY * z);
}

/**
 * The series below fixes the Sun's perigee at 282.94 deg. In the J2000 frame it
 * drifts by 1.71946 - 1.39697 = 0.32249 deg per century (perigee motion less
 * general precession; Meeus, "Astronomical Algorithms", ch. 25). Without it the
 * Sun is 0.07 deg behind at the March 2025 equinox; with it, 0.013 deg ahead.
 */
const SUN_PERIGEE_DRIFT_TURNS_PER_CENTURY = 0.32249 / 360;

/**
 * Geocentric Sun in the equatorial J2000 frame, km. Low-precision series of
 * Montenbruck & Gill, "Satellite Orbits" (2000), section 3.3.2, plus the
 * perigee drift above: about 0.02 deg in direction and 0.02 % in distance
 * around 2000 to 2050, ample for a perturbing force and for shadow timing.
 * The argument is JD(TDB); the series is written for TT, 2 ms away.
 */
export function sunPositionEciKm(out: Vec3, jd: number): Vec3 {
  const centuries = (jd - J2000_JD) / 36_525;
  const meanAnomaly = TWO_PI * frac(0.9931267 + 99.9973583 * centuries);
  const longitude = TWO_PI * frac(
    0.7859444 + SUN_PERIGEE_DRIFT_TURNS_PER_CENTURY * centuries + meanAnomaly / TWO_PI
    + (6_892 * Math.sin(meanAnomaly) + 72 * Math.sin(2 * meanAnomaly)) / ARCSEC_PER_TURN
  );
  const rangeKm = (149.619 - 2.499 * Math.cos(meanAnomaly) - 0.021 * Math.cos(2 * meanAnomaly)) * 1e6;
  return eclipticToEquatorial(out, rangeKm * Math.cos(longitude), rangeKm * Math.sin(longitude), 0);
}

/**
 * Geocentric Moon in the equatorial J2000 frame, km. Montenbruck & Gill,
 * section 3.3.2, as published: several arcminutes in direction and about
 * 500 km in range.
 */
export function moonPositionEciKm(out: Vec3, jd: number): Vec3 {
  const centuries = (jd - J2000_JD) / 36_525;
  const meanLongitudeTurns = frac(0.606433 + 1_336.851344 * centuries);
  const l = TWO_PI * frac(0.374897 + 1_325.552410 * centuries); // Moon's mean anomaly
  const lp = TWO_PI * frac(0.993133 + 99.997361 * centuries); // Sun's mean anomaly
  const d = TWO_PI * frac(0.827361 + 1_236.853086 * centuries); // Moon minus Sun
  const f = TWO_PI * frac(0.259086 + 1_342.227825 * centuries); // argument of latitude

  const longitudeTermsArcsec =
    22_640 * Math.sin(l) - 4_586 * Math.sin(l - 2 * d) + 2_370 * Math.sin(2 * d) + 769 * Math.sin(2 * l)
    - 668 * Math.sin(lp) - 412 * Math.sin(2 * f) - 212 * Math.sin(2 * l - 2 * d)
    - 206 * Math.sin(l + lp - 2 * d) + 192 * Math.sin(l + 2 * d) - 165 * Math.sin(lp - 2 * d)
    - 125 * Math.sin(d) - 110 * Math.sin(l + lp) + 148 * Math.sin(l - lp) - 55 * Math.sin(2 * f - 2 * d);
  const longitude = TWO_PI * frac(meanLongitudeTurns + longitudeTermsArcsec / ARCSEC_PER_TURN);

  const s = f + (longitudeTermsArcsec + 412 * Math.sin(2 * f) + 541 * Math.sin(lp)) * ARCSEC_TO_RAD;
  const h = f - 2 * d;
  const latitudeTermsArcsec =
    -526 * Math.sin(h) + 44 * Math.sin(l + h) - 31 * Math.sin(-l + h) - 23 * Math.sin(lp + h)
    + 11 * Math.sin(-lp + h) - 25 * Math.sin(-2 * l + f) + 21 * Math.sin(-l + f);
  const latitude = (18_520 * Math.sin(s) + latitudeTermsArcsec) * ARCSEC_TO_RAD;

  const rangeKm =
    385_000 - 20_905 * Math.cos(l) - 3_699 * Math.cos(2 * d - l) - 2_956 * Math.cos(2 * d)
    - 570 * Math.cos(2 * l) + 246 * Math.cos(2 * l - 2 * d) - 205 * Math.cos(lp - 2 * d)
    - 171 * Math.cos(l + 2 * d) - 152 * Math.cos(l + lp - 2 * d);

  const cosLatitude = Math.cos(latitude);
  return eclipticToEquatorial(
    out,
    rangeKm * Math.cos(longitude) * cosLatitude,
    rangeKm * Math.sin(longitude) * cosLatitude,
    rangeKm * Math.sin(latitude)
  );
}
