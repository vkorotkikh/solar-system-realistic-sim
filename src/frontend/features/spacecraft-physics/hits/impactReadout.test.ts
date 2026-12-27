import { describe, expect, it } from 'vitest';
import { SHIELDS } from '../hull/shields';
import { shieldDamage } from '../impact/damage';
import type { Strike } from '../impact/strikes';
import { cabinReadout, duration, millimetres, riskReadout, strikeReadout } from './impactReadout';

const strikeOf = (diameterCm: number): Strike => {
  const impact = { diameterCm, speedKmS: 10, densityGcm3: 2.8, angleRad: 0 };
  return {
    element: 0, zoneId: 'z', compartmentId: 'c', pointM: [0, 0, 0], travel: [-1, 0, 0], impact,
    damage: shieldDamage(SHIELDS['iss-nasa-stuffed'], impact), impulseNs: [-3, 4, 0], angularImpulseNms: [0, 0, 0]
  };
};

describe('the words of the impact panel', () => {
  it('says whether the shield held, layer by layer', () => {
    const held = strikeReadout(strikeOf(1), SHIELDS['iss-nasa-stuffed'], 'Destiny', [0, 0, 1e-5]);
    expect(held.headline).toBe('Destiny held. A 10 mm particle at 10 km/s went through the outer plate and was stopped behind it.');
    expect(held.bumper).toMatch(/^Holed, \d+ mm across$/);
    expect(held.wall).toBe('Still whole');
    expect(held.push).toBe('5 N·s · 0.01 mm/s');
    const beaten = strikeReadout(strikeOf(3), SHIELDS['iss-nasa-stuffed'], 'Destiny', [0, 0, 0]);
    expect(beaten.headline).toBe('Destiny is holed. A 30 mm particle at 10 km/s went through its shield.');
    expect(beaten.wall).toMatch(/^Holed, about \d+ mm across$/);
    const dust = strikeReadout(strikeOf(0.02), SHIELDS['iss-nasa-stuffed'], 'Destiny', [0, 0, 0]);
    expect(dust.headline).toBe('Destiny held. A 0.2 mm particle at 10 km/s did not get through the outer plate.');
    expect(dust.wall).toBe('Untouched');
  });

  it('gives pressures, holes and the crew\'s time in plain units', () => {
    const calm = {
      name: 'Destiny', hits: 0, hitsInAll: 2, openHoles: 0, patched: 0, sealedOff: false,
      pressurePa: 101_325, pressureFallPaS: 0, reserveTimeS: Infinity
    };
    expect(cabinReadout(calm)).toEqual({
      hits: '0 here · 2 in all', holes: '0 open', pressure: '760 mmHg', falling: 'Not falling', reserve: 'No limit: it holds its air'
    });
    const leaking = cabinReadout({ ...calm, openHoles: 1, patched: 2, pressureFallPaS: 133.322 / 36, reserveTimeS: 0 });
    expect(leaking).toMatchObject({ holes: '1 open · 2 patched', falling: '100 mmHg an hour', reserve: 'Past it: the crew must leave' });
  });

  it('rounds sizes, times and odds to what they are worth', () => {
    expect(millimetres(0.05)).toBe('0.5 mm');
    expect(millimetres(1.504)).toBe('15 mm');
    expect([42, 1_800, 13_600, 864_000, 1e9].map(duration)).toEqual(['42 s', '30 minutes', '3.8 hours', '10 days', 'More than two years']);
    expect(riskReadout(2.44e-4)).toBe('One beaten shield in about 4,100 years');
    expect(riskReadout(null)).toBe('Not given for this craft alone');
  });
});
