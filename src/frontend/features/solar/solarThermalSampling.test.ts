import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import type { ThermalEvent } from './solarThermalClient';
import { sampleThermalEvent } from './solarThermalSampling';

const event: ThermalEvent = {
  event_id: 'ar-003@2451540',
  start_jd_tdb: J2000_JD,
  duration_s: 200,
  energy_j: 2e21,
  negative: [1, 0, 0],
  positive: [0.96, 0.28, 0],
  rotation_rad_day: 0.25,
  samples: [
    { age_s: 0, temperature_k: 1e6, thermal_excess_j: 0, xray_w: 2, euv_w: 40 },
    { age_s: 112.5, temperature_k: 3e6, thermal_excess_j: 1e21, xray_w: 10, euv_w: 60 },
    { age_s: 200, temperature_k: 4e6, thermal_excess_j: 1.5e21, xray_w: 50, euv_w: 80 },
    { age_s: 412.5, temperature_k: 1e6, thermal_excess_j: 0, xray_w: 2, euv_w: 40 },
  ],
};

const at = (age: number) => event.start_jd_tdb + age / DAY_SECONDS;

describe('solar eruption samples at TDB emission time', () => {
  it('returns every knot exactly, including the peak and final cooling sample', () => {
    for (const knot of event.samples) {
      const sample = sampleThermalEvent(event, at(knot.age_s));
      expect(sample).toEqual(knot);
      expect(sample).not.toBe(knot);
    }
  });

  it('interpolates the supplied region quantities independently on uneven intervals', () => {
    // These dates are exactly representable at J2000, 3/4 and 1/4 into their intervals.
    expect(sampleThermalEvent(event, at(84.375))).toEqual({
      age_s: 84.375, temperature_k: 2.5e6, thermal_excess_j: 7.5e20, xray_w: 8, euv_w: 55,
    });
    expect(sampleThermalEvent(event, at(253.125))).toEqual({
      age_s: 253.125, temperature_k: 3.25e6, thermal_excess_j: 1.125e21, xray_w: 38, euv_w: 70,
    });
  });

  it('never extrapolates, even one representable date outside the curve', () => {
    const step = 2 ** -31; // spacing of double-precision Julian dates near J2000, in days
    expect(sampleThermalEvent(event, at(0) - step)).toBeNull();
    expect(sampleThermalEvent(event, at(0) + step)?.thermal_excess_j).toBeGreaterThan(0);
    expect(sampleThermalEvent(event, at(412.5) - step)?.thermal_excess_j).toBeGreaterThan(0);
    expect(sampleThermalEvent(event, at(412.5) + step)).toBeNull();
    for (const jd of [NaN, Infinity, -Infinity]) expect(sampleThermalEvent(event, jd)).toBeNull();
  });

  it('preserves a final knot that rounds past its age when converted back to seconds', () => {
    const short = { ...event, samples: [event.samples[0], event.samples[2]] };
    expect((at(200) - event.start_jd_tdb) * DAY_SECONDS).toBeGreaterThan(200);
    expect(sampleThermalEvent(short, at(200))).toEqual(event.samples[2]);
    expect(sampleThermalEvent(short, at(200.001))).toBeNull();
  });

  it('keeps the supplied residual heat when only a three-day tail overlaps the window', () => {
    const end = 2_447_892.5;
    const tail = { age_s: 3 * DAY_SECONDS, temperature_k: 1_000_200, thermal_excess_j: 1e17, xray_w: 2, euv_w: 39 };
    const prior = {
      ...event, event_id: 'ar-003@2447884.5', start_jd_tdb: end - 3,
      samples: [...event.samples.slice(0, 3), tail],
    };
    expect(sampleThermalEvent(prior, end)).toEqual(tail);
    expect(sampleThermalEvent(prior, end + 1 / DAY_SECONDS)).toBeNull();
  });

  it('gives the same result on pause, reverse and seek across a skipped pulse', () => {
    const before = structuredClone(event);
    const dates = [-1, 4.25, 79.8, 200, 335, 900].map(at);
    const samples = dates.map(jd => sampleThermalEvent(event, jd));
    expect(sampleThermalEvent(event, dates[1])).toEqual(samples[1]);
    expect(sampleThermalEvent(event, dates[1])).toEqual(samples[1]);
    expect(dates.reverse().map(jd => sampleThermalEvent(event, jd))).toEqual(samples.reverse());
    expect(event).toEqual(before);
  });
});
