import { describe, expect, it } from 'vitest';
import { AU_KM } from '../../../constants';
import { createSolarSystemCatalog } from '../../../sim/catalog';
import { moonRadiusAu, moonRangeAu } from './moonScale';

const { bodies } = createSolarSystemCatalog();
const byId = new Map(bodies.map(body => [body.id, body]));
const moons = bodies.filter(body => body.type === 'moon' && body.parentId !== 'earth');

describe('planet-relative moon display', () => {
  it('keeps the size ratio at every magnification, including the true-scale endpoint', () => {
    for (const moon of moons) {
      const parent = byId.get(moon.parentId!)!;
      const real = parent.realRadiusAu!;
      const km = moon.radiusKm ?? moon.displayRadiusEstimateKm!;
      expect(moonRadiusAu(moon, parent, real), moon.name).toBe(km / AU_KM);
      for (const radius of [real, Math.sqrt(real * parent.displayRadiusAu), parent.displayRadiusAu]) {
        expect(moonRadiusAu(moon, parent, radius) / radius, moon.name).toBeCloseTo(km / parent.radiusKm!, 14);
      }
      if (moon.radiusKm === null) expect(moon.realRadiusAu).toBeNull();
    }
  });

  it('preserves realistic AU distances and keeps even periapsis clear of the enlarged surface', () => {
    for (const moon of moons) {
      const parent = byId.get(moon.parentId!)!;
      const { aAu, e = 0 } = moon.orbit!;
      const r = parent.displayRadiusAu;
      const periapsis = aAu * (1 - e);
      const apoapsis = aAu * (1 + e);
      for (const raw of [periapsis, aAu, apoapsis]) {
        expect(moonRangeAu(raw, parent, parent.realRadiusAu!), moon.name).toBe(raw);
      }
      const limb = r * parent.equatorialRadiusKm! / parent.radiusKm!;
      expect(moonRangeAu(periapsis, parent, r), moon.name).toBeGreaterThan(limb + moonRadiusAu(moon, parent, r));
      // Even the most distant irregulars stay local in the solar overview.
      expect(moonRangeAu(apoapsis, parent, r), moon.name).toBeLessThan(2.5);
    }
  });

  it('retains the linear scale of Saturn’s ring moons and joins the outer region smoothly', () => {
    const saturn = byId.get('saturn')!;
    const range = (radii: number) =>
      moonRangeAu(radii * saturn.realRadiusAu!, saturn, saturn.displayRadiusAu) / saturn.displayRadiusAu;
    for (const name of ['Pan', 'Daphnis', 'Atlas', 'Prometheus', 'Pandora']) {
      const radii = moons.find(body => body.name === name)!.orbit!.aAu / saturn.realRadiusAu!;
      expect(range(radii)).toBeCloseTo(radii, 12);
    }
    const h = 1e-5;
    expect((range(2.5 + h) - range(2.5 - h)) / (2 * h)).toBeCloseTo(1, 5);
    expect(range(5)).toBeGreaterThan(range(2.5));
    expect(range(5)).toBeLessThan(5);
  });

  it('fits Daphnis in the rendered Keeler gap at its mean orbit in either scale', () => {
    const saturn = byId.get('saturn')!;
    const daphnis = byId.get('moon-saturn-daphnis')!;
    for (const r of [saturn.realRadiusAu!, saturn.displayRadiusAu]) {
      const kmPerAu = saturn.radiusKm! / r;
      const centre = moonRangeAu(daphnis.orbit!.aAu, saturn, r) * kmPerAu;
      const radius = moonRadiusAu(daphnis, saturn, r) * kmPerAu;
      // Keeler gap in outerRings.ts
      expect(centre - radius).toBeGreaterThan(136_487);
      expect(centre + radius).toBeLessThan(136_522);
    }
  });

  it('separates the Galilean orbits and keeps Pluto and Charon recognizable as a pair', () => {
    const radii = (name: string) => {
      const moon = moons.find(body => body.name === name)!;
      const parent = byId.get(moon.parentId!)!;
      return moonRangeAu(moon.orbit!.aAu, parent, parent.displayRadiusAu) / parent.displayRadiusAu;
    };
    const ranges = ['Io', 'Europa', 'Ganymede', 'Callisto'].map(radii);
    expect(ranges[0]).toBeGreaterThan(3);
    for (let i = 1; i < ranges.length; ++i) expect(ranges[i] - ranges[i - 1]).toBeGreaterThan(1);
    expect(ranges[3]).toBeLessThan(10);
    expect(radii('Charon')).toBeGreaterThan(3);
    expect(radii('Charon')).toBeLessThan(10);
    const pluto = byId.get('pluto')!;
    const charon = byId.get('moon-pluto-charon')!;
    expect(moonRadiusAu(charon, pluto, pluto.displayRadiusAu) / pluto.displayRadiusAu).toBeCloseTo(0.51, 2);
  });
});
