import type { ReadonlyVec3 } from '../physics/vec';
import type {
  ArrayJoint, AttitudeMode, Axis, BoxPart, CylinderPart, DishPart, Part, SpacecraftKind, SpacecraftModel,
  SpherePart, Surface
} from './spacecraftModel';

/**
 * Spacecraft models built from published sizes and masses. Each entry lists
 * the pages its published figures were read from (retrieved 2026-12-25) and
 * says in `assumptions` which shapes and sizes are representative choices,
 * because no page gave them. Layouts are simplified to axis-aligned solids.
 */

const PANEL_THICKNESS_M = 0.04;
const PANEL_DENSITY = 0.5;

type Extra<T> = Partial<Omit<T, 'shape' | 'label' | 'surface' | 'centreM'>>;

function box(label: string, surface: Surface, centreM: ReadonlyVec3, sizeM: ReadonlyVec3, extra: Extra<BoxPart> = {}): BoxPart {
  return { shape: 'box', label, surface, centreM, sizeM, ...extra };
}

function cylinder(
  label: string, surface: Surface, axis: Axis, centreM: ReadonlyVec3, lengthM: number, radiusM: number,
  extra: Extra<CylinderPart> = {}
): CylinderPart {
  return { shape: 'cylinder', label, surface, axis, centreM, lengthM, radiusM, ...extra };
}

function sphere(label: string, surface: Surface, centreM: ReadonlyVec3, radiusM: number, extra: Extra<SpherePart> = {}): SpherePart {
  return { shape: 'sphere', label, surface, centreM, radiusM, ...extra };
}

function dish(label: string, axis: Axis, facing: 1 | -1, centreM: ReadonlyVec3, radiusM: number, depthM = radiusM * 0.3): DishPart {
  return { shape: 'dish', label, surface: 'white-paint', axis, facing, centreM, radiusM, depthM, densityFactor: 0.3 };
}

interface WingOptions {
  /** Distance from the drive axis origin to where the yoke leaves the body, m. */
  rootM: number;
  /** Panel length along the drive axis, m. */
  lengthM: number;
  /** Panel width across it, m. */
  widthM: number;
  /** Yoke length between body and first panel, m. */
  yokeM?: number;
  /** Wings on +Y and -Y, or one side only. */
  sides?: readonly (1 | -1)[];
  /** Offset of the drive axis from the body origin along x and z, m. */
  xM?: number;
  zM?: number;
}

/** Solar array wings along body ±Y on one drive: the usual layout, turning about Y to follow the Sun. */
function wingsAlongY(label: string, options: WingOptions): ArrayJoint {
  const { rootM, lengthM, widthM, yokeM = 0.6, sides = [1, -1], xM = 0, zM = 0 } = options;
  const parts: Part[] = [];
  for (const side of sides) {
    parts.push(box(`${label} yoke`, 'bare-metal', [xM, side * (rootM + yokeM / 2), zM], [0.08, yokeM, 0.08]));
    parts.push(box(`${label} panel`, 'solar-cell', [xM, side * (rootM + yokeM + lengthM / 2), zM],
      [widthM, lengthM, PANEL_THICKNESS_M], { densityFactor: PANEL_DENSITY }));
  }
  return { label, axis: 'y', cellNormal: 'z', pivotM: [xM, 0, zM], parts };
}

interface ModelFields {
  id: string;
  name: string;
  kind: SpacecraftKind;
  massKg: number;
  massBasis: string;
  sources?: readonly string[];
  assumptions: string;
  attitude?: AttitudeMode;
  spinPeriodS?: number;
  feathersInShadow?: boolean;
  cd?: number;
  cr?: number;
  parts: readonly Part[];
  joints?: readonly ArrayJoint[];
}

function model(fields: ModelFields): SpacecraftModel {
  // Each default is applied by value: a builder that passes a field through as undefined still gets it.
  return {
    ...fields,
    sources: fields.sources ?? [],
    // Earth-pointing unless stated: one face forward, one face down.
    attitude: fields.attitude ?? 'nadir',
    // Free-molecular drag on a compact body, and a mostly absorbing surface with some reflection.
    cd: fields.cd ?? 2.2,
    cr: fields.cr ?? 1.3,
    joints: fields.joints ?? []
  };
}

const SOURCE = {
  issNasa: 'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/',
  issPower: 'https://en.wikipedia.org/wiki/Electrical_system_of_the_International_Space_Station',
  hubble: 'https://esahubble.org/about/general/fact_sheet/',
  tiangong: 'https://en.wikipedia.org/wiki/Tiangong_space_station',
  wentian: 'https://en.wikipedia.org/wiki/Wentian_module',
  starlinkV15: 'https://space.skyrocket.de/doc_sdat/starlink-v1-5.htm',
  starlinkV2: 'https://spaceflightnow.com/2023/02/26/spacex-unveils-first-batch-of-larger-upgraded-starlink-satellites/',
  gpsIif: 'https://en.wikipedia.org/wiki/GPS_Block_IIF',
  gpsIii: 'https://en.wikipedia.org/wiki/GPS_Block_III',
  galileo: 'https://www.esa.int/Applications/Navigation/Galileo/Galileo_satellites',
  glonassM: 'https://en.wikipedia.org/wiki/GLONASS-M',
  beidou3: 'https://space.skyrocket.de/doc_sdat/bd-3m.htm',
  goesR: 'https://www.nesdis.noaa.gov/our-satellites/currently-flying/goes-east-west/goes-r-series-spacecraft-instruments',
  boeing702: 'https://en.wikipedia.org/wiki/Boeing_702',
  eurostar: 'https://en.wikipedia.org/wiki/Eurostar_(satellite_bus)',
  tdrs: 'https://en.wikipedia.org/wiki/TDRS-13',
  landsat8: 'https://www.eoportal.org/satellite-missions/landsat-8-ldcm',
  sentinel1: 'https://www.eoportal.org/satellite-missions/copernicus-sentinel-1',
  sentinel2: 'https://www.eoportal.org/satellite-missions/copernicus-sentinel-2',
  sentinel6: 'https://en.wikipedia.org/wiki/Sentinel-6_Michael_Freilich',
  terra: 'https://www.eoportal.org/satellite-missions/terra',
  aqua: 'https://www.eoportal.org/satellite-missions/aqua',
  suomiNpp: 'https://www.eoportal.org/satellite-missions/suomi-npp',
  envisat: 'https://www.eoportal.org/satellite-missions/envisat',
  iridium: 'https://en.wikipedia.org/wiki/Iridium_satellite_constellation',
  oneweb: 'https://www.eoportal.org/satellite-missions/oneweb',
  lageos: 'https://ilrs.gsfc.nasa.gov/missions/satellite_missions/current_missions/lag1_general.html',
  starlette: 'https://en.wikipedia.org/wiki/Starlette',
  lares: 'https://en.wikipedia.org/wiki/LARES_(satellite)',
  cubesat: 'https://en.wikipedia.org/wiki/CubeSat',
  dove: 'https://en.wikipedia.org/wiki/Planet_Labs',
  falcon9: 'https://en.wikipedia.org/wiki/Falcon_9_Block_5',
  centaur: 'https://en.wikipedia.org/wiki/Centaur_(rocket_stage)',
  longMarch5: 'https://en.wikipedia.org/wiki/Long_March_5',
  ariane5: 'https://en.wikipedia.org/wiki/Ariane_5',
  deltaK: 'https://en.wikipedia.org/wiki/Delta-K',
  meteosat: 'https://en.wikipedia.org/wiki/Meteosat',
  himawari8: 'https://en.wikipedia.org/wiki/Himawari_8',
  graceFo: 'https://www.eoportal.org/satellite-missions/grace-fo',
  cryosat2: 'https://www.eoportal.org/satellite-missions/cryosat-2',
  swarm: 'https://www.eoportal.org/satellite-missions/swarm',
  chandra: 'https://en.wikipedia.org/wiki/Chandra_X-ray_Observatory'
} as const;

