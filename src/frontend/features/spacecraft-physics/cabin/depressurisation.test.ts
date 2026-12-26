import { describe, expect, it } from 'vitest';
import { MINIMUM_CABIN_PRESSURE_PA, PA_PER_MMHG, leak } from './depressurisation';

describe('air leaving through a hole', () => {
  it('leaks at the rate choked flow gives', () => {
    // The textbook figure for air: ṁ = 0.0404 p A / sqrt(T).
    const result = leak({ holeDiameterM: 0.01, volumeM3: 1_000, pressurePa: 101_325, temperatureK: 295 });
    expect(result.massFlowKgS / ((0.0404 * 101_325 * (Math.PI / 4) * 1e-4) / Math.sqrt(295))).toBeCloseTo(1, 2);
  });

  it('falls between the two leak rates reported for the 2018 Soyuz hole', () => {
    // A hole of about 2 mm: about 0.8 mmHg an hour at first and about 4 at its worst (NASASpaceflight, 2018-08-30).
    const { pressureFallPaS } = leak({ holeDiameterM: 0.002, volumeM3: 1_005 });
    const mmHgPerHour = (pressureFallPaS * 3600) / PA_PER_MMHG;
    expect(mmHgPerHour).toBeGreaterThan(0.8);
    expect(mmHgPerHour).toBeLessThan(4);
  });

  it('falls exponentially, and reserve time is the crew\'s own formula', () => {
    const result = leak({ holeDiameterM: 0.02, volumeM3: 900 });
    const time = result.timeToPressureS(MINIMUM_CABIN_PRESSURE_PA);
    expect(result.pressureAtPa(time)).toBeCloseTo(MINIMUM_CABIN_PRESSURE_PA, 3);
    // T = p / (dp/dt) × ln(p / p_min).
    expect((101_325 / result.pressureFallPaS) * Math.log(101_325 / MINIMUM_CABIN_PRESSURE_PA)).toBeCloseTo(time, 6);
  });

  it('empties faster through a bigger hole and slower from a bigger cabin', () => {
    const small = leak({ holeDiameterM: 0.01, volumeM3: 100 }).timeConstantS;
    expect(leak({ holeDiameterM: 0.02, volumeM3: 100 }).timeConstantS).toBeCloseTo(small / 4, 6);
    expect(leak({ holeDiameterM: 0.01, volumeM3: 300 }).timeConstantS).toBeCloseTo(small * 3, 6);
  });
});
