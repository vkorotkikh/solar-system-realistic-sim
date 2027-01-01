import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { courseMargin } from './courseSweep';
import { predictCourse } from './flightCourse';
import { MarsFlight, type Field } from './marsFlight';
import { arsia, ascraeus, kite, pavonis, scirocco } from './vehicles';

const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 42828.37362e9 };
const field = () => [mars];
const margin = courseMargin(mars.radius);

function sampledClearance(f: MarsFlight) {
  return Math.min(...f.trail.map(p => p.length())) - mars.radius;
}

it.each([
  { vehicle: arsia, burn: 80, coast: 0 },
  { vehicle: arsia, burn: 45, coast: 215 },
  { vehicle: pavonis, burn: 45, coast: 235 },
  { vehicle: ascraeus, burn: 45, coast: 215 },
  { vehicle: scirocco, burn: 45, coast: 185 },
  { vehicle: kite, burn: 45, coast: 335 },
])('recovers $vehicle.name after $burn s diving and $coast s coasting toward Mars', ({ vehicle, burn, coast }) => {
  const f = new MarsFlight(J2000_JD, field, vehicle);
  f.steer('inward');
  f.advance(180);
  f.demand = 5;
  f.advance(burn);
  f.demand = 0;
  f.advance(coast);

  const report = predictCourse(f, field)!;
  expect(report.hazard).toMatchObject({ kind: 'impact', body: { name: 'Mars' } });
  expect(report.alternative?.burn).toBeDefined();
  expect(report.alternative!.clearance).toBeGreaterThan(margin);
  f.flyRoute(report);
  expect(f.route).toBeDefined();
  f.advance(report.horizon);
  expect(f.impact).toBeNull();
  expect(f.route).toBeUndefined();
  expect(f.demand).toBe(0);
  const { speed, escapeSpeed, periapsisAltitude } = f.navigation;
  expect(speed).toBeLessThan(escapeSpeed);
  expect(periapsisAltitude).toBeGreaterThan(margin);
  expect(sampledClearance(f)).toBeGreaterThan(margin);

  // A highly elliptical recovery can take hours to return. Fly through the
  // next inbound-to-outbound crossing and check the actual closest pass.
  const limit = f.elapsed + DAY_SECONDS;
  while (!f.impact && f.elapsed < limit && f.position.dot(f.velocity) >= 0) f.advance(60);
  while (!f.impact && f.elapsed < limit && f.position.dot(f.velocity) < 0) f.advance(60);
  expect(f.impact).toBeNull();
  expect(f.elapsed).toBeLessThan(limit);
  expect(sampledClearance(f)).toBeGreaterThan(margin);
});

it.each([
  { altitude: 7_000_000, speed: 10_000, crossingX: 7_367_217 },
  { altitude: 60_000_000, speed: 50_000, crossingX: 48_388_928 },
])('avoids a visitor at $speed m/s without hitting Mars on coast', ({ altitude, speed, crossingX }) => {
  // Place the visitor on the inbound coast at +300 s. A short burn can
  // clear it but still hit Mars at +741 s or +1223 s respectively.
  const crossing: Field = jd => [mars, {
    name: 'Visitor', radius: 500, mu: 0, velocity: new Vector3(0, 0, 1000),
    centre: new Vector3(crossingX, 0, ((jd - J2000_JD) * DAY_SECONDS - 300) * 1000),
  }];
  const f = new MarsFlight(J2000_JD, crossing);
  f.position.set(mars.radius + altitude, 0, 0);
  f.velocity.set(-speed, 0, 0);
  f.steer('manual');

  const report = predictCourse(f, crossing)!;
  expect(report.hazard).toMatchObject({ kind: 'impact', body: { name: 'Visitor' } });
  f.flyRoute(report);
  expect(f.route).toBeDefined();
  f.advance(report.horizon);
  expect(predictCourse(f, crossing)).toMatchObject({ hazard: undefined, coastImpact: undefined });
  f.advance(3600 - report.horizon);
  expect(f.impact).toBeNull();
  expect(sampledClearance(f)).toBeGreaterThan(margin);
});

it('withholds a burn that dips below the guard between forecast samples', () => {
  const free = () => [{ ...mars, mu: 0 }];
  const f = new MarsFlight(J2000_JD, free);
  // Even a full burn after the 5 s ignition delay only halts the descent
  // at +12.5 s, halfway between two samples that both clear the guard.
  const speed = f.sustainedGravity * f.vehicle.standardGravity * 7.5;
  f.position.set(mars.radius + 67_500 + speed * (5 + 7.5 / 2), 0, 0);
  f.velocity.set(-speed, 0, 0);
  f.steer('manual');
  const report = predictCourse(f, free)!;
  expect(report.hazard?.kind).toBe('impact');
  expect(report.alternative).toBeUndefined();

  f.advance(5);
  f.demand = f.sustainedGravity;
  f.advance(7.5);
  expect(f.altitude).toBeCloseTo(67_500);
});