// ── Stations ────────────────────────────────────────────────────────────────

function internationalSpaceStation(): SpacecraftModel {
  const trussX = 9;
  const trussZ = -4.4;
  const wing = (y: number, zSign: 1 | -1): Part => box('solar array wing', 'solar-cell',
    [trussX, y, trussZ + zSign * (1.5 + 17.5)], [PANEL_THICKNESS_M, 12, 35], { densityFactor: PANEL_DENSITY, massKg: 1_088 });
  const arrays = (label: string, side: 1 | -1): ArrayJoint => ({
    label, axis: 'y', cellNormal: 'x', pivotM: [trussX, side * 41.5, trussZ],
    parts: [wing(side * 34.5, 1), wing(side * 34.5, -1), wing(side * 48.5, 1), wing(side * 48.5, -1)]
  });
  return model({
    id: 'iss',
    name: 'International Space Station',
    kind: 'station',
    massKg: 419_725,
    massBasis: 'on orbit (NASA)',
    sources: [SOURCE.issNasa, SOURCE.issPower],
    assumptions: 'Published: 109 m end to end, 73 m across the arrays, a 94 m truss, eight wings of 35 × 12 m and '
      + '1,088 kg each. Module sizes, radiators and the layout are representative; visiting vehicles are one '
      + 'capsule at each end. The wings turn about the truss only, and edge-on to the flight direction in shadow.',
    feathersInShadow: true,
    parts: [
      box('main truss', 'truss', [trussX, 0, trussZ], [3.5, 94, 4.5], { densityFactor: 0.15 }),
      cylinder('Harmony node', 'silver-foil', 'x', [17, 0, 0], 7.2, 2.2),
      cylinder('Destiny laboratory', 'silver-foil', 'x', [9.15, 0, 0], 8.5, 2.15),
      cylinder('Unity node', 'silver-foil', 'x', [2.15, 0, 0], 5.5, 2.3),
      // Pressurized Mating Adapter 1: 1.9 m across at Unity, 1.37 m at Zarya.
      cylinder('PMA-1', 'dark', 'x', [-1.1, 0, 0], 1.0, 0.685, { endRadiusM: 0.95 }),
      cylinder('Zarya', 'white-paint', 'x', [-7.9, 0, 0], 12.6, 2.05),
      cylinder('Zvezda', 'white-paint', 'x', [-20.75, 0, 0], 13.1, 2.07),
      cylinder('aft visiting vehicle', 'dark', 'x', [-30.9, 0, 0], 7.2, 1.35),
      cylinder('forward visiting vehicle', 'white-paint', 'x', [24.65, 0, 0], 8.1, 2.0),
      cylinder('Columbus', 'silver-foil', 'y', [17, 5.65, 0], 6.9, 2.25),
      cylinder('Kibo laboratory', 'silver-foil', 'y', [17, -7.8, 0], 11.2, 2.2),
      box('Kibo exposed facility', 'gold-foil', [17, -16.2, 0.5], [5, 5.6, 3.8], { densityFactor: 0.3 }),
      cylinder('Tranquility node', 'silver-foil', 'y', [2.15, -5.65, 0], 6.7, 2.24),
      cylinder('Quest airlock', 'silver-foil', 'y', [2.15, 5.05, 0], 5.5, 2.0),
      cylinder('Nauka', 'white-paint', 'z', [-18.5, 0, 8.57], 13, 2.1),
      cylinder('Rassvet', 'white-paint', 'z', [-4, 0, 5.05], 6, 1.2),
      cylinder('Poisk', 'white-paint', 'z', [-18.5, 0, -4.07], 4, 1.3),
      box('Zvezda solar arrays', 'solar-cell', [-20.75, 0, 0], [3, 29.7, PANEL_THICKNESS_M], { densityFactor: PANEL_DENSITY }),
      box('starboard radiators', 'radiator', [trussX - 13.25, 15, trussZ], [23, 10.2, 0.08], { densityFactor: PANEL_DENSITY }),
      box('port radiators', 'radiator', [trussX - 13.25, -15, trussZ], [23, 10.2, 0.08], { densityFactor: PANEL_DENSITY })
    ],
    joints: [arrays('starboard arrays', 1), arrays('port arrays', -1)]
  });
}

