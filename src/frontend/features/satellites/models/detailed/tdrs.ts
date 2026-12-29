import type { Vec3 } from '../../physics/vec';
import { foldingWing } from '../familyBuilders';
import {
  closure, groupedAssembly, grouped, inside, pipe, reactionWheel, tank, thruster, withMassBudget, type FittedThruster, type FittedWheel
} from '../kit';
import { assembly, box, cylinder, dish, revolve, rod, sphere } from '../partBuilders';
import type { Assembly, Part, PartGroup, SpacecraftModel } from '../spacecraftModel';

/**
 * A Tracking and Data Relay Satellite of the Boeing 601 kind (TDRS-8 to 13),
 * built down to what is inside its bus, as the third generation (TDRS-K, L
 * and M) is described.
 *
 * Body frame, as in NASA's commissioning paper: +X east (the way it flies),
 * +Y south, +Z to the Earth. The origin is the middle of the bus.
 *
 * Published (`TDRS_SOURCES`, read 2026-12-26): a bus that is a 2.5 m cube;
 * 13.6 m across its two single-access antennas and 21 m across its solar
 * wings; 3,454 kg at launch, of which about 1,680 kg is propellant. Two 4.6 m
 * gimballed single-access antennas of graphite mesh on booms east and west,
 * each a Cassegrain with its feed at the hub and an electronics compartment
 * behind it; a multiple-access array of 47 elements on the Earth-facing
 * side, 15 that transmit and 32 that receive; a gimballed 1.8 m
 * space-to-ground dish; an omni antenna on a mast toward the Earth and one
 * on the far side. Two wings, north and south, of three panels each, with
 * cells on the outermost panel and a third of the middle one. Two fuel
 * tanks, two oxidiser tanks and two helium tanks; one 490 N apogee engine,
 * shut down on station; twelve 10 N thrusters, eight near the corners of the
 * north and zenith faces and two each on the east and west faces near the
 * centre of mass, with plume shields. A two-axis gimballed momentum wheel
 * with a second in reserve, inertial units, Earth and Sun sensors; one
 * battery of 123 A h. One module holds the propulsion, the bus electronics
 * and the battery; the other holds shelves with heat pipes and the
 * communications equipment.
 *
 * Representative: everything's exact place. The tanks are drawn as the
 * 367.8 litre spheres published for GOES-N, which is built on the same bus
 * and carries nearly the same load of propellant. The wings' breadth, the
 * booms' length and height, how the 47 elements are set out, which faces
 * are radiators, the wheels' place and size, the boxes, the dry mass
 * (1,770 kg: the launch mass less the propellant, each as a news report
 * gives it), and each subsystem's share of it.
 */

export const TDRS_SOURCES = [
  'https://ntrs.nasa.gov/api/citations/20180003337/downloads/20180003337.pdf',
  'https://ntrs.nasa.gov/api/citations/20170010176/downloads/20170010176.pdf',
  'https://nasa.gov/wp-content/uploads/2022/04/tdrsfactsheet_3.pdf',
  'https://www3.nasa.gov/centers/kennedy/pdf/699503main_TDRSKNewsletter.pdf',
  'https://spaceflightnow.com/2017/08/09/av-074tdrs-m-launch-fact-sheet/',
  'https://spaceflightnow.com/atlas/av043/tdrsl.html',
  'https://spaceflight101.com/atlas-v-tdrs-m/tdrs-m/'
] as const;

/** Half the cube; its zenith face, the shelf between its two modules and its Earth-facing panel along Z, m. */
const H = 1.25;
const BASE = -H;
const MID = 0.1;
const TOP = H;
const SKIN = 0.025;
const TUBE = 0.3;
/** A sphere of 367.8 litres: the tank published for the same bus's GOES-N. */
const TANK = Math.cbrt((3 * 0.3678) / (4 * Math.PI));
/** Where the single-access dishes stand: 13.6 m across their rims (published), 4.6 m each (published). */
const DISH = 2.3;
const DISH_X = 13.6 / 2 - DISH;
/** From the bus to a wing's tip: half of what is left of the published 21 m. */
const WING = (21 - 2 * H) / 2;

