import { craft, dishOn, foldingWing, strut } from './familyBuilders';
import { PANEL_DENSITY, box, cylinder, dish, truss } from './partBuilders';
import type { Part, SpacecraftModel } from './spacecraftModel';

/**
 * Design families of government satellites: weather, navigation, relay,
 * military communications and warning, Earth observation and astronomy.
 * One model stands for every satellite built to the same design.
 *
 * The published figures were read on 2026-12-26 from the pages listed with
 * each model, through a reader that returns a page's text. `assumptions`
 * says which figures those are; every other size is a representative choice.
 * Solar panels are weighed by area (see `PANEL_KG_M2`); everything else
 * shares the rest of the published mass by volume.
 * Layouts are axis-aligned solids: +X is the flight direction, +Z looks at
 * the Earth, and the solar wings run along ±Y and fold for launch.
 */

/** The pages the figures were read from. */
export const FAMILY_PAGE = {
  goesNKit: 'https://www.nasa.gov/pdf/148786main_GOES-N-Kit-V10_3.pdf',
  goesNSheet: 'https://www.nasa.gov/pdf/112855main_GOESNOPWeb1.pdf',
  himawariGunter: 'https://space.skyrocket.de/doc_sdat/himawari-8.htm',
  himawariJma: 'https://www.data.jma.go.jp/mscweb/ja/info/spsg_spacecraft.html',
  mtgEsa: 'https://www.esa.int/Applications/Observing_the_Earth/Meteorological_missions/meteosat_third_generation/Facts_and_figures',
  mtgFlight: 'https://issfd.org/ISSFD_2024/ISSFD2024_7-4.pdf',
  fy2: 'https://space.skyrocket.de/doc_sdat/fy-2.htm',
  fy2Sf101: 'https://spaceflight101.com/spacecraft/?p=2041',
  fy4: 'https://spaceflight101.com/spacecraft/?p=3109',
  elektro: 'https://space.skyrocket.de/doc_sdat/elektro-l.htm',
  elektroSf101: 'https://spaceflight101.com/spacecraft/?p=2867',
  insat3d: 'https://www.isro.gov.in/INSAT_3D.html',
  noaaNPrime: 'https://origin.cpc.ncep.noaa.gov/products/stratosphere/strat_a_f/NOAA-N_Prime.pdf',
  metop: 'https://www.esa.int/Applications/Observing_the_Earth/Meteorological_missions/MetOp/Spacecraft_specifications',
  dmsp: 'https://www.spaceforce.mil/About-Us/Fact-Sheets/Article/2197779/defense-meteorological-satellite-program/',
  fy3: 'https://spaceflight101.com/spacecraft/?p=3469',
  meteorM: 'https://spaceflight101.com/spacecraft/?p=290',
  glonassK: 'https://spaceflight101.com/spacecraft/?p=1837',
  beidouGeo: 'https://spaceflight101.com/spacecraft/?p=979',
  qzss: 'https://space.skyrocket.de/doc_sdat/qzs-2.htm',
  navic: 'https://www.isro.gov.in/IRNSS_1A.html',
  tdrs1: 'https://space.skyrocket.de/doc_sdat/tdrs-1.htm',
  tdrs1Nasa: 'https://www.nasa.gov/wp-content/uploads/static/history/SP-4012/vol3/p426.htm',
  wgs: 'https://spaceflight101.com/spacecraft/?p=1443',
  almanac: 'https://www.airandspaceforces.com/app/uploads/2025/06/Almanac2025_Space-Systems.pdf',
  aehf: 'https://space.skyrocket.de/doc_sdat/aehf-1.htm',
  muos: 'https://space.skyrocket.de/doc_sdat/muos-1.htm',
  sbirs: 'https://www.airandspaceforces.com/weapons/sbirs/',
  dsp: 'https://space.skyrocket.de/doc_sdat/dsp-3.htm',
  skynet5: 'https://space.skyrocket.de/doc_sdat/skynet-5.htm',
  skynetWiki: 'https://en.wikipedia.org/wiki/Skynet_(satellite)',
  luch5: 'https://space.skyrocket.de/doc_sdat/luch-5a.htm',
  landsat7: 'https://www.usgs.gov/landsat-missions/landsat-7',
  landsat7Eo: 'https://www.eoportal.org/satellite-missions/landsat-7',
  sentinel3: 'https://sentiwiki.copernicus.eu/web/s3-mission',
  sentinel3Esa: 'https://www.esa.int/Applications/Observing_the_Earth/Copernicus/Sentinel-3/Facts_and_figures',
  icesat2: 'https://www.nasa.gov/sites/default/files/atoms/files/factsheet082820180.pdf',
  gpm: 'https://www.nasa.gov/sites/default/files/files/GPM-Press-Kit_2014.pdf',
  gpmSf101: 'https://spaceflight101.com/spacecraft/?p=573',
  swot: 'https://www.jpl.nasa.gov/press-kits/swot/quick-facts/',
  fermi: 'https://imagine.gsfc.nasa.gov/educators/programs/fermi/multimedia/docs/fermi_fact_sheet.pdf',
  nustar: 'https://www.jpl.nasa.gov/news/press_kits/NuSTARpresskit.pdf',
  tess: 'https://spaceflight101.com/tess/?p=236',
  xmm: 'https://www.esa.int/Science_Exploration/Space_Science/XMM-Newton/XMM-Newton_factsheet',
  xmmGunter: 'https://space.skyrocket.de/doc_sdat/xmm.htm',
  rcm: 'https://www.asc-csa.gc.ca/eng/satellites/radarsat/technical-features/radarsat-comparison.asp',
  alos2: 'https://www.eoportal.org/satellite-missions/alos-2',
  icesat2Gunter: 'https://space.skyrocket.de/doc_sdat/icesat-2.htm',
  swotCraft: 'https://www.jpl.nasa.gov/press-kits/swot/mission-overview/spacecraft'
} as const;

/** A dish on the Earth-facing deck, looking down. */
const deckDish = (label: string, xM: number, yM: number, deckZM: number, radiusM: number): Part =>
  dishOn(label, 'z', 1, [xM, yM, deckZM], radiusM);

// ── Weather, in the geostationary belt ──────────────────────────────────────