function tiangong(): SpacecraftModel {
  const labArrays = (label: string, side: 1 | -1): ArrayJoint => ({
    label, axis: 'y', cellNormal: 'z', pivotM: [1.4, side * 18.5, 0],
    parts: [1, -1].map((end) => box(`${label} wing`, 'solar-cell', [1.4 + end * 14.9, side * 18.5, 0],
      [26.8, 4.1, PANEL_THICKNESS_M], { densityFactor: PANEL_DENSITY }))
  });
  return model({
    id: 'tiangong',
    name: 'Tiangong space station',
    kind: 'station',
    massKg: 100_000,
    massBasis: 'on orbit, approximate',
    sources: [SOURCE.tiangong, SOURCE.wentian],
    assumptions: 'Published: three modules of 16.6 m and 17.9 m by 4.2 m, and laboratory array pairs spanning over '
      + '55 m with 110 m² a wing. The core module arrays and the two docked craft are representative.',
    parts: [
      cylinder('Tianhe core module', 'white-paint', 'x', [-8.3, 0, 0], 16.6, 2.1),
      sphere('docking hub', 'white-paint', [1.4, 0, 0], 1.6),
      cylinder('Wentian laboratory', 'white-paint', 'y', [1.4, 10.55, 0], 17.9, 2.1),
      cylinder('Mengtian laboratory', 'white-paint', 'y', [1.4, -10.55, 0], 17.9, 2.1),
      cylinder('crew craft', 'silver-foil', 'x', [7.5, 0, 0], 9, 1.25),
      cylinder('cargo craft', 'silver-foil', 'x', [-21.9, 0, 0], 10.6, 1.675)
    ],
    joints: [
      labArrays('Wentian arrays', 1), labArrays('Mengtian arrays', -1),
      wingsAlongY('Tianhe arrays', { rootM: 2.1, lengthM: 12.6, widthM: 3.2, xM: -12 })
    ]
  });
}

// ── Observatories ───────────────────────────────────────────────────────────

function hubble(): SpacecraftModel {
  return model({
    id: 'hubble',
    name: 'Hubble Space Telescope',
    kind: 'observatory',
    massKg: 11_110,
    massBasis: 'at launch (no propellant on board)',
    sources: [SOURCE.hubble],
    assumptions: 'Published: 13.2 m long, 4.2 m across, two solar panels of 2.45 × 7.56 m. The split into a wide '
      + 'aft section and a narrower tube, the open door, the antennas on their booms and the pointing direction are '
      + 'representative.',
    attitude: 'inertial',
    parts: [
      cylinder('aft shroud', 'silver-foil', 'x', [-3.95, 0, 0], 5.3, 2.1),
      cylinder('light shield', 'silver-foil', 'x', [2.65, 0, 0], 7.9, 1.55, { hollow: true, openEnded: true }),
      // Open, hinged on the rim of the tube.
      dish('aperture door', 'z', -1, [8.1, 0, -1.6], 1.5, 0.1),
      box('antenna boom', 'bare-metal', [-1.5, 0, 2.8], [0.08, 0.08, 1.5]),
      box('antenna boom', 'bare-metal', [-1.5, 0, -2.8], [0.08, 0.08, 1.5]),
      dish('high-gain antenna', 'z', 1, [-1.5, 0, 3.6], 0.65),
      dish('high-gain antenna', 'z', -1, [-1.5, 0, -3.6], 0.65)
    ],
    joints: [{
      label: 'solar arrays', axis: 'y', cellNormal: 'z', pivotM: [0.5, 0, 0],
      parts: [1, -1].flatMap((side) => [
        box('array mast', 'bare-metal', [0.5, side * 2.3, 0], [0.1, 1.6, 0.1]),
        box('solar panel', 'solar-cell', [0.5, side * 4.325, 0], [7.56, 2.45, PANEL_THICKNESS_M], { densityFactor: PANEL_DENSITY })
      ])
    }]
  });
}

function chandra(): SpacecraftModel {
  return model({
    id: 'chandra',
    name: 'Chandra X-ray Observatory',
    kind: 'observatory',
    massKg: 4_790,
    massBasis: 'dry',
    sources: [SOURCE.chandra],
    assumptions: 'Published: 13.8 × 19.5 m deployed. The 19.5 m is taken as the array span; tube and bus sizes are representative.',
    attitude: 'inertial',
    parts: [
      cylinder('spacecraft bus', 'gold-foil', 'x', [-4.4, 0, 0], 3, 2.15),
      cylinder('telescope tube', 'silver-foil', 'x', [1.6, 0, 0], 9, 1.1, { hollow: true }),
      box('instrument module', 'gold-foil', [6.5, 0, 0], [0.8, 2.6, 2.6])
    ],
    joints: [wingsAlongY('solar arrays', { rootM: 2.15, lengthM: 7.0, widthM: 2.5, xM: -4.4 })]
  });
}

// ── Constellations ──────────────────────────────────────────────────────────

function starlinkV15(): SpacecraftModel {
  return model({
    id: 'starlink-v1.5',
    name: 'Starlink (v1.5)',
    kind: 'communications',
    massKg: 300,
    massBasis: 'approximate (launch or dry not stated)',
    sources: [SOURCE.starlinkV15, SOURCE.starlinkV2],
    assumptions: 'Published: about 300 kg and about 11 m from end to end with its single array out. The flat body '
      + 'of 3.0 × 1.5 × 0.2 m and the array of 8 × 2.8 m are representative. The array is held edge-on to the '
      + 'flight direction, standing away from the Earth, which is how these craft cut their drag.',
    parts: [
      box('flat-panel body', 'dark', [0, 0, 0], [3.0, 1.5, 0.2]),
      box('antenna deck', 'bare-metal', [0, 0, 0.11], [2.6, 1.2, 0.02], { densityFactor: 0.3 })
    ],
    joints: [{
      label: 'solar array', axis: 'z', cellNormal: 'y', pivotM: [0, 0, 0], tracksSun: false,
      parts: [box('solar array', 'solar-cell', [0, 0, -4.1], [2.8, PANEL_THICKNESS_M, 8.0], { densityFactor: PANEL_DENSITY })]
    }]
  });
}

function starlinkV2Mini(): SpacecraftModel {
  return model({
    id: 'starlink-v2-mini',
    name: 'Starlink (V2 Mini)',
    kind: 'communications',
    massKg: 800,
    massBasis: 'at launch',
    sources: [SOURCE.starlinkV2],
    assumptions: 'Published: 800 kg, a body more than 4.1 m wide, two wings spanning about 30 m with 116 m² in total. '
      + 'The body depth and thickness and the wing proportions are representative. The wings are held edge-on '
      + 'to the flight direction.',
    parts: [
      box('flat-panel body', 'dark', [0, 0, 0], [4.1, 2.7, 0.25]),
      box('antenna deck', 'bare-metal', [0, 0, 0.135], [3.6, 2.3, 0.02], { densityFactor: 0.3 })
    ],
    joints: [{ ...wingsAlongY('solar arrays', { rootM: 1.35, lengthM: 12.8, widthM: 4.5, yokeM: 0.8 }), tracksSun: false }]
  });
}

