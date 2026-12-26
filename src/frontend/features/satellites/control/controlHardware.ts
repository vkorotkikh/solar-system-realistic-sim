import { placeParts } from '../models/assembly';
import { FAMILY_PAGE } from '../models/governmentFamilies';
import { massProperties, partHalfExtentM, type Fittings, type SpacecraftModel } from '../models/spacecraftModel';
import type { ReadonlyVec3, Vec3 } from '../physics/vec';
import type { Thruster, ThrusterRole } from './actuators';

/**
 * What each spacecraft steers itself with: wheels or gyros, thrusters,
 * magnetic torquers, propellant. Every number says whether it was read from a
 * published source or is an estimate, because for most spacecraft the
 * capacity of a wheel or the place of a thruster is not published.
 *
 * Thruster positions and directions are representative throughout: where a
 * count and a thrust are published, that many thrusters of that thrust are
 * set round the body where such thrusters usually sit.
 */

/** A figure with where it comes from. */
export interface Rated {
  value: number;
  /** True when no source gave the figure and it was chosen to be plausible for the spacecraft. */
  estimated: boolean;
}

const published = (value: number): Rated => ({ value, estimated: false });
const estimated = (value: number): Rated => ({ value, estimated: true });

export interface MomentumHardware {
  /** Reaction wheels on fixed axes, or control moment gyros taken as one cluster. */
  kind: 'wheels' | 'gyros';
  /** How many are in use. */
  count: number;
  /** For wheels: how their axes are set. */
  layout?: 'orthogonal' | 'pyramid' | 'hexagonal';
  /** For wheels whose places are modelled: the spin axis of each, unit vectors in the body frame. Used in place of `layout`. */
  axes?: readonly Vec3[];
  /** Momentum each can hold, N m s. For gyros, see `clusterNms`. */
  momentumNms: Rated;
  /** Torque each can give, N m. */
  torqueNm: Rated;
  /** For gyros: what the cluster as a whole can hold, where that is published apart from the sum. */
  clusterNms?: Rated;
  /** What the panel calls one and several, where it is neither a reaction wheel nor a control moment gyro. */
  called?: readonly [string, string];
}

export interface ControlHardware {
  /** Pages the published figures were read from. */
  sources: readonly string[];
  /** One sentence on what is published and what is estimated, for the panel and the docs. */
  basis: string;
  momentum?: MomentumHardware;
  thrusters: readonly Thruster[];
  /** Thrust the published reboosts imply, N, where a station is raised by a docked craft. */
  reboostThrustN?: Rated;
  /** Largest magnetic moment of each torquer, A m². */
  torquerAm2?: Rated;
  /** Propellant for the thrusters listed, kg. */
  propellantKg?: Rated;
  /** Fastest the spacecraft is slewed, degrees a second. Default: what its momentum store allows. */
  slewRateDegS?: Rated;
}

const SOURCE = {
  issCmg: 'https://ntrs.nasa.gov/archive/nasa/casi.ntrs.nasa.gov/20100021932.pdf',
  zvezda: 'https://www.russianspaceweb.com/iss_sm.html',
  issGuide: 'https://www.nasa.gov/wp-content/uploads/2022/06/508318main_iss_ref_guide_nov2010.pdf',
  progress: 'https://en.wikipedia.org/wiki/Progress_(spacecraft)',
  mirHeritage: 'https://www.nasa.gov/wp-content/uploads/static/history/SP-4225/documentation/mhh/mirheritage.pdf',
  gyrodyne: 'https://jurnal.vniiem.ru/text/100/7.pdf',
  sts71: 'https://ntrs.nasa.gov/citations/19960008038',
  tiangong: 'https://en.wikipedia.org/wiki/Tianhe_core_module',
  cssHandbook: 'https://www.unoosa.org/documents/doc/psa/hsti/CSS_1stAO/CSS_1stAO_Handbook_2018.pdf',
  tianzhou: 'https://en.wikipedia.org/wiki/Tianzhou_(spacecraft)',
  hubble: 'https://esahubble.org/about/general/fact_sheet/',
  hubbleWheels: 'https://ntrs.nasa.gov/citations/20080023343',
  hubblePointing: 'https://ntrs.nasa.gov/citations/19870020440',
  chandra: 'https://en.wikipedia.org/wiki/Chandra_X-ray_Observatory',
  gpsIif: 'https://spaceflight101.com/spacecraft/gps-iif/',
  gpsIii: 'https://spaceflight101.com/spacecraft/gps-iii/',
  galileo: 'https://www.eoportal.org/satellite-missions/galileo-foc',
  goesR: 'https://www.eoportal.org/satellite-missions/goes-r',
  goesRDataBook: 'https://www.ospo.noaa.gov/resources/documents/GOES-RSeriesDataBook.pdf',
  goesNDataBook: 'https://cimss.ssec.wisc.edu/goes/databooks/148080main_GOES-N_Databook_with_Copyright.pdf',
  tdrsCommissioning: 'https://ntrs.nasa.gov/citations/20180003337',
  tdrsEngine: 'https://spaceflight101.com/atlas-v-tdrs-m/tdrs-m/',
  goesRThrusters: 'https://ntrs.nasa.gov/citations/20170004851',
  goesRWheels: 'https://ntrs.nasa.gov/citations/20150023580',
  suomiNpp: 'https://www.eoportal.org/satellite-missions/suomi-npp',
  sentinel2: 'https://www.eoportal.org/satellite-missions/copernicus-sentinel-2',
  landsat8: 'https://www.eoportal.org/satellite-missions/landsat-8-ldcm',
  wheelSurvey: 'NASA Langley reaction wheel survey, Aerospace report ATR-2011(5389)-2'
} as const;

