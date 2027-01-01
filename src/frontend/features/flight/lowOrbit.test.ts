import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { SolarSystemModel } from '../../../sim/solarSystemModel';
import { MarsFlight, solarField } from './marsFlight';
import { orbitTarget } from './orbitTarget';

const catalog = createSolarSystemCatalog();
const field = solarField(new SolarSystemModel(catalog), new Map(catalog.bodies.map(b => [b.id, b])));

it.each([
  { name: 'Earth', g: 1 }, { name: 'Earth', g: 5 }, { name: 'Mars', g: 1 },
])('captures a 400 km $name orbit at $g g and coasts for one revolution', ({ name, g }) => {
  const f = new MarsFlight(J2000_JD, field);
  const target = f.navBody(name)!;
  const radius = target.radius + 400_000;
  const { normal } = orbitTarget(target);
  f.setCruiseG(g);
  f.startNavigation(name, 'orbit', undefined, true);
  expect(f.pilot?.orbit).toMatchObject({ low: true, radius });
  const deadline = name === 'Earth' ? 6 * DAY_SECONDS : 7200;
  for (let t = 600; t <= deadline && f.pilot?.active; t += 600) {
    f.advance(600);
    if (t === 18_000) expect(f.gravity).toBeCloseTo(g, 2);
  }
  expect(f.pilot).toMatchObject({ active: false, complete: true });
  expect(f.demand).toBe(0);
  expect(f.propellant).toBeGreaterThan(0);

  function relativePosition() {
    const body = f.navBody(name)!;
    const r = f.position.clone().sub(body.centre);
    const v = f.velocity.clone().sub(body.velocity);
    const prograde = normal.clone().cross(r).setLength(Math.sqrt(body.mu / radius));
    expect(f.impact).toBeNull();
    expect(Math.abs(r.length() - radius)).toBeLessThan(.001 * radius);
    expect(Math.abs(r.dot(normal))).toBeLessThan(.001 * radius);
    expect(v.distanceTo(prograde)).toBeLessThan(5);
    expect(f.navigation.periapsisAltitude).toBeGreaterThan(390_000);
    return r;
  }

  const inserted = relativePosition();
  const spent = f.spentDv;
  f.advance(2 * Math.PI * Math.sqrt(radius ** 3 / target.mu));
  expect(f.spentDv).toBe(spent);
  expect(relativePosition().distanceTo(inserted)).toBeLessThan(.001 * radius);
}, 30_000);

it('retains the low target on a date jump and restores stationary defaults on a new command', () => {
  const f = new MarsFlight(J2000_JD, field);
  f.startNavigation('Earth', 'orbit', undefined, true);
  f.advance(600);
  const earth = f.navBody('Earth')!;
  f.reanchor(J2000_JD + 30);
  expect(f.pilot?.target.centre.equals(earth.centre)).toBe(false);
  expect(f.pilot).toMatchObject({ active: true, orbit: { low: true, radius: earth.radius + 400_000 } });
  f.stopNavigation();
  f.startNavigation('Earth');
  expect(f.pilot?.orbit.label).toBe('Geostationary');
  f.stopNavigation();
  f.startNavigation('Mars');
  expect(f.pilot?.orbit.label).toBe('Areostationary');
});

it('finds the local planet on approach and in stationary orbit regardless of destination', () => {
  const f = new MarsFlight(J2000_JD, field);
  f.startNavigation('Earth');
  for (const name of ['Mars', 'Earth']) {
    const body = f.navBody(name)!;
    for (const range of [119e6, orbitTarget(body).radius]) {
      f.position.copy(body.centre).add(new Vector3(range, 0, 0));
      expect(f.localBody?.name).toBe(name);
    }
    f.position.copy(body.centre).add(new Vector3(121e6, 0, 0));
    expect(f.localBody).toBeUndefined();
  }
  const sun = f.navBody('Sun')!;
  f.position.copy(sun.centre).add(new Vector3(2 * sun.radius, 0, 0));
  expect(f.localBody).toBeUndefined();
});

it('chooses the closer surface when two planets share an approach zone', () => {
  const bodies = field(J2000_JD);
  const mars = bodies.find(b => b.name === 'Mars')!;
  const earth = { ...bodies.find(b => b.name === 'Earth')!, centre: new Vector3(100e6, 0, 0) };
  const f = new MarsFlight(J2000_JD, () => [mars, earth]);
  f.position.set(48e6, 0, 0);
  expect(f.localBody?.name).toBe('Mars');
  f.position.x = 49e6;
  expect(f.localBody?.name).toBe('Earth');
});

it('levels a descent over Earth in the current plane without transferring to the 400 km ring', () => {
  const f = new MarsFlight(J2000_JD, field);
  const earth = f.navBody('Earth')!;
  const r = earth.radius + 1_200_000;
  f.position.copy(earth.centre).add(new Vector3(r, 0, 0));
  f.velocity.copy(earth.velocity).add(new Vector3(-550, 0, Math.sqrt(earth.mu / r)));
  f.startNavigation(f.localBody!.name, 'level');
  expect(f.pilot?.target.name).toBe('Earth');
  f.advance(600);
  expect(f.pilot?.complete).toBe(true);
  expect(f.impact).toBeNull();
  const nav = f.navigation;
  expect(nav.periapsisAltitude).toBeGreaterThan(750_000);
  expect(Math.abs(nav.radialSpeed)).toBeLessThan(.02 * nav.circularSpeed);
  expect(Math.abs(nav.transverseSpeed - nav.circularSpeed)).toBeLessThan(.02 * nav.circularSpeed);
});
