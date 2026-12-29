import type { Vec3 } from '../../physics/vec';
import { foldingWing } from '../familyBuilders';
import {
  closure, equipmentBox, groupedAssembly, grouped, horn, inside, pipe, reactionWheel, starTracker, tank, thruster, withMassBudget,
  type FittedThruster, type FittedWheel
} from '../kit';
import { assembly, box, chamfered, cylinder, dish, latticeGirder, loft, polygon, revolve, rod, sphere } from '../partBuilders';
import type { Assembly, Part, PartGroup, SpacecraftModel } from '../spacecraftModel';

/**
 * A GOES-R series weather satellite (GOES-16 to GOES-19), built down to what
 * is inside its hull: the propulsion core with its tanks, the equipment
 * panels with their boxes and heat pipes, six reaction wheels in two clusters
 * at the base, and every thruster as a nozzle where it fires from.
 *
 * Body frame, as in the GOES-R Series Data Book: +X east (the way it flies),
 * +Y south, +Z to the Earth. The origin is the middle of the bus.
 *
 * Published (`GOES_R_SOURCES`, read 2026-12-26): 6.13 m from the engine to
 * the top of the instruments; 2,857 kg dry; one wing of five panels of
 * 1.357 by 3.923 m on the south side; one hydrazine tank of 1,705 litres on
 * the centre line, two oxidiser tanks of 657 litres at X = ±0.768 m and two
 * helium tanks of 167 litres; a 450 N engine on the base; two 22 N
 * bipropellant and eight 22 N hydrazine thrusters; sixteen 90 mN thrusters,
 * eight on the north panel and four each on the east and west; four arcjets
 * of 225 mN on the north panel; six reaction wheels at the base in two
 * clusters of three; the instrument platform of 1.88 by 2.18 by 0.153 m and
 * 145 kg on the Earth-facing deck, carrying the imager, the lightning mapper,
 * three star tracker heads and two inertial units; the north and south
 * panels as mirror-tiled radiators and the east and west sides blanketed; an
 * 8.5 m magnetometer boom on the east side with sensors 6.35 and 8.56 m out;
 * the antenna wing on the west side facing the Earth; two batteries on the
 * base deck's north side; a core structure of 181 kg.
 *
 * Representative: the bus's width and depth (2.5 by 2.3 m inside the
 * published stowed envelope of 3.88 by 2.69 m), where the tanks stand along
 * Z and their proportions, where the 22 N thrusters sit and every cant
 * angle, the wheels' size and cant, every instrument's shape, the count,
 * size and place of the electronics boxes (40 stand for "more than 70"), and
 * the mass of each subsystem within the published dry total.
 */

export const GOES_R_SOURCES = [
  'https://www.ospo.noaa.gov/resources/documents/GOES-RSeriesDataBook.pdf',
  'https://www.nesdis.noaa.gov/our-satellites/currently-flying/goes-east-west/goes-r-series-spacecraft-instruments',
  'https://ntrs.nasa.gov/citations/20170004851',
  'https://ntrs.nasa.gov/citations/20150023580',
  'https://ntrs.nasa.gov/citations/20180003336',
  'https://news.lockheedmartin.com/2013-01-07-Lockheed-Martin-Delivers-GOES-R-Weather-Satellite-Core-Structure-For-Propulsion-System-Integration'
] as const;

/** Half the bus along X and Y, and its base, middle and Earth-facing decks along Z, m. */
const HX = 1.25;
const HY = 1.15;
const BASE = -2.1;
const MID = 0.3;
const TOP = 2.1;
/** Thickness of a closure panel. */
const SKIN = 0.03;
/** Radius of the core cylinder that carries the load from the launch ring to the decks. */
const CORE = 0.62;

/** What each subsystem weighs within the published 2,857 kg dry: representative, but for the parts that state their own. */
const BUDGET_KG: Record<PartGroup, number> = {
  structure: 470, propulsion: 175, attitude: 115, power: 395, thermal: 95, payload: 800, communications: 190, avionics: 617
};