// ── Thruster layouts ──────────────────────────────────────────────────────────

function jet(label: string, positionM: ReadonlyVec3, direction: ReadonlyVec3, thrustN: number, ispS: number, role: ThrusterRole = 'attitude'): Thruster {
  const length = Math.hypot(direction[0], direction[1], direction[2]);
  return { label, positionM, direction: [direction[0] / length, direction[1] / length, direction[2] / length], thrustN, ispS, role };
}

/**
 * The box round the parts fixed to the body: centre and half-sizes, m.
 * Booms and masts are left out, as nothing is mounted on them that pushes: a
 * part counts when it is at least a twentieth as thick as it is long.
 */
export function bodyBox(model: SpacecraftModel): { centreM: Vec3; halfM: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  const fixed = new Set(model.parts);
  for (const placed of placeParts(model)) {
    if (!fixed.has(placed.source)) continue;
    const shape = placed.shape;
    if (shape.shape === 'cylinder' && Math.max(shape.radiusM, shape.endRadiusM ?? 0) * 2 < shape.lengthM / 20) continue;
    if (shape.shape === 'rod') continue;
    const half: Vec3 = shape.shape === 'box' ? [shape.sizeM[0] / 2, shape.sizeM[1] / 2, shape.sizeM[2] / 2]
      : shape.shape === 'cylinder' ? [0, 1, 2].map((k) => ('xyz'[k] === shape.axis ? shape.lengthM / 2 : Math.max(shape.radiusM, shape.endRadiusM ?? 0))) as Vec3
        : shape.shape === 'truss' ? [0, 1, 2].map((k) => ('xyz'[k] === shape.axis ? shape.lengthM / 2 : Math.max(...shape.sectionM) / 2)) as Vec3
          : shape.shape === 'loft' || shape.shape === 'revolve' ? partHalfExtentM(shape)
            : [shape.radiusM, shape.radiusM, shape.radiusM];
    for (let k = 0; k < 3; k += 1) {
      min[k] = Math.min(min[k], placed.centreM[k] - half[k]);
      max[k] = Math.max(max[k], placed.centreM[k] + half[k]);
    }
  }
  if (!Number.isFinite(min[0])) return { centreM: [0, 0, 0], halfM: [0.5, 0.5, 0.5] };
  return {
    centreM: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    halfM: [(max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2]
  };
}

/** The thrusters of one role that a model draws on its body, rated at a thrust and specific impulse. */
function fittedJets(model: SpacecraftModel, role: ThrusterRole, thrustN: number, ispS: number): Thruster[] {
  return (model.fittings?.thrusters ?? []).filter((fitting) => fitting.role === role).map(({ label, positionM, exhaust }) => (
    jet(label, positionM, [-exhaust[0], -exhaust[1], -exhaust[2]], thrustN, ispS, role)
  ));
}

/**
 * Twelve small thrusters on the body, set where they have the longest arm:
 * at each end of its longest axis, pairs firing either way along the other
 * two; at each end of its second axis, a pair firing either way along the
 * third. Fired in couples they turn the body about any axis without pushing it.
 */
function faceJets(model: SpacecraftModel, thrustN: number, ispS: number, name = 'attitude thruster'): Thruster[] {
  // A model whose bus is fitted out draws its attitude thrusters: they fire from there, at the thrust given here.
  const drawn = fittedJets(model, 'attitude', thrustN, ispS);
  if (drawn.length > 0) return drawn;
  const { centreM, halfM } = bodyBox(model);
  const [a, b, c] = [0, 1, 2].sort((p, q) => halfM[q] - halfM[p]);
  const jets: Thruster[] = [];
  for (const [at, along] of [[a, b], [a, c], [b, c]]) {
    for (const end of [1, -1]) {
      for (const way of [1, -1]) {
        const positionM: Vec3 = [centreM[0], centreM[1], centreM[2]];
        positionM[at] += end * halfM[at];
        const direction: Vec3 = [0, 0, 0];
        direction[along] = way;
        jets.push(jet(name, positionM, direction, thrustN, ispS));
      }
    }
  }
  return jets;
}

/** `count` larger thrusters on the -X face pushing the body along +X, spread about its centre line. */
function aftJets(model: SpacecraftModel, count: number, thrustN: number, ispS: number, name: string, role: ThrusterRole = 'translation'): Thruster[] {
  const drawn = fittedJets(model, role, thrustN, ispS);
  if (drawn.length === count) return drawn;
  const { centreM, halfM } = bodyBox(model);
  const spread = Math.min(halfM[1], halfM[2]) * 0.5;
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * (i + 0.5)) / count;
    const offset = count === 1 ? 0 : spread;
    return jet(name, [centreM[0] - halfM[0], centreM[1] + offset * Math.cos(angle), centreM[2] + offset * Math.sin(angle)], [1, 0, 0], thrustN, ispS, role);
  });
}

