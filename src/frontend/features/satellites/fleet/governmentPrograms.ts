/**
 * Which catalogue objects are government satellites, and whose.
 *
 * A row is one programme: who owns or operates it, the page that says so, the
 * catalogue names it goes by, and the design family that draws it. The owner
 * comes from the page, never from the name: each page was read on 2026-12-26
 * (through a reader that returns a page's text) and names the owner or the
 * operator in a field or a sentence of its own.
 *
 * How the mixed cases are treated:
 * - An agency of several governments (ESA, EUMETSAT, the European Union)
 *   counts as government, class `intergovernmental`.
 * - `military` means the page names armed forces or a defence ministry as
 *   owner, operator or only user. Everything else is `civil`, except where
 *   the page does not say which branch of a state runs it (`unspecified`).
 * - A government payload carried on a commercial satellite stays out with
 *   its host. So do satellites a company owns and leases to a government,
 *   and the fleets of state-owned companies.
 * - A satellite that has stopped working but is still in orbit stays in: the
 *   orbit download decides what is listed.
 * - Two rows go by designation alone, because the catalogue gives such
 *   objects no other name: "USA n", a number the United States Air Force
 *   assigns, and "COSMOS n", the designation of Soviet and Russian state
 *   satellites. They come last, after every named programme.
 *
 * Rocket bodies and debris are not satellites and match no row.
 */

export type OwnerClass = 'civil' | 'military' | 'intergovernmental' | 'unspecified';

export interface GovernmentProgram {
  id: string;
  name: string;
  /** Owner or operator, as the source page gives it. */
  owner: string;
  ownerClass: OwnerClass;
  /** The page that names the owner or operator. */
  ownerSource: string;
  /** Tested against the catalogue name in upper case, with hyphens and underscores read as spaces. */
  names: RegExp;
  /** The model that draws it. Without one, the catalogue's name rules or the orbit choose. */
  modelId?: string;
}

const GUNTER = 'https://space.skyrocket.de/doc_sdat/';
const OSCAR = 'https://space.oscar.wmo.int/';
const COPERNICUS = 'https://eu-space.europa.eu/programmes/earth-observation-copernicus/copernicus';
const ALMANAC = 'https://www.airandspaceforces.com/app/uploads/2025/06/Almanac2025_Space-Systems.pdf';
const NOAA = 'NOAA, with NASA (United States)';
const SPACE_FORCE = 'United States Space Force';
const EU = 'European Union, with ESA and EUMETSAT';

type Row = readonly [
  id: string, name: string, owner: string, ownerClass: OwnerClass, ownerSource: string, names: RegExp, modelId?: string
];

