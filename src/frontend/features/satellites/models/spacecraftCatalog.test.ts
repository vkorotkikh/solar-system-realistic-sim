import { describe, expect, it } from 'vitest';
import { GOVERNMENT_PROGRAMS } from '../fleet/governmentPrograms';
import { everyPart } from './assembly';
import { GOVERNMENT_FAMILY_BUILDERS } from './governmentFamilies';
import { allSpacecraftModels, spacecraftModelById, spacecraftModelFor } from './spacecraftCatalog';
import {
  ballisticCoefficientKgM2, boundingRadiusM, detachedParts, dragAreaM2, envelopeM, massProperties, partMassesKg,
  principalMomentsKgM2,
  spacecraftProperties
} from './spacecraftModel';

const pick = (name: string, meanMotionRevDay = 15, category?: string) =>
  spacecraftModelFor({ name, meanMotionRevDay, category }).id;

/**
 * Every model under its id. A test that works a model's physics out takes one
 * model at a time, so that no single test has the whole catalogue's shadows to
 * cast inside its time limit.
 */
const EVERY_MODEL = allSpacecraftModels().map((model) => [model.id, model] as const);

describe('spacecraft catalogue', () => {
  it('holds each model once', () => {
    const models = allSpacecraftModels();
    // The README and docs/satellite-physics.md give this count: change them with it.
    expect(models.length).toBe(81);
    expect(new Set(models.map((m) => m.id)).size).toBe(models.length);
  });

  it.each(EVERY_MODEL)('holds only models with usable physics: %s', (_id, model) => {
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

  // The figures below are the published ones cited in governmentFamilies.ts, in x, y, z order.
  it('reproduces the published sizes of the government families', () => {
    const size = (id: string) => envelopeM(spacecraftModelById(id));
    // GOES N Data Book: 2.9 m deep, and 9.1 m from the Imager's port to the tip of the magnetometer boom.
    expect(size('goes-n')[0]).toBeCloseTo(2.9, 6);
    expect(size('goes-n')[2]).toBeCloseTo(9.1, 2);
    expect(size('himawari')[1]).toBeCloseTo(8, 6); // JMA: about 8 m with its solar panel
    expect(size('fengyun-2').map((v) => Number(v.toFixed(2)))).toEqual([2.1, 2.1, 4.5]);
    expect(size('noaa-poes')[0]).toBeCloseTo(4.19, 6);
    expect(size('metop').map((v) => Number(v.toFixed(2)))).toEqual([17.6, 6.6, 5]); // ESA: in orbit
    expect(size('dmsp')[0]).toBeCloseTo(7.62, 6);
    expect(size('fengyun-3')[1]).toBeCloseTo(10, 6);
    expect(size('meteor-m')[1]).toBeCloseTo(14, 6);
    expect(size('tdrs-first-generation').slice(0, 2).map((v) => Number(v.toFixed(2)))).toEqual([13.4, 17.4]);
    expect(size('wgs')[1]).toBeCloseTo(41, 6);
    expect(size('aehf').slice(0, 2).map((v) => Number(v.toFixed(2)))).toEqual([9.4, 29.9]);
    expect(size('muos')[1]).toBeCloseTo(27.4, 6);
    expect(size('milstar')[1]).toBeCloseTo(35.4, 6);
    expect(size('sbirs-geo').map((v) => Number(v.toFixed(2)))).toEqual([6.7, 14.9, 6.1]);
    expect(size('dsp').map((v) => Number(v.toFixed(2)))).toEqual([6.7, 6.7, 10]);
    expect(size('sentinel-3')[2]).toBeCloseTo(3.71, 6);
    expect(size('icesat-2').map((v) => Number(v.toFixed(2)))).toEqual([2.5, 10, 3.8]);
    expect(size('gpm')[1]).toBeCloseTo(11.6, 6);
    expect(size('swot').slice(1).map((v) => Number(v.toFixed(3)))).toEqual([14.875, 5]);
    expect(size('fermi').slice(1).map((v) => Number(v.toFixed(2)))).toEqual([15, 2.9]);
    expect(size('tess')[1]).toBeCloseTo(3.9, 6);
    expect(size('xmm-newton').slice(0, 2).map((v) => Number(v.toFixed(2)))).toEqual([10, 16]);
    expect(size('rcm')[0]).toBeCloseTo(6.75, 6);
    expect(size('alos-2').slice(0, 2).map((v) => Number(v.toFixed(2)))).toEqual([9.9, 16.5]);
    // Fengyun-3: one wing of four panels with 22.5 m² in all.
    const cells = everyPart(spacecraftModelById('fengyun-3')).filter((part) => part.surface === 'solar-cell')
      .reduce((sum, part) => sum + (part.shape === 'box' ? part.sizeM[0] * part.sizeM[1] : 0), 0);
    expect(cells).toBeCloseTo(22.4, 1);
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
    ['GOES 15', 'goes-n'],
    ['EWS-G1 (GOES 13)', 'goes-n'],
    ['GOES 12', 'geo-weather'],
    ['METEOSAT-10 (MSG-3)', 'meteosat-second-generation'],
    ['METEOSAT-12 (MTG-I1)', 'meteosat-third-generation'],
    ['HIMAWARI-9', 'himawari'],
    ['FENGYUN 2H', 'fengyun-2'],
    ['FY-4B', 'fengyun-4'],
    ['ELEKTRO-L 3', 'elektro-l'],
    ['INSAT-3DR', 'insat-3d'],
    ['GEO-KOMPSAT-2A', 'geo-weather'],
    ['NOAA 19', 'noaa-poes'],
    ['METOP-C', 'metop'],
    ['DMSP 5D-3 F18 (USA 210)', 'dmsp'],
    ['FENGYUN 3E', 'fengyun-3'],
    ['METEOR-M2 3', 'meteor-m'],
    ['COSMOS 2501 (802)', 'glonass-k'],
    ['BEIDOU-3 G1 (C59)', 'beidou-3-geo'],
    ['BEIDOU-3 IGSO-1 (C38)', 'beidou-3-geo'],
    ['BEIDOU 3M3', 'beidou-3-meo'],
    ['QZS-2 (MICHIBIKI-2)', 'qzss'],
    ['IRNSS-1B', 'navic'],
    ['TDRS 3', 'tdrs-first-generation'],
    ['TDRS 13', 'tdrs'],
    ['TDRS 11', 'tdrs'],
    ['WGS F5 (USA 243)', 'wgs'],
    ['AEHF-3 (USA 246)', 'aehf'],
    ['MUOS 5', 'muos'],
    ['MILSTAR-2 2 (USA 164)', 'milstar'],
    ['SBIRS GEO 1 (USA 230)', 'sbirs-geo'],
    ['SKYNET 5A', 'skynet-5'],
    ['LUCH 5A', 'luch-5'],
    ['LANDSAT 7', 'landsat-7'],
    ['SENTINEL-3A', 'sentinel-3'],
    ['SENTINEL 3B', 'sentinel-3'],
    ['S6 MICHAEL FREILICH (SENTINEL-6)', 'sentinel-6'],
    ['ICESAT-2', 'icesat-2'],
    ['GPM-CORE', 'gpm'],
    ['SWOT', 'swot'],
    ['FGRST (GLAST)', 'fermi'],
    ['NUSTAR', 'nustar'],
    ['TESS', 'tess'],
    ['XMM-NEWTON', 'xmm-newton'],
    ['RCM-1', 'rcm'],
    ['ALOS-2', 'alos-2'],
    ['TERRASAR-X', 'small-satellite'],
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

  it('has the model every government programme asks for', () => {
    const ids = new Set(allSpacecraftModels().map((model) => model.id));
    for (const program of GOVERNMENT_PROGRAMS) if (program.modelId) expect(`${program.id}: ${ids.has(program.modelId)}`).toBe(`${program.id}: true`);
    // Every design family is asked for by at least one programme.
    const asked = new Set(GOVERNMENT_PROGRAMS.map((program) => program.modelId));
    for (const build of GOVERNMENT_FAMILY_BUILDERS) expect(`${build().id}: ${asked.has(build().id)}`).toBe(`${build().id}: true`);
  });

  it('falls back on the orbit when the name says nothing', () => {
    expect(pick('INTELSAT 39 (IS-39)', 1.0027, 'geo')).toBe('geo-comsat');
    expect(pick('SES-17', 1.0027)).toBe('geo-comsat');
    expect(pick('UNKNOWN', 2.0)).toBe('large-satellite');
    expect(pick('UNKNOWN', 15.2)).toBe('small-satellite');
  });
});