export const TDRS_BUDGET_KG: Readonly<Record<PartGroup, number>> = {
  structure: 390, propulsion: 135, attitude: 70, power: 260, thermal: 80, payload: 600, communications: 85, avionics: 150
};

function structure(): Part[] {
  const post = (x: number, y: number): Part => box('corner post', 'bare-metal', [x, y, 0], [0.07, 0.07, TOP - BASE]);
  const lower = MID - BASE;
  const web = H - SKIN - TUBE;
  return [
    revolve('thrust tube', 'composite', 'z', [0, 0, BASE], [[0, TUBE], [TOP - BASE, TUBE]], { shellM: 0.004, areaFactor: 0 }),
    box('zenith panel', 'black-blanket', [0, 0, BASE + 0.02], [2 * H, 2 * H, 0.04]),
    box('module shelf', 'composite', [0, 0, MID], [2 * H - 2 * SKIN, 2 * H - 2 * SKIN, 0.03], { areaFactor: 0 }),
    box('Earth-facing panel', 'black-blanket', [0, 0, TOP - 0.02], [2 * H, 2 * H, 0.04]),
    ...inside([
      box('east web', 'composite', [(TUBE + H - SKIN) / 2, 0, (BASE + MID) / 2], [web, 0.02, lower]),
      box('west web', 'composite', [-(TUBE + H - SKIN) / 2, 0, (BASE + MID) / 2], [web, 0.02, lower]),
      box('south web', 'composite', [0, (TUBE + H - SKIN) / 2, (BASE + MID) / 2], [0.02, web, lower]),
      box('north web', 'composite', [0, -(TUBE + H - SKIN) / 2, (BASE + MID) / 2], [0.02, web, lower]),
      // Published: the payload module's shelves carry the communications equipment and have heat pipes in them.
      box('equipment shelf', 'composite', [0, 0, 0.62], [2 * H - 2 * SKIN, 2 * H - 2 * SKIN, 0.025], { densityFactor: 0.3 }),
      box('equipment shelf', 'composite', [0, 0, 0.94], [2 * H - 2 * SKIN, 2 * H - 2 * SKIN, 0.025], { densityFactor: 0.3 })
    ]),
    post(H - 0.035, H - 0.035), post(-H + 0.035, H - 0.035), post(H - 0.035, -H + 0.035), post(-H + 0.035, -H + 0.035),
    revolve('launch adapter ring', 'ring', 'z', [0, 0, BASE - 0.1], [[0, 0.56], [0, 0.6], [0.1, 0.6], [0.1, 0.56], [0, 0.56]]),
    closure('north radiator panel', 'mirror', [0, -H + SKIN / 2, 0], [2 * H - 0.14, SKIN, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 12, gapM: 0.012 }, group: 'thermal'
    }),
    closure('south radiator panel', 'mirror', [0, H - SKIN / 2, 0], [2 * H - 0.14, SKIN, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 12, gapM: 0.012 }, group: 'thermal'
    }),
    closure('east closeout panel', 'gold-foil', [H - SKIN / 2, 0, 0], [SKIN, 2 * H - 0.14, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 6, gapM: 0.006, tiltDeg: 1.2 }
    }),
    closure('west closeout panel', 'gold-foil', [-H + SKIN / 2, 0, 0], [SKIN, 2 * H - 0.14, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 6, gapM: 0.006, tiltDeg: 1.2 }
    })
  ];
}

