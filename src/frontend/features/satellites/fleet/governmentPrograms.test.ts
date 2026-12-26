import { describe, expect, it } from 'vitest';
import { catalogueKey, GOVERNMENT_PROGRAMS, governmentProgramFor, ownerLine } from './governmentPrograms';

const programOf = (name: string) => governmentProgramFor(name)?.id ?? null;

describe('government programme table', () => {
  it('gives every programme an owner and a page that names it', () => {
    const ids = new Set<string>();
    for (const program of GOVERNMENT_PROGRAMS) {
      expect(ids.has(program.id)).toBe(false);
      ids.add(program.id);
      expect(program.owner.length).toBeGreaterThan(2);
      expect(program.ownerSource).toMatch(/^https:\/\/[a-z0-9.-]+\/\S*$/);
      expect(['civil', 'military', 'intergovernmental', 'unspecified']).toContain(program.ownerClass);
      // A pattern with the global flag would remember where it last matched.
      expect(program.names.flags).toBe('');
    }
    expect(GOVERNMENT_PROGRAMS.length).toBeGreaterThan(90);
  });

  it('reads catalogue names whichever way they are punctuated', () => {
    expect(catalogueKey('GOES-18 (fallback)')).toBe('GOES 18');
    expect(catalogueKey('  sentinel-3a ')).toBe('SENTINEL 3A');
    expect(programOf('SENTINEL-3A')).toBe('sentinel-3');
    expect(programOf('SENTINEL 3A')).toBe('sentinel-3');
    expect(programOf('NOAA-21 (JPSS-2)')).toBe('jpss');
    expect(programOf('NOAA 21 (JPSS-2)')).toBe('jpss');
  });

  it.each([
    ['ISS (ZARYA)', 'iss'], ['CSS (TIANHE)', 'tiangong'], ['MIR', 'mir'],
    ['GOES 16', 'goes-r'], ['GOES-19 (GOES-U)', 'goes-r'], ['GOES 14', 'goes-n'], ['EWS-G2 (GOES 15)', 'goes-n'], ['GOES 7', 'goes-earlier'],
    ['HIMAWARI 8', 'himawari'], ['METEOSAT 8 (MSG 1)', 'meteosat-second-generation'], ['MSG 4', 'meteosat-second-generation'],
    ['METEOSAT 12 (MTG I1)', 'meteosat-third-generation'], ['MTG-S1', 'meteosat-third-generation'],
    ['FENGYUN 2G', 'fengyun-2'], ['FENGYUN 4A', 'fengyun-4'], ['FENGYUN 3D', 'fengyun-3'], ['ELEKTRO-L 2', 'elektro-l'],
    ['GEO-KOMPSAT-2A', 'geo-kompsat-2'], ['INSAT 3D', 'insat-3d'], ['NOAA 15', 'noaa-poes'], ['NOAA 20 (JPSS 1)', 'jpss'],
    ['METOP-B', 'metop'], ['DMSP 5D-3 F16 (USA 172)', 'dmsp'], ['METEOR M2', 'meteor-m'],
    ['GPS BIIR-2  (PRN 13)', 'gps'], ['NAVSTAR 47 (USA 150)', 'gps'], ['COSMOS 2433 (720)', 'glonass'],
    ['COSMOS 2433 (GLONASS)', 'glonass'], ['COSMOS 2501 (802)', 'glonass-k'], ['GSAT0203 (GALILEO 7)', 'galileo'],
    ['BEIDOU-3 M1 (C19)', 'beidou'], ['BEIDOU 3G1', 'beidou-high'], ['BEIDOU-2 IGSO-1 (C06)', 'beidou-high'],
    ['QZS-1 (MICHIBIKI)', 'qzss'], ['IRNSS-1A', 'navic'], ['NVS-01', 'navic'],
    ['TDRS 3', 'tdrs-first-generation'], ['TDRS 11', 'tdrs'], ['TDRS-12', 'tdrs'],
    ['WGS F1 (USA 195)', 'wgs'], ['AEHF 1 (USA 214)', 'aehf'], ['MUOS', 'muos'], ['MUOS 3', 'muos'],
    ['MILSTAR-1 1 (USA 99)', 'milstar'], ['DSCS 3-A3 (USA 167)', 'dscs'], ['UFO 11 (USA 174)', 'ufo'],
    ['SBIRS GEO 6 (USA 336)', 'sbirs'], ['DSP 23 (USA 197)', 'dsp'], ['USA 326', 'usa'], ['COSMOS 2510', 'cosmos'],
    ['SKYNET 5D', 'skynet-5'], ['SKYNET 4C', 'skynet'], ['SYRACUSE 3A', 'syracuse'], ['SICRAL 1B', 'sicral'],
    ['COMSATBW-1', 'comsatbw'], ['GSAT-7 (INSAT 4F)', 'gsat-7'], ['LUCH 5A', 'luch-5'], ['LUCAS (JDRS-1)', 'jdrs'],
    ['BLAGOVEST 11L (COSMOS 2520)', 'blagovest'],
    ['LANDSAT 7', 'landsat-7'], ['LANDSAT 9', 'landsat-8-9'], ['TERRA', 'terra'], ['AQUA', 'aqua'], ['AURA', 'aura'],
    ['ICESAT-2', 'icesat-2'], ['GRACE-FO 1', 'grace-fo'], ['GPM-CORE', 'gpm'], ['SMAP', 'smap'], ['OCO 2', 'oco-2'],
    ['SWOT', 'swot'], ['PACE', 'pace'], ['NISAR', 'nisar'], ['SENTINEL 1A', 'sentinel-1'], ['SENTINEL-2C', 'sentinel-2'],
    ['SENTINEL 5P', 'sentinel-5p'], ['S6 MICHAEL FREILICH (SENTINEL-6)', 'sentinel-6'], ['SENTINEL-6B', 'sentinel-6'],
    ['JASON 3', 'jason-3'], ['CRYOSAT 2', 'cryosat-2'], ['SWARM A', 'swarm'], ['SMOS', 'smos'], ['EARTHCARE', 'earthcare'],
    ['ENVISAT', 'envisat'], ['RCM-1', 'rcm'], ['SCISAT 1', 'scisat'], ['ALOS 2', 'alos-2'], ['ALOS-4', 'alos-4'],
    ['GCOM W1', 'gcom'], ['GAOFEN 1', 'gaofen'], ['RESOURCESAT 2A', 'resourcesat'], ['CARTOSAT 3', 'cartosat'],
    ['RESURS P4', 'resurs-p'], ['HST', 'hubble'], ['CXO', 'chandra'], ['GLAST', 'fermi'], ['NUSTAR', 'nustar'],
    ['IXPE', 'ixpe'], ['TESS', 'tess'], ['XMM', 'xmm-newton'], ['INTEGRAL', 'integral'], ['XRISM', 'xrism'],
    ['ASTROSAT', 'astrosat'], ['HXMT (HUIYAN)', 'hxmt'], ['EINSTEIN PROBE', 'einstein-probe'],
    ['LAGEOS 1', 'lageos'], ['LAGEOS 2', 'lageos-2'], ['STELLA', 'starlette'], ['LARES', 'lares']
  ])('%s belongs to %s', (name, id) => {
    expect(programOf(name)).toBe(id);
  });

  it.each([
    'STARLINK-1007', 'ONEWEB-0012', 'IRIDIUM 106', 'INTELSAT 39 (IS-39)', 'SES-17', 'EUTELSAT 9B', 'TERRASAR-X', 'TANDEM-X',
    'SPAINSAT', 'XTAR-EUR', 'EDRS-C', 'WORLDVIEW-3', 'RADARSAT-2', 'FLOCK 4Q-12', 'CHINASAT 2E', 'EXPRESS-AM7', 'DSN-2', 'UNKNOWN'
  ])('%s is left out as commercial or unlisted', (name) => {
    expect(programOf(name)).toBeNull();
  });

  it('never counts a rocket body or a fragment as a satellite, whatever name it carries', () => {
    for (const name of ['FENGYUN 1C DEB', 'COSMOS 2251 DEB', 'ATLAS 5 CENTAUR R/B', 'DELTA 4 R/B', 'ISS DEB', 'USA 193 DEB', 'IUS R/B(2)']) {
      expect(programOf(name)).toBeNull();
    }
  });

  it('says in one line whose an object is', () => {
    expect(ownerLine('GOES 18')).toBe('NOAA, with NASA (United States) · civil government · GOES-R series');
    expect(ownerLine('WGS F5 (USA 243)')).toBe('United States Space Force · military · Wideband Global SATCOM');
    expect(ownerLine('METOP-C')).toBe('EUMETSAT, with ESA · intergovernmental · MetOp');
    expect(ownerLine('COSMOS 2510')).toBe('Soviet Union or Russia (by its Cosmos designation) · government · Soviet or Russian state satellite');
    expect(ownerLine('STARLINK-1007')).toBe('Not on the government list: a commercial, amateur or unlisted object');
  });
});
