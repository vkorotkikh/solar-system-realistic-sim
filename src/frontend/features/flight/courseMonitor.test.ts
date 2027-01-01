import { Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { courseMonitor, courseWarning } from './courseMonitor';
import { predictCourse } from './flightCourse';
import { MarsFlight } from './marsFlight';

const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 }];

it('paces expensive held burns while keeping command changes and hazard checks responsive', () => {
  const f = new MarsFlight(J2000_JD, field);
  const report = predictCourse(f, field)!;
  let now = 0, cost = 150;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
  try {
    const monitor = courseMonitor(() => {
      now += cost;
      return { ...report, mode: 'hold' };
    });
    const first = monitor.read(f, 0);
    f.advance(.2);
    expect(monitor.read(f, 200)).toBe(first);
    cost = 400;
    const slow = monitor.read(f, 750);
    expect(slow).not.toBe(first);
    f.advance(1);
    expect(monitor.read(f, 1749)).toBe(slow);
    expect(monitor.read(f, 1750)).not.toBe(slow);

    report.hazard = { kind: 'impact', time: 30, clearance: 0, body: report.reference };
    f.demand = 1;
    const warning = monitor.read(f, 1751);
    expect(warning?.hazard).toBeDefined();
    f.advance(.2);
    expect(monitor.read(f, 1951)).not.toBe(warning);
  } finally {
    clock.mockRestore();
  }
});

it('expires forecasts on queued manual turns, reanchors, new hulls and high warp', () => {
  const f = new MarsFlight(J2000_JD, field);
  f.position.set(f.marsRadius + 200_000, 0, 0);
  f.velocity.set(-500, 0, 0);
  f.steer('manual');
  const predict = vi.fn((flight: MarsFlight) => predictCourse(flight, field));
  const monitor = courseMonitor(predict);
  const forecast = monitor.read(f, 0);
  expect(forecast?.alternative).toBeDefined();
  expect(monitor.read(f, 500)).toBe(forecast);
  expect(predict).toHaveBeenCalledTimes(1);
  f.nudge(Math.PI / 36, 0);
  const queued = monitor.read(f, 501);
  expect(queued?.alternative?.burn).toBeDefined();
  expect(predict).toHaveBeenCalledTimes(2);
  // A second paused nudge changes the command while the hull remains still.
  f.nudge(Math.PI / 36, 0);
  expect(monitor.read(f, 501)).not.toBe(queued);
  expect(predict).toHaveBeenCalledTimes(3);
  f.reanchor(J2000_JD + 1);
  monitor.invalidate();
  monitor.read(f, 502);
  f.advance(25);
  monitor.read(f, 503);
  monitor.read(new MarsFlight(J2000_JD, field), 503);
  expect(predict).toHaveBeenCalledTimes(6);
  f.impact = 'Mars';
  expect(monitor.read(f, 510)).toBeNull();
});

it('does not read a moving countdown aloud on every update or round a near miss to contact', () => {
  const f = new MarsFlight(J2000_JD, field);
  const report = predictCourse(f, field)!;
  expect(courseWarning(report, 0)).toBeNull();
  report.hazard = { kind: 'proximity', clearance: .2, time: 27, body: report.reference };
  const note = courseWarning(report, 4)!;
  expect(note.title).toContain('23 s');
  expect(note.title).toContain('<1 m');
  expect(note.announcement).toBe(courseWarning(report, 7)!.announcement);
  expect(note.action).toBe('No clear alternative found');
});

it('updates escape advice after a drive fault or fuel change without advancing time', () => {
  const f = new MarsFlight(J2000_JD, field);
  f.position.set(f.marsRadius + 200_000, 0, 0);
  f.velocity.set(-500, 0, 0);
  const monitor = courseMonitor(flight => predictCourse(flight, field));
  const note = () => courseWarning(monitor.read(f, 0)!, 0)!;
  expect(note().action).toContain('Escape');
  f.thermal.nozzle.temperature = 1600;
  expect(note().action).toBe('Drive too hot');
  expect(note().announcement).toContain('Drive too hot');
  f.thermal.nozzle.temperature = 300;
  f.propellant = 1;
  expect(note().action).not.toContain('Escape');
  f.refillPropellant();
  expect(note().action).toContain('Escape');
  f.propellant = 0;
  expect(note().action).toBe('No propellant');
});

it('alerts the pilot to a new obstacle on an accepted route after a calendar jump', () => {
  const jump = J2000_JD + 1;
  // A crossing at +5 s, precisely at ignition on the head-on drill.
  const moving = (jd: number) => [...field(), {
    name: 'Visitor', radius: 250, mu: 0, velocity: new Vector3(0, 0, 1000),
    centre: new Vector3(3_389_500 + 197_500, 0, 1000 * ((jd - jump) * DAY_SECONDS - 5)),
  }];
  const f = new MarsFlight(J2000_JD, moving);
  f.position.set(f.marsRadius + 200_000, 0, 0);
  f.velocity.set(-500, 0, 0);
  const monitor = courseMonitor(flight => predictCourse(flight, moving));
  f.flyRoute(monitor.read(f, 0)!);
  expect(monitor.read(f, 0)?.mode).toBe('route');
  f.reanchor(jump);
  const warning = courseWarning(monitor.read(f, 0)!, 0)!;
  expect(warning.title).toContain('Visitor · Impact on route');
  expect(warning.action).toContain('Route at risk');
  expect(f.route).toBeDefined();
});