function structure(): Part[] {
  const coreLength = MID - BASE;
  const post = (x: number, y: number): Part => box('corner post', 'composite', [x, y, 0], [0.06, 0.06, TOP - BASE]);
  return [
    // The published core structure is 181 kg: the cylinder, its webs and the three decks share it.
    revolve('core cylinder', 'composite', 'z', [0, 0, BASE], [[0, CORE], [coreLength, CORE]], { shellM: 0.004, massKg: 62, areaFactor: 0 }),
    box('base deck', 'gold-foil', [0, 0, BASE + 0.02], [2 * HX, 2 * HY, 0.04], { massKg: 34 }),
    box('mid deck', 'composite', [0, 0, MID], [2 * HX - 2 * SKIN, 2 * HY - 2 * SKIN, 0.03], { massKg: 24, areaFactor: 0 }),
    box('Earth deck', 'gold-foil', [0, 0, TOP - 0.02], [2 * HX, 2 * HY, 0.04], { massKg: 33 }),
    ...inside([
      box('east shear web', 'composite', [(CORE + HX - SKIN) / 2, 0, (BASE + MID) / 2], [HX - SKIN - CORE, 0.02, coreLength], { massKg: 7 }),
      box('west shear web', 'composite', [-(CORE + HX - SKIN) / 2, 0, (BASE + MID) / 2], [HX - SKIN - CORE, 0.02, coreLength], { massKg: 7 }),
      box('south shear web', 'composite', [0, (CORE + HY - SKIN) / 2, (BASE + MID) / 2], [0.02, HY - SKIN - CORE, coreLength], { massKg: 7 }),
      box('north shear web', 'composite', [0, -(CORE + HY - SKIN) / 2, (BASE + MID) / 2], [0.02, HY - SKIN - CORE, coreLength], { massKg: 7 }),
      post(HX - SKIN - 0.03, HY - SKIN - 0.03), post(-HX + SKIN + 0.03, HY - SKIN - 0.03),
      post(HX - SKIN - 0.03, -HY + SKIN + 0.03), post(-HX + SKIN + 0.03, -HY + SKIN + 0.03)
    ]),
    revolve('launch adapter ring', 'ring', 'z', [0, 0, BASE - 0.12], [[0, 0.8], [0, 0.84], [0.12, 0.84], [0.12, 0.8], [0, 0.8]]),
    // Ring frames stiffen the core cylinder where the webs and the tank's skirt load it.
    ...inside([-1.75, -1.1, -0.45, 0.2].map((z) => (
      revolve('core ring frame', 'bare-metal', 'z', [0, 0, z], [[0, CORE], [0, CORE + 0.035], [0.05, CORE + 0.035], [0.05, CORE], [0, CORE]], { massKg: 1.5 })
    ))),
    // The skin: blankets east and west, mirror-tiled radiators north and south (published). Left off to see inside.
    // The blankets are drawn quilted: eight courses, each leaning a little.
    closure('east blanket panel', 'gold-foil', [HX - SKIN / 2, 0, 0], [SKIN, 2 * HY, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 8, gapM: 0.006, tiltDeg: 1.2 }
    }),
    closure('west blanket panel', 'gold-foil', [-HX + SKIN / 2, 0, 0], [SKIN, 2 * HY, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 8, gapM: 0.006, tiltDeg: 1.2 }
    }),
    // Edge members down the four corners and round both decks, where the panels meet.
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => (
      box('corner edge member', 'bare-metal', [x * (HX + 0.005), y * (HY + 0.005), 0], [0.05, 0.05, TOP - BASE], { massKg: 2.5 })
    )),
    ...[BASE + 0.02, TOP - 0.02].flatMap((z) => [
      box('deck edge member', 'bare-metal', [0, HY + 0.005, z], [2 * HX, 0.05, 0.05], { massKg: 1.5 }),
      box('deck edge member', 'bare-metal', [0, -HY - 0.005, z], [2 * HX, 0.05, 0.05], { massKg: 1.5 }),
      box('deck edge member', 'bare-metal', [HX + 0.005, 0, z], [0.05, 2 * HY, 0.05], { massKg: 1.5 }),
      box('deck edge member', 'bare-metal', [-HX - 0.005, 0, z], [0.05, 2 * HY, 0.05], { massKg: 1.5 })
    ]),
    closure('north radiator panel', 'mirror', [0, -HY + SKIN / 2, 0], [2 * HX - 2 * SKIN, SKIN, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 16, gapM: 0.012 }, group: 'thermal'
    }),
    closure('south radiator panel', 'mirror', [0, HY - SKIN / 2, 0], [2 * HX - 2 * SKIN, SKIN, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 16, gapM: 0.012 }, group: 'thermal'
    })
  ];
}

