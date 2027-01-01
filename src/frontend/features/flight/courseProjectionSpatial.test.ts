import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import { projectCourse, type ScopePoint } from './courseProjection';
import { predictCourse } from './flightCourse';
import { MarsFlight } from './marsFlight';

const reference = { name: 'Moon', centre: new Vector3(), velocity: new Vector3(), radius: 10_000 };

it('preserves distance and signed depth across an inclined orbit and a normal burn', () => {
  const start = { time: 0, position: new Vector3(-30_000, 0, 0) };
  const coast = { time: 100, position: new Vector3(-20_000, 3000, 4000) };
  const normal = new Vector3().crossVectors(start.position, coast.position).normalize();
  const burn = { time: 100, position: coast.position.clone().addScaledVector(normal, 5000) };
  const chart = projectCourse({
    reference, elapsed: 0, horizon: 100, mode: 'coast', path: [start, coast],
    alternative: { action: 'Burn normal', direction: normal, clearance: 10_000, path: [start, burn] },
  }, new Vector3(100, 30, 40))!;
  const { body, path, alternative, scale, tilt } = chart;
  expect(tilt).toBeGreaterThan(0);
  expect(tilt).toBeLessThan(1);
  expect(scale * reference.radius).toBeCloseTo(body.radius, 8);
  // Undo SVG's downward Y axis before checking the direction of orbital angular momentum.
  const offset = (p: ScopePoint) => new Vector3(p.x - body.x, body.y - p.y, p.depth);
  const axis = offset(path[0]).cross(offset(path[1])).normalize();
  const diversion = offset(alternative[1]).sub(offset(path[1]));
  expect(diversion.dot(axis)).toBeCloseTo(5000 * scale, 8);
  for (const [point, sample] of [[path[0], start], [path[1], coast], [alternative[1], burn]] as const) {
    expect(offset(point).length()).toBeCloseTo(sample.position.length() * scale, 8);
    expect(point.depth).toBeCloseTo(chart.depth(sample.position) * scale, 8);
  }
  // On the plane, samples lower on screen are closer to the viewer.
  for (const point of path) {
    expect(point.depth * tilt).toBeCloseTo((point.y - body.y) * Math.sqrt(1 - tilt ** 2), 8);
  }
  expect(alternative[1].baseY).toBeCloseTo(path[1].y, 8);
  expect(Math.abs(diversion.z)).toBeCloseTo(5000 * scale * tilt, 8);
});

it('keeps a ship stationary above the pole when the orbital plane is undefined', () => {
  const path = [0, 600].map(time => ({ time, position: new Vector3(0, 0, 15_000) }));
  const chart = projectCourse({ reference, elapsed: 0, horizon: 600, mode: 'hold', path }, new Vector3())!;
  const [start, end] = chart.path;
  expect(end).toEqual({ ...start, time: 600 });
  expect(Math.hypot(start.x - chart.body.x, start.y - chart.body.y, start.depth))
    .toBeCloseTo(1.5 * chart.body.radius, 8);
});

it('shows a three-dimensional descent and a distinct escape in the paused Mars drill', () => {
  const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 42828.37362e9 }];
  const flight = new MarsFlight(J2000_JD, field);
  flight.steer('inward');
  flight.advance(180);
  flight.demand = 5;
  flight.advance(45);
  flight.demand = 0;
  const report = predictCourse(flight, field)!;
  expect(report.hazard?.kind).toBe('impact');
  const { body, path, alternative } = projectCourse(report, flight.velocity)!;
  const start = path[0], impact = path.at(-1)!;
  expect(body.offscale).toBe(false);
  expect(Math.hypot(impact.x - body.x, impact.y - body.y, impact.depth)).toBeCloseTo(body.radius, 3);
  expect(Math.abs(impact.depth - start.depth)).toBeGreaterThan(1);
  expect(Math.hypot(impact.x - start.x, impact.y - start.y)).toBeGreaterThan(32);
  // Reserve five units for the warning marker and keep the descent on the near hemisphere.
  const visible = ({ x, y, depth }: ScopePoint) => depth > 0 && x > 10 && x < 238 && y > 31 && y < 121;
  expect(path.every(visible)).toBe(true);
  expect(impact.x).toBeGreaterThan(start.x);
  expect(alternative.some(p => p.time > impact.time && visible(p))).toBe(true);
  expect(Math.min(...alternative.map(p => Math.hypot(p.x - impact.x, p.y - impact.y)))).toBeGreaterThan(8);
});

it('keeps the camera on the same side when a hazard appears, clears or becomes a route', () => {
  const planet = { ...reference, name: 'Mars', radius: 3_389_500 };
  const velocity = new Vector3(-1000, 3000, 0);
  const normal = new Vector3(0, 0, 1);
  let previous: Vector3 | undefined;
  for (let i = 0; i <= 260; i++) {
    const start = new Vector3(planet.radius * (1.01 + i / 100), 0, 0);
    const path = [0, 60].map(time => ({ time, position: start.clone().addScaledVector(velocity, time) }));
    const coast = { reference: planet, path, elapsed: 0, horizon: 60, mode: 'coast' as const };
    const hazard = { body: planet, kind: 'impact' as const, time: 60, clearance: 0 };
    const safe = projectCourse(coast, velocity)!;
    const warning = projectCourse({ ...coast, hazard }, velocity)!;
    const route = projectCourse({ ...coast, mode: 'route' }, velocity)!;
    expect(warning.path).toEqual(safe.path);
    expect(route.path).toEqual(safe.path);
    expect(safe.depth(normal)).toBeGreaterThan(0);
    const x = new Vector3(1, 0, 0);
    const projected = safe.direction(x);
    const ray = new Vector3(projected.x, projected.y, safe.depth(x));
    if (previous) expect(previous.angleTo(ray)).toBeLessThan(.03);
    previous = ray;
  }
});