function goesN(): SpacecraftModel {
  return craft({
    id: 'goes-n', name: 'GOES-N series (GOES-13 to 15)', kind: 'weather', massKg: 3_133, massBasis: 'at launch',
    sources: [FAMILY_PAGE.goesNKit, FAMILY_PAGE.goesNSheet],
    assumptions: 'Published: 3,133 kg at launch, a body 4.2 m by 1.88 m, one solar wing reaching 8.4 m from the body, and an '
      + '8.5 m magnetometer boom. The same sheet gives the panel as 8.2 m on a yoke of 2.3 × 1.8 m, which does not add up to '
      + '8.4 m; the 8.4 m is kept. The wing is drawn as a yoke and two hinged panels so that it can fold; its 2.6 m breadth, '
      + 'where the boom points and the instrument layout are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [1.88, 1.88, 4.2]),
      box('imager', 'silver-foil', [0.35, 0, 2.4], [0.9, 1.3, 0.6]),
      box('sounder', 'silver-foil', [-0.55, 0, 2.35], [0.7, 1.2, 0.5]),
      deckDish('downlink antenna', 0, -0.6, 2.1, 0.35),
      cylinder('apogee engine nozzle', 'dark', 'z', [0, 0, -2.3], 0.4, 0.18, { endRadiusM: 0.32, hollow: true, openEnded: true }),
      cylinder('magnetometer boom', 'bare-metal', 'y', [0, 5.19, -1.6], 8.5, 0.03)
    ],
    halfWidthM: 0.94, wing: { lengthM: 8.4, widthM: 2.6, panels: 2, yokeM: 1.8 }, wingSides: [-1]
  });
}

function himawari(): SpacecraftModel {
  return craft({
    id: 'himawari', name: 'Himawari-8 and -9', kind: 'weather', massKg: 3_500, massBasis: 'at launch (about 1,300 kg dry)',
    sources: [FAMILY_PAGE.himawariGunter, FAMILY_PAGE.himawariJma],
    assumptions: 'Published: about 3,500 kg at launch and about 8 m long with its single solar panel. The body size, the wing\'s '
      + 'breadth and its two panels are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.4, 2.2, 3.2]),
      box('imager', 'silver-foil', [0.3, 0, 1.95], [1.3, 1.5, 0.7]),
      deckDish('Ku-band antenna', -0.85, -0.6, 1.6, 0.45),
      deckDish('Ka-band antenna', -0.85, 0.6, 1.6, 0.45),
      cylinder('apogee engine nozzle', 'dark', 'z', [0, 0, -1.8], 0.4, 0.18, { endRadiusM: 0.32, hollow: true, openEnded: true })
    ],
    halfWidthM: 1.1, wing: { lengthM: 5.8, widthM: 2.4, panels: 2, yokeM: 1.0 }, wingSides: [-1]
  });
}

function meteosatThirdGeneration(): SpacecraftModel {
  return craft({
    id: 'meteosat-third-generation', name: 'Meteosat Third Generation', kind: 'weather', massKg: 3_800, massBasis: 'at launch',
    sources: [FAMILY_PAGE.mtgEsa, FAMILY_PAGE.mtgFlight],
    assumptions: 'Published: 2.3 × 2.8 × 5.2 m stowed (the imaging satellites), 3,800 kg, two solar wings. The wing size and '
      + 'the instrument layout are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.3, 2.8, 5.2]),
      cylinder('imager baffle', 'white-paint', 'z', [0.25, 0, 3.0], 0.8, 0.75, { hollow: true }),
      box('lightning imager', 'dark', [-0.75, 0, 2.8], [0.6, 0.9, 0.4]),
      cylinder('apogee engine nozzle', 'dark', 'z', [0, 0, -2.8], 0.4, 0.18, { endRadiusM: 0.32, hollow: true, openEnded: true })
    ],
    halfWidthM: 1.4, wing: { lengthM: 4.4, widthM: 2.2, panels: 2 }
  });
}

function fengyun2(): SpacecraftModel {
  return craft({
    id: 'fengyun-2', name: 'Fengyun-2', kind: 'weather', massKg: 680, massBasis: 'in orbit (1,380 kg at launch)',
    sources: [FAMILY_PAGE.fy2, FAMILY_PAGE.fy2Sf101],
    assumptions: 'Published: a drum 2.1 m across turning 100 times a minute, about 4.5 m high on station, 680 kg in orbit. The '
      + 'split between the drum and the antenna stack is representative.',
    attitude: 'spin', spinPeriodS: 0.6,
    parts: [
      cylinder('drum with body-mounted cells', 'solar-cell', 'z', [0, 0, 0.45], 1.6, 1.05),
      cylinder('despun antenna mast', 'bare-metal', 'z', [0, 0, -1.3], 1.9, 0.25),
      cylinder('antenna head', 'white-paint', 'z', [0, 0, -2.75], 1.0, 0.45)
    ]
  });
}

function fengyun4(): SpacecraftModel {
  return craft({
    id: 'fengyun-4', name: 'Fengyun-4', kind: 'weather', massKg: 5_300, massBasis: 'at launch',
    sources: [FAMILY_PAGE.fy4],
    assumptions: 'Published: 5,300 kg at launch and a single solar wing of three panels. No size was found: body and wing are '
      + 'representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.6, 2.4, 4.0]),
      box('imager', 'silver-foil', [0.45, 0.2, 2.35], [1.3, 1.4, 0.7]),
      box('sounder', 'silver-foil', [-0.75, 0.2, 2.3], [0.9, 1.2, 0.6]),
      deckDish('downlink antenna', 0, -0.85, 2.0, 0.3)
    ],
    halfWidthM: 1.2, wing: { lengthM: 9.4, widthM: 2.6, panels: 3, yokeM: 1.0 }, wingSides: [-1]
  });
}

function elektroL(): SpacecraftModel {
  return craft({
    id: 'elektro-l', name: 'Elektro-L', kind: 'weather', massKg: 1_740, massBasis: 'at launch (the first of the series)',
    sources: [FAMILY_PAGE.elektro, FAMILY_PAGE.elektroSf101],
    assumptions: 'Published: 1,740 kg at launch on the Navigator bus, two solar wings. No size was found: the six-sided bus is '
      + 'drawn as a drum, and its size and the wings are representative.',
    parts: [
      cylinder('Navigator bus', 'gold-foil', 'z', [0, 0, -0.6], 1.2, 1.15),
      box('scanner', 'silver-foil', [0, 0, 0.75], [1.3, 1.3, 1.5]),
      cylinder('scanner baffle', 'dark', 'z', [0, 0, 1.75], 0.5, 0.4, { hollow: true }),
      deckDish('relay antenna', 0, 0.95, 0, 0.3)
    ],
    halfWidthM: 1.15, wingAtM: [0, -0.6], wing: { lengthM: 4.0, widthM: 1.5, panels: 3, yokeM: 0.7 }
  });
}