/** Published: two fuel, two oxidiser and two helium tanks. Their sizes and places are representative. */
function tanks(): Part[] {
  const line = (label: string, from: Vec3, to: Vec3) => pipe(label, from, to, 0.008, 'bare-metal', 'propulsion');
  const z = -0.55;
  const at = (sx: number, sy: number): Vec3 => [sx * 0.55, sy * 0.55, z];
  const spheres: [string, Vec3][] = [
    ['fuel tank 1', at(1, 1)], ['fuel tank 2', at(-1, -1)], ['oxidiser tank 1', at(1, -1)], ['oxidiser tank 2', at(-1, 1)]
  ];
  return [
    ...inside(grouped('propulsion', [
      ...spheres.map(([label, centre]) => sphere(label, 'titanium', centre, TANK, { massKg: 17 })),
      ...spheres.map(([label, centre]) => (
        cylinder(`${label} skirt`, 'composite', 'z', [centre[0], centre[1], z - TANK - 0.08], 0.16, 0.2, { hollow: true })
      ))
    ])),
    tank({ label: 'helium tank 1', axis: 'x', centreM: [0, 1.0, -1.05], radiusM: 0.15, lengthM: 0.7, massKg: 7, surface: 'composite' }),
    tank({ label: 'helium tank 2', axis: 'x', centreM: [0, -1.0, -1.05], radiusM: 0.15, lengthM: 0.7, massKg: 7, surface: 'composite' }),
    line('pressurant line', [0.3, 1.0, -1.05], [0.55, 0.75, z - 0.2]),
    line('pressurant line', [-0.3, -1.0, -1.05], [-0.55, -0.75, z - 0.2]),
    ...spheres.map(([, centre]) => line('propellant line', [centre[0], centre[1], z - TANK], [centre[0] * 0.4, centre[1] * 0.4, BASE + 0.06])),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sy]) => (
      line('thruster feed line', [sx * 0.22, sy * 0.22, BASE + 0.06], [sx * (H - 0.12), sy * (H - 0.12), BASE + 0.06])
    ))
  ];
}

/**
 * The apogee engine and the twelve thrusters (published counts, thrust and
 * faces): four at the corners of the north face firing north, four at the
 * corners of the zenith face firing away from the Earth, two each on the
 * east and west faces near the centre of mass.
 */
function thrusters(): FittedThruster[] {
  const out: FittedThruster[] = [];
  // An unofficial page gives the engine as 0.55 m long and 0.28 m across, 3.63 kg, at 312 s.
  out.push(thruster({
    label: 'apogee engine', exitM: [0, 0, BASE - 0.47], exhaust: [0, 0, -1], thrustN: 490, ispS: 312, role: 'main',
    exitRadiusM: 0.14, bellM: 0.36, massKg: 3.63, bell: 'dark'
  }));
  const small = { thrustN: 10, ispS: 285, role: 'attitude' as const, exitRadiusM: 0.03, bellM: 0.085, massKg: 0.65 };
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      out.push(thruster({
        label: `north thruster, ${sx > 0 ? 'east' : 'west'} ${sz > 0 ? 'Earthward' : 'zenith'} corner`,
        exitM: [sx * 1.05, -H - 0.11, sz * 1.0], exhaust: [0, -1, 0], ...small
      }));
    }
  }
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      out.push(thruster({
        label: `zenith thruster, ${sy > 0 ? 'south' : 'north'}-${sx > 0 ? 'east' : 'west'} corner`,
        exitM: [sx * 1.05, sy * 1.02, BASE - 0.12], exhaust: [0, 0, -1], ...small
      }));
    }
  }
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      out.push(thruster({
        label: `${sx > 0 ? 'east' : 'west'} thruster, ${sy > 0 ? 'south' : 'north'}`, exitM: [sx * (H + 0.11), sy * 0.3, 0.4], exhaust: [sx, 0, 0], ...small
      }));
    }
  }
  return out;
}

/**
 * Published: a two-axis gimballed momentum wheel, with every part of the
 * attitude control doubled. Two are drawn, on the shelf between the modules,
 * each spinning about the pitch axis in a gimbal ring (place and size
 * representative).
 */