function oneweb(): SpacecraftModel {
  return model({
    id: 'oneweb',
    name: 'OneWeb',
    kind: 'communications',
    massKg: 150,
    massBasis: 'approximate (launch or dry not stated)',
    sources: [SOURCE.oneweb],
    assumptions: 'Published: a box of about 1 × 1 × 1.3 m and about 150 kg. The two array wings are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [1, 1, 1.3]),
      dish('user antenna', 'z', 1, [0.25, 0, 0.69], 0.3, 0.08),
      dish('gateway antenna', 'z', 1, [-0.25, 0, 0.68], 0.2, 0.06)
    ],
    joints: [wingsAlongY('solar arrays', { rootM: 0.5, lengthM: 2.2, widthM: 0.9, yokeM: 0.3 })]
  });
}

function iridium(): SpacecraftModel {
  return model({
    id: 'iridium',
    name: 'Iridium',
    kind: 'communications',
    massKg: 680,
    massBasis: 'approximate, first generation (launch or dry not stated)',
    sources: [SOURCE.iridium],
    assumptions: 'Published: about 680 kg for the first generation and a 2 m main antenna panel. No size was found '
      + 'for either generation; the body and wings are representative and are used for both.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [1.2, 1.2, 3.2]),
      box('main antenna panel', 'bare-metal', [0, 0, 1.65], [2.03, 1.0, 0.1], { densityFactor: 0.4 })
    ],
    joints: [wingsAlongY('solar arrays', { rootM: 0.6, lengthM: 3.6, widthM: 1.3, zM: -1.2 })]
  });
}

// ── Navigation ──────────────────────────────────────────────────────────────

interface NavigationFields {
  id: string;
  name: string;
  massKg: number;
  massBasis: string;
  source: string;
  assumptions: string;
  bodyM: ReadonlyVec3;
  wingLengthM: number;
  wingWidthM: number;
}

function navigationSatellite(fields: NavigationFields): SpacecraftModel {
  const [bx, by, bz] = fields.bodyM;
  return model({
    id: fields.id,
    name: fields.name,
    kind: 'navigation',
    massKg: fields.massKg,
    massBasis: fields.massBasis,
    sources: [fields.source],
    assumptions: fields.assumptions,
    attitude: 'yaw-steering',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], fields.bodyM),
      box('navigation antenna array', 'bare-metal', [0, 0, bz / 2 + 0.1], [bx * 0.7, by * 0.7, 0.2], { densityFactor: 0.4 }),
      cylinder('antenna mast', 'bare-metal', 'z', [bx * 0.3, by * 0.3, bz / 2 + 0.5], 1.0, 0.05)
    ],
    joints: [wingsAlongY('solar arrays', { rootM: by / 2, lengthM: fields.wingLengthM, widthM: fields.wingWidthM })]
  });
}

// ── Geostationary ───────────────────────────────────────────────────────────

function geostationaryComsat(): SpacecraftModel {
  return model({
    id: 'geo-comsat',
    name: 'Geostationary communications satellite',
    kind: 'communications',
    massKg: 2_775,
    massBasis: 'on orbit at start of life (Galaxy XI, Boeing 702)',
    sources: [SOURCE.boeing702, SOURCE.eurostar],
    assumptions: 'A representative large communications satellite, not one spacecraft. Published for this class: '
      + '2,775 kg on orbit for one Boeing 702, and array spans up to 45 m. The body, the 31 m span and the '
      + 'reflectors are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.4, 2.2, 5.0]),
      dish('east reflector', 'z', 1, [2.6, 0, 1.6], 1.2),
      dish('west reflector', 'z', 1, [-2.6, 0, 1.6], 1.2),
      box('east reflector arm', 'bare-metal', [1.6, 0, 1.4], [0.9, 0.08, 0.08]),
      box('west reflector arm', 'bare-metal', [-1.6, 0, 1.4], [0.9, 0.08, 0.08]),
      cylinder('apogee engine', 'dark', 'z', [0, 0, -2.75], 0.5, 0.35, { endRadiusM: 0.2, hollow: true, openEnded: true })
    ],
    joints: [wingsAlongY('solar arrays', { rootM: 1.1, lengthM: 13.4, widthM: 2.4, yokeM: 1.0 })]
  });
}

function goesR(): SpacecraftModel {
  return model({
    id: 'goes-r',
    name: 'GOES-R series weather satellite',
    kind: 'weather',
    massKg: 2_857,
    massBasis: 'dry',
    sources: [SOURCE.goesR],
    assumptions: 'Published: 6.1 × 5.6 × 3.9 m and 2,857 kg dry. That size is taken as the spacecraft without its '
      + 'array; the single wing, the boom and the instrument layout are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [3.9, 3.0, 6.1]),
      box('imager', 'silver-foil', [0.9, 0, 3.35], [1.4, 1.6, 0.6]),
      box('lightning mapper', 'dark', [-1.0, 0, 3.3], [0.8, 0.8, 0.5]),
      dish('downlink antenna', 'z', 1, [0, 2.1, 2.4], 0.6),
      cylinder('magnetometer boom', 'bare-metal', 'y', [0, 5.75, -2.4], 8.5, 0.04)
    ],
    joints: [wingsAlongY('solar array', { rootM: 1.5, lengthM: 9.0, widthM: 3.0, yokeM: 1.3, sides: [-1] })]
  });
}

function geostationaryWeather(): SpacecraftModel {
  return model({
    id: 'geo-weather',
    name: 'Geostationary weather satellite (three-axis)',
    kind: 'weather',
    massKg: 1_300,
    massBasis: 'dry (Himawari-8)',
    sources: [SOURCE.himawari8],
    assumptions: 'Published: 1,300 kg dry and one solar panel (Himawari-8). No size was found; body, wing and '
      + 'instruments are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.2, 2.0, 2.8]),
      box('imager', 'silver-foil', [0, 0, 1.7], [1.2, 1.2, 0.6]),
      dish('downlink antenna', 'z', 1, [1.5, 0, 1.0], 0.5)
    ],
    joints: [wingsAlongY('solar array', { rootM: 1.0, lengthM: 6.5, widthM: 2.4, yokeM: 1.0, sides: [-1] })]
  });
}

function meteosatSecondGeneration(): SpacecraftModel {
  return model({
    id: 'meteosat-second-generation',
    name: 'Meteosat Second Generation',
    kind: 'weather',
    massKg: 1_200,
    massBasis: 'representative on-orbit mass (no source found)',
    sources: [SOURCE.meteosat],
    assumptions: 'Published: a drum 3.2 m across and 2.4 m high, turning 100 times a minute. The mass and the '
      + 'antenna stack are representative.',
    attitude: 'spin',
    spinPeriodS: 0.6,
    parts: [
      cylinder('drum with body-mounted cells', 'solar-cell', 'z', [0, 0, 0], 2.4, 1.6),
      cylinder('antenna stack', 'bare-metal', 'z', [0, 0, -1.7], 1.0, 0.6),
      cylinder('apogee motor nozzle', 'dark', 'z', [0, 0, 1.35], 0.3, 0.35, { endRadiusM: 0.5, hollow: true, openEnded: true })
    ]
  });
}