function insat3d(): SpacecraftModel {
  return craft({
    id: 'insat-3d', name: 'INSAT-3D series', kind: 'weather', massKg: 2_060, massBasis: 'at lift-off',
    sources: [FAMILY_PAGE.insat3d],
    assumptions: 'Published: 2.4 × 1.6 × 1.5 m, 2,060 kg at lift-off, one solar panel of 1,164 W. The wing\'s size and the '
      + 'solar sail on its boom, which balances the wing, are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [1.6, 1.5, 2.4]),
      box('imager', 'silver-foil', [0.3, 0, 1.45], [0.8, 0.9, 0.5]),
      box('sounder', 'silver-foil', [-0.45, 0, 1.4], [0.6, 0.8, 0.4]),
      cylinder('sail boom', 'bare-metal', 'y', [0, 4.25, 0], 7.0, 0.03),
      cylinder('solar sail', 'silver-foil', 'y', [0, 8.5, 0], 1.5, 0.05, { endRadiusM: 0.9, hollow: true, densityFactor: 0.05 })
    ],
    halfWidthM: 0.75, wing: { lengthM: 4.6, widthM: 1.6, panels: 2, yokeM: 0.8 }, wingSides: [-1]
  });
}

// ── Weather, in low orbit ───────────────────────────────────────────────────

function noaaPoes(): SpacecraftModel {
  return craft({
    id: 'noaa-poes', name: 'NOAA polar weather satellite (TIROS-N class)', kind: 'weather', massKg: 1_420,
    massBasis: 'at lift-off (NOAA-19)',
    sources: [FAMILY_PAGE.noaaNPrime],
    assumptions: 'Published: a body 4.19 m long and 1.88 m across, one array of 2.73 × 6.14 m, 1,419.8 kg at lift-off for '
      + 'NOAA-19. The array is drawn as four hinged panels on a 1.4 m boom; the instrument layout is representative.',
    parts: [
      cylinder('body', 'gold-foil', 'x', [0, 0, 0], 4.19, 0.94),
      box('instrument platform', 'silver-foil', [1.1, 0, 0.95], [1.8, 1.4, 0.3]),
      box('radiometer', 'dark', [1.5, 0.3, 1.25], [0.5, 0.4, 0.3]),
      cylinder('search and rescue antenna', 'bare-metal', 'z', [-0.9, 0.5, 1.5], 1.2, 0.03)
    ],
    halfWidthM: 0.94, wingAtM: [-0.73, 0], wing: { lengthM: 7.54, widthM: 2.73, panels: 4, yokeM: 1.4 }, wingSides: [-1]
  });
}

function metop(): SpacecraftModel {
  return craft({
    id: 'metop', name: 'MetOp', kind: 'weather', massKg: 4_085, massBasis: 'total',
    sources: [FAMILY_PAGE.metop],
    assumptions: 'Published: 4,085 kg, 6.3 × 2.5 × 2.5 m at launch, 17.6 × 6.6 × 5.0 m in orbit, a solar array of 255 kg. '
      + 'The single array runs aft to make the 17.6 m and its panels carry the 255 kg; its 3.3 m breadth, the antennas and '
      + 'the instrument layout are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [6.3, 2.5, 2.5]),
      box('scatterometer antennas', 'bare-metal', [-1.4, 0, 1.3], [0.3, 6.6, 0.1], { densityFactor: 0.3 }),
      box('sounder', 'silver-foil', [1.9, 0, 1.6], [1.6, 1.6, 0.7]),
      box('radiometer', 'dark', [0.3, 0.5, 1.5], [0.8, 0.8, 0.5]),
      cylinder('ozone instrument', 'white-paint', 'z', [2.8, -0.7, 1.45], 0.4, 0.3),
      cylinder('search and rescue antenna', 'bare-metal', 'z', [-2.0, 0, -2.15], 1.8, 0.05)
    ],
    assemblies: [foldingWing('solar array', [-3.15, 0, 0], '-x', {
      lengthM: 11.3, widthM: 3.3, panels: 6, yokeM: 1.7, arealDensityKgM2: 255 / (9.6 * 3.3)
    })]
  });
}

function dmsp(): SpacecraftModel {
  return craft({
    id: 'dmsp', name: 'DMSP Block 5D-3', kind: 'weather', massKg: 1_236, massBasis: 'as listed by the Space Force',
    sources: [FAMILY_PAGE.dmsp],
    assumptions: 'Published: 1,236.4 kg and 7.62 m long with its solar panels out; one array. The split of that length '
      + 'between body and array, and both their breadths, are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [3.5, 1.2, 1.2]),
      box('imager', 'dark', [1.2, 0, 0.75], [0.7, 0.6, 0.3]),
      box('microwave sounder', 'silver-foil', [0.1, 0, 0.9], [0.8, 0.8, 0.6]),
      box('sunshade', 'white-paint', [1.85, 0, 0.1], [0.2, 1.2, 1.4], { densityFactor: 0.1 })
    ],
    assemblies: [foldingWing('solar array', [-1.75, 0, 0], '-x', { lengthM: 3.92, widthM: 3.0, panels: 4, yokeM: 0.8 })]
  });
}

function fengyun3(): SpacecraftModel {
  return craft({
    id: 'fengyun-3', name: 'Fengyun-3', kind: 'weather', massKg: 2_300, massBasis: 'at launch (sources give 2,300 to 2,500 kg)',
    sources: [FAMILY_PAGE.fy3],
    assumptions: 'Published: 4.4 × 2.0 × 2.0 m stowed, 10.0 m across with its one array of four panels and 22.5 m². The '
      + 'instrument layout is representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [4.4, 2.0, 2.0]),
      box('imager', 'silver-foil', [1.2, 0, 1.3], [1.2, 1.2, 0.6]),
      box('microwave imager', 'white-paint', [-1.3, 0, 1.4], [1.0, 1.0, 0.8], { densityFactor: 0.3 }),
      cylinder('sounder', 'dark', 'z', [0, 0.4, 1.2], 0.4, 0.3)
    ],
    halfWidthM: 1.0, wing: { lengthM: 8.0, widthM: 3.2, panels: 4, yokeM: 1.0 }, wingSides: [-1]
  });
}