function momentumWheels(): { wheels: FittedWheel[]; parts: Part[] } {
  const wheels: FittedWheel[] = [];
  const parts: Part[] = [];
  [-1, 1].forEach((sy, index) => {
    const centre: Vec3 = [0, sy * 0.72, MID + 0.26];
    wheels.push(reactionWheel({ label: `momentum wheel ${index + 1}`, centreM: centre, axis: [0, sy, 0], radiusM: 0.19, heightM: 0.16, massKg: 12 }));
    parts.push(...inside(grouped('attitude', [
      // The gimbal: a ring round the wheel that tips it about the two axes across its spin.
      revolve('momentum wheel gimbal ring', 'titanium', 'y', [centre[0], centre[1] - 0.02, centre[2]], [[0, 0.215], [0, 0.235], [0.04, 0.235], [0.04, 0.215], [0, 0.215]], { sides: 24 }),
      box('momentum wheel gimbal yoke', 'bare-metal', [centre[0], centre[1], MID + 0.03], [0.56, 0.14, 0.03]),
      box('momentum wheel gimbal post', 'bare-metal', [centre[0] + 0.255, centre[1], MID + 0.15], [0.03, 0.08, 0.24]),
      box('momentum wheel gimbal post', 'bare-metal', [centre[0] - 0.255, centre[1], MID + 0.15], [0.03, 0.08, 0.24])
    ])));
  });
  return { wheels, parts };
}

/** The battery, the boxes on the shelves and panels, the inertial units and the heat pipes. */
function equipment(): Part[] {
  const parts: Part[] = [];
  // Published: one battery of 123 A h, in the bus module. Drawn as four packs on the zenith panel, under the tanks.
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      parts.push(...inside(grouped('power', [box('battery pack', 'bare-metal', [sx * 0.9, sy * 0.3, BASE + 0.15], [0.42, 0.44, 0.2])])));
    }
  }
  parts.push(...inside(grouped('attitude', [
    box('inertial reference unit', 'black-box', [0.62, 0, MID + 0.16], [0.26, 0.3, 0.28]),
    box('backup inertial reference unit', 'black-box', [-0.62, 0, MID + 0.16], [0.26, 0.3, 0.28])
  ])));
  const named = [
    'Ku-band transmitter', 'Ku-band receiver', 'Ka-band transmitter', 'Ka-band receiver', 'S-band transponder', 'S-band transponder',
    'multiple-access transmitter', 'multiple-access receiver', 'frequency generator', 'travelling-wave tube amplifier',
    'travelling-wave tube amplifier', 'travelling-wave tube amplifier', 'command and telemetry unit', 'spacecraft control processor',
    'spacecraft control processor', 'power control unit', 'solar array drive electronics', 'antenna gimbal drive electronics'
  ];
  const finishes = ['black-box', 'gold-foil', 'bare-metal', 'black-box', 'white-paint', 'gold-foil', 'black-box'] as const;
  let next = 0;
  const place = (centre: Vec3, size: Vec3): void => {
    const label = named[next] ?? `electronics box ${next - named.length + 1}`;
    const group: PartGroup = /S-band|command/.test(label) ? 'communications' : /band|multiple-access|frequency|amplifier/.test(label) ? 'payload'
      : /power|array/.test(label) ? 'power' : /gimbal/.test(label) ? 'attitude' : 'avionics';
    parts.push({ ...box(label, finishes[next % finishes.length], centre, size), areaFactor: 0, group });
    next += 1;
  };
  // On the two shelves of the payload module, clear of the thrust tube.
  for (const z of [0.62, 0.94]) {
    for (const x of [-0.85, -0.45, 0.45, 0.85]) {
      for (const y of [-0.6, 0.6]) place([x, y, z + 0.0125 + 0.12], [0.32, 0.5, 0.24]);
    }
    for (const y of [-0.92, -0.3, 0.3, 0.92]) parts.push(pipe('heat pipe', [-H + 0.1, y, z + 0.016], [H - 0.1, y, z + 0.016]));
  }
  // On the radiator panels of the bus module, above and below the tanks.
  for (const side of [1, -1]) {
    for (const z of [-0.04, -1.1]) {
      for (const x of [-0.7, 0.7]) place([x, side * (H - SKIN - 0.08), z], [0.34, 0.16, 0.2]);
    }
    for (const z of [0.45, 0.8, -0.2, -1.0]) parts.push(pipe('heat pipe', [-H + 0.1, side * (H - SKIN - 0.004), z], [H - 0.1, side * (H - SKIN - 0.004), z]));
  }
  return parts;
}

