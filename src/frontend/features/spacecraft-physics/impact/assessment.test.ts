import { describe, expect, it } from 'vitest';
import { HullBuilder, type Hull } from '../hull/hull';
import { annulus, dome, tube } from '../hull/primitives';
import { SHIELDS, type Shield } from '../hull/shields';
import { assess, assessHull, chanceOfNone, elementRates, exposure } from './assessment';
import { meteoroidPopulation, populationFluxPerM2Yr } from './environment';
import { Range, campaign } from './strikes';
import { deepSpaceThreat, lowEarthOrbitThreat } from './threat';

const orbit = {
  altitudeKm: 415, inclinationDeg: 51.6, year: 2026.98, solarFluxF107: 130,
  ram: [1, 0, 0] as const, nadir: [0, 0, 1] as const, skyDirections: 120
};

/** A ball: its zones are which way it faces along the flight direction. */
function ball(shield: Shield = SHIELDS['light-whipple'], extra?: (builder: HullBuilder) => void): Hull {
  const builder = new HullBuilder('ball', 'Ball', 'test', 1)
    .compartment({ id: 'cabin', name: 'Cabin', kind: 'cabin', volumeM3: 33.5, volume: { evidence: 'assumed', source: 'test' } })
    .shield(shield);
  for (const id of ['front', 'side', 'back']) builder.zone({ id, name: id, compartmentId: 'cabin', shieldId: shield.id });
  for (const facing of [1, -1]) {
    builder.wall(dome([0, 0, 0], [facing, 0, 0], 2, 2, 24, 8), (normal) => (normal[0] > 0.7 ? 'front' : normal[0] < -0.7 ? 'back' : 'side'));
  }
  extra?.(builder);
  return builder.build();
}

describe('how often a hull is hit', () => {
  it('hits a ball in deep space as often as a tumbling plate of its area', () => {
    const risk = assessHull(ball(), deepSpaceThreat({ skyDirections: 120 }), { countFromCm: 0.01 });
    const area = risk.zones.reduce((sum, zone) => sum + zone.areaM2, 0);
    const flux = populationFluxPerM2Yr(meteoroidPopulation(), 0.01);
    expect(risk.impactsPerYr / (area * flux)).toBeCloseTo(1, 1);
  });

  it('hits a ball with debris as often as the model\'s tumbling plate, and from ahead', () => {
    const threat = lowEarthOrbitThreat(orbit);
    const shares = threat.beams.filter((beam) => beam.population === 0).reduce((sum, beam) => sum + beam.share, 0);
    expect(shares).toBeCloseTo(1, 9);
    const hull = ball();
    const risk = assessHull(hull, { ...threat, beams: threat.beams.filter((beam) => beam.population === 0) }, { countFromCm: 0.1 });
    const area = risk.zones.reduce((sum, zone) => sum + zone.areaM2, 0);
    expect(risk.impactsPerYr / (area * populationFluxPerM2Yr(threat.populations[0], 0.1))).toBeCloseTo(1, 1);
    const [front, , back] = risk.zones;
    expect(front.impactsPerYr).toBeGreaterThan(20 * back.impactsPerYr);
    expect(front.defeatsPerYr).toBeGreaterThan(0);
  });

  it('keeps the Earth between a low orbit and part of the meteoroids', () => {
    const { beams } = lowEarthOrbitThreat(orbit);
    const share = beams.filter((beam) => beam.population === 1).reduce((sum, beam) => sum + beam.share, 0);
    // About 0.66 of the sky is open at 415 km; the spacecraft's own speed adds a little.
    expect(share).toBeGreaterThan(0.62);
    expect(share).toBeLessThan(0.8);
  });

  it('spares what stands behind something else', () => {
    const threat = lowEarthOrbitThreat(orbit);
    const open = assessHull(ball(), threat);
    const covered = assessHull(ball(SHIELDS['light-whipple'], (builder) => {
      builder.blocker(annulus([3, 0, 0], [1, 0, 0], 12));
      builder.blocker(annulus([3, 0, 0], [-1, 0, 0], 12));
    }), threat);
    expect(covered.zones[0].impactsPerYr).toBeLessThan(0.2 * open.zones[0].impactsPerYr);
    // Its back still sees all but what comes in low past the plate.
    expect(covered.zones[2].impactsPerYr / open.zones[2].impactsPerYr).toBeGreaterThan(0.85);
  });

  it('beats a stronger shield less often', () => {
    const threat = lowEarthOrbitThreat(orbit);
    const rates = (['light-whipple', 'iss-us-whipple', 'iss-nasa-stuffed'] as const).map((id) => assessHull(ball(SHIELDS[id]), threat).defeatsPerYr);
    expect(rates[1]).toBeLessThan(rates[0] / 5);
    expect(rates[2]).toBeLessThan(rates[1]);
    expect(chanceOfNone(0.0211, 10)).toBeCloseTo(0.81, 2);
  });
});

describe('drawing strikes', () => {
  const hull = ball();
  const threat = lowEarthOrbitThreat(orbit);
  const seen = exposure(hull, threat);
  const rates = elementRates(hull, threat, seen, 0.1);
  const risk = assess(hull, threat, seen, rates);
  const years = 3_000 / risk.impactsPerYr;

  it('lands as many, in the same places, and beats the shield as often as the rates say', () => {
    const strikes = campaign(hull, threat, seen, rates, { years, seed: 7 });
    const within = (count: number, expected: number): void => {
      expect(Math.abs(count - expected)).toBeLessThan(4 * Math.sqrt(expected) + 1);
    };
    within(strikes.length, 3_000);
    for (const zone of risk.zones) within(strikes.filter((strike) => strike.zoneId === zone.zoneId).length, zone.impactsPerYr * years);
    within(strikes.filter((strike) => strike.damage.wall === 'holed').length, risk.defeatsPerYr * years);
    for (const strike of strikes) {
      expect(strike.impact.diameterCm).toBeGreaterThanOrEqual(0.1);
      expect(Math.hypot(...strike.pointM)).toBeGreaterThan(1.9);
      expect(strike.impact.angleRad).toBeLessThan(Math.PI / 2);
    }
  });

  it('repeats itself for the same seed and refuses a run too long to hold', () => {
    const one = campaign(hull, threat, seen, rates, { years: years / 100, seed: 5 });
    expect(campaign(hull, threat, seen, rates, { years: years / 100, seed: 5 })).toEqual(one);
    expect(() => campaign(hull, threat, seen, rates, { years, maxStrikes: 100 })).toThrow();
  });

  it('hits what is aimed at, square on or not at all', () => {
    const range = new Range(hull);
    const particle = { diameterCm: 1, speedKmS: 10, densityGcm3: 2.8, travel: [-1, 0, 0] as const };
    const strike = range.fireAt([0, 0, 0], particle);
    expect(strike?.zoneId).toBe('front');
    expect(strike?.damage.wall).toBe('holed');
    expect(range.fireAt([0, 5, 0], particle)).toBeNull();
    const shaded = new Range(ball(SHIELDS['light-whipple'], (builder) => builder.blocker(tube([4, 0, 0], [5, 0, 0], 1).concat(annulus([5, 0, 0], [1, 0, 0], 1)))));
    expect(shaded.fireAt([0, 0, 0], particle)).toBeNull();
  });
});