function meteorM(): SpacecraftModel {
  return craft({
    id: 'meteor-m', name: 'Meteor-M', kind: 'weather', massKg: 2_700, massBasis: 'at launch',
    sources: [FAMILY_PAGE.meteorM],
    assumptions: 'Published: 2,700 kg, two Sun-tracking arrays of five panels each, 14 m from tip to tip. The drum-shaped '
      + 'body, the wings\' breadth and the instruments are representative.',
    parts: [
      cylinder('body', 'white-paint', 'x', [0, 0, 0], 5.0, 1.25),
      box('instrument deck', 'silver-foil', [0.4, 0, 1.35], [3.2, 1.6, 0.3]),
      box('scanner', 'dark', [1.4, 0, 1.7], [0.8, 0.8, 0.4]),
      box('radar antenna', 'bare-metal', [-0.6, 0, 1.6], [1.8, 0.5, 0.2], { densityFactor: 0.3 })
    ],
    halfWidthM: 1.25, wing: { lengthM: 5.75, widthM: 2.0, panels: 5, yokeM: 0.75 }
  });
}

// ── Navigation ──────────────────────────────────────────────────────────────

function navigationDeck(deckZM: number, radiusM: number): Part[] {
  return [
    cylinder('navigation antenna array', 'white-paint', 'z', [0, 0, deckZM + 0.15], 0.3, radiusM),
    cylinder('laser reflector', 'bare-metal', 'z', [radiusM * 0.6, radiusM * 0.6, deckZM + 0.05], 0.1, 0.15)
  ];
}

function glonassK(): SpacecraftModel {
  return craft({
    id: 'glonass-k', name: 'GLONASS-K', kind: 'navigation', massKg: 935, massBasis: 'at launch', attitude: 'yaw-steering',
    sources: [FAMILY_PAGE.glonassK],
    assumptions: 'Published: 935 kg on the Ekspress-1000K bus, two solar wings of three panels each. No size was found: body '
      + 'and wings are representative.',
    parts: [box('body', 'gold-foil', [0, 0, 0], [1.4, 1.4, 2.0]), ...navigationDeck(1.0, 0.6)],
    halfWidthM: 0.7, wing: { lengthM: 4.2, widthM: 1.5, panels: 3, yokeM: 0.6 }
  });
}

function beidou3Geo(): SpacecraftModel {
  return craft({
    id: 'beidou-3-geo', name: 'BeiDou-3 (geostationary and inclined)', kind: 'navigation', massKg: 4_600,
    massBasis: 'at launch (geostationary; 4,200 kg for the inclined ones)',
    sources: [FAMILY_PAGE.beidouGeo],
    assumptions: 'Published: 4,600 kg at launch on the DFH-3B bus, a body of 2.2 × 2.0 × 3.1 m and two solar wings of three '
      + 'panels each. The wings\' size and the antennas are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.2, 2.0, 3.1]),
      ...navigationDeck(1.55, 0.7),
      dishOn('C-band antenna', 'x', 1, [1.1, 0, 0.6], 0.7),
      dishOn('S-band antenna', 'x', -1, [-1.1, 0, 0.6], 0.7)
    ],
    halfWidthM: 1.0, wing: { lengthM: 8.0, widthM: 2.2, panels: 3, yokeM: 1.4 }
  });
}

function qzss(): SpacecraftModel {
  return craft({
    id: 'qzss', name: 'Quasi-Zenith Satellite (Michibiki)', kind: 'navigation', massKg: 4_000, massBasis: 'at launch',
    attitude: 'yaw-steering',
    sources: [FAMILY_PAGE.qzss],
    assumptions: 'Published: 4,000 kg on the DS-2000 bus with two solar wings (the second and fourth satellites; the first '
      + 'is on another bus). No size was found: body, wings and the antenna are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.4, 2.4, 5.0]),
      cylinder('L-band helical array', 'white-paint', 'z', [0, 0, 2.95], 0.9, 0.9),
      cylinder('laser reflector', 'bare-metal', 'z', [0.9, 0.9, 2.55], 0.1, 0.15)
    ],
    halfWidthM: 1.2, wing: { lengthM: 7.3, widthM: 2.3, panels: 3, yokeM: 0.8 }
  });
}

function navic(): SpacecraftModel {
  return craft({
    id: 'navic', name: 'NavIC (IRNSS)', kind: 'navigation', massKg: 1_425, massBasis: 'at lift-off (614 kg dry)',
    sources: [FAMILY_PAGE.navic],
    assumptions: 'Published: 1.58 × 1.50 × 1.50 m, 1,425 kg at lift-off, two solar panels giving 1,660 W. The panels\' size and '
      + 'the antenna deck are representative.',
    parts: [box('body', 'gold-foil', [0, 0, 0], [1.5, 1.5, 1.58]), ...navigationDeck(0.79, 0.55)],
    halfWidthM: 0.75, wing: { lengthM: 2.9, widthM: 1.5, panels: 1, yokeM: 0.6 }
  });
}

// ── Relay, military communications and missile warning ──────────────────────

function tdrsFirstGeneration(): SpacecraftModel {
  return craft({
    id: 'tdrs-first-generation', name: 'TDRS, first generation (TDRS-1 to 7)', kind: 'relay', massKg: 2_268, massBasis: 'in orbit',
    sources: [FAMILY_PAGE.tdrs1, FAMILY_PAGE.tdrs1Nasa],
    assumptions: 'Published: 2,268 kg, 17.4 m across the solar panels and 13.4 m across the two 4.9 m dishes, a six-sided '
      + 'body 2.4 m across and 1.27 m deep, panels of 3.94 × 3.62 m. The body is drawn as a drum; the booms and the smaller '
      + 'antennas are representative.',
    parts: [
      cylinder('body', 'gold-foil', 'z', [0, 0, 0], 1.27, 1.2),
      strut('antenna boom', [1.1, 0, 0.3], [4.25, 0, 0.3]),
      strut('antenna boom', [-4.25, 0, 0.3], [-1.1, 0, 0.3]),
      dishOn('single-access antenna', 'z', 1, [4.25, 0, 0.34], 2.45, 0.75),
      dishOn('single-access antenna', 'z', 1, [-4.25, 0, 0.34], 2.45, 0.75),
      deckDish('space-to-ground antenna', 0, 0, 0.635, 1.0),
      box('multiple-access array', 'white-paint', [0, 0, -0.75], [1.6, 1.6, 0.25])
    ],
    halfWidthM: 1.2, wing: { lengthM: 7.5, widthM: 3.62, panels: 2, yokeM: 3.56 }
  });
}