/**
 * A ring of four pods round a hull whose axis is X, at station `xM`: in each
 * pod two thrusters firing each way round the ring (roll), one forward, one
 * aft, and two outward. `perPod` of 8 gives the 32 thrusters of a Salyut-type
 * service module.
 */
function ringPods(label: string, xM: number, radiusM: number, thrustN: number, ispS: number, centreM: ReadonlyVec3 = [0, 0, 0]): Thruster[] {
  const jets: Thruster[] = [];
  for (let pod = 0; pod < 4; pod += 1) {
    const angle = (Math.PI / 2) * pod + Math.PI / 4;
    const out: Vec3 = [0, Math.cos(angle), Math.sin(angle)];
    const round: Vec3 = [0, -Math.sin(angle), Math.cos(angle)];
    const position: Vec3 = [centreM[0] + xM, centreM[1] + radiusM * out[1], centreM[2] + radiusM * out[2]];
    for (const way of [1, 1, -1, -1]) jets.push(jet(label, position, [0, way * round[1], way * round[2]], thrustN, ispS));
    jets.push(jet(label, position, [1, 0, 0], thrustN, ispS));
    jets.push(jet(label, position, [-1, 0, 0], thrustN, ispS));
    // A thruster on the hull pushes the body inward.
    jets.push(jet(label, position, [0, -out[1], -out[2]], thrustN, ispS));
    jets.push(jet(label, position, [0, -out[1], -out[2]], thrustN, ispS));
  }
  return jets;
}

// ── The stations ──────────────────────────────────────────────────────────────

function issHardware(): ControlHardware {
  // Zvezda's aft end is at x = -30.9 m in the model, its hull 2.07 m in radius; the Progress docked there reaches x = -38.3 m.
  const zvezdaJets = ringPods('Zvezda attitude thruster', -28.5, 2.15, 130, 290);
  const progressAft = [1, -1].flatMap((y) => [1, -1].map((z) => (
    jet('Progress approach thruster', [-37.8, y * 0.9, z * 0.9], [1, 0, 0], 130, 290, 'translation')
  )));
  return {
    sources: [SOURCE.issCmg, SOURCE.zvezda, SOURCE.issGuide, SOURCE.progress],
    basis: 'Published: four control moment gyros of 4,760 N m s and 258 N m each on the Z1 truss; 32 attitude thrusters of '
      + 'about 130 N on Zvezda; Progress thrusters of 130 N; 860 kg in Zvezda\'s tanks; a reboost of 0.25 m/s in 4 min 48 s. '
      + 'Estimated: where each thruster sits, the thrusters\' specific impulse (290 s), and the 364 N of the reboost, '
      + 'which is what that published burn works out to on 419.7 t.',
    momentum: { kind: 'gyros', count: 4, momentumNms: published(4_760), torqueNm: published(258) },
    thrusters: [...zvezdaJets, ...progressAft],
    reboostThrustN: estimated(364),
    propellantKg: published(860)
  };
}