function trackingAndDataRelay(): SpacecraftModel {
  return model({
    id: 'tdrs',
    name: 'Tracking and Data Relay Satellite',
    kind: 'relay',
    massKg: 3_454,
    massBasis: 'at launch (third generation)',
    sources: [SOURCE.tdrs],
    assumptions: 'Published: 3,454 kg at launch, two array wings and two steerable antennas. No size was found; '
      + 'the body, the 4.6 m antennas and the 21 m span are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2.6, 2.6, 3.2]),
      dish('single-access antenna', 'z', 1, [4.2, 0, 1.2], 2.3),
      dish('single-access antenna', 'z', 1, [-4.2, 0, 1.2], 2.3),
      box('antenna arm', 'bare-metal', [2.2, 0, 0.9], [1.8, 0.1, 0.1]),
      box('antenna arm', 'bare-metal', [-2.2, 0, 0.9], [1.8, 0.1, 0.1]),
      dish('space-to-ground antenna', 'z', 1, [0, 0, 1.75], 1.0)
    ],
    joints: [wingsAlongY('solar arrays', { rootM: 1.3, lengthM: 8.2, widthM: 2.6, yokeM: 1.0 })]
  });
}

// ── Earth observation and science ───────────────────────────────────────────

interface BusAndWingFields {
  id: string;
  name: string;
  kind: SpacecraftKind;
  massKg: number;
  massBasis: string;
  sources: readonly string[];
  assumptions: string;
  bodyM: ReadonlyVec3;
  wing: Omit<WingOptions, 'rootM'>;
  extra?: readonly Part[];
  attitude?: AttitudeMode;
}

/** A body with one or two array wings along ±Y: most Earth-observation satellites. */
function busWithWings(fields: BusAndWingFields): SpacecraftModel {
  return model({
    id: fields.id,
    name: fields.name,
    kind: fields.kind,
    massKg: fields.massKg,
    massBasis: fields.massBasis,
    sources: fields.sources,
    assumptions: fields.assumptions,
    attitude: fields.attitude,
    parts: [box('body', 'gold-foil', [0, 0, 0], fields.bodyM), ...(fields.extra ?? [])],
    joints: [wingsAlongY(fields.wing.sides?.length === 1 ? 'solar array' : 'solar arrays',
      { rootM: fields.bodyM[1] / 2, ...fields.wing })]
  });
}

function terra(): SpacecraftModel {
  return model({
    id: 'terra',
    name: 'Terra',
    kind: 'earth-observation',
    massKg: 5_190,
    massBasis: 'at launch',
    sources: [SOURCE.terra],
    assumptions: 'Published: a body 6.8 m long and 3.5 m across, one array of 9 × 5 m and an antenna on a boom. '
      + 'The instrument deck and boom length are representative.',
    parts: [
      cylinder('body', 'gold-foil', 'x', [0, 0, 0], 6.8, 1.75),
      box('instrument deck', 'silver-foil', [0.5, 0, 1.9], [5.0, 2.2, 0.5], { densityFactor: 0.6 }),
      cylinder('antenna boom', 'bare-metal', 'z', [-2.5, 0, -3.2], 3.0, 0.05),
      dish('high-gain antenna', 'z', -1, [-2.5, 0, -4.8], 0.65)
    ],
    joints: [wingsAlongY('solar array', { rootM: 1.75, lengthM: 9, widthM: 5, yokeM: 1.2, sides: [-1] })]
  });
}

function sentinel1(): SpacecraftModel {
  return model({
    id: 'sentinel-1',
    name: 'Sentinel-1',
    kind: 'earth-observation',
    massKg: 2_157,
    massBasis: 'at launch, including 154 kg of propellant',
    sources: [SOURCE.sentinel1],
    assumptions: 'Published: a body of 3.4 × 1.3 × 1.3 m, a radar antenna of 12.3 × 0.821 m and two wings 10 m long. '
      + 'The wing width and where the antenna sits are representative.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [3.4, 1.3, 1.3]),
      box('radar antenna', 'bare-metal', [0, 0.35, 0.71], [12.3, 0.821, 0.12], { densityFactor: 0.6 })
    ],
    joints: [wingsAlongY('solar arrays', { rootM: 0.65, lengthM: 10, widthM: 1.6 })]
  });
}

function envisat(): SpacecraftModel {
  return model({
    id: 'envisat',
    name: 'Envisat',
    kind: 'earth-observation',
    massKg: 8_140,
    massBasis: 'at launch, including 319 kg of hydrazine',
    sources: [SOURCE.envisat],
    assumptions: 'Published: 26 × 10 × 5 m in orbit with its array, an array of 14 × 5 m and a radar antenna of '
      + '10 × 1.3 m. Dead since 2012; the tumbling period of 200 s is representative.',
    attitude: 'tumbling',
    spinPeriodS: 200,
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [10, 2.8, 2.6]),
      box('radar antenna', 'bare-metal', [0, 0, 1.4], [10, 1.3, 0.2], { densityFactor: 0.6 }),
      box('instrument deck', 'silver-foil', [1.5, 0, -1.6], [6, 2.4, 0.6], { densityFactor: 0.6 }),
      box('array boom', 'bare-metal', [-6, 0, 0], [2, 0.1, 0.1])
    ],
    joints: [{
      label: 'solar array', axis: 'x', cellNormal: 'z', pivotM: [-14, 0, 0],
      parts: [box('solar array', 'solar-cell', [-14, 0, 0], [14, 5, PANEL_THICKNESS_M], { densityFactor: PANEL_DENSITY })]
    }]
  });
}

function swarm(): SpacecraftModel {
  return model({
    id: 'swarm',
    name: 'Swarm',
    kind: 'science',
    massKg: 468,
    massBasis: 'at launch, including 99 kg of propellant',
    sources: [SOURCE.swarm],
    assumptions: 'Published: 9.1 m long, 1.5 m wide, 0.85 m high, a 5.1 m boom and about 0.7 m² facing the flow. '
      + 'The real body tapers; it is drawn as a 4 × 1.0 × 0.7 m box so that the frontal area matches the published one.',
    parts: [
      box('body', 'solar-cell', [0, 0, 0], [4.0, 1.0, 0.7]),
      cylinder('magnetometer boom', 'bare-metal', 'x', [-4.55, 0, 0], 5.1, 0.06)
    ]
  });
}

