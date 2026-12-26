import { describe, expect, it } from 'vitest';
import { WALL_METALS } from '../hull/materials';
import { LIGHT_STUFFED, SHIELDS, ZARYA_HONEYCOMB, arealDensityKgM2, type SingleWall } from '../hull/shields';
import { WALL_FACTOR, ballisticLimitCm, craterDepthCm, singleWallLimitCm } from './ballisticLimit';

const aluminium = 2.796;
const at = (speedKmS: number, deg: number, densityGcm3 = aluminium) => ({ speedKmS, angleRad: (deg * Math.PI) / 180, densityGcm3 });

describe('shield limits against NASA figures', () => {
  // "Diameter to fail" for aluminium spheres, cm: Christiansen et al., NTRS 20090032052. That column is
  // NASA's own evaluation of the 1993 and 1995 equations, so it checks how they are coded, not nature.
  it.each([
    ['iss-nasa-stuffed', 6.8, 0, 1.35], ['iss-nasa-stuffed', 6.8, 45, 1.50], ['iss-nasa-stuffed', 4.4, 45, 1.20],
    ['iss-us-whipple', 6.8, 0, 0.84], ['iss-us-whipple', 6.8, 45, 0.69], ['iss-us-whipple', 4.5, 45, 0.56]
  ] as const)('%s at %s km/s and %s degrees fails at about %s cm', (id, speed, deg, published) => {
    expect(Math.abs(ballisticLimitCm(SHIELDS[id], at(speed, deg)) / published - 1)).toBeLessThan(0.05);
  });

  it('gives each station shield its published 1.3 cm sphere at 7 km/s, square on', () => {
    for (const id of ['iss-nasa-stuffed', 'iss-jaxa-stuffed', 'iss-esa-stuffed'] as const) {
      const limit = ballisticLimitCm(SHIELDS[id], at(7, 0));
      expect(limit).toBeGreaterThan(1.3);
      expect(limit).toBeLessThan(1.5);
    }
  });

  it('is on the safe side of the Columbus tests, by up to a third at 3 km/s', () => {
    // Thoma, Wicklein and Schneider 2005: 1.35 cm at 3 km/s and 1.5 cm at 7 km/s.
    const slow = ballisticLimitCm(SHIELDS['iss-esa-stuffed'], at(3, 0)) / 1.35;
    const fast = ballisticLimitCm(SHIELDS['iss-esa-stuffed'], at(7, 0)) / 1.5;
    expect(slow).toBeGreaterThan(0.67);
    expect(slow).toBeLessThan(1);
    expect(fast).toBeGreaterThan(0.9);
    expect(fast).toBeLessThan(1);
  });

  it('overrates every shield against steel, as the tests with steel spheres found', () => {
    // Gun tests from the same paper: 0.71 cm (stuffed) and 0.32 cm (plain) steel spheres fail at 6.8 and 6.7 km/s.
    const steel = 7.8;
    expect(ballisticLimitCm(SHIELDS['iss-nasa-stuffed'], at(6.8, 0, steel)) / 0.71).toBeGreaterThan(1.2);
    expect(ballisticLimitCm(SHIELDS['iss-us-whipple'], at(6.7, 0, steel)) / 0.32).toBeGreaterThan(1.5);
  });

  it('passes a rated shield through its rating', () => {
    expect(ballisticLimitCm(LIGHT_STUFFED, at(7, 0))).toBeCloseTo(0.9, 6);
    expect(ballisticLimitCm(ZARYA_HONEYCOMB, at(6.9, 0))).toBeCloseTo(0.75, 6);
  });

  it('joins its speed ranges without a jump', () => {
    for (const shield of [SHIELDS['iss-nasa-stuffed'], SHIELDS['iss-us-whipple']]) {
      for (const deg of [0, 30, 60]) {
        for (let v = 1; v < 20; v += 0.01) {
          const step = ballisticLimitCm(shield, at(v + 0.01, deg)) / ballisticLimitCm(shield, at(v, deg));
          expect(Math.abs(step - 1)).toBeLessThan(0.02);
        }
      }
    }
  });
});

describe('a single wall', () => {
  const wall: SingleWall = {
    kind: 'single-wall', id: 'w', name: 'w', wall: { metal: 'Al 6061-T6', thicknessCm: 0.5 }, evidence: 'assumed', source: 'test'
  };

  it('fails where the crater reaches the published share of its thickness', () => {
    for (const failure of ['perforation', 'detachedSpall', 'attachedSpall'] as const) {
      const limit = singleWallLimitCm(wall.wall, at(7, 0), failure);
      const depth = craterDepthCm(WALL_METALS['Al 6061-T6'], { ...at(7, 0), diameterCm: limit });
      expect(depth * WALL_FACTOR[failure]).toBeCloseTo(0.5, 9);
    }
  });

  it('needs many times the mass of a stuffed shield for the same particle', () => {
    // NASA's own comparison: a stuffed shield of 4.5 lb/ft² does the work of 29.1 lb/ft² of solid aluminium, 6.5 times.
    const stuffed = SHIELDS['iss-nasa-stuffed'];
    const target = ballisticLimitCm(stuffed, at(7, 0));
    const depth = craterDepthCm(WALL_METALS['Al 6061-T6'], { ...at(7, 0), diameterCm: target });
    const ratio = (depth * WALL_FACTOR.detachedSpall * 27) / arealDensityKgM2(stuffed);
    expect(ratio).toBeGreaterThan(5);
    expect(ratio).toBeLessThan(8);
  });
});