/** Most specific first: the first row whose pattern matches is the programme. */
const ROWS: readonly Row[] = [
  // Stations
  ['iss', 'International Space Station', 'NASA, Roscosmos, ESA, JAXA and CSA', 'intergovernmental',
    'https://nasa.gov/international-space-station-frequently-asked-questions', /^ISS\b/, 'iss'],
  ['tiangong', 'Tiangong space station', 'China Manned Space Agency', 'civil',
    'https://en.wikipedia.org/wiki/China_Space_Station', /^CSS\b|TIANHE|WENTIAN|MENGTIAN/, 'tiangong'],
  ['mir', 'Mir', 'Soviet Union, then the Russian space agency', 'civil', `${GUNTER}mir.htm`, /^MIR\b/, 'mir'],

  // Weather, geostationary
  ['goes-r', 'GOES-R series', NOAA, 'civil',
    'https://www.nesdis.noaa.gov/our-satellites/currently-flying/geostationary-satellites', /^GOES 1[6-9]\b/, 'goes-r'],
  ['goes-n', 'GOES-N series', 'NOAA; two passed to the United States Space Force as EWS-G', 'civil', `${GUNTER}goes-n.htm`,
    /^GOES 1[3-5]\b|^EWS G/, 'goes-n'],
  ['goes-earlier', 'Earlier GOES', NOAA, 'civil',
    'https://www.nesdis.noaa.gov/our-satellites/currently-flying/geostationary-satellites', /^GOES \d/, 'geo-weather'],
  ['himawari', 'Himawari', 'Japan Meteorological Agency', 'civil',
    'https://www.jma.go.jp/jma/jma-eng/satellite/himawari89.html', /^HIMAWARI/, 'himawari'],
  ['meteosat-third-generation', 'Meteosat Third Generation', 'EUMETSAT, with ESA', 'intergovernmental', `${GUNTER}mtg-i.htm`,
    /^METEOSAT 1[2-9]\b|^MTG\b/, 'meteosat-third-generation'],
  ['meteosat-second-generation', 'Meteosat Second Generation', 'EUMETSAT, with ESA', 'intergovernmental',
    `${OSCAR}satellites/view/meteosat_8`, /^METEOSAT|^MSG\b/, 'meteosat-second-generation'],
  ['fengyun-2', 'Fengyun-2', 'National Satellite Meteorological Centre (China)', 'civil', `${GUNTER}fy-2.htm`,
    /^(FENGYUN|FY) 2/, 'fengyun-2'],
  ['fengyun-4', 'Fengyun-4', 'China Meteorological Administration', 'civil', `${OSCAR}satelliteprogrammes/view/fy_4`,
    /^(FENGYUN|FY) 4/, 'fengyun-4'],
  ['elektro-l', 'Elektro-L', 'Roshydromet and Roscosmos', 'civil', `${OSCAR}satellites/view/electro_l_n3`,
    /^ELEKTRO|^ELECTRO/, 'elektro-l'],
  ['geo-kompsat-2', 'GEO-KOMPSAT-2', 'Korea Meteorological Administration and KARI', 'civil',
    `${OSCAR}satellites/view/geo_kompsat_2a`, /^GEO KOMPSAT|^GK ?2[AB]\b/, 'geo-weather'],
  ['insat-3d', 'INSAT-3D series', 'ISRO', 'civil', 'https://www.isro.gov.in/INSAT_3D.html', /^INSAT 3D/, 'insat-3d'],

  // Weather, low orbit
  ['noaa-poes', 'NOAA polar satellites', 'NOAA', 'civil', `${GUNTER}noaa-k.htm`, /^NOAA 1[5-9]\b/, 'noaa-poes'],
  ['jpss', 'Suomi NPP and JPSS', NOAA, 'civil', `${OSCAR}satellites/view/snpp`, /^SUOMI NPP|^NOAA 2\d\b|^JPSS/, 'suomi-npp'],
  ['metop', 'MetOp', 'EUMETSAT, with ESA', 'intergovernmental', `${OSCAR}satellites/view/metop_b`, /^METOP/, 'metop'],
  ['dmsp', 'Defense Meteorological Satellite Program', 'United States Space Force; flown by NOAA', 'military',
    'https://www.spaceforce.mil/About-Us/Fact-Sheets/Article/2197779/defense-meteorological-satellite-program/', /^DMSP/, 'dmsp'],
  ['fengyun-3', 'Fengyun-3', 'China Meteorological Administration', 'civil', `${OSCAR}satellites/view/fy_3d`,
    /^(FENGYUN|FY) 3/, 'fengyun-3'],
  ['meteor-m', 'Meteor-M', 'Roshydromet and Roscosmos', 'civil', `${OSCAR}satellites/view/meteor_m_n2_3`, /^METEOR M/, 'meteor-m'],

  // Navigation
  ['gps', 'GPS', SPACE_FORCE, 'military', `${GUNTER}navstar-2r.htm`, /^GPS\b|NAVSTAR/],
  ['glonass-k', 'GLONASS-K', 'Roscosmos', 'civil', 'https://en.wikipedia.org/wiki/GLONASS',
    /GLONASS K|^COSMOS \d+ \(8\d\d\)/, 'glonass-k'],
  ['glonass', 'GLONASS', 'Roscosmos', 'civil', 'https://en.wikipedia.org/wiki/GLONASS', /GLONASS|^COSMOS \d+ \(7\d\d\)/, 'glonass-m'],
  ['galileo', 'Galileo', 'European Union (European Commission, with EUSPA and ESA)', 'intergovernmental',
    'https://www.euspa.europa.eu/eu-space-programme/galileo/faqs/who-involved-galileo', /GALILEO|^GSAT0/, 'galileo'],
  ['beidou-high', 'BeiDou (geostationary and inclined)', 'China National Space Administration', 'civil', `${GUNTER}bd-3g.htm`,
    /^BEIDOU ?\d? ?(G|IGSO|I) ?\d/, 'beidou-3-geo'],
  ['beidou', 'BeiDou', 'China National Space Administration', 'civil', `${GUNTER}bd-3g.htm`, /^BEIDOU/, 'beidou-3-meo'],
  ['qzss', 'Quasi-Zenith Satellite System', 'Cabinet Office of Japan', 'civil', `${GUNTER}qzs-2.htm`, /^QZS\b|^QZSS|MICHIBIKI/, 'qzss'],
  ['navic', 'NavIC (IRNSS)', 'ISRO', 'civil', 'https://www.isro.gov.in/IRNSS_1A.html', /^IRNSS|^NVS \d|^NAVIC/, 'navic'],

  // Relay, military communications and warning
  ['tdrs-first-generation', 'TDRS, first generation', 'NASA', 'civil', `${GUNTER}tdrs-1.htm`, /^TDRS [1-7]\b/, 'tdrs-first-generation'],
  ['tdrs', 'TDRS', 'NASA', 'civil', `${GUNTER}tdrs-1.htm`, /^TDRS/, 'tdrs'],
  ['wgs', 'Wideband Global SATCOM', SPACE_FORCE, 'military', `${GUNTER}wgs-1.htm`, /^WGS\b/, 'wgs'],
  ['aehf', 'Advanced EHF', SPACE_FORCE, 'military', `${GUNTER}aehf-1.htm`, /^AEHF/, 'aehf'],
  ['muos', 'Mobile User Objective System', 'United States Space Force (from the Navy in 2022)', 'military',
    'https://www.airandspaceforces.com/weapons/mobile-user-objective-system/', /^MUOS/, 'muos'],
  ['milstar', 'Milstar', SPACE_FORCE, 'military', ALMANAC, /MILSTAR/, 'milstar'],
  ['dscs', 'Defense Satellite Communications System', SPACE_FORCE, 'military', ALMANAC, /\bDSCS\b/],
  ['ufo', 'UHF Follow-On', 'United States Space Force (from the Navy in 2022)', 'military',
    'https://www.airandspaceforces.com/navy-unit-transfers-into-space-force-becomes-10th-space-operations-squadron/', /^UFO\b|\bUFO \d/],
  ['sbirs', 'Space Based Infrared System', SPACE_FORCE, 'military', `${GUNTER}sbirs-geo-1.htm`, /^SBIRS GEO/, 'sbirs-geo'],
  ['dsp', 'Defense Support Program', SPACE_FORCE, 'military', `${GUNTER}dsp-3.htm`, /^DSP\b/, 'dsp'],
  ['skynet-5', 'Skynet 5', 'United Kingdom Ministry of Defence', 'military',
    'https://gov.uk/government/news/400-million-contract-to-operate-military-satellite-communications-system-supports-400-uk-jobs',
    /^SKYNET 5/, 'skynet-5'],
  ['skynet', 'Skynet (earlier series)', 'United Kingdom Ministry of Defence', 'military',
    'https://gov.uk/government/news/400-million-contract-to-operate-military-satellite-communications-system-supports-400-uk-jobs',
    /^SKYNET/],
  ['syracuse', 'Syracuse', 'French defence procurement agency (DGA)', 'military', `${GUNTER}syracuse-3.htm`, /^SYRACUSE/],
  ['sicral', 'SICRAL', 'Italian Ministry of Defence', 'military', `${GUNTER}sicral.htm`, /^SICRAL/],
  ['comsatbw', 'COMSATBw', 'German armed forces (Bundeswehr)', 'military', `${GUNTER}comsatbw-1.htm`, /^COMSATBW/],
  ['gsat-7', 'GSAT-7', 'ISRO, for the Indian armed forces', 'military', `${GUNTER}gsat-7.htm`, /^GSAT 7/],
  ['luch-5', 'Luch-5', 'Roscosmos', 'civil', 'https://en.wikipedia.org/wiki/Luch_5A', /^LUCH 5/, 'luch-5'],
  ['jdrs', 'JDRS (LUCAS)', 'JAXA', 'civil', `${GUNTER}jdrs-1.htm`, /^LUCAS|^JDRS/],
  ['blagovest', 'Blagovest', 'Russian armed forces', 'military', 'https://www.russianspaceweb.com/blagovest.html', /^BLAGOVEST/],

  // Earth observation
  ['landsat-7', 'Landsat 7', 'USGS and NASA', 'civil',
    'https://www.usgs.gov/news/national-news-release/end-era-landsat-7-decommissioned-after-25-years-earth-observation',
    /^LANDSAT 7\b/, 'landsat-7'],
  ['landsat-8-9', 'Landsat 8 and 9', 'USGS and NASA', 'civil', 'https://www.usgs.gov/landsat-missions/landsat-8',
    /^LANDSAT [89]\b/, 'landsat-8'],
  ['terra', 'Terra', 'NASA', 'civil', 'https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/',
    /^TERRA\b/, 'terra'],
  ['aqua', 'Aqua', 'NASA', 'civil', 'https://science.nasa.gov/mission/aqua/about-aqua-spacecraft-and-instruments/', /^AQUA\b/, 'aqua'],
  ['aura', 'Aura', 'NASA', 'civil', 'https://science.nasa.gov/mission/aura/about-aura', /^AURA\b/, 'aqua'],
  ['icesat-2', 'ICESat-2', 'NASA', 'civil', `${GUNTER}icesat-2.htm`, /^ICESAT 2/, 'icesat-2'],
  ['grace-fo', 'GRACE Follow-On', 'NASA and the German Research Centre for Geosciences', 'civil',
    'https://gracefo.jpl.nasa.gov/about/partners', /^GRACE FO/, 'grace-fo'],
  ['gpm', 'GPM Core Observatory', 'NASA and JAXA', 'civil', `${GUNTER}gpm-core.htm`, /^GPM\b/, 'gpm'],
  ['smap', 'SMAP', 'NASA', 'civil', `${OSCAR}satellites/view/smap`, /^SMAP\b/],
  ['oco-2', 'OCO-2', 'NASA', 'civil', `${OSCAR}satellites/view/oco_2`, /^OCO 2\b/],
  ['swot', 'SWOT', 'NASA and CNES', 'civil', 'https://www.jpl.nasa.gov/press-kits/swot/quick-facts/', /^SWOT\b/, 'swot'],
  ['pace', 'PACE', 'NASA', 'civil', `${OSCAR}satellites/view/pace`, /^PACE\b/],
  ['nisar', 'NISAR', 'NASA and ISRO', 'civil', 'https://www.jpl.nasa.gov/press-kits/nisar/quick-facts/', /^NISAR\b/],
  ['sentinel-1', 'Sentinel-1', EU, 'intergovernmental', COPERNICUS, /^SENTINEL 1/, 'sentinel-1'],
  ['sentinel-2', 'Sentinel-2', EU, 'intergovernmental', COPERNICUS, /^SENTINEL 2/, 'sentinel-2'],
  ['sentinel-3', 'Sentinel-3', EU, 'intergovernmental', COPERNICUS, /^SENTINEL 3/, 'sentinel-3'],
  ['sentinel-5p', 'Sentinel-5P', EU, 'intergovernmental', COPERNICUS, /^SENTINEL 5P/],
  ['sentinel-6', 'Sentinel-6', EU, 'intergovernmental', COPERNICUS, /^SENTINEL 6|\(SENTINEL 6\)/, 'sentinel-6'],
  ['jason-3', 'Jason-3', 'NOAA, CNES and EUMETSAT', 'intergovernmental', `${OSCAR}satellites/view/jason_3`, /^JASON 3/, 'sentinel-6'],
  ['cryosat-2', 'CryoSat-2', 'ESA', 'intergovernmental', `${GUNTER}cryosat.htm`, /^CRYOSAT/, 'cryosat-2'],
  ['swarm', 'Swarm', 'ESA', 'intergovernmental', `${GUNTER}swarm.htm`, /^SWARM/, 'swarm'],
  ['smos', 'SMOS', 'ESA', 'intergovernmental', `${GUNTER}smos.htm`, /^SMOS\b/],
  ['earthcare', 'EarthCARE', 'ESA and JAXA', 'intergovernmental', `${GUNTER}earthcare.htm`, /^EARTHCARE/],
  ['envisat', 'Envisat', 'ESA', 'intergovernmental', `${GUNTER}envisat.htm`, /^ENVISAT/, 'envisat'],
  ['rcm', 'RADARSAT Constellation', 'Government of Canada', 'civil',
    'https://www.asc-csa.gc.ca/eng/satellites/radarsat/technical-features/radarsat-comparison.asp', /^RCM\b/, 'rcm'],
  ['scisat', 'SCISAT', 'Canadian Space Agency', 'civil', `${OSCAR}satellites/view/scisat_1`, /^SCISAT/],
  ['alos-2', 'ALOS-2', 'JAXA', 'civil', `${GUNTER}alos-2.htm`, /^ALOS 2/, 'alos-2'],
  ['alos-4', 'ALOS-4', 'JAXA', 'civil', `${GUNTER}alos-4.htm`, /^ALOS 4/],
  ['gcom', 'GCOM', 'JAXA', 'civil', `${OSCAR}satellites/view/gcom_w`, /^GCOM/],
  ['gaofen', 'Gaofen', 'China National Space Administration', 'civil', `${OSCAR}satelliteprogrammes/view/gf`, /^GAOFEN|^GF \d/],
  ['resourcesat', 'Resourcesat', 'ISRO', 'civil', `${OSCAR}satellites/view/resourcesat_2`, /^RESOURCESAT/],
  ['cartosat', 'Cartosat', 'ISRO', 'civil', `${OSCAR}satellites/view/cartosat_3`, /^CARTOSAT/],
  ['resurs-p', 'Resurs-P', 'Roscosmos', 'civil', `${GUNTER}resurs-p.htm`, /^RESURS P/],

  // Astronomy and geodesy
  ['hubble', 'Hubble Space Telescope', 'NASA and ESA', 'civil', `${GUNTER}hst.htm`, /^HST\b|HUBBLE/, 'hubble'],
  ['chandra', 'Chandra X-ray Observatory', 'NASA', 'civil', 'https://science.nasa.gov/mission/chandra', /^CXO\b|CHANDRA/, 'chandra'],
  ['fermi', 'Fermi Gamma-ray Space Telescope', 'NASA, with the Department of Energy', 'civil',
    'https://imagine.gsfc.nasa.gov/observatories/satellite/fermi', /^FERMI\b|^GLAST\b|^FGRST/, 'fermi'],
  ['nustar', 'NuSTAR', 'NASA', 'civil', 'https://www.jpl.nasa.gov/news/press_kits/NuSTARpresskit.pdf', /^NUSTAR/, 'nustar'],
  ['ixpe', 'IXPE', 'NASA and the Italian Space Agency', 'civil', 'https://heasarc.gsfc.nasa.gov/docs/ixpe/about', /^IXPE/],
  ['tess', 'TESS', 'NASA', 'civil', `${GUNTER}explorer_tess.htm`, /^TESS\b/, 'tess'],
  ['xmm-newton', 'XMM-Newton', 'ESA', 'intergovernmental',
    'https://www.esa.int/Science_Exploration/Space_Science/XMM-Newton/XMM-Newton_factsheet', /^XMM/, 'xmm-newton'],
  ['integral', 'INTEGRAL', 'ESA', 'intergovernmental',
    'https://www.esa.int/Science_Exploration/Space_Science/Integral/Mission_accomplished_for_Integral_ESA_s_gamma-ray_telescope',
    /^INTEGRAL/],
  ['xrism', 'XRISM', 'JAXA and NASA', 'civil', `${GUNTER}xrism.htm`, /^XRISM/],
  ['astrosat', 'AstroSat', 'ISRO', 'civil', 'https://www.isro.gov.in/ISRO_EN/AstroSat.html', /^ASTROSAT/],
  ['hxmt', 'Insight-HXMT', 'Chinese Academy of Sciences and partners', 'civil', `${GUNTER}hxmt.htm`, /^HXMT/],
  ['einstein-probe', 'Einstein Probe', 'Chinese Academy of Sciences, with ESA', 'civil', `${GUNTER}einstein-probe.htm`,
    /^EINSTEIN PROBE/],
  ['lageos-2', 'LAGEOS-2', 'Italian Space Agency and NASA', 'civil', `${GUNTER}lageos.htm`, /^LAGEOS 2/, 'lageos-2'],
  ['lageos', 'LAGEOS', 'NASA', 'civil', `${GUNTER}lageos.htm`, /^LAGEOS/, 'lageos-1'],
  ['starlette', 'Starlette and Stella', 'CNES', 'civil', `${GUNTER}starlette.htm`, /^STARLETTE|^STELLA\b/, 'starlette'],
  ['lares', 'LARES', 'Italian Space Agency', 'civil', `${GUNTER}lares.htm`, /^LARES/, 'lares'],

  // By designation alone
  ['usa', 'United States military satellite', 'United States armed forces (by its USA designation)', 'military',
    'https://en.wikipedia.org/wiki/List_of_USA_satellites', /^USA \d+\b/],
  ['cosmos', 'Soviet or Russian state satellite', 'Soviet Union or Russia (by its Cosmos designation)', 'unspecified',
    'https://en.wikipedia.org/wiki/Kosmos_(satellite)', /^COSMOS \d+\b/]
];