/**
 * One single-access antenna: a 4.6 m mesh dish on a boom, with its
 * sub-reflector on struts, its feed at the hub and the electronics
 * compartment behind the hub (published). It looks at the Earth.
 */
function singleAccessAntenna(side: 1 | -1): Part[] {
  const name = side > 0 ? 'east' : 'west';
  const x = side * DISH_X;
  const rim = TOP + 0.75;
  const hub = rim - 0.62;
  return grouped('payload', [
    rod(`${name} single-access boom`, 'composite', [side * H, 0, 0.95], [x - side * 0.5, 0, hub - 0.25], 0.06, { sides: 10 }),
    box(`${name} single-access gimbal`, 'gold-foil', [x - side * 0.5, 0, hub - 0.25], [0.3, 0.3, 0.3]),
    box(`${name} single-access compartment`, 'gold-foil', [x, 0, hub - 0.25], [0.8, 0.8, 0.5]),
    { ...dish(`${name} single-access antenna`, 'z', 1, [x, 0, rim - 0.31], DISH, 0.62), surface: 'composite' as const },
    cylinder(`${name} single-access feed`, 'bare-metal', 'z', [x, 0, hub + 0.25], 0.5, 0.13),
    revolve(`${name} single-access sub-reflector`, 'white-paint', 'z', [x, 0, rim + 0.55], [[0, 0.3], [0.08, 0]], { shellM: 0.003, sides: 16 }),
    ...[0, 120, 240].map((turn) => {
      const angle = (turn * Math.PI) / 180;
      return rod(`${name} sub-reflector strut`, 'bare-metal', [x + 0.9 * Math.cos(angle), 0.9 * Math.sin(angle), hub + 0.12], [x + 0.28 * Math.cos(angle), 0.28 * Math.sin(angle), rim + 0.57], 0.012, {
        sides: 5
      });
    })
  ]);
}

/** The Earth-facing side: the two arrays of the multiple-access antenna, the space-to-ground dish and the omni mast (published). */
function earthFace(): Part[] {
  const plane = TOP + 0.1;
  const element = (label: string, x: number, y: number): Part => cylinder(label, 'white-paint', 'z', [x, y, plane + 0.13], 0.22, 0.09, { sides: 8 });
  const receive: Part[] = [];
  for (let i = 0; i < 6; i += 1) {
    for (let j = 0; j < 6; j += 1) {
      if ((i === 0 || i === 5) && (j === 0 || j === 5)) continue;
      receive.push(element('multiple-access receive element', (i - 2.5) * 0.25, -0.35 + (j - 2.5) * 0.25));
    }
  }
  const transmit: Part[] = [];
  for (let i = 0; i < 5; i += 1) {
    for (let j = 0; j < 3; j += 1) transmit.push(element('multiple-access transmit element', (i - 2) * 0.25, 0.86 + (j - 1) * 0.22));
  }
  return [
    ...grouped('payload', [
      box('multiple-access return array', 'bare-metal', [0, -0.35, plane], [1.7, 1.7, 0.04], { densityFactor: 0.3 }),
      box('multiple-access forward array', 'bare-metal', [0, 0.86, plane], [1.45, 0.68, 0.04], { densityFactor: 0.3 }),
      ...[[0.7, -1.05], [-0.7, -1.05], [0.7, 0.35], [-0.7, 0.35], [0.6, 0.86], [-0.6, 0.86]].map(([x, y]) => (
        cylinder('array standoff', 'bare-metal', 'z', [x, y, TOP + 0.04], 0.08, 0.03, { sides: 6 })
      )),
      ...receive, ...transmit,
      // Published: a gimballed 1.8 m dish to the ground station. It stands off the south edge on an arm.
      rod('space-to-ground arm', 'composite', [0.9, H - 0.1, TOP], [0.9, H + 0.95, TOP + 0.5], 0.04, { sides: 8 }),
      box('space-to-ground gimbal', 'gold-foil', [0.9, H + 0.95, TOP + 0.6], [0.22, 0.22, 0.22]),
      { ...dish('space-to-ground antenna', 'z', 1, [0.9, H + 0.95, TOP + 0.84], 0.9, 0.26) },
      cylinder('space-to-ground feed', 'bare-metal', 'z', [0.9, H + 0.95, TOP + 0.98], 0.5, 0.04, { sides: 8 })
    ]),
    ...grouped('communications', [
      // Published: an omni antenna on a mast toward the Earth and one on the far side, both log spirals.
      rod('forward omni mast', 'bare-metal', [-1.12, -1.12, TOP], [-1.12, -1.12, TOP + 1.6], 0.02, { sides: 6, massKg: 1.5 }),
      revolve('forward omni antenna', 'white-paint', 'z', [-1.12, -1.12, TOP + 1.6], [[0, 0.07], [0.22, 0], [0, 0]], { sides: 12, massKg: 1 }),
      revolve('aft omni antenna', 'white-paint', 'z', [-0.95, 0.75, BASE - 0.22], [[0, 0], [0.22, 0.07], [0.22, 0]], { sides: 12, massKg: 1 })
    ]),
    ...grouped('attitude', [
      // Published: Earth and Sun sensors.
      box('Earth sensor', 'black-box', [1.1, -1.08, TOP + 0.08], [0.16, 0.16, 0.16]),
      box('Earth sensor', 'black-box', [1.1, -0.84, TOP + 0.08], [0.16, 0.16, 0.16]),
      box('Sun sensor', 'bare-metal', [H + 0.03, 0.9, 0.9], [0.06, 0.1, 0.1]),
      box('Sun sensor', 'bare-metal', [-H - 0.03, -0.9, 0.9], [0.06, 0.1, 0.1]),
      box('Sun sensor', 'bare-metal', [0.9, 0.9, BASE - 0.03], [0.1, 0.1, 0.06])
    ])
  ];
}