function mirHardware(): ControlHardware {
  // The core lies from x = +1.3 m back to -11.8 m; its thrusters ring the aft section. Kvant-2 points along +Y.
  const coreJets = ringPods('core attitude thruster', -10.0, 2.15, 137, 280);
  const progressAft = [1, -1].flatMap((y) => [1, -1].map((z) => (
    jet('Progress approach thruster', [-24.3, y * 0.9, z * 0.9], [1, 0, 0], 130, 290, 'translation')
  )));
  return {
    sources: [SOURCE.mirHeritage, SOURCE.gyrodyne, SOURCE.sts71],
    basis: 'Published: twelve gyrodynes of up to 1,000 N m s, nine to eleven in use, saturating at about 5,700 N m s with '
      + 'nine; 32 attitude thrusters of 137 N on the core; a roll thruster block on the Sofora girder; reboost by Progress. '
      + 'Estimated: the torque of a gyrodyne (200 N m), the thrust of the roll block (2 × 137 N), every specific impulse, '
      + 'where each thruster sits, the propellant on board and the reboost thrust.',
    momentum: {
      kind: 'gyros', count: 9, momentumNms: published(1_000), torqueNm: estimated(200), clusterNms: published(5_700)
    },
    thrusters: [
      ...coreJets,
      // The block on the tip of the Sofora girder, 14.5 m out, gives roll about the core's axis a long arm.
      jet('Sofora roll thruster', [-15.0, 0, -17.2], [0, 1, 0], 137, 280),
      jet('Sofora roll thruster', [-15.0, 0, -17.2], [0, -1, 0], 137, 280),
      ...progressAft
    ],
    reboostThrustN: estimated(260),
    propellantKg: estimated(800)
  };
}

function tiangongHardware(): ControlHardware {
  // Tianhe's resource cabin ends at x = -15 m; its radius there is 1.4 m. The Tianzhou docked behind reaches x = -25.6 m.
  const attitude = ringPods('Tianhe attitude thruster', -13.5, 1.45, 150, 290).filter((_, i) => i % 8 !== 7 || i >= 24).slice(0, 22);
  const orbit = [1, -1].flatMap((y) => [1, -1].map((z) => (
    jet('Tianhe orbit engine', [-14.8, y * 0.95, z * 0.95], [1, 0, 0], 490, 290, 'main')
  )));
  const hall = [1, -1].flatMap((y) => [1, -1].map((z) => (
    jet('Hall thruster', [-14.9, y * 0.5, z * 0.5], [1, 0, 0], 0.08, 1_600, 'translation')
  )));
  return {
    sources: [SOURCE.tiangong, SOURCE.cssHandbook, SOURCE.tianzhou],
    basis: 'Published: six control moment gyros of 1,500 N m s in use (six more held in reserve); four orbit engines, 22 '
      + 'attitude thrusters and four Hall thrusters of 80 mN at 1,600 s or better on Tianhe. Estimated: the torque of a gyro '
      + '(100 N m), the thrust of the orbit engines (490 N, the figure published for Tianzhou\'s) and of the attitude '
      + 'thrusters (150 N), their specific impulse, where each sits, and the propellant on board.',
    momentum: { kind: 'gyros', count: 6, momentumNms: published(1_500), torqueNm: estimated(100) },
    thrusters: [...attitude, ...orbit, ...hall],
    propellantKg: estimated(1_500)
  };
}

// ── Satellites ────────────────────────────────────────────────────────────────

const STAND_IN_WHEEL = 'a wheel of 50 N m s and 0.4 N m, the class NASA\'s reaction wheel survey lists for buses of this size';

type Builder = (model: SpacecraftModel) => ControlHardware;

