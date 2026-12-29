import { describe, expect, it } from 'vitest';
import { spacecraftModelFor } from './models/spacecraftCatalog';
import {
  MIR_ID, MIR_INCLINATION_DEG, MIR_LAUNCH_JD, MIR_REENTRY_JD, mirOrbitAt, mirRecordEntry, mirWasInOrbit
} from './mirOrbit';
import { EARTH_EQUATORIAL_RADIUS_KM, EARTH_MU_KM3_S2 } from './physics/constants';

/** Julian date of a UTC calendar date, by the usual integer formula, to check the constants against. */
function julian(year: number, month: number, day: number, hours: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const dayNumber = day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  return dayNumber - 0.5 + hours / 24;
}

describe('Mir\'s years and orbit', () => {
  it('flew from 19 February 1986, 21:28:23 UTC, to 23 March 2001, 05:44 UTC', () => {
    expect(MIR_LAUNCH_JD).toBeCloseTo(julian(1986, 2, 19, 21 + 28 / 60 + 23 / 3600), 8);
    expect(MIR_REENTRY_JD).toBeCloseTo(julian(2001, 3, 23, 5 + 44 / 60), 8);
    // 5,510 days: fifteen years and a month.
    expect(MIR_REENTRY_JD - MIR_LAUNCH_JD).toBeCloseTo(5_510.344, 2);
    expect(mirWasInOrbit(MIR_LAUNCH_JD)).toBe(true);
    expect(mirWasInOrbit(MIR_LAUNCH_JD - 1e-6)).toBe(false);
    expect(mirWasInOrbit(julian(1996, 4, 26, 12))).toBe(true);
    expect(mirWasInOrbit(MIR_REENTRY_JD + 1e-6)).toBe(false);
    expect(mirWasInOrbit(julian(2026, 12, 26, 0))).toBe(false);
  });

  it('follows the published heights through its life', () => {
    // March 1986: 333 by 342 km. December 1989: 394 by 398 km. 1 January 2001: 299 by 320 km.
    const first = mirOrbitAt(julian(1986, 3, 15, 0));
    expect([first.perigeeKm, first.apogeeKm]).toEqual([333, 342]);
    const high = mirOrbitAt(julian(1989, 12, 15, 0));
    expect([high.perigeeKm, high.apogeeKm]).toEqual([394, 398]);
    const last = mirOrbitAt(julian(2001, 1, 1, 0));
    expect([last.perigeeKm, last.apogeeKm]).toEqual([299, 320]);
    // Between two published dates it lies between their heights; before the first and after the last it holds them.
    const between = mirOrbitAt(julian(1988, 8, 15, 0));
    expect(between.perigeeKm).toBeGreaterThan(344);
    expect(between.perigeeKm).toBeLessThan(394);
    expect(mirOrbitAt(MIR_LAUNCH_JD).perigeeKm).toBe(333);
    expect(mirOrbitAt(MIR_REENTRY_JD).apogeeKm).toBe(320);
    // Never outside the band it was kept in, 296 to 421 km.
    for (let jd = MIR_LAUNCH_JD; jd <= MIR_REENTRY_JD; jd += 30) {
      const orbit = mirOrbitAt(jd);
      expect(orbit.flown).toBe(true);
      expect(orbit.perigeeKm).toBeGreaterThanOrEqual(296);
      expect(orbit.apogeeKm).toBeLessThanOrEqual(421);
      expect(orbit.apogeeKm).toBeGreaterThanOrEqual(orbit.perigeeKm);
      expect(orbit.aKm * (1 - orbit.e) - EARTH_EQUATORIAL_RADIUS_KM).toBeCloseTo(orbit.perigeeKm, 9);
      expect(orbit.aKm * (1 + orbit.e) - EARTH_EQUATORIAL_RADIUS_KM).toBeCloseTo(orbit.apogeeKm, 9);
    }
  });

  it('has the period that is published for it, 91.9 minutes at its usual height', () => {
    const { aKm } = mirOrbitAt(julian(1996, 1, 1, 0));
    const periodMin = (2 * Math.PI * Math.sqrt(aKm ** 3 / EARTH_MU_KM3_S2)) / 60;
    expect(periodMin).toBeGreaterThan(91.5);
    expect(periodMin).toBeLessThan(92.7);
  });

  it('is shown on its 1996 orbit at any other date, and says it was not flying', () => {
    for (const jd of [julian(1969, 7, 20, 0), julian(2026, 12, 26, 0)]) {
      const orbit = mirOrbitAt(jd);
      expect(orbit.flown).toBe(false);
      expect([orbit.perigeeKm, orbit.apogeeKm]).toEqual([391, 396]);
    }
  });

  it('enters the catalogue as a labelled record that is drawn as Mir', () => {
    const entry = mirRecordEntry();
    expect(entry.id).toBe(MIR_ID);
    expect(entry.name).toMatch(/representative orbit/);
    expect(entry.iDeg).toBe(MIR_INCLINATION_DEG);
    expect(entry.frame).toBe('equatorial');
    expect(mirWasInOrbit(entry.epochJd)).toBe(true);
    const meanMotionRevDay = 86_400 / (2 * Math.PI * Math.sqrt(entry.aKm ** 3 / EARTH_MU_KM3_S2));
    expect(spacecraftModelFor({ name: entry.name, category: entry.category, meanMotionRevDay }).id).toBe('mir');
  });
});
