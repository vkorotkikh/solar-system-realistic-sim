import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { predictCourse } from './flightCourse';
import { MarsFlight, PARKING_ALTITUDE_M, ship, solarField, type Field } from './marsFlight';

const catalog = createSolarSystemCatalog();
const solar = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
const mars = { name: 'Mars', centre: new Vector3(), mu: 0, radius: 3_389_500 };
const free = () => [mars];

describe('flight course forecast', () => {
  it('follows the live parking orbit for ten simulated minutes without a false alert', () => {
    const f = new MarsFlight(J2000_JD, solar);
    const course = predictCourse(f, solar)!;
    expect(course).toMatchObject({ mode: 'coast', elapsed: 0, horizon: 600, reference: { name: 'Mars' } });
    expect(course.hazard).toBeUndefined();
    expect(course.alternative).toBeUndefined();
    expect(course.path[0]).toMatchObject({ time: 0, position: f.position, referenceCentre: new Vector3() });
    expect(course.path[0].position).not.toBe(f.position);
    const end = course.path.at(-1)!;
    expect(end.time).toBe(course.horizon);
    f.advance(course.horizon);
    expect(end.position.distanceTo(f.position)).toBeLessThan(10);
  });

  it('leaves an active Earth transfer and all live instrument readings intact', () => {
    const f = new MarsFlight(J2000_JD, solar);
    f.startNavigation('Earth');
    f.advance(300);
    const pilot = f.pilot!;
    expect(pilot.active).toBe(true);
    // Even reading the live axial thrust can reset the thermal limiter flag.
    f.thermal.limited = true;
    const snapshot = () => structuredClone({
      position: f.position, velocity: f.velocity, trail: f.trail, elapsed: f.elapsed, pilot: f.pilot,
      attitude: f.attitude, bow: f.bow, aim: f.aim, heading: f.heading, demand: f.demand,
      propellant: f.propellant, thermal: f.thermal, spentDv: f.spentDv, impact: f.impact,
    });
    const before = snapshot();
    const course = predictCourse(f, solar)!;
    expect(f.pilot).toBe(pilot);
    expect(snapshot()).toEqual(before);
    expect(course.elapsed).toBe(300);
    expect(course.reference.name).toBe('Earth');
    expect(course.reference.centre.distanceTo(pilot.target.centre)).toBeLessThan(1);
    expect(course.reference.velocity.distanceTo(pilot.target.velocity)).toBeLessThan(.01);
    const end = course.path.at(-1)!;
    const earth = solar(J2000_JD + (course.elapsed + end.time) / DAY_SECONDS).find(s => s.name === 'Earth')!;
    expect(end.referenceCentre!.distanceTo(earth.centre)).toBeLessThan(5);
  });

  it('stops applying held thrust when the fuel runs out between samples', () => {
    const f = new MarsFlight(J2000_JD, free);
    f.steer('manual');
    f.propellant = 50;
    f.demand = .38;
    const course = predictCourse(f, free)!;
    expect(course.mode).toBe('hold');
    f.advance(course.horizon);
    expect(f.propellant).toBe(0);
    expect(course.path.at(-1)!.position.distanceTo(f.position)).toBeLessThan(.01);
  });

  it('predicts the Mars strike astern once the shoulder brakes open', () => {
    const f = new MarsFlight(J2000_JD, solar);
    f.steer('outward');
    f.advance(160);
    f.setBrakes(true);
    expect(predictCourse(f, solar)).toMatchObject({
      mode: 'hold', hazard: { kind: 'impact', body: { name: 'Mars' } },
    });
    f.advance(ship.brakes.travelSeconds);
    const course = predictCourse(f, solar)!;
    expect(course.mode).toBe('hold');
    expect(course.hazard).toMatchObject({ kind: 'impact', body: { name: 'Mars' } });
    expect(f.brakesSelected).toBe(true);
    f.advance(course.horizon);
    expect(f.impact).toBe('Mars');
    expect(Math.abs(f.elapsed - course.elapsed - course.hazard!.time)).toBeLessThan(1);
  });

  it('resamples after a calendar jump and catches a crossing between steps on the Z axis', () => {
    const jump = J2000_JD + 20;
    const field: Field = jd => [mars, {
      name: 'Visitor', radius: 250, mu: 0, velocity: new Vector3(0, 0, 1000),
      centre: new Vector3(mars.radius + PARKING_ALTITUDE_M, 0, 1000 * ((jd - jump) * DAY_SECONDS - 122.5)),
    }];
    const f = new MarsFlight(J2000_JD, field);
    f.advance(45);
    const prior = predictCourse(f, field)!;
    expect(prior.hazard).toBeUndefined();
    f.reanchor(jump);
    const course = predictCourse(f, field)!;
    expect(course.elapsed).toBe(prior.elapsed);
    expect(course.hazard).toMatchObject({ kind: 'impact', body: { name: 'Visitor' }, clearance: 0 });
    expect(course.hazard!.time).toBeCloseTo(122.25, 3);
    expect(course.reference.centre.z).toBeCloseTo(-122_500);
    const end = course.path.at(-1)!;
    expect(end.time).toBeCloseTo(course.hazard!.time, 6);
    expect(end.referenceCentre!.z).toBeCloseTo(-250);
    f.advance(10);
    const next = predictCourse(f, field)!;
    expect(next.hazard!.time).toBeCloseTo(112.25, 3);
    f.advance(course.horizon);
    expect(f.impact).toBe('Visitor');
    expect(f.elapsed - next.elapsed).toBeCloseTo(next.hazard!.time, 3);
    expect(predictCourse(f, field)).toBeNull();
  });

  it('rejects a jump that contradicts reported motion but accepts position-only samples', () => {
    const moving = (velocity?: Vector3): Field => jd => [mars, {
      name: 'Visitor', radius: 250, mu: 0, velocity,
      centre: new Vector3(1e9, (jd - J2000_JD) * DAY_SECONDS * 5000, 0),
    }];
    const f = new MarsFlight(J2000_JD, moving());
    expect(predictCourse(f, moving(new Vector3()))).toBeNull();
    expect(predictCourse(f, moving())).not.toBeNull();
  });

  it('withholds the forecast when future ephemerides fail or contain invalid positions', () => {
    const f = new MarsFlight(J2000_JD, free);
    expect(predictCourse(f, jd => {
      if (jd > J2000_JD) throw new Error('Outside ephemeris coverage');
      return free();
    })).toBeNull();
    expect(predictCourse(f, () => [{ ...mars, centre: new Vector3(0, 0, NaN) }])).toBeNull();
  });
});