// ── Geodesy spheres ─────────────────────────────────────────────────────────

function laserSphere(id: string, name: string, diameterM: number, massKg: number, source: string): SpacecraftModel {
  return model({
    id,
    name,
    kind: 'geodesy',
    massKg,
    massBasis: 'on orbit (passive, no propellant)',
    sources: [source],
    assumptions: 'Published: diameter and mass. Drag and radiation coefficients are representative for a sphere '
      + 'studded with glass reflectors.',
    attitude: 'spin',
    spinPeriodS: 60,
    cd: 2.1,
    cr: 1.13,
    parts: [sphere('reflector-studded sphere', 'mirror', [0, 0, 0], diameterM / 2)]
  });
}

// ── Small satellites ────────────────────────────────────────────────────────

function cubesat(id: string, name: string, units: number, massKg: number, massBasis: string, source: string): SpacecraftModel {
  const length = units === 1 ? 0.1135 : 0.1 * units;
  return model({
    id,
    name,
    kind: 'cubesat',
    massKg,
    massBasis,
    sources: [source],
    assumptions: units === 1
      ? 'Published: a unit of 10 × 10 × 11.35 cm and at most 2 kg. Antennas are representative.'
      : 'Published: 10 × 10 × 30 cm and 4 kg (Planet Dove). Used for any three-unit CubeSat; antennas are representative.',
    parts: [
      box('body with body-mounted cells', 'solar-cell', [0, 0, 0], [length, 0.1, 0.1]),
      cylinder('antenna', 'bare-metal', 'y', [length / 2 - 0.01, 0, 0.05], 0.34, 0.002)
    ]
  });
}

function smallSatellite(): SpacecraftModel {
  return busWithWings({
    id: 'small-satellite',
    name: 'Small satellite (representative)',
    kind: 'generic',
    massKg: 150,
    massBasis: 'representative',
    sources: [],
    assumptions: 'No published figures: a representative 150 kg satellite, used when nothing in the catalogue name identifies the spacecraft.',
    bodyM: [0.8, 0.8, 1.0],
    wing: { lengthM: 1.8, widthM: 0.8, yokeM: 0.3 }
  });
}

function largeSatellite(): SpacecraftModel {
  return busWithWings({
    id: 'large-satellite',
    name: 'Large satellite (representative)',
    kind: 'generic',
    massKg: 2_000,
    massBasis: 'representative',
    sources: [],
    assumptions: 'No published figures: a representative 2-tonne satellite, used for unidentified payloads in high orbits.',
    bodyM: [2.0, 2.0, 3.0],
    wing: { lengthM: 6.0, widthM: 2.2, yokeM: 0.8 }
  });
}

// ── Rocket bodies and debris ────────────────────────────────────────────────

interface StageFields {
  id: string;
  name: string;
  lengthM: number;
  diameterM: number;
  massKg: number;
  massBasis: string;
  sources: readonly string[];
  assumptions: string;
  surface?: Surface;
  spinPeriodS?: number;
}

function rocketStage(fields: StageFields): SpacecraftModel {
  const radius = fields.diameterM / 2;
  const nozzle = Math.min(fields.lengthM * 0.2, radius * 1.6);
  const tank = fields.lengthM - nozzle;
  return model({
    id: fields.id,
    name: fields.name,
    kind: 'rocket-body',
    massKg: fields.massKg,
    massBasis: fields.massBasis,
    sources: fields.sources,
    assumptions: fields.assumptions,
    attitude: 'tumbling',
    spinPeriodS: fields.spinPeriodS ?? 30,
    parts: [
      cylinder('tank section', fields.surface ?? 'white-paint', 'x', [nozzle / 2, 0, 0], tank, radius, { hollow: true }),
      cylinder('engine nozzle', 'dark', 'x', [-(fields.lengthM - nozzle) / 2, 0, 0], nozzle, radius * 0.75,
        { endRadiusM: radius * 0.25, hollow: true, openEnded: true })
    ]
  });
}

function debrisFragment(): SpacecraftModel {
  return model({
    id: 'debris-fragment',
    name: 'Debris fragment (representative)',
    kind: 'debris',
    massKg: 2,
    massBasis: 'representative',
    sources: [],
    assumptions: 'No published figures: a representative 2 kg plate of 0.5 × 0.4 m. Real fragments range from '
      + 'flecks of paint to whole panels.',
    attitude: 'tumbling',
    spinPeriodS: 8,
    parts: [box('fragment', 'bare-metal', [0, 0, 0], [0.5, 0.4, 0.02])]
  });
}

// ── The catalogue ───────────────────────────────────────────────────────────