/** Tanks and lines. Volumes are the published ones; lengths and radii are chosen to hold them. */
function tanks(): Part[] {
  const line = (label: string, from: Vec3, to: Vec3) => pipe(label, from, to, 0.008, 'bare-metal', 'propulsion');
  return [
    tank({ label: 'hydrazine tank', axis: 'z', centreM: [0, 0, -0.85], radiusM: 0.575, lengthM: 2.02, massKg: 58 }),
    tank({ label: 'east oxidiser tank', axis: 'z', centreM: [0.7684, 0, 1.2], radiusM: 0.4, lengthM: 1.574, massKg: 24 }),
    tank({ label: 'west oxidiser tank', axis: 'z', centreM: [-0.7684, 0, 1.2], radiusM: 0.4, lengthM: 1.574, massKg: 24 }),
    ...inside(grouped('propulsion', [
      cylinder('east oxidiser tank skirt', 'composite', 'z', [0.7684, 0, 0.385], 0.14, 0.3, { massKg: 1.5 }),
      cylinder('west oxidiser tank skirt', 'composite', 'z', [-0.7684, 0, 0.385], 0.14, 0.3, { massKg: 1.5 }),
      sphere('south helium tank', 'composite', [0, 0.72, 1.2], 0.342, { massKg: 11 }),
      sphere('north helium tank', 'composite', [0, -0.72, 1.2], 0.342, { massKg: 11 }),
      box('south helium tank cradle', 'composite', [0, 1.09, 1.2], [0.3, 0.07, 0.3], { massKg: 0.8 }),
      box('north helium tank cradle', 'composite', [0, -1.09, 1.2], [0.3, 0.07, 0.3], { massKg: 0.8 })
    ])),
    line('oxidiser line', [0.7684, 0, 0.42], [0.35, 0.3, -2.0]),
    line('oxidiser line', [-0.7684, 0, 0.42], [-0.35, -0.3, -2.0]),
    line('fuel line', [0, 0, -1.86], [0.9, 0.85, -2.04]),
    line('fuel line', [0, 0, -1.86], [-0.9, -0.85, -2.04]),
    line('fuel line', [0, 0, -1.86], [0.9, -0.85, -2.04]),
    line('fuel line', [0, 0, -1.86], [-0.9, 0.85, -2.04]),
    line('pressurant line', [0, 0.72, 0.86], [0.2, 0.3, 0.2]),
    line('pressurant line', [0, -0.72, 0.86], [-0.2, -0.3, 0.2])
  ];
}

const COS = (deg: number) => Math.cos((deg * Math.PI) / 180);
const SIN = (deg: number) => Math.sin((deg * Math.PI) / 180);