function widebandGlobalSatcom(): SpacecraftModel {
  return craft({
    id: 'wgs', name: 'Wideband Global SATCOM', kind: 'communications', massKg: 5_987, massBasis: 'at launch',
    sources: [FAMILY_PAGE.wgs, FAMILY_PAGE.almanac],
    assumptions: 'Published: about 5,987 kg at launch on the BSS-702HP bus and 41 m from tip to tip of the solar wings. The '
      + 'body size, the wings\' breadth and the antennas are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [3.2, 3.4, 5.5]),
      box('X-band phased arrays', 'white-paint', [0, 0, 2.85], [2.4, 2.4, 0.2]),
      dish('Ka-band antenna', 'z', 1, [2.3, 0.9, 2.0], 0.7),
      dish('Ka-band antenna', 'z', 1, [2.3, -0.9, 2.0], 0.7),
      dish('Ka-band antenna', 'z', 1, [-2.3, 0.9, 2.0], 0.7),
      dish('Ka-band antenna', 'z', 1, [-2.3, -0.9, 2.0], 0.7),
      box('radiator', 'radiator', [0, 0, -1.0], [3.3, 2.6, 2.4], { densityFactor: 0.05 })
    ],
    halfWidthM: 1.7, wing: { lengthM: 18.8, widthM: 2.5, panels: 6, yokeM: 2.0 }
  });
}

function advancedEhf(): SpacecraftModel {
  return craft({
    id: 'aehf', name: 'Advanced EHF', kind: 'communications', massKg: 6_168, massBasis: 'at launch',
    sources: [FAMILY_PAGE.aehf, FAMILY_PAGE.almanac],
    assumptions: 'Published: 6,168 kg at launch on the A2100M bus, 9.4 m long and 29.9 m across the solar wings, which have '
      + 'five segments each. The body size, the wings\' breadth and the antennas are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.4, 2.4, 5.0]),
      box('payload wing', 'silver-foil', [2.95, 0, 1.6], [3.5, 1.6, 0.5]),
      box('payload wing', 'silver-foil', [-2.95, 0, 1.6], [3.5, 1.6, 0.5]),
      dishOn('spot antenna', 'z', 1, [3.6, 0, 1.85], 0.6),
      dishOn('spot antenna', 'z', 1, [-3.6, 0, 1.85], 0.6),
      dishOn('crosslink antenna', 'x', 1, [1.2, 0, -1.2], 0.5),
      dishOn('crosslink antenna', 'x', -1, [-1.2, 0, -1.2], 0.5),
      box('phased arrays', 'white-paint', [0, 0, 2.6], [1.6, 1.6, 0.2])
    ],
    halfWidthM: 1.2, wing: { lengthM: 13.75, widthM: 2.3, panels: 5, yokeM: 1.25 }
  });
}

function mobileUserObjectiveSystem(): SpacecraftModel {
  return craft({
    id: 'muos', name: 'Mobile User Objective System', kind: 'communications', massKg: 6_740, massBasis: 'at launch (3,812 kg dry)',
    sources: [FAMILY_PAGE.muos, FAMILY_PAGE.almanac],
    assumptions: 'Published: 6,740 kg at launch on the A2100M bus and 27.4 m across the solar arrays. The body size, the wings\' '
      + 'breadth and the two mesh reflectors on their booms are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.4, 2.4, 6.0]),
      strut('reflector boom', [1.1, 0, 2.6], [8.2, 0, 2.6], 0.15),
      dishOn('large mesh reflector', 'z', 1, [8.2, 0, 2.675], 7.0, 2.2),
      strut('reflector boom', [-4.2, 0, 2.6], [-1.1, 0, 2.6], 0.15),
      dishOn('small mesh reflector', 'z', 1, [-4.2, 0, 2.675], 2.7, 0.85),
      box('feed array', 'white-paint', [0, 0, 3.1], [1.6, 1.6, 0.2])
    ],
    halfWidthM: 1.2, wing: { lengthM: 12.5, widthM: 2.3, panels: 5, yokeM: 1.25 }
  });
}

function milstar(): SpacecraftModel {
  return craft({
    id: 'milstar', name: 'Milstar', kind: 'communications', massKg: 4_536, massBasis: 'as listed (10,000 lb)',
    sources: [FAMILY_PAGE.almanac],
    assumptions: 'Published: 10,000 lb, 15.5 m long and 35.4 m across the solar arrays. The split of that length between the '
      + 'body and its two payload wings, the arrays\' breadth and the antennas are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [4.0, 2.4, 2.4]),
      box('payload wing', 'silver-foil', [4.875, 0, 0.6], [5.75, 1.8, 0.8]),
      box('payload wing', 'silver-foil', [-4.875, 0, 0.6], [5.75, 1.8, 0.8]),
      dishOn('spot antenna', 'z', 1, [6.2, 0, 1.0], 0.6),
      dishOn('spot antenna', 'z', 1, [-6.2, 0, 1.0], 0.6),
      dishOn('crosslink antenna', 'x', 1, [7.75, 0, 0.6], 0.5),
      dishOn('crosslink antenna', 'x', -1, [-7.75, 0, 0.6], 0.5)
    ],
    halfWidthM: 1.2, wing: { lengthM: 16.5, widthM: 3.0, panels: 4, yokeM: 4.5 }
  });
}

