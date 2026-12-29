import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { predictCourse } from './flightCourse';
import { MarsFlight, solarField } from './marsFlight';

const catalog = createSolarSystemCatalog();
const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));

function expectMarsStrike(f: MarsFlight, checkpoint: number) {
  const start = f.elapsed;
  const course = predictCourse(f, field)!;
  const sample = course.path.find(p => p.time >= checkpoint)!;
  f.advance(sample.time);
  const error = sample.position.distanceTo(f.position);
  f.advance(course.horizon - sample.time);

  expect(f.impact).toBe('Mars');
  expect(course.hazard).toMatchObject({ kind: 'impact', body: { name: 'Mars' } });
  expect(Math.abs(course.hazard!.time - (f.elapsed - start))).toBeLessThan(.1);
  expect(error).toBeLessThan(100);
}

describe('held burn replay against MarsFlight', () => {
  it('warns of a Mars strike when thrust starts midway through a manual turn', () => {
    const f = new MarsFlight(J2000_JD, field);
    f.nudge(Math.PI / 2, 0);
    f.advance(60);
    expect(f.turnRemaining).toBeGreaterThan(.5);
    f.demand = 5;
    expectMarsStrike(f, 120);
  });

  it('keeps tracking the changing inward direction after alignment', () => {
    const f = new MarsFlight(J2000_JD, field);
    f.steer('inward');
    f.advance(160);
    expect(f.turnRemaining).toBeLessThan(.01);
    f.demand = 5;
    expectMarsStrike(f, 180);
  });

  it('clears the strike warning on a powered outward turn', () => {
    const f = new MarsFlight(J2000_JD, field);
    f.steer('inward');
    f.advance(160);
    f.demand = 5;
    expect(predictCourse(f, field)?.hazard?.kind).toBe('impact');
    f.steer('outward');
    const course = predictCourse(f, field)!;
    f.advance(course.horizon);
    expect(f.impact).toBeNull();
    expect(course.hazard).toBeUndefined();
    expect(course.path.at(-1)!.position.distanceTo(f.position)).toBeLessThan(100);
  });
});
