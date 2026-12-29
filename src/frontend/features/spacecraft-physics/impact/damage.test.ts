import { describe, expect, it } from 'vitest';
import { SHIELDS } from '../hull/shields';
import type { Impact } from './ballisticLimit';
import { impulseNs, shieldDamage, thinPlateHoleCm } from './damage';

const hit = (diameterCm: number, speedKmS = 10, deg = 0): Impact => ({ diameterCm, speedKmS, angleRad: (deg * Math.PI) / 180, densityGcm3: 2.8 });

describe('what a hit does to a layered wall', () => {
  const shield = SHIELDS['iss-nasa-stuffed'];

  it('goes from a mark on the bumper to a hole in the wall as the particle grows', () => {
    const steps = [0.01, 0.2, 1, 2].map((d) => shieldDamage(shield, hit(d)));
    expect(steps.map((step) => step.wall)).toEqual(['untouched', 'cratered', 'cratered', 'holed']);
    expect(steps[0].bumper?.holed).toBe(false);
    expect(steps[2].bumper?.holed).toBe(true);
    expect(steps[2].wallHoleCm).toBeNull();
    expect(steps[3].wallHoleCm).toBeGreaterThan(2);
  });

  it('leaves a bumper hole wider than the particle', () => {
    // 1 cm at 7 km/s through 2 mm: 0.45 × 7 × 0.2^(2/3) + 0.9 = 1.98 cm.
    expect(thinPlateHoleCm(0.2, hit(1, 7))).toBeCloseTo(1.977, 2);
  });

  it('counts a hit at the limit as a hole, and one just under as a wall that held', () => {
    const { limitCm } = shieldDamage(shield, hit(1));
    expect(shieldDamage(shield, hit(limitCm * 1.001)).wall).toBe('holed');
    expect(shieldDamage(shield, hit(limitCm * 0.999)).wall).toBe('cratered');
  });
});

describe('the push of a hit', () => {
  it('is the particle\'s momentum when it goes through and more when it is stopped', () => {
    const impact = hit(1.27, 7);
    const own = impulseNs(impact, true);
    // 3.00 g at 7 km/s.
    expect(own).toBeCloseTo((Math.PI / 6) * 2.8 * 1.27 ** 3 * 7, 6);
    // Walker et al. 2013: 0.179 × 7 + 0.895 = 2.15 for this sphere.
    expect(impulseNs(impact, false) / own).toBeCloseTo(2.15, 1);
  });
});