const BY_MODEL: Record<string, Builder> = {
  iss: issHardware,
  mir: mirHardware,
  tiangong: tiangongHardware,
  hubble: () => ({
    sources: [SOURCE.hubble, SOURCE.hubbleWheels, SOURCE.hubblePointing],
    basis: 'Published: four reaction wheels (45 kg, 59 cm across) of 0.82 N m and nominally 250 N m s, two each in '
      + 'equipment bays 6 and 9, their axes 20 degrees off the plane across the line of sight; four magnetic torquer '
      + 'bars of 3,500 A m² each; no thrusters; and a slew of 90 degrees in about 15 minutes. The wheels spin about the '
      + 'axes the model draws them on, and the field is leaned on with one bar\'s moment.',
    momentum: { kind: 'wheels', count: 4, layout: 'pyramid', momentumNms: published(250), torqueNm: published(0.82) },
    thrusters: [],
    torquerAm2: published(3_500),
    slewRateDegS: published(0.1)
  }),
  chandra: (model) => ({
    sources: [SOURCE.chandra],
    basis: 'Published: six reaction wheels of 67.8 N m s and 0.14 N m, unloaded by thrusters of 1.16 N. Estimated: that '
      + 'there are twelve such thrusters, where they sit, their specific impulse (220 s) and the propellant for them.',
    momentum: { kind: 'wheels', count: 6, layout: 'hexagonal', momentumNms: published(67.8), torqueNm: published(0.14) },
    thrusters: faceJets(model, 1.16, 220, 'unloading thruster'),
    propellantKg: estimated(40)
  }),
  'gps-iif': (model) => ({
    sources: [SOURCE.gpsIif, SOURCE.wheelSurvey],
    basis: 'Published: twelve thrusters of 4.5 N and four of 22.2 N, hydrazine, 145 kg. Estimated: four wheels, each '
      + `${STAND_IN_WHEEL}; the torquers (100 A m²); where the thrusters sit and their specific impulse (220 s).`,
    momentum: { kind: 'wheels', count: 4, layout: 'pyramid', momentumNms: estimated(50), torqueNm: estimated(0.4) },
    thrusters: [...faceJets(model, 4.5, 220), ...aftJets(model, 4, 22.2, 225, 'orbit thruster')],
    torquerAm2: estimated(100),
    propellantKg: published(145)
  }),
  'gps-iii': (model) => ({
    sources: [SOURCE.gpsIii, SOURCE.wheelSurvey],
    basis: 'Published: thrusters of 22 N and 0.9 N and an apogee engine; 3,681 kg at launch, 2,161 kg on orbit. Estimated: '
      + `twelve of the 0.9 N thrusters and four of the 22 N; four wheels, each ${STAND_IN_WHEEL}; the propellant left on `
      + 'station (150 kg); where the thrusters sit and their specific impulse (220 s).',
    momentum: { kind: 'wheels', count: 4, layout: 'pyramid', momentumNms: estimated(50), torqueNm: estimated(0.4) },
    thrusters: [...faceJets(model, 0.9, 220), ...aftJets(model, 4, 22, 225, 'orbit thruster')],
    propellantKg: estimated(150)
  }),
  galileo: (model) => ({
    sources: [SOURCE.galileo],
    basis: 'Published: eight hydrazine thrusters of 1 N. Estimated: four wheels of 12 N m s and 0.075 N m, torquers of '
      + '100 A m², where the thrusters sit, their specific impulse (220 s) and 70 kg of propellant. Twelve thruster '
      + 'positions are modelled so that every turn has a couple; the real eight are canted to do the same.',
    momentum: { kind: 'wheels', count: 4, layout: 'pyramid', momentumNms: estimated(12), torqueNm: estimated(0.075) },
    thrusters: faceJets(model, 1, 220),
    torquerAm2: estimated(100),
    propellantKg: estimated(70)
  }),
  'goes-r': () => ({
    sources: [SOURCE.goesRDataBook, SOURCE.goesRThrusters, SOURCE.goesRWheels],
    basis: 'Published: six reaction wheels at the base in two clusters of three, of up to 75 N m s each (another NASA '
      + 'paper gives 160); one 450 N apogee engine on the base; two 22 N bipropellant and eight 22 N hydrazine '
      + 'thrusters; sixteen 90 mN thrusters, eight on the north panel and four each on the east and west; four '
      + 'arcjets of 225 mN at about 570 s on the north panel; 5,192 kg at launch and 2,857 kg dry. Estimated: the '
      + 'wheels\' torque (0.4 N m) and cant, where the 22 N thrusters sit, every cant angle, each specific impulse '
      + 'but the arcjets\', the propellant left on station (700 kg), and the push east of 0.35 N, which is the four '
      + 'west-panel thrusters together. The thrusters and wheels act from where the model draws them.',
    momentum: { kind: 'wheels', count: 6, layout: 'hexagonal', momentumNms: published(75), torqueNm: estimated(0.4) },
    // Taken from the model's fittings: each fires from its drawn nozzle.
    thrusters: [],
    reboostThrustN: estimated(0.35),
    propellantKg: estimated(700)
  }),
  'suomi-npp': (model) => ({
    sources: [SOURCE.suomiNpp, SOURCE.wheelSurvey],
    basis: 'Published: four reaction wheels, three torque bars, eight hydrazine thrusters of 22 N. Estimated: the wheels\' '
      + 'momentum (50 N m s) and torque (0.4 N m), the torque bars (300 A m²), where the thrusters sit, their specific '
      + 'impulse (225 s) and the propellant (300 kg). Twelve thruster positions are modelled so every turn has a couple.',
    momentum: { kind: 'wheels', count: 4, layout: 'pyramid', momentumNms: estimated(50), torqueNm: estimated(0.4) },
    thrusters: faceJets(model, 22, 225),
    torquerAm2: estimated(300),
    propellantKg: estimated(300)
  }),
  'sentinel-2': (model) => ({
    sources: [SOURCE.sentinel2],
    basis: 'Published: four reaction wheels, three magnetic torquers, eight thrusters of 1 N, 120 kg of hydrazine. '
      + 'Estimated: the wheels\' momentum (18 N m s) and torque (0.2 N m), the torquers (140 A m²), where the thrusters '
      + 'sit and their specific impulse (220 s). Twelve thruster positions are modelled so every turn has a couple.',
    momentum: { kind: 'wheels', count: 4, layout: 'pyramid', momentumNms: estimated(18), torqueNm: estimated(0.2) },
    thrusters: faceJets(model, 1, 220),
    torquerAm2: estimated(140),
    propellantKg: published(120)
  }),
  'landsat-8': (model) => ({
    sources: [SOURCE.landsat8, SOURCE.wheelSurvey],
    basis: 'Published: six reaction wheels, three torque rods, eight thrusters of 22 N, 386 kg of hydrazine. Estimated: the '
      + 'wheels\' momentum (50 N m s) and torque (0.4 N m), the torque rods (300 A m²), where the thrusters sit and their '
      + 'specific impulse (225 s). Twelve thruster positions are modelled so every turn has a couple.',
    momentum: { kind: 'wheels', count: 6, layout: 'hexagonal', momentumNms: estimated(50), torqueNm: estimated(0.4) },
    thrusters: faceJets(model, 22, 225),
    torquerAm2: estimated(300),
    propellantKg: published(386)
  }),
  tdrs: () => ({
    sources: [SOURCE.tdrsCommissioning, SOURCE.tdrsEngine],
    basis: 'Published: a two-axis gimballed momentum wheel with a second in reserve; twelve 10 N thrusters, eight near the '
      + 'corners of the north and zenith faces and two each on the east and west faces near the centre of mass; a 490 N '
      + 'apogee engine, shut down on station (312 s, from an unofficial page); momentum about roll and yaw shed by '
      + 'offsetting the solar arrays, and about pitch by thrusters. Estimated: what the wheel can take up about any axis '
      + '(10 N m s) and its torque (0.1 N m); each thruster\'s exact place and specific impulse (285 s); the propellant '
      + 'left on station (150 kg). The wheel\'s standing momentum along the pitch axis is not modelled, nor the array '
      + 'offsets: thrusters do all the unloading here. The thrusters act from where the model draws them.',
    momentum: {
      kind: 'gyros', count: 1, called: ['gimballed momentum wheel', 'gimballed momentum wheels'],
      momentumNms: estimated(10), torqueNm: estimated(0.1)
    },
    // Taken from the model's fittings. The two that fire west push it east.
    thrusters: [],
    reboostThrustN: published(20),
    propellantKg: estimated(150)
  }),
  'goes-n': () => ({
    sources: [SOURCE.goesNDataBook, FAMILY_PAGE.goesNKit],
    basis: 'Published: four reaction wheels of 75 N m s and 0.2 N m outside the aft corners, all four in use; one 490 N '
      + 'apogee engine and twelve 9.25 N thrusters named by corner post, four firing north, four aft, two east and two '
      + 'west; no magnetic torquers; 1,545.7 kg dry and about 1,800 kg at the start of life on station. Estimated: the '
      + 'wheels\' cant, the height of each thruster on its post, each specific impulse (285 s, and 312 s for the engine), '
      + 'and the propellant left on station (250 kg, the difference of those two masses). The thrusters and wheels act '
      + 'from where the model draws them. No thruster fires south or toward the Earth, so unloading the wheels about '
      + 'the east-west or north-south axis always leaves a small push.',
    momentum: { kind: 'wheels', count: 4, layout: 'pyramid', momentumNms: published(75), torqueNm: published(0.2) },
    // Taken from the model's fittings: each fires from its drawn nozzle. The two that fire west push it east.
    thrusters: [],
    reboostThrustN: published(18.5),
    propellantKg: estimated(250)
  }),
  'meteosat-third-generation': (model) => familyHardware(model, {
    sources: [FAMILY_PAGE.mtgFlight],
    published: 'five reaction wheels, of which four are modelled and the fifth taken as a spare; sixteen thrusters of 10 N '
      + 'and a 400 N apogee engine',
    wheels: 4, wheelsPublished: true, thrustN: 10, thrustPublished: true
  }),
  'insat-3d': (model) => familyHardware(model, {
    sources: [FAMILY_PAGE.insat3d],
    published: 'twelve thrusters of 22 N and a 440 N apogee motor',
    wheels: 4, wheelsPublished: false, thrustN: 22, thrustPublished: true
  }),
  navic: (model) => familyHardware(model, {
    sources: [FAMILY_PAGE.navic],
    published: 'twelve thrusters of 22 N and a 440 N apogee motor',
    wheels: 4, wheelsPublished: false, thrustN: 22, thrustPublished: true
  }),
  'landsat-7': (model) => familyHardware(model, {
    sources: [FAMILY_PAGE.landsat7, FAMILY_PAGE.landsat7Eo],
    published: 'four reaction wheels, two torque rods, twelve thrusters of 1 lbf (4.45 N), 122 kg of hydrazine',
    wheels: 4, wheelsPublished: true, thrustN: 4.45, thrustPublished: true, torquerAm2: 300, propellantKg: published(122)
  }),
  'sentinel-3': (model) => familyHardware(model, {
    sources: [FAMILY_PAGE.sentinel3, FAMILY_PAGE.sentinel3Esa],
    published: 'four reaction wheels, eight thrusters of 1 N, 130 kg of fuel',
    wheels: 4, wheelsPublished: true, thrustN: 1, thrustPublished: true, propellantKg: published(130)
  }),
  'icesat-2': (model) => familyHardware(model, {
    sources: [FAMILY_PAGE.icesat2Gunter],
    published: 'four thrusters of 22 N and eight of 4.5 N, of which the twelve modelled are all taken at 4.5 N',
    wheels: 4, wheelsPublished: false, thrustN: 4.5, thrustPublished: true
  }),
  swot: (model) => familyHardware(model, {
    sources: [FAMILY_PAGE.swot, FAMILY_PAGE.swotCraft],
    published: 'four reaction wheels, magnetic torquer bars, eight thrusters of 22 N',
    wheels: 4, wheelsPublished: true, thrustN: 22, thrustPublished: true, torquerAm2: 300
  }),
  tess: (model) => familyHardware(model, {
    sources: [FAMILY_PAGE.tess],
    published: 'four reaction wheels, four thrusters of 5 N and one of 22 N',
    wheels: 4, wheelsPublished: true, thrustN: 5, thrustPublished: true
  }),
  'alos-2': (model) => familyHardware(model, {
    sources: [FAMILY_PAGE.alos2],
    published: 'five reaction wheels, of which four are modelled and the fifth taken as a spare',
    wheels: 4, wheelsPublished: true, thrustN: 4, thrustPublished: false
  })
};