const BUILDERS: readonly (() => SpacecraftModel)[] = [
  internationalSpaceStation,
  tiangong,
  hubble,
  chandra,
  starlinkV15,
  starlinkV2Mini,
  oneweb,
  iridium,
  () => navigationSatellite({
    id: 'gps-iif', name: 'GPS Block IIF', massKg: 1_633, massBasis: 'at launch', source: SOURCE.gpsIif,
    assumptions: 'Published: 1,633 kg at launch. No size was found; body and wings are representative.',
    bodyM: [2.4, 2.0, 2.2], wingLengthM: 7.0, wingWidthM: 2.2
  }),
  () => navigationSatellite({
    id: 'gps-iii', name: 'GPS Block III', massKg: 2_161, massBasis: 'dry', source: SOURCE.gpsIii,
    assumptions: 'Published: 2,161 kg dry. No size was found; body and wings are representative.',
    bodyM: [2.5, 1.8, 3.4], wingLengthM: 6.0, wingWidthM: 2.5
  }),
  () => navigationSatellite({
    id: 'galileo', name: 'Galileo', massKg: 700, massBasis: 'at launch', source: SOURCE.galileo,
    assumptions: 'Published: a body of 2.7 × 1.1 × 1.2 m, 13 m across the arrays and 700 kg. The wing width is representative.',
    bodyM: [1.2, 1.1, 2.7], wingLengthM: 5.35, wingWidthM: 1.5
  }),
  () => navigationSatellite({
    id: 'glonass-m', name: 'GLONASS-M', massKg: 1_415, massBasis: 'at launch', source: SOURCE.glonassM,
    assumptions: 'Published: 1,415 kg at launch and two solar panels. No size was found; body and wings are representative.',
    bodyM: [1.3, 1.3, 2.4], wingLengthM: 3.2, wingWidthM: 2.4
  }),
  () => navigationSatellite({
    id: 'beidou-3-meo', name: 'BeiDou-3 (medium orbit)', massKg: 1_014, massBasis: 'uncertain in the source',
    source: SOURCE.beidou3,
    assumptions: 'Published: about 1,014 kg (marked uncertain by the source). No size was found; body and wings are representative.',
    bodyM: [1.5, 1.2, 2.2], wingLengthM: 4.2, wingWidthM: 1.6
  }),
  geostationaryComsat,
  goesR,
  geostationaryWeather,
  meteosatSecondGeneration,
  trackingAndDataRelay,
  terra,
  () => busWithWings({
    id: 'aqua', name: 'Aqua', kind: 'earth-observation', massKg: 2_934, massBasis: 'at launch', sources: [SOURCE.aqua],
    assumptions: 'Published: 2.68 × 2.47 × 6.49 m stowed, 16.7 m across when deployed. The single wing fills '
      + 'that width; its 4.6 m breadth is representative.',
    bodyM: [6.49, 2.47, 2.68], wing: { lengthM: 13.2, widthM: 4.6, yokeM: 1.0, sides: [-1] }
  }),
  () => busWithWings({
    id: 'suomi-npp', name: 'Suomi NPP / NOAA-20 class', kind: 'weather', massKg: 2_200,
    massBasis: 'total (launch or dry not stated)', sources: [SOURCE.suomiNpp],
    assumptions: 'Published: 1.3 × 1.3 × 4.2 m, about 2,200 kg and one array wing. The wing size is representative. '
      + 'Also used for NOAA-20 and NOAA-21, which fly the same instruments.',
    bodyM: [4.2, 1.3, 1.3], wing: { lengthM: 6.5, widthM: 2.4, yokeM: 0.8, sides: [-1] }
  }),
  () => busWithWings({
    id: 'landsat-8', name: 'Landsat 8 / 9', kind: 'earth-observation', massKg: 1_512, massBasis: 'dry',
    sources: [SOURCE.landsat8],
    assumptions: 'Published: 1,512 kg dry and a single deployable array. No size was found; body and wing are representative.',
    bodyM: [3.0, 2.4, 2.4], wing: { lengthM: 9.0, widthM: 2.6, yokeM: 0.8, sides: [-1] }
  }),
  sentinel1,
  () => busWithWings({
    id: 'sentinel-2', name: 'Sentinel-2', kind: 'earth-observation', massKg: 1_200,
    massBasis: 'total, approximate', sources: [SOURCE.sentinel2],
    assumptions: 'Published: about 1,200 kg and one wing of three panels with 7.1 m² in all. The body size is representative.',
    bodyM: [3.4, 1.8, 2.35], wing: { lengthM: 4.9, widthM: 1.45, yokeM: 0.6, sides: [-1] }
  }),
  () => model({
    id: 'sentinel-6', name: 'Sentinel-6', kind: 'science', massKg: 1_192, massBasis: 'at launch', sources: [SOURCE.sentinel6],
    assumptions: 'Published: 5.13 × 4.17 × 2.34 m overall and 1,192 kg. The house shape with cells on the roof is '
      + 'drawn as a box with a cell-covered top.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0.2], [5.13, 2.34, 1.9]),
      box('roof arrays', 'solar-cell', [0, 0, -0.85], [5.13, 4.17, 0.2], { densityFactor: PANEL_DENSITY }),
      dish('altimeter antenna', 'z', 1, [1.2, 0, 1.24], 0.6)
    ]
  }),
  () => model({
    id: 'cryosat-2', name: 'CryoSat-2', kind: 'science', massKg: 720, massBasis: 'at launch, including 37 kg of fuel',
    sources: [SOURCE.cryosat2],
    assumptions: 'Published: 4.60 × 2.34 × 2.20 m and 720 kg, with fixed arrays forming a tent-shaped roof, drawn as a flat cell-covered top.',
    parts: [
      box('body', 'gold-foil', [0, 0, 0.15], [4.6, 2.34, 1.9]),
      box('roof arrays', 'solar-cell', [0, 0, -0.95], [4.6, 2.34, 0.3], { densityFactor: PANEL_DENSITY }),
      box('radar antennas', 'bare-metal', [1.6, 0, 1.2], [1.2, 2.3, 0.2], { densityFactor: 0.4 })
    ]
  }),
  () => model({
    id: 'grace-fo', name: 'GRACE Follow-On', kind: 'science', massKg: 580, massBasis: 'approximate',
    sources: [SOURCE.graceFo],
    assumptions: 'Published: about 3 × 2 × 0.8 m and about 580 kg, with cells on the top and sides. Drawn as a plain box.',
    parts: [box('body with body-mounted cells', 'solar-cell', [0, 0, 0], [3, 2, 0.8])]
  }),
  swarm,
  envisat,
  () => laserSphere('lageos-1', 'LAGEOS-1', 0.6, 406.965, SOURCE.lageos),
  () => laserSphere('lageos-2', 'LAGEOS-2', 0.6, 405.38, SOURCE.lageos),
  () => laserSphere('starlette', 'Starlette / Stella', 0.24, 47, SOURCE.starlette),
  () => laserSphere('lares', 'LARES', 0.364, 386.8, SOURCE.lares),
  () => cubesat('cubesat-1u', 'CubeSat (one unit)', 1, 2, 'the standard’s upper limit for one unit', SOURCE.cubesat),
  () => cubesat('cubesat-3u', 'CubeSat (three units)', 3, 4, 'Planet Dove', SOURCE.dove),
  smallSatellite,
  largeSatellite,
  () => rocketStage({
    id: 'falcon-9-second-stage', name: 'Falcon 9 second stage', lengthM: 13.8, diameterM: 3.7, massKg: 4_000,
    massBasis: 'empty', sources: [SOURCE.falcon9],
    assumptions: 'Published: 13.8 m long, 3.7 m across, 4,000 kg empty. The tumbling period is representative.'
  }),
  () => rocketStage({
    id: 'centaur', name: 'Centaur upper stage', lengthM: 12.68, diameterM: 3.05, massKg: 2_247,
    massBasis: 'empty (single engine)', sources: [SOURCE.centaur], surface: 'orange-foam',
    assumptions: 'Published: 12.68 m long, 3.05 m across, 2,247 kg empty. The tumbling period is representative.'
  }),
  () => rocketStage({
    id: 'long-march-5b-core', name: 'Long March 5B core stage', lengthM: 33.16, diameterM: 5, massKg: 21_600,
    massBasis: 'in orbit', sources: [SOURCE.longMarch5], spinPeriodS: 120,
    assumptions: 'Published: 33.16 m long, 5 m across, 21.6 tonnes. The tumbling period is representative.'
  }),
  () => rocketStage({
    id: 'ariane-5-upper-stage', name: 'Ariane 5 upper stage (ESC-A)', lengthM: 4.711, diameterM: 5.4, massKg: 4_540,
    massBasis: 'empty', sources: [SOURCE.ariane5],
    assumptions: 'Published: 4.711 m long, 5.4 m across, 4,540 kg empty. The tumbling period is representative.'
  }),
  () => rocketStage({
    id: 'delta-k', name: 'Delta II second stage (Delta-K)', lengthM: 5.9, diameterM: 2.4, massKg: 950,
    massBasis: 'gross mass less propellant, as listed', sources: [SOURCE.deltaK],
    assumptions: 'Published: 5.9 m long, 2.4 m across; the mass is the listed gross mass (6,954 kg) less the listed '
      + 'propellant (6,004 kg). The tumbling period is representative.'
  }),
  () => rocketStage({
    id: 'rocket-body', name: 'Rocket body (representative)', lengthM: 8, diameterM: 2.6, massKg: 2_000,
    massBasis: 'representative', sources: [],
    assumptions: 'No published figures: a representative spent upper stage, used when the catalogue name gives no type.'
  }),
  debrisFragment
];

