import { expect, it } from 'vitest';
import { instantiate, mainSource } from './main.testSupport';
import { createSolarSystemCatalog, type SolarCatalog } from './sim/catalog';
import { buildModelWorkerCatalog, type ModelWorkerCatalog } from './workers/modelWorkerContract';

it('starts with moons visible and propagates them independently of the switch (B024)', () => {
  expect(instantiate<boolean>(mainSource('showMoons'), 'return showMoons;', {})).toBe(true);

  // Neither startup catalog needs the display switch. Even without the fitted
  // ephemerides, the worker receives every moon and the planets stay enlarged.
  const { catalog, modelWorkerCatalog } = instantiate<{
    catalog: SolarCatalog;
    modelWorkerCatalog: ModelWorkerCatalog;
  }>(
    mainSource('catalog', 'modelWorkerCatalog'), 'return { catalog, modelWorkerCatalog };',
    { createSolarSystemCatalog, buildModelWorkerCatalog, moonEphemerides: undefined },
  );
  const bodies = new Map(catalog.bodies.map(body => [body.id, body]));
  const moons = catalog.bodies.filter(body => body.type === 'moon');
  const moon = moons.find(body => body.parentId === 'earth' && body.name === 'Moon')!;
  expect(bodies.get('jupiter')?.displayRadiusAu).toBeCloseTo(0.1110508910364973, 15);
  expect(bodies.get('mercury')?.displayRadiusAu).toBeCloseTo(0.02074519414225859, 15);
  expect(moons).toHaveLength(423);
  expect(bodies.get('earth')?.orbit?.barycentreCompanion?.orbit).toBe(moon.orbit);
  expect(modelWorkerCatalog.bodies.map(body => body.id)).toEqual(catalog.bodies.map(body => body.id));
});
