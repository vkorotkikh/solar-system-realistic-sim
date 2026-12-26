import { describe, expect, it } from 'vitest';
import { allSpacecraftModels, spacecraftModelById, spacecraftModelFor } from './spacecraftCatalog';
import {
  ballisticCoefficientKgM2, boundingRadiusM, detachedParts, dragAreaM2, envelopeM, massProperties, partMassesKg,
  principalMomentsKgM2,
  spacecraftProperties
} from './spacecraftModel';

const pick = (name: string, meanMotionRevDay = 15, category?: string) =>
  spacecraftModelFor({ name, meanMotionRevDay, category }).id;

describe('spacecraft catalogue', () => {
  it('holds only models with usable physics', () => {
    const models = allSpacecraftModels();
    // The README and docs/satellite-physics.md give this count: change them with it.
    expect(models.length).toBe(45);
    expect(new Set(models.map((m) => m.id)).size).toBe(models.length);
    for (const model of models) {
      const properties = spacecraftProperties(model);
      for (const value of Object.values(properties)) expect(Number.isFinite(value) && value > 0).toBe(true);
      // From a dense tungsten sphere (LARES) down to a loose plate.
      const ballistic = ballisticCoefficientKgM2(properties);
      expect(ballistic).toBeGreaterThan(5);
      expect(ballistic).toBeLessThan(2_000);
      let total = 0;
      for (const mass of partMassesKg(model).values()) {
        expect(mass).toBeGreaterThan(0);
        total += mass;
      }
      expect(Math.abs(total / model.massKg - 1)).toBeLessThan(1e-12);
      // A real body's principal moments obey the triangle inequality.
      const [a, b, c] = principalMomentsKgM2(massProperties(model).inertiaKgM2).sort((p, q) => p - q);
      expect(a).toBeGreaterThan(0);
      expect(a + b).toBeGreaterThan(c * (1 - 1e-9));
      expect(boundingRadiusM(model)).toBeGreaterThan(0.1);
      expect(model.assumptions.length).toBeGreaterThan(20);
      // Whatever is not labelled representative names where its figures were read.
      if (!/representative/.test(model.massBasis)) expect(model.sources.length).toBeGreaterThan(0);
    }
  });

  it('gives every model a pointing law, so its drag area follows the way it flies', () => {
    const laws = ['nadir', 'yaw-steering', 'inertial', 'spin', 'tumbling'];
    for (const model of allSpacecraftModels()) expect(laws).toContain(model.attitude);
    // Buses built without a stated law fly one face forward, like the other Earth-pointing models.
    for (const id of ['aqua', 'suomi-npp', 'landsat-8', 'sentinel-2', 'small-satellite', 'large-satellite']) {
      const model = spacecraftModelById(id);
      expect(model.attitude).toBe('nadir');
      expect(dragAreaM2(model)).toBe(dragAreaM2({ ...model, attitude: 'nadir' }));
    }
  });

  it('leaves no part hanging clear of the rest of its spacecraft', () => {
    for (const model of allSpacecraftModels()) {
      expect(`${model.id}: ${detachedParts(model).map((part) => part.label).join(', ')}`).toBe(`${model.id}: `);
    }
  });

  // The figures below are the published ones cited in spacecraftCatalog.ts.
  it('reproduces the published overall sizes', () => {
    const iss = envelopeM(spacecraftModelById('iss'));
    expect(iss[1]).toBeCloseTo(109, 6); // NASA: 109 m end to end
    expect(iss[2]).toBeCloseTo(73, 6); // NASA: 73 m across the arrays
    expect(envelopeM(spacecraftModelById('galileo'))[1]).toBeCloseTo(13, 6); // ESA: 13 m array span
    expect(envelopeM(spacecraftModelById('aqua'))[1]).toBeCloseTo(16.7, 1); // eoPortal: 16.70 m deployed
    expect(envelopeM(spacecraftModelById('envisat'))[0]).toBeCloseTo(26, 6); // eoPortal: 26 m with its array
    expect(envelopeM(spacecraftModelById('swarm'))[0]).toBeCloseTo(9.1, 6); // eoPortal: 9.1 m
    expect(envelopeM(spacecraftModelById('falcon-9-second-stage'))[0]).toBeCloseTo(13.8, 6);
    expect(envelopeM(spacecraftModelById('lageos-1'))).toEqual([0.6, 0.6, 0.6]);
    const starlink = spacecraftModelById('starlink-v2-mini');
    expect(envelopeM(starlink)[1]).toBeCloseTo(30, 0); // about 30 m across the wings
    const wingArea = starlink.joints[0].parts.filter((part) => part.surface === 'solar-cell')
      .reduce((sum, part) => sum + (part.shape === 'box' ? part.sizeM[0] * part.sizeM[1] : 0), 0);
    expect(wingArea).toBeGreaterThan(110); // 116 m² in total
    expect(wingArea).toBeLessThan(120);
  });

  it('matches the published frontal area of Swarm and the area-to-mass ratio of LAGEOS', () => {
    // eoPortal: "ram surface ~0.7 m2".
    expect(spacecraftProperties(spacecraftModelById('swarm')).dragAreaM2).toBeCloseTo(0.7, 1);
    // A 60 cm sphere of 406.965 kg: pi * 0.3^2 / 406.965 = 6.947e-4 m²/kg.
    const lageos = spacecraftProperties(spacecraftModelById('lageos-1'));
    expect(lageos.srpAreaM2 / lageos.massKg).toBeCloseTo(6.947e-4, 6);
  });

  it('gives the station a ballistic coefficient of the order of 100 kg/m²', () => {
    const ballistic = ballisticCoefficientKgM2(spacecraftProperties(spacecraftModelById('iss')));
    expect(ballistic).toBeGreaterThan(60);
    expect(ballistic).toBeLessThan(200);
  });
});