let cache: Map<string, SpacecraftModel> | null = null;

function models(): Map<string, SpacecraftModel> {
  if (!cache) {
    cache = new Map();
    for (const build of BUILDERS) {
      const built = build();
      if (cache.has(built.id)) throw new Error(`Duplicate spacecraft model ${built.id}`);
      cache.set(built.id, built);
    }
  }
  return cache;
}

export function allSpacecraftModels(): SpacecraftModel[] {
  return [...models().values()];
}

export function spacecraftModelById(id: string): SpacecraftModel {
  const found = models().get(id);
  if (!found) throw new RangeError(`No spacecraft model ${id}`);
  return found;
}

/** Catalogue-name patterns, most specific first. Names are CelesTrak's, upper case. */
const NAME_RULES: readonly (readonly [RegExp, string])[] = [
  [/\bDEB\b/, 'debris-fragment'],
  [/FALCON 9 R\/B/, 'falcon-9-second-stage'],
  [/CENTAUR/, 'centaur'],
  [/CZ-5B R\/B/, 'long-march-5b-core'],
  [/ARIANE 5 R\/B/, 'ariane-5-upper-stage'],
  [/DELTA 2 R\/B/, 'delta-k'],
  [/R\/B/, 'rocket-body'],
  [/^ISS\b/, 'iss'],
  [/^CSS\b|TIANHE|WENTIAN|MENGTIAN/, 'tiangong'],
  [/^HST\b|HUBBLE/, 'hubble'],
  [/^CXO\b|CHANDRA/, 'chandra'],
  [/^ONEWEB/, 'oneweb'],
  [/^IRIDIUM/, 'iridium'],
  [/^GPS BIII|NAVSTAR.*\bIII\b/, 'gps-iii'],
  [/^GPS\b|NAVSTAR/, 'gps-iif'],
  [/GALILEO|^GSAT0/, 'galileo'],
  [/GLONASS|^COSMOS \d+ \(7\d\d\)/, 'glonass-m'],
  [/^BEIDOU/, 'beidou-3-meo'],
  [/^GOES[ -]1[6-9]\b/, 'goes-r'],
  [/^METEOSAT-?(8|9|10|11)\b|\bMSG/, 'meteosat-second-generation'],
  [/^HIMAWARI|^GOES\b|^GEO-KOMPSAT|^FENGYUN 4|^FY-4|^ELEKTRO|^INSAT-3D|^METEOSAT/, 'geo-weather'],
  [/^TDRS/, 'tdrs'],
  [/^TERRA\b/, 'terra'],
  [/^AQUA\b|^AURA\b/, 'aqua'],
  [/^SUOMI NPP|^NOAA 2[01]\b|^JPSS/, 'suomi-npp'],
  [/^LANDSAT [89]\b/, 'landsat-8'],
  [/^SENTINEL-1/, 'sentinel-1'],
  [/^SENTINEL-2/, 'sentinel-2'],
  [/^SENTINEL-6|^JASON/, 'sentinel-6'],
  [/^CRYOSAT/, 'cryosat-2'],
  [/^GRACE-FO/, 'grace-fo'],
  [/^SWARM/, 'swarm'],
  [/^ENVISAT/, 'envisat'],
  [/^LAGEOS[ -]?2/, 'lageos-2'],
  [/^LAGEOS/, 'lageos-1'],
  [/^STARLETTE|^STELLA\b/, 'starlette'],
  [/^LARES/, 'lares'],
  [/^FLOCK|^DOVE|^LEMUR|^SPIRE|CUBESAT/, 'cubesat-3u']
];

export interface CatalogueRecord {
  name: string;
  /** The sim's marker category, where the feed gave one ('geo', 'leo', ...). */
  category?: string;
  meanMotionRevDay: number;
}

/** Starlink numbers from 30000 on, and the 11000s, are V2 Mini craft; the rest are the v1.5 shape. */
function starlinkModel(name: string): string {
  const number = Number(/^STARLINK-(\d+)/.exec(name)?.[1]);
  return number >= 30_000 || (number >= 11_000 && number < 12_000) ? 'starlink-v2-mini' : 'starlink-v1.5';
}

/** The model that stands for a catalogue record: by name where the name says what it is, else by orbit. */
export function spacecraftModelFor(record: CatalogueRecord): SpacecraftModel {
  const name = record.name.toUpperCase().replace(/\s*\(FALLBACK\)\s*$/, '').trim();
  if (/^STARLINK/.test(name)) return spacecraftModelById(starlinkModel(name));
  for (const [pattern, id] of NAME_RULES) if (pattern.test(name)) return spacecraftModelById(id);
  // Revolutions a day: near 1 is the geostationary belt, below about 6 is a high orbit.
  if (record.category === 'geo' || (record.meanMotionRevDay > 0.9 && record.meanMotionRevDay < 1.1)) {
    return spacecraftModelById('geo-comsat');
  }
  return spacecraftModelById(record.meanMotionRevDay < 6 ? 'large-satellite' : 'small-satellite');
}