/** Momentum for each of four wheels that could turn the body at half a degree a second, N m s. */
function sizedWheelNms(model: SpacecraftModel): number {
  const [ixx, iyy, izz] = massProperties(model).inertiaKgM2;
  return Math.max(0.05, Number((Math.max(ixx, iyy, izz) * ((0.5 * Math.PI) / 180) / 1.6).toPrecision(2)));
}

interface FamilyFields {
  sources: readonly string[];
  /** What the pages give, as a clause: counts and thrusts. */
  published: string;
  /** Wheels modelled, and whether the pages give their number. */
  wheels: 3 | 4;
  wheelsPublished: boolean;
  /** Thrust of the attitude thrusters, N, and whether the pages give it. */
  thrustN: number;
  thrustPublished: boolean;
  torquerAm2?: number;
  propellantKg?: Rated;
}

/**
 * Hardware for a design family whose pages give counts and thrusts but not
 * what a wheel can hold: the wheels are sized for the body.
 */
function familyHardware(model: SpacecraftModel, fields: FamilyFields): ControlHardware {
  const momentum = sizedWheelNms(model);
  const guessed = [
    ...(fields.wheelsPublished ? [] : [`the number of wheels (${fields.wheels})`]),
    `the wheels' momentum (${momentum} N m s each, sized to turn the body at half a degree a second) and torque`,
    ...(fields.thrustPublished ? [] : [`the thrusters' thrust (${fields.thrustN} N)`]),
    ...(fields.torquerAm2 === undefined ? [] : [`the torquers (${fields.torquerAm2} A m²)`]),
    'where the thrusters sit and their specific impulse',
    ...(fields.propellantKg?.estimated === false ? [] : ['the propellant'])
  ];
  const propellant = fields.propellantKg ?? estimated(Number((model.massKg * 0.05).toPrecision(2)));
  return {
    sources: fields.sources,
    basis: `Published: ${fields.published}. Estimated: ${guessed.join(', ')}. Twelve thruster positions are modelled so every `
      + 'turn has a couple.',
    momentum: {
      kind: 'wheels', count: fields.wheels, layout: fields.wheels === 3 ? 'orthogonal' : 'pyramid',
      momentumNms: estimated(momentum), torqueNm: estimated(Number((momentum / 100).toPrecision(2)))
    },
    thrusters: faceJets(model, fields.thrustN, 220),
    ...(fields.torquerAm2 === undefined ? {} : { torquerAm2: estimated(fields.torquerAm2) }),
    propellantKg: propellant
  };
}

