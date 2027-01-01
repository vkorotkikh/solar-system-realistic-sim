import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import poles from '../../../../scripts/fixtures/planetary-poles-iau-j2000.json';
import { AU_M, DAY_SECONDS, G_SI } from '../../../constants';
import { PLANETS, SUN } from '../../../data/planets';
import type { NavBody } from './guidance';
import { orbitTarget } from './orbitTarget';

function body(id: string): NavBody {
  const planet = PLANETS.find(p => p.id === id)!;
  return {
    name: planet.name, radius: planet.radiusKm * 1000, mu: planet.massKg * G_SI,
    centre: new Vector3(), velocity: new Vector3(),
  };
}

describe('Orbit insertion targets', () => {
  it.each(['mercury', 'venus', 'earth', 'mars'])('offers a 400 km low orbit around %s', id => {
    const planet = body(id);
    const orbit = orbitTarget(planet, true);
    expect(orbit.low).toBe(true);
    expect(orbit.radius).toBe(planet.radius + 400_000);
    expect(orbit.normal).toEqual(orbitTarget(planet).normal);
  });

  it.each(['jupiter', 'saturn', 'uranus', 'neptune', 'pluto'])('keeps the conservative target around %s', id => {
    const planet = body(id);
    expect(orbitTarget(planet, true)).toEqual(orbitTarget(planet));
  });

  it.each([
    ['earth', 'Geostationary', 42_165, 3075],
    ['mars', 'Areostationary', 20_428, 1448],
  ] as const)('targets the %s stationary radius and speed', (id, label, radiusKm, speed) => {
    const planet = body(id);
    const orbit = orbitTarget(planet);
    expect(orbit.label).toBe(label);
    expect(orbit.radius / 1000).toBeCloseTo(radiusKm, 0);
    expect(Math.sqrt(planet.mu / orbit.radius)).toBeCloseTo(speed, 0);
  });

  it.each(poles.bodies)('$id co-rotates about the signed CSPICE ecliptic pole', ({ id, poleEcliptic, rateDegPerDay }) => {
    const planet = body(id);
    const orbit = orbitTarget(planet);
    const pole = new Vector3().fromArray(poleEcliptic).multiplyScalar(Math.sign(rateDegPerDay));
    expect(orbit.normal.distanceTo(pole)).toBeLessThan(1e-12);
    expect(orbit.radius).toBeGreaterThan(planet.radius);
    const rate = Math.sqrt(planet.mu / orbit.radius ** 3) * DAY_SECONDS * 180 / Math.PI;
    if (id === 'mercury' || id === 'venus' || id === 'pluto') {
      const { aAu, e } = PLANETS.find(p => p.id === id)!.orbit;
      const hill = aAu * AU_M * (1 - e) * Math.cbrt(planet.mu / (3 * G_SI * SUN.massKg));
      expect(orbit.label).toBe('Parking');
      expect(orbit.radius).toBeLessThan(hill / 2);
      expect(orbit.radius / planet.radius).toBe(id === 'pluto' ? 2 : 6);
      expect(rate).toBeGreaterThan(Math.abs(rateDegPerDay));
    } else {
      if (id !== 'earth' && id !== 'mars') expect(orbit.label).toBe('Synchronous');
      expect(rate).toBeCloseTo(Math.abs(rateDegPerDay), 9);
    }
  });

  it('uses the flight field gravity even when it differs from the catalog mass', () => {
    const earth = body('earth');
    const scaled = orbitTarget({ ...earth, mu: earth.mu * 8 });
    expect(scaled.radius).toBeCloseTo(2 * orbitTarget(earth).radius, 4);
  });

  it('offers an ecliptic parking orbit without a catalog spin', () => {
    const planet = { ...body('earth'), name: 'Test planet' };
    const orbit = orbitTarget(planet);
    expect(orbit.label).toBe('Parking');
    expect(orbit.radius).toBeGreaterThan(planet.radius);
    expect(orbit.normal.toArray()).toEqual([0, 0, 1]);
  });
});
