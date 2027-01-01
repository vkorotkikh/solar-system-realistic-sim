import { describe, expect, it } from 'vitest';
import { instantiate, mainSource } from '../main.testSupport';
import { AU_KM, DAY_SECONDS, J2000_JD } from '../constants';
import { SolarSystemModel } from './solarSystemModel';
import { createSolarSystemCatalog } from './catalog';

describe('active moon identity and physical radius integrity', () => {
  it('keeps the physical radius source and representative known and unknown moons', () => {
    const moons = createSolarSystemCatalog().bodies.filter(b => b.type === 'moon');
    for (const moon of moons) {
      if (moon.radiusKm === null) continue;
      expect(moon.radiusProvenance?.sourceUrl).toBe('https://ssd.jpl.nasa.gov/sats/phys_par/');
      expect(moon.radiusProvenance?.reference).toBeTruthy();
      expect(moon.radiusProvenance?.definition).toContain('equivalent volume');
    }
    expect(moons.find(b => b.name === 'Hydra')?.radiusKm).toBe(18.5);
    expect(moons.find(b => b.name === 'Callirrhoe')?.radiusKm).toBeNull();
    for (const name of ['Puck', 'Megaclite']) {
      const moon = moons.find(b => b.name === name)!;
      expect(moon.radiusKm).toBeNull();
      expect(moon.realRadiusAu).toBeNull();
      expect(moon).not.toHaveProperty('radiusSource');
    }
  });

  it('the actual main info path displays Unknown and scaling keeps an unknown-radius marker finite', () => {
    const body = createSolarSystemCatalog().bodies.find(b => b.name === 'Callirrhoe')!;
    const dom = Object.fromEntries(['bodyInfo', 'bodyInfoName', 'bodyInfoType', 'bodyInfoRadius', 'bodyInfoPeriod'].map(key => [key, { dataset: {}, textContent: '' }]));
    const result = instantiate<number>(
      mainSource('updateBodyInfoPanel', 'bodyBaseRadiusAu'),
      'updateBodyInfoPanel(body.id); return bodyBaseRadiusAu(body);',
      { dom, body, bodyById: new Map([[body.id, body]]), simState: { useRealisticScale: true }, updateBodyInfoDistance() {} },
    );
    expect(dom.bodyInfoRadius.textContent).toBe('Unknown');
    expect(result).toBeGreaterThan(0);
    expect(result * AU_KM).toBeCloseTo(body.displayRadiusEstimateKm!, 8);
  });

  it('keeps small Saturn moons moving in real time without the inflated map radius', () => {
    const catalog = createSolarSystemCatalog();
    const model = new SolarSystemModel(catalog);
    const moons = catalog.bodies.filter(b => b.parentId === 'saturn' && b.radiusKm === null);
    model.update(J2000_JD);
    const moving = moons.filter(b => model.getState(b.id)?.available);
    expect(moving.length).toBeGreaterThan(240);
    const start = moving.map(b => model.getState(b.id)!.relativePosition.clone());
    model.update(J2000_JD + 1306 / DAY_SECONDS);
    moving.forEach((moon, i) => {
      expect(moon.estimatedRadiusAu! * AU_KM).toBeCloseTo(moon.displayRadiusEstimateKm!, 8);
      expect(moon.estimatedRadiusAu!).toBeLessThan(moon.displayRadiusAu);
      const state = model.getState(moon.id)!;
      expect(state.available).toBe(true);
      expect(state.relativePosition.distanceTo(start[i]) * AU_KM).toBeGreaterThan(0);
    });
  });
});
