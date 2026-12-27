import { describe, expect, it } from 'vitest';
import { internationalSpaceStation } from '../../satellites/models/stations/iss';
import { impactCraftFor } from '../craft/impactCraft';
import { ISS_MODULES, nasaRiskPerYr } from '../craft/internationalSpaceStation';
import { ImpactBench, type Shot } from './impactBench';

const station = internationalSpaceStation();
const craft = impactCraftFor(station)!;
/** A 1 cm piece of aluminium debris from starboard. */
const debris = (moduleId: string): Shot => ({ moduleId, from: 'starboard', diameterCm: 1, speedKmS: 10, densityGcm3: 2.8 });

describe('firing at the station from the panel', () => {
  // One bench, so that its hull is built once; each test clears it first.
  const bench = new ImpactBench(craft, station);

  it('lists the modules and the craft docked to them without building the hull', () => {
    const names = new ImpactBench(craft, station).modules.map((entry) => entry.name);
    expect(names).toHaveLength(ISS_MODULES.length + 6);
    expect(names).toContain('Zvezda');
    expect(names).toContain('Soyuz MS-29');
  });

  it('hits the module it was told to, on a wall that faces the particle', () => {
    bench.clear();
    for (const id of ['destiny', 'columbus', 'zvezda', 'dragon']) {
      const strike = bench.fire(debris(id))!;
      expect(strike.compartmentId).toBe(id);
      expect(bench.normalOf(strike)[1]).toBeGreaterThan(0);
    }
    expect(bench.figures('destiny').hitsInAll).toBe(4);
  });

  it('says a module is hidden when other parts stand in the way', () => {
    bench.clear();
    // Destiny is joined to Harmony ahead of it.
    expect(bench.fire({ ...debris('destiny'), from: 'forward' })).toBeNull();
    expect(bench.strikes).toHaveLength(0);
  });

  it('holes the lighter shield and not the stuffed one', () => {
    bench.clear();
    expect(bench.fire(debris('destiny'))!.damage.wall).toBe('cratered');
    expect(bench.advance(3_600)).toBeNull();
    expect(bench.fire(debris('zvezda'))!.damage.wall).toBe('holed');
    expect(bench.leaksAt(bench.last!)).toBe(true);
  });

  it('leaks with the clock, pushes the station away from the hole, and stops when patched', () => {
    bench.clear();
    bench.fire(debris('zvezda'));
    const before = bench.figures('zvezda');
    const push = bench.advance(600)!;
    expect(push.velocityMS[1]).toBeLessThan(0);
    const after = bench.figures('zvezda');
    // Its fall at the start, over ten minutes; the fall slows as the air thins.
    const lost = before.pressurePa - after.pressurePa;
    expect(lost).toBeLessThan(before.pressureFallPaS * 600);
    expect(lost).toBeGreaterThan(before.pressureFallPaS * 600 * 0.95);
    bench.patch('zvezda');
    expect(bench.advance(600)).toBeNull();
    const held = bench.figures('zvezda');
    expect(held.pressurePa).toBeCloseTo(after.pressurePa, 6);
    expect(held).toMatchObject({ openHoles: 0, patched: 1, pressureFallPaS: 0, reserveTimeS: Infinity });
  });

  it('keeps a leak behind shut hatches, and evens the air out when they open again', () => {
    bench.clear();
    bench.fire(debris('zvezda'));
    bench.sealOff('zvezda', true);
    bench.advance(1_800);
    const whole = bench.figures('destiny').pressurePa;
    const low = bench.figures('zvezda').pressurePa;
    expect(low).toBeLessThan(whole);
    bench.patch('zvezda');
    bench.sealOff('zvezda', false);
    const joined = bench.figures('destiny').pressurePa;
    expect(joined).toBeLessThan(whole);
    expect(joined).toBeGreaterThan(low);
    expect(bench.figures('zvezda').pressurePa).toBeCloseTo(joined, 6);
  });
});

describe('NASA\'s published risk for each module', () => {
  it('has a figure for every module of the station and none for a visiting craft', () => {
    for (const { id } of ISS_MODULES) expect(nasaRiskPerYr(id)).toBeGreaterThan(0);
    expect(nasaRiskPerYr('dragon')).toBeNull();
  });

  it('puts Zvezda first, at about one beaten shield in 120 years', () => {
    const worst = [...ISS_MODULES].sort((a, b) => nasaRiskPerYr(b.id)! - nasaRiskPerYr(a.id)!)[0];
    expect(worst.id).toBe('zvezda');
    expect(1 / nasaRiskPerYr('zvezda')!).toBeCloseTo(121.7, 1);
  });
});