/** Every thruster, as the nozzle drawn and the fitting fired. */
function thrusters(): FittedThruster[] {
  const out: FittedThruster[] = [];
  // The apogee engine on the base, firing away from the Earth-facing end (published: one, 450 N, on the base).
  out.push(thruster({
    label: 'apogee engine', exitM: [0, 0, BASE - 0.566], exhaust: [0, 0, -1], thrustN: 450, ispS: 320, role: 'main',
    exitRadiusM: 0.17, bellM: 0.4, massKg: 4.5, bell: 'dark'
  }));
  // Two 22 N bipropellant thrusters beside it, its backup (published count and thrust; places representative).
  for (const side of [1, -1]) {
    out.push(thruster({
      label: 'bipropellant thruster', exitM: [side * 0.64, 0, BASE - 0.2], exhaust: [0, 0, -1], thrustN: 22, ispS: 300, role: 'translation',
      exitRadiusM: 0.04, bellM: 0.11, massKg: 0.8, bell: 'dark'
    }));
  }
  // Eight 22 N hydrazine thrusters at the base corners, a pair to each, canted 20° either way round the base so they
  // can also turn it about Z (published count and thrust; places and cant representative).
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      const x = sx * 1.05;
      const y = sy * 0.95;
      const round = Math.hypot(x, y);
      const tangent: Vec3 = [-y / round, x / round, 0];
      for (const way of [1, -1]) {
        out.push(thruster({
          label: 'hydrazine thruster',
          exitM: [x + way * 0.09 * tangent[0], y + way * 0.09 * tangent[1], BASE - 0.13],
          exhaust: [way * SIN(20) * tangent[0], way * SIN(20) * tangent[1], -COS(20)],
          thrustN: 22, ispS: 228, role: 'translation', exitRadiusM: 0.032, bellM: 0.09, massKg: 0.6
        }));
      }
    }
  }
  // Sixteen 90 mN thrusters: on the north panel two pairs at each end (published), each pair splayed 15° along X;
  // on the east and west panels one near each corner (published), splayed 15° along Z.
  const small = { thrustN: 0.09, ispS: 220, role: 'attitude' as const, exitRadiusM: 0.014, bellM: 0.04, massKg: 0.35, fine: true };
  for (const x of [0.95, -0.95]) {
    for (const z of [1.75, -1.75]) {
      for (const way of [1, -1]) {
        out.push(thruster({
          label: 'low-thrust thruster, north', exitM: [x + way * 0.06, -HY - 0.07, z], exhaust: [way * SIN(15), -COS(15), 0], ...small
        }));
      }
    }
  }
  for (const side of [1, -1]) {
    for (const y of [0.9, -0.9]) {
      for (const z of [1.75, -1.75]) {
        out.push(thruster({
          label: `low-thrust thruster, ${side > 0 ? 'east' : 'west'}`,
          exitM: [side * (HX + 0.07), y, z], exhaust: [side * COS(15), 0, Math.sign(z) * SIN(15)], ...small
        }));
      }
    }
  }
  // Four arcjets at mid-height on the north panel, a pair toward each edge (published), for north-south station-keeping.
  for (const x of [0.8, -0.8]) {
    for (const z of [0.1, -0.1]) {
      out.push(thruster({
        label: 'arcjet', exitM: [x, -HY - 0.12, z], exhaust: [0, -1, 0], thrustN: 0.225, ispS: 570, role: 'translation',
        exitRadiusM: 0.02, bellM: 0.06, massKg: 1.4
      }));
    }
  }
  return out;
}

/**
 * Six wheels at the base on the north side, in two clusters of three
 * (published). In each cluster the axes lean 54.7° from the panel's normal,
 * a third of a turn apart, and the second cluster is turned a sixth of a
 * turn from the first, so the six axes cover every direction (cant
 * representative).
 */
function wheels(): FittedWheel[] {
  const out: FittedWheel[] = [];
  const lean = 54.7356;
  [0.88, -0.88].forEach((x, cluster) => {
    [-1.86, -1.44, -1.02].forEach((z, k) => {
      const turn = ((120 * k + 60 * cluster) * Math.PI) / 180;
      out.push(reactionWheel({
        label: `reaction wheel ${cluster * 3 + k + 1}`, centreM: [x, -0.8, z],
        axis: [SIN(lean) * Math.cos(turn), -COS(lean), SIN(lean) * Math.sin(turn)],
        radiusM: 0.19, heightM: 0.16, massKg: 12
      }));
    });
  });
  return out;
}

