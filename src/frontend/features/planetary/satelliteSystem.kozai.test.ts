import { describe, expect, it } from 'vitest';
import { AU_KM } from '../../../constants';
import { PRIMARY_MODELS, createMutableVec3, propagateAroundPrimary } from './satellitePropagationCore';
import { parseTleBlock } from './satelliteSystem';

// An ISS-like element set with no drag terms, so the reference shows gravity alone.
const LINE1 = '1 25544U 98067A   24001.50000000  .00000000  00000-0  00000-0 0  9992';
const LINE2 = '2 25544  51.6400 120.0000 0005000  80.0000  40.0000 15.50000000123454';

/**
 * SGP4 positions for that set, km, in the element set's own equatorial frame
 * (TEME), by minutes after its epoch. Computed with python-sgp4 2.27
 * (Vallado's reference code, WGS72 constants), 2026-12-25.
 */
const SGP4_KM: ReadonlyArray<readonly [minutes: number, x: number, y: number, z: number]> = [
  [0, -1456.649219, -4768.948412, 4603.377962],
  [360, -4376.973091, -516.273299, 5158.220181],
  [720, -4634.425243, 4097.81311, 2798.44207],
  [1440, 1593.959375, 4898.58236, -4441.450369],
  [2880, -1722.98267, -5026.377239, 4222.742597],
  [4320, 1914.660762, 5136.370854, -4026.437495],
  [10080, 2831.511945, 5404.310241, -3004.654488]
];

const earth = PRIMARY_MODELS.earth;

/** The marker position the sim computes, turned back from the scene's ecliptic frame to equatorial km. */
function simulatedKm(record: ReturnType<typeof parseTleBlock>[number], minutes: number): [number, number, number] {
  const out = propagateAroundPrimary(record, record.epochJd + minutes / 1_440, true, earth, createMutableVec3());
  const cos = Math.cos(earth.obliquityRad);
  const sin = Math.sin(earth.obliquityRad);
  return [out.x * AU_KM, (cos * out.y - sin * out.z) * AU_KM, (sin * out.y + cos * out.z) * AU_KM];
}

describe('a two-line element set carried forward with J2', () => {
  const [record] = parseTleBlock(`${LINE1}\n${LINE2}`, 'stations', earth);

  it('keeps the printed mean motion and takes its semi-major axis from Brouwer, not Kepler', () => {
    expect(record.meanMotionRevDay).toBe(15.5);
    expect(record.meanMotionIncludesJ2).toBe(true);
    // Kepler's third law on the printed mean motion gives 6794.863 km; SGP4's own recovery gives 6795.37.
    expect(record.aKm).toBeGreaterThan(6795.2);
    expect(record.aKm).toBeLessThan(6795.5);
  });

  // Before the fix J2's mean-anomaly rate was added to a mean motion that already held it:
  // 82 km out after a day and 532 km after a week.
  it.each(SGP4_KM)('stays within 20 km of SGP4 at %i minutes', (minutes, x, y, z) => {
    const [sx, sy, sz] = simulatedKm(record, minutes);
    expect(Math.hypot(sx - x, sy - y, sz - z)).toBeLessThan(20);
  });

  it('does not run ahead along the orbit: the week-long error is no larger than SGP4’s own periodic terms', () => {
    const errors = SGP4_KM.map(([minutes, x, y, z]) => {
      const [sx, sy, sz] = simulatedKm(record, minutes);
      return Math.hypot(sx - x, sy - y, sz - z);
    });
    // The error at the epoch is the short-period J2 wobble the mean elements leave out (about 8 km).
    expect(errors[0]).toBeGreaterThan(2);
    expect(Math.max(...errors)).toBeLessThan(3 * errors[0]);
  });
});

describe('a catalogue record with a Keplerian mean motion', () => {
  it('still gains J2’s mean-anomaly rate', () => {
    const base = {
      epochJd: 2_460_311, aKm: 6_795.367, e: 0.0005, iRad: 51.64 * Math.PI / 180, raanRad: 2.1, argPeriapsisRad: 1.4,
      meanAnomalyRad: 0.7, meanMotionRadSec: Math.sqrt(earth.muKm3S2 / 6_795.367 ** 3), frame: 'equatorial'
    };
    const kepler = propagateAroundPrimary(base, base.epochJd + 1, false, earth, createMutableVec3());
    const withJ2 = propagateAroundPrimary(base, base.epochJd + 1, true, earth, createMutableVec3());
    const flagged = propagateAroundPrimary({ ...base, meanMotionIncludesJ2: true }, base.epochJd + 1, true, earth, createMutableVec3());
    const km = (a: typeof kepler, b: typeof kepler) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * AU_KM;
    expect(km(kepler, withJ2)).toBeGreaterThan(100);
    // The flag removes only the along-track part: J2's node and perigee drift remain.
    expect(km(withJ2, flagged)).toBeGreaterThan(50);
    expect(km(kepler, flagged)).toBeGreaterThan(100);
  });
});
