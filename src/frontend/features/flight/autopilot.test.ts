import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD, julianDateFromUnixMs, utcJulianDateToTdb } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { MarsFlight, ship, solarField } from './marsFlight';

const catalog = createSolarSystemCatalog();
const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));
const tilt = 23.439291 * Math.PI / 180;
const pole = new Vector3(0, Math.sin(tilt), Math.cos(tilt));
const spin = 2 * Math.PI / 86_164; // radians per second, one turn per sidereal day

// Measure Earth's motion independently of the flight director's velocity and orbit target.
function earthAt(jd: number) {
  const earth = (date: number) => field(date).find(body => body.name === 'Earth')!;
  const span = 60 / DAY_SECONDS;
  const velocity = earth(jd + span).centre.sub(earth(jd - span).centre).divideScalar(120);
  return { ...earth(jd), velocity };
}

function expectGeostationary(f: MarsFlight, epoch: number) {
  const earth = earthAt(epoch + f.elapsed / DAY_SECONDS);
  const position = f.position.clone().sub(earth.centre);
  const velocity = f.velocity.clone().sub(earth.velocity);
  const radius = Math.cbrt(earth.mu / spin ** 2);
  const corotation = pole.clone().cross(position).multiplyScalar(spin);
  expect(Math.abs(position.length() - radius)).toBeLessThan(.001 * radius);
  expect(Math.abs(position.dot(pole))).toBeLessThan(.001 * radius);
  expect(velocity.distanceTo(corotation)).toBeLessThan(5);
  return position;
}

describe('Arsia autopilot in the solar system', () => {
  it('turns and brakes on a Mars–Earth transfer, then coasts in a geostationary orbit', () => {
    const epoch = utcJulianDateToTdb(julianDateFromUnixMs(Date.UTC(2026, 11, 19)));
    const f = new MarsFlight(epoch, field);
    f.startNavigation('Earth');
    let accelerating = false, braking = false;
    for (let t = 1800; t <= 6 * DAY_SECONDS && f.pilot?.active; t += 1800) {
      f.advanceTo(epoch + t / DAY_SECONDS);
      const relative = f.velocity.clone().sub(f.pilot.target.velocity);
      if (f.gravity && relative.length() > 500_000) {
        const alongTrack = f.bow.dot(relative.normalize());
        if (alongTrack > .9) accelerating = true;
        if (accelerating && alongTrack < -.9) braking = true;
      }
    }
    expect(f.impact).toBeNull();
    expect(braking).toBe(true);
    expect(f.pilot).toMatchObject({ active: false, complete: true });
    expect(f.water).toBeGreaterThan(0);
    expect(f.water).toBeLessThan(ship.waterKg);
    expect(f.rcsWater).toBeGreaterThan(0);
    expect(f.demand).toBe(0);
    const inserted = expectGeostationary(f, epoch);

    const spent = f.spentDv;
    const coast = 6 * 3600;
    f.advance(coast);
    expect(f.impact).toBeNull();
    expect(f.spentDv).toBe(spent);
    const after = expectGeostationary(f, epoch);
    // Stay over the same rotating longitude through a quarter of Earth's turn.
    expect(after.distanceTo(inserted.applyAxisAngle(pole, spin * coast))).toBeLessThan(40_000);
  }, 30_000);

  it('replans after manual control while receding from Earth above escape speed', () => {
    const f = new MarsFlight(J2000_JD, field);
    const earth = earthAt(J2000_JD);
    f.position.copy(earth.centre).add(new Vector3(125e6, -54e6, 70e6));
    f.velocity.copy(earth.velocity).add(new Vector3(50e3, -9e3, 21e3));
    f.startNavigation('Earth');
    f.advance(300);
    expect(f.gravity).toBeGreaterThan(0);

    f.nudge(.1, -.2);
    expect(f.pilot).toMatchObject({ active: false, complete: false });
    expect(f.demand).toBe(0);
    const spent = f.spentDv;
    f.advance(600);
    expect(f.spentDv).toBe(spent);
    const position = f.position.clone();
    const velocity = f.velocity.clone();
    f.startNavigation('Earth');
    expect(f.position).toEqual(position);
    expect(f.velocity).toEqual(velocity);
    expect(f.pilot?.active).toBe(true);
    f.advance(12 * 3600);
    expect(f.impact).toBeNull();
    expect(f.pilot).toMatchObject({ active: false, complete: true });
    expectGeostationary(f, J2000_JD);
  }, 15_000);
});