/** Wheel brackets, batteries, the boxes on the equipment panels and the heat pipes under them. */
function equipment(): Part[] {
  const parts: Part[] = [];
  // Each cluster stands on a pedestal off the base deck, inboard of its wheels, so the wheels' lids face the north panel.
  for (const x of [0.88, -0.88]) {
    parts.push(...inside(grouped('attitude', [box('wheel cluster pedestal', 'bare-metal', [x, -0.6, -1.41], [0.5, 0.1, 1.3], { massKg: 6 })])));
  }
  // Two lithium-ion batteries on the base deck, north side (published), and their radiator on the north face.
  for (const x of [0.36, -0.36]) parts.push(equipmentBox('battery', [x, -0.92, BASE + 0.04 + 0.15], [0.55, 0.38, 0.3], 55, 'power', 'bare-metal'));
  const named = [
    'power regulation unit', 'command and data handling unit', 'transponder', 'imager electronics', 'lightning mapper electronics',
    'space environment data processing unit', 'solar array drive electronics', 'pyrotechnic unit', 'heater control unit',
    'wheel drive electronics', 'star tracker electronics', 'star tracker electronics', 'data downlink modulator', 'travelling-wave tube amplifier',
    'travelling-wave tube amplifier', 'rebroadcast transponder'
  ];
  let next = 0;
  for (const side of [1, -1]) {
    // The upper module carries boxes at three heights on both panels; the lower one where the wheels leave room.
    const rows = side > 0 ? [1.55, 1.05, 0.55, -0.4, -0.9, -1.4] : [1.55, 1.05, 0.55, -0.4];
    for (const z of rows) {
      for (const x of [-0.95, -0.55, 0.55, 0.95]) {
        const label = named[next] ?? `electronics box ${next - named.length + 1}`;
        const group: PartGroup = /transponder|amplifier|modulator/.test(label) ? 'communications'
          : /power|array|battery/.test(label) ? 'power' : /imager|mapper|environment/.test(label) ? 'payload'
            : /wheel|tracker/.test(label) ? 'attitude' : 'avionics';
        // Boxes come black-anodised, gold-chromated, bare or white: a mix, in no published order.
        const finish = (['black-box', 'gold-foil', 'bare-metal', 'black-box', 'white-paint', 'gold-foil', 'black-box'] as const)[next % 7];
        const tall = 0.3 + 0.05 * (next % 3);
        parts.push({ ...box(label, finish, [x, side * (HY - SKIN - 0.11), z], [0.34, 0.22, tall]), areaFactor: 0, group });
        // Its connectors face inboard, with the harness leaving them.
        parts.push({
          ...box(`${label} connectors`, 'bare-metal', [x, side * (HY - SKIN - 0.235), z], [0.2, 0.03, 0.06]), areaFactor: 0, group, fine: true
        });
        next += 1;
      }
    }
    // Heat pipes in the panel, running east to west under each row of boxes (published: embedded ammonia heat pipes).
    for (const z of [1.7, 1.4, 1.2, 0.9, 0.7, 0.4, -0.25, -0.55, -0.75, -1.05, -1.25, -1.55]) {
      parts.push(pipe('heat pipe', [-HX + 0.06, side * (HY - SKIN - 0.005), z], [HX - 0.06, side * (HY - SKIN - 0.005), z]));
    }
  }
  return parts;
}