/** Published: plume shields. One stands over each pair of east and west thrusters, between their jets and the antenna boom. */
function plumeShields(): Part[] {
  return grouped('thermal', [1, -1].map((side) => (
    box(`${side > 0 ? 'east' : 'west'} plume shield`, 'bare-metal', [side * (H + 0.22), 0, 0.68], [0.44, 0.9, 0.012])
  )));
}

/**
 * One wing: three panels (published) on a yoke, 21 m across both with the
 * bus between them (published). The innermost panel and two thirds of the
 * middle one carry no cells (published).
 */
function wing(side: 1 | -1): Assembly {
  const name = side > 0 ? 'south solar wing' : 'north solar wing';
  const yokeM = 1.65;
  const built = foldingWing(name, [0, side * H, 0], side > 0 ? '+y' : '-y', { lengthM: WING, widthM: 2.4, panels: 3, yokeM });
  const each = (WING - yokeM) / 3;
  const dressed = (node: Assembly): Assembly => ({
    ...node,
    parts: node.parts.flatMap((part): Part[] => {
      if (part.shape !== 'box' || part.surface !== 'solar-cell') return [part];
      if (node.label.endsWith('panel 1')) return [{ ...part, surface: 'array-back' }];
      if (node.label.endsWith('panel 3')) return [{ ...part, strips: { along: 'y', count: 10, gapM: 0.014 } }];
      // The middle panel: bare for two thirds of its length, cells on the outer third.
      const bare = (2 * each) / 3;
      const mass = part.massKg ?? 0;
      return [
        { ...part, label: `${part.label}, bare part`, surface: 'array-back', centreM: [bare / 2, 0, 0], sizeM: [bare, part.sizeM[1], part.sizeM[2]], massKg: (mass * 2) / 3 },
        {
          ...part, centreM: [bare + each / 6, 0, 0], sizeM: [each / 3, part.sizeM[1], part.sizeM[2]], massKg: mass / 3,
          strips: { along: 'y', count: 10, gapM: 0.014 }
        }
      ];
    }),
    ...(node.children ? { children: node.children.map(dressed) } : {})
  });
  return dressed(groupedAssembly('power', built));
}

