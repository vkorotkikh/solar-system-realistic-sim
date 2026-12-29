import { Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { MarsFlight } from './marsFlight';
import { hullMotion, pilotTelemetry } from './pilotTelemetry';

const mars = { name: 'Mars', centre: new Vector3(), velocity: new Vector3(), radius: 3_389_500, mu: 42828.37362e9 };
const earth = { name: 'Earth', centre: new Vector3(160e9, 0, 0), velocity: new Vector3(0, 30100, 0),
  radius: 6_371_000, mu: 3.986e14 };

it('measures the actual angle between motion and bow through a brake flip', () => {
  const f = new MarsFlight(J2000_JD, () => [mars, earth]);
  f.position.set(mars.radius + 400e3, 0, 0);
  f.velocity.set(-3000, 4000, 0);
  f.bow.copy(f.velocity).normalize();
  f.aim.negate();
  expect(pilotTelemetry(f, mars)).toMatchObject({
    local: true, distance: { amount: '400.0', unit: 'km' }, speed: { amount: '5.000', unit: 'km/s' },
    drift: '0.0°', lateral: '0.0 m/s', trend: 'CLOSING', rate: '3.000 km/s', crossing: '4.000 km/s',
    momentum: (f.mass * 5000).toExponential(2) + ' kg·m/s',
  });
  f.bow.negate();
  expect(pilotTelemetry(f, mars)).toMatchObject({ drift: '180.0°', lateral: '0.0 m/s' });
});

it('uses target range in transit and suppresses direction at relative rest', () => {
  const f = new MarsFlight(J2000_JD, () => [mars, earth]);
  f.position.set(10e9, 0, 0);
  f.velocity.copy(earth.velocity);
  expect(pilotTelemetry(f, earth)).toMatchObject({ frame: 'EARTH', local: false, drift: '—',
    distance: { amount: '150.0', unit: 'Gm' }, trend: 'STEADY', crossing: '0.0 m/s' });
  f.position.copy(earth.centre).add(new Vector3(0, earth.radius + 600e3, 0));
  f.velocity.y += 50;
  expect(pilotTelemetry(f, earth)).toMatchObject({ local: true, trend: 'RECEDING', rate: '50.0 m/s',
    distance: { amount: '600.0', unit: 'km' } });
});

it('reports forward, starboard and up relative to the rotating hull', () => {
  const v = new Vector3(-4, 7, 15);
  expect(hullMotion(v, new Quaternion())).toEqual({ forward: 15, starboard: 4, up: 7 });
  const flip = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
  const rates = hullMotion(v, flip);
  expect(rates.forward).toBeCloseTo(-15);
  expect(rates.starboard).toBeCloseTo(-4);
  expect(rates.up).toBeCloseTo(7);
  expect(v.toArray()).toEqual([-4, 7, 15]);
});