/** The instrument platform on the Earth-facing deck and what it carries. */
function instruments(): { parts: Part[]; assemblies: Assembly[] } {
  const deck = TOP + 0.15;
  const top = deck + 0.153;
  const parts: Part[] = grouped('payload', [
    // Published: 1.88 by 2.18 by 0.153 m, 145 kg bare, on six struts.
    box('instrument platform', 'composite', [0, 0, deck + 0.0765], [2.18, 1.88, 0.153], { massKg: 145 }),
    ...[[0.9, 0.7], [0.9, -0.7], [-0.9, 0.7], [-0.9, -0.7], [0, 0.8], [0, -0.8]].map(([x, y]) => (
      rod('platform strut', 'bare-metal', [x * 0.8, y * 0.8, TOP], [x, y, deck], 0.025, { massKg: 1.2 })
    )),
    // The imager: a chamfered housing looking at the Earth through a round aperture, its radiator on the north side.
    loft('imager', 'white-paint', 'z', [0.42, -0.1, top], [
      { atM: 0, outline: chamfered(0.62, 0.5, 0.1) }, { atM: 0.65, outline: chamfered(0.62, 0.5, 0.1) }, { atM: 0.94, outline: chamfered(0.5, 0.42, 0.14) }
    ], { massKg: 300 }),
    revolve('imager aperture shade', 'white-paint', 'z', [0.42, -0.1, top + 0.94], [[0, 0.3], [0.12, 0.33]], { shellM: 0.002, massKg: 3 }),
    cylinder('imager aperture', 'dark', 'z', [0.42, -0.1, top + 0.945], 0.01, 0.29, { massKg: 1 }),
    box('imager radiator', 'radiator', [0.42, -0.86, top + 0.52], [1.3, 0.04, 1.0], { massKg: 22, group: 'thermal' }),
    rod('imager loop heat pipe', 'copper', [0.1, -0.6, top + 0.4], [0.1, -0.84, top + 0.9], 0.012, { massKg: 0.6, fine: true, group: 'thermal' }),
    rod('imager loop heat pipe', 'copper', [0.74, -0.6, top + 0.4], [0.74, -0.84, top + 0.9], 0.012, { massKg: 0.6, fine: true, group: 'thermal' }),
    // The lightning mapper: a telescope in a black blanket with a flared sunshade, its radiator on the south side.
    cylinder('lightning mapper', 'black-blanket', 'z', [-0.62, 0.3, top + 0.36], 0.72, 0.27, { massKg: 96 }),
    revolve('lightning mapper sunshade', 'white-paint', 'z', [-0.62, 0.3, top + 0.72], [[0, 0.27], [0.34, 0.4]], { shellM: 0.002, massKg: 6 }),
    box('lightning mapper radiator', 'radiator', [-0.62, 0.86, top + 0.47], [0.9, 0.04, 0.9], { massKg: 14, group: 'thermal' }),
    rod('lightning mapper heat strap', 'copper', [-0.62, 0.57, top + 0.5], [-0.62, 0.84, top + 0.5], 0.015, { massKg: 0.5, fine: true, group: 'thermal' }),
    // The space environment suite: a cabinet on the west side with four sensors, and a proton sensor on the east.
    box('space environment cabinet', 'gold-foil', [-HX - 0.24, 0.45, -0.6], [0.48, 0.6, 0.7], { massKg: 48 }),
    ...[[0.2, -0.2], [0.2, 0.2], [-0.2, -0.2], [-0.2, 0.2]].map(([y, z]) => (
      cylinder('space environment sensor', 'bare-metal', 'x', [-HX - 0.53, 0.45 + y, -0.6 + z], 0.1, 0.07, { massKg: 2 })
    )),
    box('east proton sensor', 'gold-foil', [HX + 0.13, -0.5, 0.2], [0.26, 0.3, 0.3], { massKg: 9 })
  ]);
  // Two inertial units on the platform, and three star tracker heads on its north edge looking north and away from the Earth.
  parts.push(...grouped('attitude', [
    box('inertial unit', 'black-box', [-0.42, -0.58, top + 0.13], [0.26, 0.26, 0.26], { massKg: 7 }),
    box('inertial unit', 'black-box', [-0.74, -0.58, top + 0.13], [0.26, 0.26, 0.26], { massKg: 7 })
  ]));
  const trackers = [
    starTracker({ label: 'star tracker head 1', baseM: [-0.98, -0.86, top], boresight: [-0.45, -0.75, -0.48], massKg: 3 }),
    starTracker({ label: 'star tracker head 2', baseM: [-0.72, -0.9, top], boresight: [0.05, -0.85, -0.52], massKg: 3 }),
    starTracker({ label: 'star tracker head 3', baseM: [-0.46, -0.86, top], boresight: [0.5, -0.72, -0.48], massKg: 3 })
  ];
  return { parts, assemblies: trackers };
}

/** The magnetometer boom on the east side: 8.5 m of coilable lattice with a sensor 6.35 m out and one at 8.56 m (published). */
function magnetometerBoom(): Part[] {
  const root: Vec3 = [HX, 0, -1.2];
  return grouped('payload', [
    cylinder('magnetometer boom canister', 'bare-metal', 'x', [root[0] + 0.15, root[1], root[2]], 0.3, 0.16, { massKg: 4 }),
    latticeGirder('magnetometer boom', 'x', [root[0] + 0.3 + 4.1, root[1], root[2]], 8.2, polygon(3, 0.11, 90), 0.41, { memberM: 0.012, massKg: 5 }),
    box('inboard magnetometer', 'gold-foil', [root[0] + 6.35, root[1], root[2] - 0.17], [0.14, 0.14, 0.14], { massKg: 1.2 }),
    box('outboard magnetometer', 'gold-foil', [root[0] + 8.56, root[1], root[2]], [0.14, 0.14, 0.14], { massKg: 1.2 })
  ]);
}

