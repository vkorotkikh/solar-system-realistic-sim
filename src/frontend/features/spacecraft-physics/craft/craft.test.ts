import { describe, expect, it } from 'vitest';
import { internationalSpaceStation } from '../../satellites/models/stations/iss';
import { zoneAreasM2 } from '../hull/hull';
import { assessHull, type HullRisk } from '../impact/assessment';
import { Range } from '../impact/strikes';
import { deepSpaceThreat, lowEarthOrbitThreat } from '../impact/threat';
import { SpacecraftCondition } from '../spacecraftCondition';
import { motionChange } from '../spacecraftMotion';
import { HEAVY_LAYOUT, droverHeavyHull } from './droverHeavy';
import { ISS_MODULES, ISS_ORBIT, ISS_PRESSURISED_VOLUME_M3, issHull, nasaRiskPerYr } from './internationalSpaceStation';

/** A whole-spacecraft assessment takes seconds; these use coarse pieces and few directions. */
const SLOW_MS = 60_000;
const perCompartment = (risk: HullRisk, id: string): number => (
  risk.zones.filter((zone) => zone.compartmentId === id).reduce((sum, zone) => sum + zone.defeatsPerYr, 0)
);

describe('the International Space Station', () => {
  const hull = issHull(undefined, 3);
  const range = new Range(hull);
  /** A 1 cm piece of debris from ahead. */
  const debris = { diameterCm: 1, speedKmS: 10, densityGcm3: 2.8, travel: [-1, 0, 0] as const };

  it('has a compartment for every module and craft, and the published volume in all', () => {
    expect(hull.compartments.map((entry) => entry.name)).toEqual(expect.arrayContaining([
      ...ISS_MODULES.map((rule) => rule.name), 'Crew-13 Dragon', 'Cygnus XL', 'Soyuz MS-29', 'Progress 95', 'Progress 96', 'Progress 97'
    ]));
    const modules = new Set(ISS_MODULES.map((rule) => rule.id));
    const volume = hull.compartments.filter((entry) => modules.has(entry.id)).reduce((sum, entry) => sum + entry.volumeM3, 0);
    expect(Math.abs(volume / ISS_PRESSURISED_VOLUME_M3 - 1)).toBeLessThan(0.01);
  });

  it('puts the stuffed shield on the front and sides and the plain one aft and toward the Earth', () => {
    const shieldOf = (side: string): string[] => hull.zones.filter((zone) => zone.id.startsWith(`destiny/${side}/`)).map((zone) => zone.shieldId);
    expect(shieldOf('starboard')).toEqual(['iss-nasa-stuffed']);
    expect(shieldOf('nadir')).toEqual(['iss-us-whipple']);
    expect(shieldOf('aft')).toEqual(['iss-us-whipple']);
    // Kibo's front shield wraps 150 degrees: over the front and part of the top and bottom.
    const kibo = hull.zones.filter((zone) => zone.compartmentId === 'kibo' && zone.id.includes('/nadir/')).map((zone) => zone.shieldId);
    expect(new Set(kibo)).toEqual(new Set(['iss-jaxa-stuffed', 'iss-jaxa-whipple']));
  });

  it('stops a particle on Columbus\'s front that goes through a Dragon', () => {
    const columbus = range.fireAt([14.6, 6, 0], debris);
    expect(columbus?.compartmentId).toBe('columbus');
    expect(columbus?.damage.wall).toBe('cratered');
    const dragon = range.fireAt([14.6, 0, -8.1], debris);
    expect(dragon?.compartmentId).toBe('dragon');
    expect(dragon?.damage.wall).toBe('holed');
  });

  it('leaks from the holed module, and shutting its hatches saves the rest', () => {
    const condition = new SpacecraftCondition(hull);
    const strike = range.fireAt([-26.5, 0, 0], { ...debris, travel: [0, 1, 0] });
    expect(strike?.compartmentId).toBe('zvezda');
    condition.take(strike!);
    const shared = condition.reserveTimeS('destiny');
    expect(condition.reserveTimeS('zvezda')).toBeCloseTo(shared, 6);
    condition.advance(600);
    const before = condition.compartment('destiny').pressurePa!;
    expect(before).toBeLessThan(101_325);
    condition.sealOff('zvezda');
    expect(condition.reserveTimeS('destiny')).toBe(Infinity);
    expect(condition.reserveTimeS('zvezda')).toBeLessThan(shared / 5);
    condition.advance(600);
    expect(condition.compartment('destiny').pressurePa).toBeCloseTo(before, 6);
    expect(condition.compartment('zvezda').pressurePa!).toBeLessThan(before);
    // The jet leaves to port, where the hole is, and pushes the station to starboard.
    expect(condition.leakPush().forceN[1]).toBeGreaterThan(0);
  });

  it('is barely moved by one hit', () => {
    const strike = range.fireAt([14.6, 6, 0], debris)!;
    const change = motionChange(hull, strike.impulseNs, strike.angularImpulseNms);
    // 1.5 g at 10 km/s, about doubled by what is thrown back, on 420 tonnes.
    expect(-change.velocityMS[0]).toBeGreaterThan(1.466e-3 * 1e4 / 419_725);
    expect(-change.velocityMS[0]).toBeLessThan(4 * 1.466e-3 * 1e4 / 419_725);
    expect(Math.hypot(...change.rateRadS)).toBeLessThan(1e-5);
  });

  it('runs its greatest risk in the visiting craft and the Russian segment, and its total sits between NASA\'s old and new assessments', () => {
    const risk = assessHull(hull, lowEarthOrbitThreat({ ...ISS_ORBIT, skyDirections: 60 }), { countFromCm: 0.1 });
    const station = ISS_MODULES.reduce((sum, rule) => sum + perCompartment(risk, rule.id), 0);
    const russian = ['zarya', 'zvezda', 'nauka', 'prichal', 'poisk', 'rassvet'].reduce((sum, id) => sum + perCompartment(risk, id), 0);
    expect(russian / station).toBeGreaterThan(0.7);
    expect(perCompartment(risk, 'destiny')).toBeLessThan(perCompartment(risk, 'zvezda') / 20);
    // 1997: 0.55 chance of no penetration in ten years for the whole station, 0.60 for the Russian segment alone.
    const tenYears = Math.exp(-10 * station);
    expect(tenYears).toBeGreaterThan(0.4);
    expect(tenYears).toBeLessThan(0.8);
    // 2025, with newer debris counts: about a third of this model's rate. Kibo's two parts share one row there.
    const nasa = ISS_MODULES.filter((rule) => rule.id !== 'kibo-logistics').reduce((sum, rule) => sum + nasaRiskPerYr(rule.id)!, 0);
    expect(station / nasa).toBeGreaterThan(1);
    expect(station / nasa).toBeLessThan(4);
  }, SLOW_MS);

  it('takes another line-up of visitors', () => {
    const empty = issHull(internationalSpaceStation([]), 3);
    expect(empty.compartments).toHaveLength(ISS_MODULES.length);
  });
});