function sbirsGeo(): SpacecraftModel {
  return craft({
    id: 'sbirs-geo', name: 'SBIRS (geosynchronous)', kind: 'observatory', massKg: 4_500, massBasis: 'at launch, approximate',
    sources: [FAMILY_PAGE.sbirs, 'https://space.skyrocket.de/doc_sdat/sbirs-geo-1.htm'],
    assumptions: 'Published: about 4,500 kg at launch on the A2100M bus and 14.9 × 6.7 × 6.1 m in orbit. The body size, the '
      + 'wings\' breadth and the sensors under their sunshade are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.4, 2.4, 4.6]),
      cylinder('sensor sunshade', 'white-paint', 'z', [0, 0, 3.05], 1.5, 0.9, { endRadiusM: 1.2, hollow: true, openEnded: true }),
      box('scanning sensor', 'dark', [0.35, 0, 2.5], [0.6, 0.8, 0.4]),
      box('staring sensor', 'dark', [-0.35, 0, 2.5], [0.6, 0.8, 0.4]),
      strut('antenna boom', [1.1, 0, 1.0], [2.75, 0, 1.0]),
      dishOn('downlink antenna', 'z', 1, [2.75, 0, 1.04], 0.6),
      strut('antenna boom', [-2.75, 0, 1.0], [-1.1, 0, 1.0]),
      dishOn('downlink antenna', 'z', 1, [-2.75, 0, 1.04], 0.6)
    ],
    halfWidthM: 1.2, wing: { lengthM: 6.25, widthM: 2.3, panels: 2, yokeM: 1.25 }
  });
}

function defenseSupportProgram(): SpacecraftModel {
  return craft({
    id: 'dsp', name: 'Defense Support Program', kind: 'observatory', massKg: 2_386, massBasis: 'as listed',
    sources: [FAMILY_PAGE.dsp, FAMILY_PAGE.almanac],
    assumptions: 'Published: 2,386 kg, turning six times a minute, 10.0 m high and 6.7 m across with its four solar paddles '
      + 'out. The split between drum, telescope and paddles is representative.',
    attitude: 'spin', spinPeriodS: 10,
    parts: [
      cylinder('drum with body-mounted cells', 'solar-cell', 'z', [0, 0, -0.5], 3.0, 1.4),
      cylinder('telescope', 'dark', 'z', [0, 0, 3.0], 4.0, 0.65, { hollow: true }),
      cylinder('sunshade', 'white-paint', 'z', [0, 0, 4.6], 0.8, 0.65, { endRadiusM: 0.95, hollow: true, openEnded: true }),
      box('solar paddle', 'solar-cell', [2.35, 0, -3.5], [2.0, 0.05, 3.0], { densityFactor: PANEL_DENSITY }),
      box('solar paddle', 'solar-cell', [-2.35, 0, -3.5], [2.0, 0.05, 3.0], { densityFactor: PANEL_DENSITY }),
      box('solar paddle', 'solar-cell', [0, 2.35, -3.5], [0.05, 2.0, 3.0], { densityFactor: PANEL_DENSITY }),
      box('solar paddle', 'solar-cell', [0, -2.35, -3.5], [0.05, 2.0, 3.0], { densityFactor: PANEL_DENSITY }),
      cylinder('paddle ring', 'bare-metal', 'z', [0, 0, -2.1], 0.2, 1.45)
    ]
  });
}

function skynet5(): SpacecraftModel {
  return craft({
    id: 'skynet-5', name: 'Skynet 5', kind: 'communications', massKg: 4_700, massBasis: 'at launch (the first of the four)',
    sources: [FAMILY_PAGE.skynet5, FAMILY_PAGE.skynetWiki],
    assumptions: 'Published: 4,700 kg on the Eurostar-3000S bus, two solar wings each about 15 m long. The body size, the '
      + 'wings\' breadth and the antennas are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.4, 2.9, 4.5]),
      dish('X-band antenna', 'z', 1, [1.9, 0, 1.8], 0.7),
      dish('X-band antenna', 'z', 1, [-1.9, 0, 1.8], 0.7),
      cylinder('UHF helix', 'bare-metal', 'z', [0.5, 0.6, 3.0], 1.5, 0.15),
      cylinder('UHF helix', 'bare-metal', 'z', [-0.5, -0.6, 3.0], 1.5, 0.15),
      box('nulling antenna', 'white-paint', [0, 0, 2.35], [0.9, 0.9, 0.2])
    ],
    halfWidthM: 1.45, wing: { lengthM: 15.0, widthM: 2.4, panels: 4, yokeM: 2.2 }
  });
}

function luch5(): SpacecraftModel {
  return craft({
    id: 'luch-5', name: 'Luch-5 relay satellite', kind: 'relay', massKg: 1_148, massBasis: 'as listed',
    sources: [FAMILY_PAGE.luch5],
    assumptions: 'Published: 1,148 kg on the Ekspress-1000A bus with two solar wings. No size was found: body, wings and '
      + 'the two relay dishes are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [1.5, 1.5, 2.2]),
      strut('antenna boom', [0.7, 0, 0.8], [2.9, 0, 0.8]),
      dishOn('relay antenna', 'z', 1, [2.9, 0, 0.84], 2.1, 0.65),
      strut('antenna boom', [-2.9, 0, 0.8], [-0.7, 0, 0.8]),
      dishOn('relay antenna', 'z', 1, [-2.9, 0, 0.84], 2.1, 0.65),
      deckDish('downlink antenna', 0, 0, 1.1, 0.4)
    ],
    halfWidthM: 0.75, wing: { lengthM: 4.8, widthM: 1.5, panels: 3, yokeM: 0.6 }
  });
}

// ── Earth observation and astronomy ─────────────────────────────────────────

function landsat7(): SpacecraftModel {
  return craft({
    id: 'landsat-7', name: 'Landsat 7', kind: 'earth-observation', massKg: 2_200, massBasis: 'approximate, as listed',
    sources: [FAMILY_PAGE.landsat7, FAMILY_PAGE.landsat7Eo],
    assumptions: 'Published: about 2,200 kg, 4.3 m long and 2.8 m across, one Sun-tracking array of four panels each '
      + '1.88 × 2.26 m. The yoke and the instrument layout are representative.',
    parts: [
      cylinder('body', 'gold-foil', 'x', [0, 0, 0], 4.3, 1.4),
      box('thematic mapper', 'silver-foil', [1.0, 0, 1.45], [1.6, 1.1, 0.6]),
      cylinder('mapper aperture', 'dark', 'z', [1.3, 0, 1.85], 0.2, 0.35),
      strut('antenna boom', [-1.6, 0, 1.3], [-1.6, 0, 2.4]),
      dishOn('X-band antenna', 'z', 1, [-1.6, 0, 2.4], 0.3)
    ],
    halfWidthM: 1.4, wingAtM: [-1.0, 0], wing: { lengthM: 8.72, widthM: 2.26, panels: 4, yokeM: 1.2 }, wingSides: [-1]
  });
}