/** Kinds of object that steer themselves. The rest (rocket bodies, debris, passive spheres) turn freely. */
const STEERED = new Set(['station', 'observatory', 'communications', 'navigation', 'earth-observation', 'weather', 'relay', 'science', 'generic']);

/**
 * Hardware sized for a body when nothing is published for it: four wheels
 * that could turn it at half a degree a second, and twelve small thrusters.
 */
function sizedForBody(model: SpacecraftModel): ControlHardware {
  const momentum = sizedWheelNms(model);
  const thrust = model.massKg > 1_500 ? 10 : 1;
  return {
    sources: [],
    basis: `Estimated throughout: nothing is published for this model's steering. Four wheels of ${momentum} N m s, sized `
      + `to turn the body at half a degree a second, and twelve thrusters of ${thrust} N.`,
    momentum: {
      kind: 'wheels', count: 4, layout: 'pyramid', momentumNms: estimated(momentum), torqueNm: estimated(Number((momentum / 100).toPrecision(2)))
    },
    thrusters: faceJets(model, thrust, 220),
    propellantKg: estimated(Number((model.massKg * 0.05).toPrecision(2)))
  };
}

const BUILT = new WeakMap<SpacecraftModel, ControlHardware | null>();

/**
 * The steering hardware of a model, or null for a body that has none: a
 * spent stage, a fragment, a passive sphere, or a satellite that holds itself
 * by spinning.
 */