describe('Drover Heavy', () => {
  const hull = droverHeavyHull({ maxEdgeM: 6 });
  const range = new Range(hull);
  const pebble = { diameterCm: 0.4, speedKmS: 20, densityGcm3: 1, travel: [0, 0, -1] as const };

  it('is built at the stations of its design, both sides alike', () => {
    expect(hull.compartments.map((entry) => entry.id)).toEqual([
      'tank-1', 'tank-2', 'tank-3', 'tank-4', 'tank-5', 'tank-6', 'living', 'working', 'haven', 'node-a', 'node-b', 'crew-lander', 'freight-lander'
    ]);
    const areas = zoneAreasM2(hull);
    const area = (id: string): number => hull.zones.reduce((sum, zone, k) => sum + (zone.compartmentId === id ? areas[k] : 0), 0);
    expect(area('living')).toBeCloseTo(area('working'), 6);
    expect(area('tank-1') / (2 * Math.PI * HEAVY_LAYOUT.tankBumperRadiusM * HEAVY_LAYOUT.tankBarrelM)).toBeCloseTo(1, 2);
  });

  it('holds a particle at the sleeve doors that goes through a bare crew hull', () => {
    const door = range.fireAt([0, 6, 300], pebble);
    expect(door?.compartmentId).toBe('crew-lander');
    expect(door?.damage.wall).toBe('cratered');
    const steel = range.fireAt([0, 6, 265], { ...pebble, travel: [0, -1, 0] });
    expect(steel?.zoneId).toBe('living/heavy-steel-hull/+y');
    expect(steel?.damage.wall).toBe('holed');
  });

  it('leaves its forward faces open when the landers are away', () => {
    const bare = droverHeavyHull({ landers: [], maxEdgeM: 6 });
    expect(bare.compartments.some((entry) => entry.id === 'crew-lander')).toBe(false);
    expect(new Range(bare).fireAt([0, 6, 290], pebble)?.zoneId).toBe('living/heavy-front-face/forward');
  });

  it('runs most of its risk in the bare steel hulls', () => {
    const risk = assessHull(hull, deepSpaceThreat({ skyDirections: 60 }), { countFromCm: 0.1 });
    expect((perCompartment(risk, 'living') + perCompartment(risk, 'working')) / risk.defeatsPerYr).toBeGreaterThan(0.7);
    expect(perCompartment(risk, 'haven')).toBeLessThan(perCompartment(risk, 'living') / 500);
  }, SLOW_MS);

  it('says so when asked for a motion it has no mass properties for', () => {
    expect(() => motionChange(hull, [1, 0, 0], [0, 0, 0])).toThrow();
  });
});