/** The antenna wing on the west side facing the Earth, the gimballed dish on the east, and two omni masts. */
function antennas(): { parts: Part[]; assemblies: Assembly[] } {
  const shelf = 1.15;
  const parts: Part[] = grouped('communications', [
    box('antenna wing', 'composite', [-HX - 0.75, 0, shelf], [1.5, 1.7, 0.05], { densityFactor: 0.2 }),
    rod('antenna wing strut', 'bare-metal', [-HX, 0.7, 0.45], [-HX - 1.3, 0.7, shelf - 0.02], 0.02),
    rod('antenna wing strut', 'bare-metal', [-HX, -0.7, 0.45], [-HX - 1.3, -0.7, shelf - 0.02], 0.02),
    // The data collection array: four helices on a ground plane.
    cylinder('helix array ground plane', 'bare-metal', 'z', [-HX - 1.1, 0.5, shelf + 0.035], 0.02, 0.3),
    ...[[0.13, 0.13], [0.13, -0.13], [-0.13, 0.13], [-0.13, -0.13]].map(([x, y]) => (
      cylinder('helix antenna', 'copper', 'z', [-HX - 1.1 + x, 0.5 + y, shelf + 0.27], 0.45, 0.04, { densityFactor: 0.1 })
    )),
    // The gimballed data downlink dish on a short boom on the east side.
    rod('downlink dish boom', 'bare-metal', [HX, 0.35, 1.45], [HX + 0.75, 0.35, 1.8], 0.03),
    box('downlink dish gimbal', 'black-box', [HX + 0.75, 0.35, 1.86], [0.16, 0.16, 0.16]),
    dish('downlink dish', 'z', 1, [HX + 0.75, 0.35, 2.02], 0.5, 0.16),
    // Omni antennas on masts at the base, for commanding at any attitude.
    rod('omni antenna mast', 'bare-metal', [-0.95, 0.95, BASE], [-0.95, 0.95, BASE - 0.4], 0.015),
    revolve('omni antenna', 'white-paint', 'z', [-0.95, 0.95, BASE - 0.52], [[0, 0], [0.12, 0.06], [0.12, 0]], { sides: 12 }),
    rod('omni antenna mast', 'bare-metal', [1.15, 1.05, TOP], [1.15, 1.05, TOP + 0.55], 0.015),
    revolve('omni antenna', 'white-paint', 'z', [1.15, 1.05, TOP + 0.55], [[0, 0], [0, 0.06], [0.15, 0]], { sides: 12 })
  ]);
  const horns = [
    horn('L/S-band horn', [-HX - 1.0, -0.38, shelf + 0.025], [0, 0, 1], 0.34, 0.85, 14),
    horn('rebroadcast horn', [-HX - 0.42, 0.25, shelf + 0.025], [0, 0, 1], 0.2, 0.55, 7)
  ];
  return { parts, assemblies: horns };
}

/** The heat shield round the engine, and the engine's mount. */
function baseFittings(): Part[] {
  return grouped('propulsion', [
    revolve('engine heat shield', 'gold-foil', 'z', [0, 0, BASE - 0.2], [[0, 0.26], [0.2, 0.52]], { shellM: 0.002, massKg: 2.2 })
  ]);
}

/**
 * The one wing, on the south side: five panels of 1.357 by 3.923 m on a yoke
 * that also carries the Sun-pointing platform with the solar telescope and
 * the irradiance sensors (published).
 */