/** The plain shape drawn while the satellite is small on screen. */
function fromAfar(): SpacecraftModel {
  const rim = TOP + 0.75;
  const flat = (name: string, side: 1 | -1): Assembly => assembly(name, [0, side * H, 0], [
    box(`${name} panels`, 'solar-cell', [0, side * (1.65 + (WING - 1.65) / 2), 0], [2.4, WING - 1.65, 0.02], { densityFactor: 0.5 }),
    cylinder(`${name} yoke`, 'bare-metal', 'y', [0, side * 0.825, 0], 1.65, 0.04, { sides: 6 })
  ], { drive: { kind: 'sun', axis: 'y', normal: 'z' } });
  return {
    id: 'tdrs-distant', name: 'Tracking and Data Relay Satellite', kind: 'relay', massKg: 1_770, massBasis: 'dry (derived)',
    sources: TDRS_SOURCES, assumptions: 'A stand-in for the detailed model while it is small on screen.',
    attitude: 'nadir', cd: 2.2, cr: 1.3, joints: [],
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2 * H, 2 * H, 2 * H]),
      cylinder('single-access antenna', 'composite', 'z', [DISH_X, 0, rim - 0.31], 0.62, 0.3, { endRadiusM: DISH, sides: 16, densityFactor: 0.05 }),
      cylinder('single-access antenna', 'composite', 'z', [-DISH_X, 0, rim - 0.31], 0.62, 0.3, { endRadiusM: DISH, sides: 16, densityFactor: 0.05 }),
      cylinder('single-access boom', 'composite', 'x', [0, 0, 0.6], 2 * DISH_X, 0.06, { sides: 6 }),
      cylinder('space-to-ground antenna', 'white-paint', 'z', [0.9, H + 0.95, TOP + 0.84], 0.26, 0.1, { endRadiusM: 0.9, sides: 12, densityFactor: 0.1 })
    ],
    assemblies: [flat('south solar wing', 1), flat('north solar wing', -1)]
  };
}

export function trackingAndDataRelaySatellite(): SpacecraftModel {
  const fired = thrusters();
  const spun = momentumWheels();
  const fixed: Part[] = [
    ...structure(), ...tanks(), ...spun.parts, ...equipment(), ...singleAccessAntenna(1), ...singleAccessAntenna(-1), ...earthFace(), ...plumeShields()
  ];
  const moving: Assembly[] = [
    wing(1), wing(-1),
    ...fired.map((one) => groupedAssembly('propulsion', one.assembly)),
    ...spun.wheels.map((one) => one.assembly)
  ];
  const { parts, assemblies } = withMassBudget(fixed, moving, TDRS_BUDGET_KG);
  return {
    id: 'tdrs',
    name: 'Tracking and Data Relay Satellite',
    kind: 'relay',
    massKg: Object.values(TDRS_BUDGET_KG).reduce((sum, value) => sum + value, 0),
    massBasis: 'dry (derived: 3,454 kg at launch less about 1,680 kg of propellant)',
    sources: TDRS_SOURCES,
    assumptions: 'Published: a 2.5 m cube, 13.6 m across the two 4.6 m single-access antennas and 21 m across the wings; the '
      + 'multiple-access array of 15 transmitting and 32 receiving elements; the 1.8 m space-to-ground dish; two omni '
      + 'antennas; wings of three panels with cells on the outer one and a third of the middle one; six tanks; one 490 N '
      + 'engine and twelve 10 N thrusters by face; a gimballed momentum wheel and its spare. Representative: every '
      + 'exact place, the tanks\' size (that of GOES-N, on the same bus), the wings\' breadth, the booms, the wheel, the '
      + 'boxes, the dry mass and each subsystem\'s share of it.',
    attitude: 'nadir',
    cd: 2.2,
    cr: 1.3,
    parts,
    joints: [],
    assemblies,
    fittings: { thrusters: fired.map((one) => one.fitting), wheels: spun.wheels.map((one) => one.fitting) },
    distant: fromAfar()
  };
}
