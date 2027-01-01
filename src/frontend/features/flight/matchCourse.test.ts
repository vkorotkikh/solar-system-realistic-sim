import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { MarsFlight } from './marsFlight';

// Remove gravity to isolate the velocity change from the ship's turn and burn.
const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 };

function coasting() {
  const f = new MarsFlight(J2000_JD, () => [mars]);
  f.velocity.set(0, 500, 0);
  return f;
}

function expectMatch(f: MarsFlight, velocity: Vector3) {
  f.advance(600);
  expect(f.impact).toBeNull();
  expect(f.pilot).toMatchObject({ mode: 'vector', active: false, complete: true });
  expect(f.demand).toBe(0);
  expect(f.velocity.distanceTo(velocity)).toBeLessThanOrEqual(.25);
}

describe('Match course', () => {
  it('turns before burning to change planes by 90° at the original speed', () => {
    const f = coasting();
    f.steer('normal');
    f.startCourseMatch();
    expect(f.pilot).toMatchObject({ mode: 'vector', active: true, target: { name: 'Mars' } });
    f.advance(10);
    expect(f.spentDv).toBe(0);
    expect(f.velocity).toEqual(new Vector3(0, 500, 0));

    expectMatch(f, new Vector3(0, 0, 500));
    expect(f.bow.angleTo(f.velocity)).toBeLessThan(.001);
    // Both the old transverse velocity and the new normal component cost impulse.
    expect(f.spentDv).toBeGreaterThan(Math.hypot(500, 500) - .25);
  });

  it('captures a pending oblique aim and applies the requested speed in m/s', () => {
    const f = coasting();
    f.nudge(.4, .3);
    const requested = f.aim.clone().multiplyScalar(850);
    f.startCourseMatch(850);
    expectMatch(f, requested);
  });

  it.each([0, 850])('changes speed on the current course to %i m/s', speed => {
    const f = coasting();
    f.steer('prograde');
    f.startCourseMatch(speed);
    expectMatch(f, new Vector3(0, speed, 0));
  });

  it('reverses the velocity at the original speed', () => {
    const f = coasting();
    f.steer('retrograde');
    f.startCourseMatch();
    expectMatch(f, new Vector3(0, -500, 0));
  });

  it('preserves speed relative to the selected moving planet', () => {
    const velocity = new Vector3(0, 1000, 0);
    const f = new MarsFlight(J2000_JD, jd => [mars, {
      name: 'Earth', radius: 6_371_000, mu: 3.986e14, velocity,
      centre: new Vector3(-1.5e11, 0, 0).addScaledVector(velocity, (jd - J2000_JD) * DAY_SECONDS),
    }]);
    f.velocity.set(0, 1500, 0);
    f.startNavigation('Earth', 'brake');
    f.steer('normal');
    f.startCourseMatch();
    expect(f.pilot?.target.name).toBe('Earth');
    expectMatch(f, new Vector3(0, 1000, 500));
  });

  it('ignores invalid speed requests without changing the current controls', () => {
    const f = coasting();
    f.steer('normal');
    f.demand = 1;
    const aim = f.aim.clone();
    for (const speed of [-1, NaN, Infinity]) f.startCourseMatch(speed);
    expect(f.pilot).toBeNull();
    expect(f.aim).toEqual(aim);
    expect(f.demand).toBe(1);
  });

  it('cuts an active burn on cancellation and stays on manual coast', () => {
    const f = coasting();
    f.steer('normal');
    f.startCourseMatch();
    for (let i = 0; i < 300 && !f.spentDv; i++) f.advance(1);
    expect(f.gravity).toBeGreaterThan(0);
    const spent = f.spentDv;
    f.stopNavigation();
    expect(f.pilot).toMatchObject({ active: false, complete: false });
    expect(f.heading).toBe('manual');
    expect(f.demand).toBe(0);
    f.advance(300);
    expect(f.spentDv).toBe(spent);
  });
});