function wing(): Assembly {
  const yokeM = 1.6;
  const built = foldingWing('solar array', [0, HY, 0.6], '+y', { lengthM: yokeM + 5 * 1.357, widthM: 3.923, panels: 5, yokeM });
  const platform = assembly('Sun-pointing platform', [yokeM * 0.5, 0, 0.03], grouped('payload', [
    box('Sun-pointing platform', 'composite', [0, 0, 0.03], [0.9, 1.3, 0.05], { massKg: 14 }),
    cylinder('solar ultraviolet imager', 'black-blanket', 'z', [0, -0.35, 0.66], 1.2, 0.12, { massKg: 42 }),
    box('irradiance sensors', 'gold-foil', [0, 0.38, 0.22], [0.42, 0.36, 0.32], { massKg: 30 })
  ]));
  // Each panel is drawn as its rows of cell strings.
  const strung = (node: Assembly): Assembly => ({
    ...node,
    parts: node.parts.map((part) => (
      part.shape === 'box' && part.surface === 'solar-cell' ? { ...part, strips: { along: 'y' as const, count: 12, gapM: 0.014 } } : part
    )),
    ...(node.children ? { children: node.children.map(strung) } : {})
  });
  const powered = strung(groupedAssembly('power', built));
  const [yoke, ...rest] = powered.children ?? [];
  return { ...powered, children: [{ ...yoke, children: [...(yoke.children ?? []), platform] }, ...rest] };
}

/** The plain shape drawn while the satellite is small on screen. */
function fromAfar(): SpacecraftModel {
  return {
    id: 'goes-r-distant', name: 'GOES-R series weather satellite', kind: 'weather', massKg: 2_857, massBasis: 'dry',
    sources: GOES_R_SOURCES, assumptions: 'A stand-in for the detailed model while it is small on screen.',
    attitude: 'nadir', cd: 2.2, cr: 1.3, joints: [],
    parts: [
      box('body', 'black-blanket', [0, 0, 0], [2 * HX, 2 * HY, TOP - BASE]),
      box('imager', 'white-paint', [0.42, -0.1, TOP + 0.83], [1.24, 1.0, 1.06]),
      cylinder('lightning mapper', 'white-paint', 'z', [-0.62, 0.3, TOP + 0.83], 1.06, 0.33),
      box('antenna wing', 'composite', [-HX - 0.75, 0, 1.15], [1.5, 1.7, 0.05]),
      cylinder('magnetometer boom', 'bare-metal', 'x', [HX + 4.25, 0, -1.2], 8.5, 0.06),
      cylinder('apogee engine', 'dark', 'z', [0, 0, BASE - 0.283], 0.566, 0.14)
    ],
    assemblies: [foldingWing('solar array', [0, HY, 0.6], '+y', { lengthM: 1.6 + 5 * 1.357, widthM: 3.923, panels: 5, yokeM: 1.6 })]
  };
}

export function goesRSeries(): SpacecraftModel {
  const fired = thrusters();
  const spun = wheels();
  const carried = instruments();
  const aerials = antennas();
  const fixed: Part[] = [
    ...structure(), ...tanks(), ...equipment(), ...carried.parts, ...magnetometerBoom(), ...aerials.parts, ...baseFittings()
  ];
  const moving: Assembly[] = [
    wing(),
    ...fired.map((one) => groupedAssembly('propulsion', one.assembly)),
    ...spun.map((one) => one.assembly),
    ...carried.assemblies,
    ...aerials.assemblies
  ];
  const { parts, assemblies } = withMassBudget(fixed, moving, BUDGET_KG);
  return {
    id: 'goes-r',
    name: 'GOES-R series weather satellite',
    kind: 'weather',
    massKg: Object.values(BUDGET_KG).reduce((sum, value) => sum + value, 0),
    massBasis: 'dry',
    sources: GOES_R_SOURCES,
    assumptions: 'Published: 6.13 m tall and 2,857 kg dry; the wing of five panels on the south side; the tanks\' count '
      + 'and volumes; every thruster\'s count, thrust and panel; six wheels in two clusters at the base; the instrument '
      + 'platform and what it carries; the boom, the antenna wing and the radiator panels. Representative: the bus\'s '
      + 'width and depth, where the tanks stand, the 22 N thrusters\' places and every cant, the wheels\' size and '
      + 'cant, each instrument\'s shape, the electronics boxes, and each subsystem\'s share of the dry mass.',
    attitude: 'nadir',
    cd: 2.2,
    cr: 1.3,
    parts,
    joints: [],
    assemblies,
    fittings: { thrusters: fired.map((one) => one.fitting), wheels: spun.map((one) => one.fitting) },
    distant: fromAfar()
  };
}