function sentinel3(): SpacecraftModel {
  return craft({
    id: 'sentinel-3', name: 'Sentinel-3', kind: 'earth-observation', massKg: 1_250, massBasis: 'at launch',
    sources: [FAMILY_PAGE.sentinel3, FAMILY_PAGE.sentinel3Esa],
    assumptions: 'Published: 3.71 m high and 2.2 m square stowed, 1,250 kg at launch, one solar wing of 10 m². The wing\'s '
      + 'three panels and the instrument layout are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, -0.2], [2.2, 2.2, 3.31]),
      box('radiometer', 'silver-foil', [0.3, 0.2, 1.655], [1.2, 1.3, 0.4]),
      box('ocean colour cameras', 'dark', [-0.7, 0.2, 1.605], [0.6, 1.4, 0.3]),
      deckDish('altimeter antenna', 0.5, -0.75, 1.455, 0.3)
    ],
    halfWidthM: 1.1, wingAtM: [0, -0.2], wing: { lengthM: 7.3, widthM: 1.5, panels: 3, yokeM: 0.7 }, wingSides: [-1]
  });
}

function icesat2(): SpacecraftModel {
  return craft({
    id: 'icesat-2', name: 'ICESat-2', kind: 'science', massKg: 1_580, massBasis: 'total',
    sources: [FAMILY_PAGE.icesat2],
    assumptions: 'Published: 1,580 kg, 3.8 m tall on a base of 2.5 × 1.9 m, and 10.0 m across once its one solar array is '
      + 'out. The array\'s breadth and the instrument layout are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, -0.2], [2.5, 1.9, 3.4]),
      cylinder('laser telescope', 'dark', 'z', [0.3, 0, 1.7], 0.4, 0.45, { hollow: true }),
      box('laser bench', 'silver-foil', [-0.7, 0, 1.65], [0.7, 1.2, 0.3])
    ],
    halfWidthM: 0.95, wingAtM: [0, -0.2], wing: { lengthM: 8.1, widthM: 1.8, panels: 4, yokeM: 0.9 }, wingSides: [-1]
  });
}

function globalPrecipitationMeasurement(): SpacecraftModel {
  return craft({
    id: 'gpm', name: 'GPM Core Observatory', kind: 'earth-observation', massKg: 3_850, massBasis: 'at launch, with fuel',
    sources: [FAMILY_PAGE.gpm, FAMILY_PAGE.gpmSf101],
    assumptions: 'Published: 3,850 kg, two solar arrays of four panels each, and 11.6 × 6.5 × 4.9 m overall, taken as 11.6 m '
      + 'from tip to tip of the arrays. The body size, the arrays\' breadth and the instruments are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [3.6, 2.6, 2.6]),
      box('Ku-band radar', 'white-paint', [0.4, 0.65, 1.55], [2.4, 1.2, 0.5], { densityFactor: 0.4 }),
      box('Ka-band radar', 'white-paint', [0.4, -0.75, 1.5], [1.4, 1.0, 0.4], { densityFactor: 0.4 }),
      strut('imager mast', [2.2, 0, -0.9], [2.2, 0, 0.9], 0.3),
      box('imager mast foot', 'bare-metal', [1.95, 0, 0], [0.5, 0.4, 0.4]),
      dishOn('microwave imager', 'x', 1, [2.35, 0, -0.7], 0.6),
      strut('antenna boom', [-1.0, 0, -2.6], [-1.0, 0, -1.3]),
      dishOn('high-gain antenna', 'z', -1, [-1.0, 0, -2.6], 0.45)
    ],
    halfWidthM: 1.3, wing: { lengthM: 4.5, widthM: 1.9, panels: 4, yokeM: 0.9 }
  });
}

function swot(): SpacecraftModel {
  return craft({
    id: 'swot', name: 'SWOT', kind: 'science', massKg: 2_200, massBasis: 'at launch, approximate',
    sources: [FAMILY_PAGE.swot],
    assumptions: 'Published: about 2,200 kg, 5 m high, a 10 m boom between its two radar antennas, solar panels 14.875 m '
      + '"in length" with 31 m² in all. That length is taken here as tip to tip, which gives each wing 15.5 m² at 2.7 m '
      + 'broad. The body\'s breadth and the antennas\' size are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, -0.4], [2.2, 2.2, 4.2]),
      truss('radar boom', 'x', [0, 0, 1.5], 10.0, [0.3, 0.3], 0.5),
      box('radar antenna', 'white-paint', [5.0, 0, 0.6], [0.15, 0.3, 3.8], { densityFactor: 0.2 }),
      box('radar antenna', 'white-paint', [-5.0, 0, 0.6], [0.15, 0.3, 3.8], { densityFactor: 0.2 }),
      deckDish('altimeter antenna', 0, 0, 1.7, 0.55)
    ],
    halfWidthM: 1.1, wingAtM: [0, -1.0], wing: { lengthM: 6.3375, widthM: 2.7, panels: 3, yokeM: 0.6 }
  });
}

function fermi(): SpacecraftModel {
  return craft({
    id: 'fermi', name: 'Fermi Gamma-ray Space Telescope', kind: 'observatory', massKg: 4_303, massBasis: 'total',
    sources: [FAMILY_PAGE.fermi],
    assumptions: 'Published: 4,303 kg, 2.9 m high, 1.8 m across the bus and 15 m from tip to tip of the solar wings. The '
      + 'split between bus and telescope, and the wings\' breadth, are representative. Drawn with the telescope away from the '
      + 'Earth, as in its sky survey.',
    parts: [
      box('bus', 'gold-foil', [0, 0, 0.8], [1.8, 1.8, 1.3]),
      box('large area telescope', 'silver-foil', [0, 0, -0.65], [1.8, 1.8, 1.6]),
      box('burst monitor', 'bare-metal', [1.0, 0, 0.6], [0.2, 0.5, 0.5]),
      box('burst monitor', 'bare-metal', [-1.0, 0, 0.6], [0.2, 0.5, 0.5])
    ],
    halfWidthM: 0.9, wingAtM: [0, 0.8], wing: { lengthM: 6.6, widthM: 1.5, panels: 3, yokeM: 0.9 }
  });
}