export const GOVERNMENT_PROGRAMS: readonly GovernmentProgram[] = ROWS.map(
  ([id, name, owner, ownerClass, ownerSource, names, modelId]) => ({
    id, name, owner, ownerClass, ownerSource, names, ...(modelId === undefined ? {} : { modelId })
  })
);

/** A catalogue name as the patterns expect it. */
export function catalogueKey(name: string): string {
  return name.toUpperCase().replace(/\s*\(FALLBACK\)\s*$/, '').replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
}

const NOT_A_SATELLITE = /\bDEB\b|\bR\/B\b|\bAKM\b|\bPKM\b/;

/** The government programme a catalogue object belongs to, or null for a commercial or unlisted object. */
export function governmentProgramFor(name: string): GovernmentProgram | null {
  const key = catalogueKey(name);
  if (NOT_A_SATELLITE.test(key)) return null;
  for (const program of GOVERNMENT_PROGRAMS) if (program.names.test(key)) return program;
  return null;
}

const CLASS_LABEL: Record<OwnerClass, string> = {
  civil: 'civil government', military: 'military', intergovernmental: 'intergovernmental', unspecified: 'government'
};

/** One line for the panel: whose the object is. */
export function ownerLine(name: string): string {
  const program = governmentProgramFor(name);
  return program
    ? `${program.owner} · ${CLASS_LABEL[program.ownerClass]} · ${program.name}`
    : 'Not on the government list: a commercial, amateur or unlisted object';
}