export function controlHardwareFor(model: SpacecraftModel): ControlHardware | null {
  let hardware = BUILT.get(model);
  if (hardware === undefined) {
    const build = BY_MODEL[model.id];
    hardware = build ? build(model)
      : STEERED.has(model.kind) && model.attitude !== 'spin' && model.attitude !== 'tumbling' ? sizedForBody(model) : null;
    if (hardware && model.fittings) hardware = asFitted(hardware, model.fittings);
    BUILT.set(model, hardware);
  }
  return hardware;
}

/**
 * The hardware of a model that carries its thrusters and wheels as fittings:
 * the thrusters fire from the drawn nozzles' exits, each pushing against its
 * jet, and the wheels spin about the drawn wheels' axes. Where the table
 * above lists no thrusters, every fitting is one, with the thrust the model
 * gives it; where it lists some, it has already set them at the fittings.
 */
function asFitted(hardware: ControlHardware, fittings: Fittings): ControlHardware {
  const thrusters = hardware.thrusters.length > 0 ? hardware.thrusters
    : fittings.thrusters.map(({ label, positionM, exhaust, thrustN, ispS, role }) => {
      if (thrustN === undefined || ispS === undefined) throw new RangeError(`Nothing gives the thrust of the ${label}`);
      return jet(label, positionM, [-exhaust[0], -exhaust[1], -exhaust[2]], thrustN, ispS, role);
    });
  const momentum = hardware.momentum && hardware.momentum.kind === 'wheels' && fittings.wheels.length > 0
    ? {
      ...hardware.momentum,
      count: fittings.wheels.length,
      axes: fittings.wheels.map(({ axis }): Vec3 => {
        const length = Math.hypot(axis[0], axis[1], axis[2]);
        return [axis[0] / length, axis[1] / length, axis[2] / length];
      })
    }
    : hardware.momentum;
  return { ...hardware, thrusters, ...(momentum ? { momentum } : {}) };
}

/** Model ids with hardware written from sources rather than sized for the body. */
export function modelsWithListedHardware(): string[] {
  return Object.keys(BY_MODEL);
}