function nustar(): SpacecraftModel {
  return craft({
    id: 'nustar', name: 'NuSTAR', kind: 'observatory', massKg: 350, massBasis: 'total', attitude: 'inertial',
    sources: [FAMILY_PAGE.nustar, 'https://heasarc.gsfc.nasa.gov/docs/nustar/nustar_tech_desc.html'],
    assumptions: 'Published: 350 kg, a 10 m mast between the mirrors and the detectors, one solar array, 1.2 × 10.9 m once '
      + 'deployed. The bus, the optics bench and the array\'s size are representative.',
    parts: [
      box('bus with detectors', 'gold-foil', [0, 0, 0], [0.5, 1.2, 1.2]),
      truss('mast', 'x', [5.25, 0, 0], 10.0, [0.3, 0.3], 0.4, { densityFactor: 0.1 }),
      box('optics bench', 'silver-foil', [10.45, 0, 0], [0.4, 1.2, 0.3]),
      cylinder('mirror module', 'dark', 'x', [10.45, 0.3, 0], 0.4, 0.2),
      cylinder('mirror module', 'dark', 'x', [10.45, -0.3, 0], 0.4, 0.2)
    ],
    halfWidthM: 0.6, wing: { lengthM: 2.9, widthM: 1.1, panels: 3, yokeM: 0.5 }, wingSides: [-1]
  });
}

function tess(): SpacecraftModel {
  return craft({
    id: 'tess', name: 'TESS', kind: 'observatory', massKg: 362, massBasis: 'total', attitude: 'inertial',
    sources: [FAMILY_PAGE.tess],
    assumptions: 'Published: 362 kg, a body 1.5 m tall and 1.2 m across, 3.9 m across with its two solar wings of two '
      + 'panels each. The wings\' breadth, the sunshade and the cameras are representative.',
    parts: [
      cylinder('body', 'gold-foil', 'z', [0, 0, 0.25], 1.0, 0.6),
      cylinder('sunshade', 'dark', 'z', [0, 0, -0.5], 0.5, 0.6, { endRadiusM: 0.6, hollow: true, openEnded: true }),
      box('four cameras', 'dark', [0, 0, -0.35], [0.6, 0.6, 0.3]),
      dishOn('high-gain antenna', 'z', 1, [0, 0, 0.75], 0.35)
    ],
    halfWidthM: 0.6, wingAtM: [0, 0.3], wing: { lengthM: 1.35, widthM: 0.89, panels: 2, yokeM: 0.25 }
  });
}

function xmmNewton(): SpacecraftModel {
  return craft({
    id: 'xmm-newton', name: 'XMM-Newton', kind: 'observatory', massKg: 3_800, massBasis: 'at launch', attitude: 'inertial',
    sources: [FAMILY_PAGE.xmm, FAMILY_PAGE.xmmGunter],
    assumptions: 'Published: 3.8 tonnes, 10 m long, 16 m across the solar wings, a telescope tube about 7 m long. The '
      + 'diameters and the wings\' breadth are representative.',
    parts: [
      cylinder('telescope tube', 'dark', 'x', [0, 0, 0], 7.0, 1.0, { hollow: true }),
      cylinder('service module with mirrors', 'gold-foil', 'x', [4.25, 0, 0], 1.5, 2.0),
      cylinder('mirror doors and sunshield', 'silver-foil', 'x', [5.2, 0, 0], 0.4, 2.1, { hollow: true }),
      box('focal plane instruments', 'silver-foil', [-4.05, 0, 0], [1.1, 2.2, 2.2])
    ],
    halfWidthM: 2.0, wingAtM: [4.25, 0], wing: { lengthM: 6.0, widthM: 1.9, panels: 3, yokeM: 0.9 }
  });
}

function radarsatConstellation(): SpacecraftModel {
  return craft({
    id: 'rcm', name: 'RADARSAT Constellation', kind: 'earth-observation', massKg: 1_400, massBasis: 'at launch',
    sources: [FAMILY_PAGE.rcm],
    assumptions: 'Published: 1,400 kg, a bus of 3.6 × 1.1 m, a radar antenna of 6.75 × 1.38 m and a fixed solar array of '
      + '2.2 × 1.7 m. The bus\'s third dimension and where the antenna and array sit are representative.',
    parts: [
      box('bus', 'gold-foil', [0, 0, 0], [3.6, 1.1, 1.1]),
      box('radar antenna', 'white-paint', [0, 0, 0.6], [6.75, 1.38, 0.1], { densityFactor: 0.4 }),
      box('fixed solar array', 'solar-cell', [0.3, 0, -0.56], [2.2, 1.7, 0.03], { densityFactor: PANEL_DENSITY }),
      cylinder('ship-tracking antenna', 'bare-metal', 'z', [-1.5, 0, -0.9], 0.7, 0.03)
    ]
  });
}

function alos2(): SpacecraftModel {
  return craft({
    id: 'alos-2', name: 'ALOS-2 (Daichi-2)', kind: 'earth-observation', massKg: 2_120, massBasis: 'as listed',
    sources: [FAMILY_PAGE.alos2],
    assumptions: 'Published: 2,120 kg, 9.9 × 16.5 × 3.7 m deployed with a radar antenna of 9.9 × 2.9 m and two solar arrays. '
      + 'The body size and the arrays\' breadth are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [3.0, 2.5, 2.6]),
      box('radar antenna', 'white-paint', [0, 0, 1.375], [9.9, 2.9, 0.15], { densityFactor: 0.4 }),
      strut('relay antenna boom', [0.8, 0, -2.15], [0.8, 0, -1.3]),
      dishOn('relay antenna', 'z', -1, [0.8, 0, -2.15], 0.35)
    ],
    halfWidthM: 1.25, wing: { lengthM: 7.0, widthM: 2.2, panels: 3, yokeM: 1.0 }
  });
}

/** Catalogue builders for the government design families, in the order they are listed. */
export const GOVERNMENT_FAMILY_BUILDERS: readonly (() => SpacecraftModel)[] = [
  goesN, himawari, meteosatThirdGeneration, fengyun2, fengyun4, elektroL, insat3d,
  noaaPoes, metop, dmsp, fengyun3, meteorM,
  glonassK, beidou3Geo, qzss, navic,
  tdrsFirstGeneration, widebandGlobalSatcom, advancedEhf, mobileUserObjectiveSystem, milstar, sbirsGeo, defenseSupportProgram,
  skynet5, luch5,
  landsat7, sentinel3, icesat2, globalPrecipitationMeasurement, swot, fermi, nustar, tess, xmmNewton, radarsatConstellation, alos2
];
