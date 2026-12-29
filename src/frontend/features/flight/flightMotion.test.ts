import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { flightMotion } from './flightMotion';
import { MarsFlight } from './marsFlight';

function approach() {
  const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 4.28284e13 };
  // At 10,000 km from this body's centre, a circular orbit needs exactly 7,000 m/s.
  const body = { name: 'Visitor', radius: 6_000_000, mu: 4.9e14,
    centre: new Vector3(1e11, -2e11, 1e9), velocity: new Vector3(32_000, -4_000, 900) };
  const f = new MarsFlight(J2000_JD, () => [mars, body]);
  f.position.set(6e6, 8e6, 0).add(body.centre);
  f.velocity.set(-180, -240, -6_600).add(body.velocity);
  return { f, body };
}

it('uses the live moving hazard despite an old forecast and active navigation to Mars', () => {
  const { f, body } = approach();
  const report = { name: body.name, radius: body.radius, centre: new Vector3(), velocity: new Vector3() };
  f.startNavigation('Mars');
  expect(f.pilot?.active).toBe(true);
  f.thermal.limited = true;
  const snapshot = () => structuredClone({ body, report, position: f.position, velocity: f.velocity,
    elapsed: f.elapsed, pilot: f.pilot, aim: f.aim, bow: f.bow, attitude: f.attitude,
    heading: f.heading, demand: f.demand, thermal: f.thermal, propellant: f.propellant });
  const before = snapshot();
  const motion = flightMotion(f, report);
  expect(motion.velocity).toEqual(new Vector3(-180, -240, -6_600));
  expect(motion.radial).toBeCloseTo(-300);
  expect(motion.across).toBeCloseTo(6_600);
  expect(motion.circular).toBeCloseTo(7_000);
  expect(motion.tangent!.distanceTo(new Vector3(0, 0, -1))).toBeLessThan(1e-12);
  // A 500 m/s impulse cancels 300 m/s of descent and adds 400 m/s along track.
  const corrected = motion.velocity.addScaledVector(motion.level!, 500);
  expect(corrected.distanceTo(new Vector3(0, 0, -7_000))).toBeLessThan(1e-9);
  expect(snapshot()).toEqual(before);
});

it('slows excess transverse speed while cancelling ascent, then stops giving a turn cue', () => {
  const { f, body } = approach();
  f.velocity.set(180, 240, -7_400).add(body.velocity);
  const motion = flightMotion(f, body);
  expect(motion.radial).toBeCloseTo(300);
  expect(motion.across).toBeCloseTo(7_400);
  f.velocity.addScaledVector(motion.level!, 500);
  expect(f.velocity.distanceTo(new Vector3(0, 0, -7_000).add(body.velocity))).toBeLessThan(1e-9);
  expect(flightMotion(f, body).level).toBeNull();
});

it('does not invent an orbital plane for a radial fall or co-moving ship', () => {
  const { f, body } = approach();
  for (const radial of [-5_000, 0]) {
    f.velocity.set(.6 * radial, .8 * radial, 0).add(body.velocity);
    const motion = flightMotion(f, body);
    expect(motion.radial).toBeCloseTo(radial);
    expect(motion.across).toBeCloseTo(0);
    expect(motion.tangent).toBeNull();
    expect(motion.level).toBeNull();
  }
  f.position.copy(body.centre);
  expect(flightMotion(f, body)).toMatchObject({ radial: 0, across: 0, circular: null, tangent: null, level: null });
});

it.each(['Visitor', 'Beacon'])('keeps speeds without orbital advice for a massless body or missing reference (%s)', name => {
  const { f, body } = approach();
  body.mu = 0;
  const reference = { name, centre: body.centre, velocity: body.velocity, radius: body.radius };
  const motion = flightMotion(f, reference);
  expect(motion.radial).toBeCloseTo(-300);
  expect(motion.across).toBeCloseTo(6_600);
  expect(motion.circular).toBeNull();
  expect(motion.level).toBeNull();
});
