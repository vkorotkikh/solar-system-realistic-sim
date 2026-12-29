import { Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { J2000_JD } from '../../../constants';
import { courseMonitor, courseWarning } from './courseMonitor';
import { predictCourse } from './flightCourse';
import { MarsFlight } from './marsFlight';

const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 }];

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