describe('matching catalogue names to models', () => {
  it.each([
    ['ISS (ZARYA)', 'iss'],
    ['ISS (fallback)', 'iss'],
    ['ISS DEB', 'debris-fragment'],
    ['CSS (TIANHE)', 'tiangong'],
    ['MIR', 'mir'],
    ['MIR DEB', 'debris-fragment'],
    ['HST', 'hubble'],
    ['STARLINK-1007', 'starlink-v1.5'],
    ['STARLINK-30123', 'starlink-v2-mini'],
    ['STARLINK-11072', 'starlink-v2-mini'],
    ['ONEWEB-0012', 'oneweb'],
    ['IRIDIUM 106', 'iridium'],
    ['GPS BIIF-3  (PRN 24)', 'gps-iif'],
    ['GPS BIII-1  (PRN 04)', 'gps-iii'],
    ['GSAT0101 (PRN E11)', 'galileo'],
    ['COSMOS 2433 (720)', 'glonass-m'],
    ['BEIDOU-3 M1 (C19)', 'beidou-3-meo'],
    ['GOES 16', 'goes-r'],
    ['GOES-18 (fallback)', 'goes-r'],
    ['GOES 15', 'geo-weather'],
    ['METEOSAT-10 (MSG-3)', 'meteosat-second-generation'],
    ['HIMAWARI-9', 'geo-weather'],
    ['TDRS 13', 'tdrs'],
    ['TERRA', 'terra'],
    ['AQUA', 'aqua'],
    ['SUOMI NPP', 'suomi-npp'],
    ['NOAA 20 (JPSS-1)', 'suomi-npp'],
    ['LANDSAT 9', 'landsat-8'],
    ['SENTINEL-1A', 'sentinel-1'],
    ['SENTINEL-6 MF', 'sentinel-6'],
    ['ENVISAT', 'envisat'],
    ['LAGEOS 1', 'lageos-1'],
    ['LAGEOS 2', 'lageos-2'],
    ['FALCON 9 R/B', 'falcon-9-second-stage'],
    ['ATLAS 5 CENTAUR R/B', 'centaur'],
    ['CZ-5B R/B', 'long-march-5b-core'],
    ['SL-16 R/B', 'rocket-body'],
    ['COSMOS 1408 DEB', 'debris-fragment'],
    ['FLOCK 4Q-12', 'cubesat-3u']
  ])('%s is drawn as %s', (name, id) => {
    expect(pick(name)).toBe(id);
  });

  it('falls back on the orbit when the name says nothing', () => {
    expect(pick('INTELSAT 39 (IS-39)', 1.0027, 'geo')).toBe('geo-comsat');
    expect(pick('SES-17', 1.0027)).toBe('geo-comsat');
    expect(pick('UNKNOWN', 2.0)).toBe('large-satellite');
    expect(pick('UNKNOWN', 15.2)).toBe('small-satellite');
  });
});
