import { EARTH_EQUATORIAL_RADIUS_KM } from './physics/constants';

/**
 * Where Mir flew. No archive of its tracked orbits could be included: the
 * element sets are given out on request or to account holders, and the
 * collections that hold them state no terms for passing them on. So its orbit
 * here is a representative one. Its height follows the published perigee and
 * apogee heights through its fifteen years and its inclination is the
 * published 51.6°; where its orbit plane stood and where it was along the
 * orbit at a given moment are not real.
 *
 * Dates and heights are from NASA's "Mir Hardware Heritage" (Portree) and Mir
 * mission chronicle (SP-4225) and from the English Wikipedia page "Mir", read
 * 2026-12-26.
 */

const UNIX_EPOCH_JD = 2_440_587.5;
const DAY_MS = 86_400_000;

function utc(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  return Date.UTC(year, month - 1, day, hour, minute, second) / DAY_MS + UNIX_EPOCH_JD;
}

/** The catalogue number Mir's core module carried: 16609. */
export const MIR_ID = 'sat-norad-16609';
/** Launch of the core module: 19 February 1986, 21:28:23 UTC. */
export const MIR_LAUNCH_JD = utc(1986, 2, 19, 21, 28, 23);
/** Entry into the atmosphere over the South Pacific: 23 March 2001, 05:44 UTC. */
export const MIR_REENTRY_JD = utc(2001, 3, 23, 5, 44);
export const MIR_INCLINATION_DEG = 51.6;

interface Heights {
  jd: number;
  perigeeKm: number;
  apogeeKm: number;
}

/**
 * Published heights, perigee by apogee, km. Two entries are published as a
 * range over a year (363 to 403 km in 1991, 339 to 367 km in 1999) and are
 * entered as the middle of that range.
 */
const HEIGHTS: readonly Heights[] = [
  { jd: utc(1986, 3, 15), perigeeKm: 333, apogeeKm: 342 },
  { jd: utc(1987, 4, 15), perigeeKm: 344, apogeeKm: 363 },
  { jd: utc(1989, 12, 15), perigeeKm: 394, apogeeKm: 398 },
  { jd: utc(1990, 6, 15), perigeeKm: 376, apogeeKm: 391 },
  { jd: utc(1991, 7, 1), perigeeKm: 380, apogeeKm: 386 },
  { jd: utc(1996, 1, 1), perigeeKm: 391, apogeeKm: 396 },
  { jd: utc(1999, 7, 1), perigeeKm: 350, apogeeKm: 356 },
  { jd: utc(2001, 1, 1), perigeeKm: 299, apogeeKm: 320 }
];

/** The orbit Mir is shown on at a date outside its own years: that of early 1996, when its last module arrived. */
const OUTSIDE_ITS_YEARS = HEIGHTS[5];

export interface MirOrbit {
  /** True from launch to re-entry. */
  flown: boolean;
  perigeeKm: number;
  apogeeKm: number;
  /** Semi-major axis, km, and eccentricity of an orbit with those heights. */
  aKm: number;
  e: number;
}

export function mirWasInOrbit(jd: number): boolean {
  return jd >= MIR_LAUNCH_JD && jd <= MIR_REENTRY_JD;
}

/** Mir's representative orbit at a date: its published heights then, or those of 1996 outside its years. */
export function mirOrbitAt(jd: number): MirOrbit {
  const flown = mirWasInOrbit(jd);
  let perigeeKm = OUTSIDE_ITS_YEARS.perigeeKm;
  let apogeeKm = OUTSIDE_ITS_YEARS.apogeeKm;
  if (flown) {
    const after = HEIGHTS.findIndex((entry) => entry.jd > jd);
    const upper = HEIGHTS[after < 0 ? HEIGHTS.length - 1 : after];
    const lower = HEIGHTS[after < 0 ? HEIGHTS.length - 1 : Math.max(0, after - 1)];
    const share = upper.jd > lower.jd ? Math.min(1, Math.max(0, (jd - lower.jd) / (upper.jd - lower.jd))) : 0;
    perigeeKm = lower.perigeeKm + (upper.perigeeKm - lower.perigeeKm) * share;
    apogeeKm = lower.apogeeKm + (upper.apogeeKm - lower.apogeeKm) * share;
  }
  const aKm = EARTH_EQUATORIAL_RADIUS_KM + (perigeeKm + apogeeKm) / 2;
  return { flown, perigeeKm, apogeeKm, aKm, e: (apogeeKm - perigeeKm) / (2 * aKm) };
}

/**
 * The record that puts Mir into a satellite system. The name carries the
 * label, so every list and status line that shows it says what the orbit is.
 * The node, perigee and mean anomaly are arbitrary.
 */
export function mirRecordEntry(): {
  id: string; name: string; category: string; epochJd: number; aKm: number; e: number; iDeg: number;
  ascendingNodeDeg: number; argPeriapsisDeg: number; meanAnomalyDeg: number; frame: string;
} {
  const orbit = mirOrbitAt(OUTSIDE_ITS_YEARS.jd);
  return {
    id: MIR_ID, name: 'MIR (representative orbit)', category: 'leo', epochJd: OUTSIDE_ITS_YEARS.jd,
    aKm: orbit.aKm, e: orbit.e, iDeg: MIR_INCLINATION_DEG,
    ascendingNodeDeg: 100, argPeriapsisDeg: 90, meanAnomalyDeg: 0, frame: 'equatorial'
  };
}
