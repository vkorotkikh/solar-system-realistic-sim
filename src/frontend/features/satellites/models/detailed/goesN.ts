import type { Vec3 } from '../../physics/vec';
import {
  closure, equipmentBox, groupedAssembly, grouped, horn, inside, pipe, reactionWheel, starTracker, tank, thruster, withMassBudget,
  type FittedThruster, type FittedWheel
} from '../kit';
import { aim, assembly, box, chamfered, cylinder, heading, latticeGirder, loft, polygon, revolve, rod, sphere } from '../partBuilders';
import type { Assembly, Part, PartGroup, SpacecraftModel } from '../spacecraftModel';
import { BLANKET_THICKNESS_M, panel } from '../stations/common';

/**
 * A GOES-N series weather satellite (GOES-13, 14 and 15), built down to what
 * is inside its hull: the thrust tube and cruciform with four spherical
 * propellant tanks, the boxes on its radiator panels, four reaction wheels
 * outside its aft corners, and every thruster as a nozzle where it fires
 * from.
 *
 * Body frame: +X east (the way it flies), +Y south, +Z to the Earth, as the
 * simulator flies a geostationary satellite. The GOES N Data Book has +X west
 * and +Y north with the same +Z; its figures are turned half a turn about Z
 * here. The origin is the middle of the bus.
 *
 * Published (`GOES_N_SOURCES`, read 2026-12-26): 1,545.7 kg dry and 3,217.3 kg
 * at separation; on orbit 8.4 m from the tip of the solar array to the far
 * radiator, of which 6.0 m is array, 9.1 m from the Imager's port to the tip
 * of the magnetometer boom, and 2.9 m deep; a bus 4.2 m long and 1.88 m
 * wide. A box of honeycomb panels on corner posts with a cruciform, a thrust
 * tube and an adapter ring; radiator panels north and south under mirror
 * tiles, the other faces blanketed. One 490 N apogee engine at the aft
 * centre and twelve 9.25 N thrusters, named by corner post: four that fire
 * north (two at the north-east post, two at the north-west), four that fire
 * aft (one at each post), two that fire east and two west. Four spherical
 * tanks of 367.8 litres, two of fuel and two of oxidiser, and two
 * cylindrical helium tanks of 42.6 litres. Four reaction wheels of
 * 75 N m s and 0.2 N m, outside the body at its aft corners; three star
 * trackers and an inertial unit on the optical bench with the Imager and
 * the Sounder, on the Earth-facing panel; apertures of 31.1 cm. One wing on
 * the south side: a yoke panel of 2.311 by 1.832 m and a main panel of 2.705
 * by 3.868 m, both with cells; the yoke swings out a quarter turn and the
 * main panel opens half a turn. The solar X-ray imager and the X-ray and
 * ultraviolet sensors on a platform on the yoke. One battery of 24 cells in
 * three packs, aft of the bus panel with its own radiator. An 8.5 m
 * magnetometer boom from the aft end with two sensors 0.8 m apart. Two
 * L-band and one S/L-band antenna on a common structure and a UHF cup
 * dipole on the Earth-facing panel; command horns there and an omni antenna
 * on two tubes aft; particle sensors aft, and two on the south radiator
 * looking east and west.
 *
 * Representative: the bus's north-south width (2.4 m, what is left of the
 * 8.4 m once the 6.0 m of array is taken off) and how its 4.2 m is shared
 * between the engine, the box and the instruments; where the tanks stand and
 * which are fuel; the height of each thruster on its post and its specific
 * impulse; the wheels' size, place on the corners and cant; the instruments'
 * shapes and which is east; the direction the boom leaves in (aft and
 * north, at the angle that makes the published 9.1 m); the count, size and
 * place of the boxes; and each subsystem's share of the dry mass.
 */

export const GOES_N_SOURCES = [
  'https://cimss.ssec.wisc.edu/goes/databooks/148080main_GOES-N_Databook_with_Copyright.pdf',
  'https://www.eoportal.org/satellite-missions/goes-n-o-p',
  'https://www.nasa.gov/pdf/148786main_GOES-N-Kit-V10_3.pdf'
] as const;

/** Half the bus east-west and north-south; its aft, middle and Earth-facing panels along Z, m. */
const HX = 0.94;
const HY = 1.2;
const BASE = -1.45;
const MID = 0.1;
const TOP = 1.45;
const SKIN = 0.025;
/** Radius of the thrust tube, and of a sphere that holds the published 367.8 litres. */
const TUBE = 0.3;
const TANK = Math.cbrt((3 * 0.3678) / (4 * Math.PI));
/** Where the optical bench's top is, and the top of the Imager's port: 4.2 m above the engine's exit. */
const BENCH = TOP + 0.2;
const PORT = BASE - 0.45 + 4.2;

export const GOES_N_BUDGET_KG: Readonly<Record<PartGroup, number>> = {
  structure: 300, propulsion: 130, attitude: 90, power: 215, thermal: 70, payload: 420, communications: 110, avionics: 210.7
};

const COS = (deg: number) => Math.cos((deg * Math.PI) / 180);
const SIN = (deg: number) => Math.sin((deg * Math.PI) / 180);

function structure(): Part[] {
  const post = (x: number, y: number): Part => box('corner post', 'bare-metal', [x, y, 0], [0.07, 0.07, TOP - BASE]);
  const lower = MID - BASE;
  return [
    revolve('thrust tube', 'composite', 'z', [0, 0, BASE], [[0, TUBE], [TOP - BASE, TUBE]], { shellM: 0.004, areaFactor: 0 }),
    box('aft panel', 'black-blanket', [0, 0, BASE + 0.02], [2 * HX, 2 * HY, 0.04]),
    box('mid shelf', 'composite', [0, 0, MID], [2 * HX - 2 * SKIN, 2 * HY - 2 * SKIN, 0.03], { areaFactor: 0 }),
    box('Earth-facing panel', 'black-blanket', [0, 0, TOP - 0.02], [2 * HX, 2 * HY, 0.04]),
    ...inside([
      // The cruciform: four webs from the tube to the panels, carrying the tanks.
      box('east cruciform web', 'composite', [(TUBE + HX - SKIN) / 2, 0, (BASE + MID) / 2], [HX - SKIN - TUBE, 0.02, lower]),
      box('west cruciform web', 'composite', [-(TUBE + HX - SKIN) / 2, 0, (BASE + MID) / 2], [HX - SKIN - TUBE, 0.02, lower]),
      box('south cruciform web', 'composite', [0, (TUBE + HY - SKIN) / 2, (BASE + MID) / 2], [0.02, HY - SKIN - TUBE, lower]),
      box('north cruciform web', 'composite', [0, -(TUBE + HY - SKIN) / 2, (BASE + MID) / 2], [0.02, HY - SKIN - TUBE, lower])
    ]),
    // Published: the corner posts are the primary load-carrying members.
    post(HX - 0.035, HY - 0.035), post(-HX + 0.035, HY - 0.035), post(HX - 0.035, -HY + 0.035), post(-HX + 0.035, -HY + 0.035),
    revolve('launch adapter ring', 'ring', 'z', [0, 0, BASE - 0.1], [[0, 0.56], [0, 0.6], [0.1, 0.6], [0.1, 0.56], [0, 0.56]]),
    // The skin. Published: radiators north and south under mirror tiles; east and west blanketed.
    closure('north radiator panel', 'mirror', [0, -HY + SKIN / 2, 0], [2 * HX - 0.14, SKIN, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 14, gapM: 0.012 }, group: 'thermal'
    }),
    closure('south radiator panel', 'mirror', [0, HY - SKIN / 2, 0], [2 * HX - 0.14, SKIN, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 14, gapM: 0.012 }, group: 'thermal'
    }),
    closure('east closeout panel', 'gold-foil', [HX - SKIN / 2, 0, 0], [SKIN, 2 * HY - 0.14, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 6, gapM: 0.006, tiltDeg: 1.2 }
    }),
    closure('west closeout panel', 'gold-foil', [-HX + SKIN / 2, 0, 0], [SKIN, 2 * HY - 0.14, TOP - BASE - 0.08], {
      strips: { along: 'z', count: 6, gapM: 0.006, tiltDeg: 1.2 }
    })
  ];
}

/** Four spheres in the quarters of the cruciform, two helium bottles above the shelf, and the lines between. */
function tanks(): Part[] {
  const line = (label: string, from: Vec3, to: Vec3) => pipe(label, from, to, 0.008, 'bare-metal', 'propulsion');
  const z = -0.72;
  const at = (sx: number, sy: number): Vec3 => [sx * 0.465, sy * 0.63, z];
  const spheres: [string, Vec3][] = [
    ['fuel tank 1', at(1, 1)], ['fuel tank 2', at(-1, -1)], ['oxidiser tank 1', at(1, -1)], ['oxidiser tank 2', at(-1, 1)]
  ];
  return [
    ...inside(grouped('propulsion', [
      ...spheres.map(([label, centre]) => sphere(label, 'titanium', centre, TANK, { massKg: 17 })),
      ...spheres.map(([label, centre]) => (
        cylinder(`${label} skirt`, 'composite', 'z', [centre[0], centre[1], z - TANK - 0.1], 0.2, 0.2, { hollow: true })
      ))
    ])),
    // Published: 42.6 litres each, cylindrical.
    tank({ label: 'helium tank 1', axis: 'z', centreM: [0.55, 0, 0.78], radiusM: 0.15, lengthM: 0.7, massKg: 7, surface: 'composite' }),
    tank({ label: 'helium tank 2', axis: 'z', centreM: [-0.55, 0, 0.78], radiusM: 0.15, lengthM: 0.7, massKg: 7, surface: 'composite' }),
    line('pressurant line', [0.55, 0, 0.43], [0.465, 0.3, z + TANK - 0.03]),
    line('pressurant line', [-0.55, 0, 0.43], [-0.465, -0.3, z + TANK - 0.03]),
    ...spheres.map(([, centre]) => line('propellant line', [centre[0], centre[1], z - TANK], [centre[0] * 0.4, centre[1] * 0.35, BASE + 0.06])),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sy]) => (
      line('thruster feed line', [sx * 0.19, sy * 0.22, BASE + 0.06], [sx * (HX - 0.12), sy * (HY - 0.12), BASE + 0.06])
    ))
  ];
}

/**
 * The apogee engine and the twelve thrusters. Counts, thrust and corner
 * posts are published; heights and specific impulse are representative.
 * North-east is +X, -Y here.
 */
function thrusters(): FittedThruster[] {
  const out: FittedThruster[] = [];
  out.push(thruster({
    label: 'apogee engine', exitM: [0, 0, BASE - 0.45], exhaust: [0, 0, -1], thrustN: 490, ispS: 312, role: 'main',
    exitRadiusM: 0.19, bellM: 0.34, massKg: 4.5, bell: 'dark'
  }));
  const small = { thrustN: 9.25, ispS: 285, exitRadiusM: 0.03, bellM: 0.085, massKg: 0.65 };
  // Four fire aft, one at each post, leaning 10° away from the middle.
  for (const [name, sx, sy] of [['A3', 1, -1], ['A1', -1, -1], ['A2', -1, 1], ['A4', 1, 1]] as const) {
    out.push(thruster({
      label: `thruster ${name}, aft`, exitM: [sx * 0.8, sy * 1.06, BASE - 0.12], exhaust: [0, sy * SIN(10), -COS(10)], role: 'attitude', ...small
    }));
  }
  // Four fire north, two up each northern post: with the wing on the south, north is the only way to fire along Y.
  for (const [name, sx, z] of [['N2', 1, -1.1], ['N4', 1, 0.95], ['N1', -1, -1.1], ['N3', -1, 0.95]] as const) {
    out.push(thruster({
      label: `thruster ${name}, north`, exitM: [sx * 0.86, -HY - 0.11, z], exhaust: [sx * SIN(8), -COS(8), 0], role: 'attitude', ...small
    }));
  }
  // Two fire east and two west, for station changes and keeping longitude. A pair on opposite corners turns it about Z.
  for (const [name, sx, sy] of [['E1', 1, -1], ['E2', 1, 1], ['W1', -1, -1], ['W2', -1, 1]] as const) {
    out.push(thruster({
      label: `thruster ${name}, ${sx > 0 ? 'east' : 'west'}`, exitM: [sx * (HX + 0.11), sy * 1.0, -0.15], exhaust: [sx, 0, 0], role: 'attitude', ...small
    }));
  }
  return out;
}

/**
 * Four wheels outside the body at its aft corners (published), each spinning
 * about a line out through its corner, at 54.7° from the others' mean so the
 * four cover every direction (cant representative).
 */
function wheels(): FittedWheel[] {
  const out: FittedWheel[] = [];
  let n = 0;
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      n += 1;
      out.push(reactionWheel({
        label: `reaction wheel ${n}`, centreM: [sx * (HX + 0.2), sy * 0.78, BASE + 0.32],
        axis: [sx, sy, -1], radiusM: 0.19, heightM: 0.15, massKg: 11
      }));
    }
  }
  return out;
}

/** Wheel brackets, the battery aft of the bus, the boxes on the radiator panels and the heat pipes in them. */
function equipment(): Part[] {
  const parts: Part[] = [];
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      parts.push(...grouped('attitude', [
        box('wheel bracket', 'bare-metal', [sx * (HX + 0.06), sy * 0.78, BASE + 0.38], [0.12, 0.42, 0.42], { densityFactor: 0.2 })
      ]));
    }
  }
  // Published: one battery of 24 cells in three packs of eight, aft of the bus panel, with its own radiator.
  for (const x of [-0.52, 0, 0.52]) {
    parts.push(...grouped('power', [box('battery pack', 'bare-metal', [x, 0.95, BASE - 0.15], [0.46, 0.32, 0.3], { massKg: 30 })]));
  }
  parts.push(...grouped('thermal', [box('battery radiator', 'radiator', [0, 1.125, BASE - 0.15], [1.5, 0.03, 0.34])]));
  const named = [
    'power control unit', 'spacecraft control processor', 'spacecraft control processor', 'command and telemetry unit', 'transponder',
    'transponder', 'Imager power supply', 'Sounder power supply', 'solar array drive electronics', 'wheel drive electronics',
    'star tracker electronics', 'weather facsimile transmitter', 'data collection transponder', 'search and rescue transponder',
    'travelling-wave tube amplifier', 'travelling-wave tube amplifier', 'space environment data unit', 'pyrotechnic unit'
  ];
  let next = 0;
  for (const side of [1, -1]) {
    // Three rows above the shelf, and a row above and one below the tanks where they leave room.
    for (const [z, tall, deep] of [[1.2, 0.3, 0.22], [0.78, 0.3, 0.22], [0.36, 0.3, 0.22], [-0.08, 0.2, 0.16], [-1.3, 0.18, 0.16]] as const) {
      for (const x of [-0.66, -0.24, 0.24, 0.66]) {
        const label = named[next] ?? `electronics box ${next - named.length + 1}`;
        const group: PartGroup = /transponder|amplifier|transmitter/.test(label) ? 'communications'
          : /power control|array/.test(label) ? 'power' : /Imager|Sounder|environment/.test(label) ? 'payload'
            : /wheel|tracker/.test(label) ? 'attitude' : 'avionics';
        const finish = (['black-box', 'gold-foil', 'bare-metal', 'black-box', 'white-paint', 'gold-foil', 'black-box'] as const)[next % 7];
        parts.push({ ...box(label, finish, [x, side * (HY - SKIN - deep / 2), z], [0.34, deep, tall + 0.04 * (next % 3)]), areaFactor: 0, group });
        next += 1;
      }
    }
    // Published: heat pipes embedded in the honeycomb radiator panels.
    for (const z of [1.38, 1.0, 0.58, 0.16, -0.24, -1.16]) {
      parts.push(pipe('heat pipe', [-HX + 0.1, side * (HY - SKIN - 0.004), z], [HX - 0.1, side * (HY - SKIN - 0.004), z]));
    }
  }
  return parts;
}

/** One of the two instruments on the bench: a housing with its port to the Earth, and a radiant cooler looking north. */
function instrument(label: string, x: number, widthM: number, massKg: number): Part[] {
  const tall = PORT - 0.1 - BENCH;
  return [
    ...grouped('payload', [
      loft(label, 'gold-foil', 'z', [x, -0.32, BENCH], [
        { atM: 0, outline: chamfered(widthM / 2, 0.46, 0.08) }, { atM: tall, outline: chamfered(widthM / 2, 0.46, 0.08) }
      ], { massKg }),
      // Published: an aperture of 31.1 cm.
      revolve(`${label} port`, 'white-paint', 'z', [x + 0.12, -0.18, BENCH + tall], [[0, 0.17], [0.1, 0.19]], { shellM: 0.002 }),
      cylinder(`${label} aperture`, 'dark', 'z', [x + 0.12, -0.18, BENCH + tall + 0.005], 0.01, 0.1555),
      box(`${label} louver`, 'mirror', [x - 0.3, -0.32, BENCH + tall + 0.01], [0.36, 0.6, 0.02], { strips: { along: 'y', count: 8, gapM: 0.01 } })
    ]),
    ...grouped('thermal', [
      box(`${label} radiant cooler`, 'white-paint', [x, -0.9, BENCH + 0.3], [0.52, 0.24, 0.5]),
      loft(`${label} cooler sunshield`, 'mirror', 'y', [x, -1.02, BENCH + 0.3], [
        { atM: -0.1, outline: chamfered(0.36, 0.34, 0.04) }, { atM: 0, outline: chamfered(0.27, 0.26, 0.04) }
      ], { wallM: 0.004 })
    ])
  ];
}

/** The optical bench on the Earth-facing panel with the Imager, the Sounder, the star trackers and the inertial unit (published). */
function instruments(): { parts: Part[]; assemblies: Assembly[] } {
  const parts: Part[] = [
    ...grouped('payload', [
      // The bench is what makes the satellite its published 2.9 m deep: the two instruments stand side by side on it.
      box('optical bench', 'composite', [0, -0.4, BENCH - 0.04], [2.9, 1.5, 0.08], { densityFactor: 0.25 }),
      ...[[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]].map(([sx, sy]) => (
        rod('bench flexure', 'titanium', [sx * 0.8, -0.4 + sy * 0.6, TOP], [sx * 0.88, -0.4 + sy * 0.66, BENCH - 0.08], 0.02)
      ))
    ]),
    ...instrument('Imager', 0.76, 1.24, 125),
    ...instrument('Sounder', -0.76, 1.24, 140),
    ...grouped('attitude', [box('inertial reference unit', 'black-box', [0, -0.05, BENCH + 0.14], [0.26, 0.3, 0.28], { massKg: 12 })])
  ];
  // Published: three star trackers, any two in use. They look north and away from the Earth, between the two coolers.
  const trackers = [
    starTracker({ label: 'star tracker 1', baseM: [-0.14, -0.78, BENCH], boresight: [-0.4, -0.75, -0.52], massKg: 4 }),
    starTracker({ label: 'star tracker 2', baseM: [0, -1.02, BENCH], boresight: [0, -0.82, -0.57], massKg: 4 }),
    starTracker({ label: 'star tracker 3', baseM: [0.14, -0.78, BENCH], boresight: [0.4, -0.75, -0.52], massKg: 4 })
  ];
  return { parts, assemblies: trackers };
}

/** The antennas on the Earth-facing panel, south of the bench, and the omni antenna aft. */
function antennas(): { parts: Part[]; assemblies: Assembly[] } {
  const shelf = TOP + 0.32;
  const cup = (label: string, x: number, y: number, z: number, radius: number): Part[] => [
    revolve(label, 'white-paint', 'z', [x, y, z], [[0, radius * 0.9], [0.24, radius]], { shellM: 0.002, sides: 16 }),
    cylinder(`${label} feed`, 'copper', 'z', [x, y, z + 0.12], 0.24, 0.03)
  ];
  const parts: Part[] = grouped('communications', [
    // Published: two L-band and one S/L-band antenna on a common structure, and a UHF cup dipole.
    box('antenna structure', 'composite', [0, 0.79, shelf], [1.84, 0.72, 0.04], { densityFactor: 0.2 }),
    ...[[0.86, 0.49], [0.86, 1.09], [-0.86, 0.49], [-0.86, 1.09]].map(([x, y]) => rod('antenna structure post', 'bare-metal', [x, y, TOP], [x, y, shelf - 0.02], 0.02)),
    ...cup('L-band antenna', -0.68, 0.79, shelf + 0.02, 0.2),
    ...cup('L-band antenna', -0.24, 0.79, shelf + 0.02, 0.2),
    ...cup('S/L-band antenna', 0.2, 0.79, shelf + 0.02, 0.21),
    ...cup('UHF cup dipole', 0.72, 0.79, shelf + 0.02, 0.16),
    // Published: an aft omni antenna on two tubes.
    rod('aft omni tube', 'bare-metal', [-0.8, -0.12, BASE], [-0.8, -0.01, BASE - 0.85], 0.015),
    rod('aft omni tube', 'bare-metal', [-0.8, 0.12, BASE], [-0.8, 0.01, BASE - 0.85], 0.015),
    revolve('aft omni antenna', 'white-paint', 'z', [-0.8, 0, BASE - 1.0], [[0, 0], [0.15, 0.06], [0.15, 0]], { sides: 12 })
  ]);
  // Published: forward S-band and L-band horns for commanding. They stand on the same structure.
  const horns = [
    horn('command S-band horn', [0.46, 0.58, shelf + 0.02], [0, 0, 1], 0.08, 0.26, 2),
    horn('command L-band horn', [0.46, 1.0, shelf + 0.02], [0, 0, 1], 0.09, 0.3, 2.5)
  ];
  return { parts, assemblies: horns };
}

/** The particle sensors: most on the aft side, two on the south radiator looking east and west (published). */
function environmentMonitor(): Part[] {
  return grouped('payload', [
    box('particle sensor panel', 'gold-foil', [0.42, -0.95, BASE - 0.11], [0.62, 0.36, 0.22]),
    // Published: one detector looks to the zenith.
    cylinder('proton and alpha detector', 'bare-metal', 'z', [0.56, -0.95, BASE - 0.31], 0.18, 0.09),
    box('magnetospheric particle sensor', 'gold-foil', [0.26, -0.95, BASE - 0.3], [0.24, 0.26, 0.16]),
    box('east proton and electron detector', 'gold-foil', [0.62, HY + 0.1, -1.15], [0.24, 0.2, 0.22]),
    box('west proton and electron detector', 'gold-foil', [-0.62, HY + 0.1, -1.15], [0.24, 0.2, 0.22])
  ]);
}

/** How far the boom leans from straight aft, toward the north: what makes the published 9.1 m from the Imager's port to its tip. */
const BOOM_LEAN_DEG = (Math.acos((9.1 - (PORT - BASE) - 0.1) / 8.5) * 180) / Math.PI;

/** The magnetometer boom: 8.5 m of coilable lattice from the aft end, with two sensors 0.8 m apart (published). */
function magnetometerBoom(): Assembly {
  const along: Vec3 = [0, -SIN(BOOM_LEAN_DEG), -COS(BOOM_LEAN_DEG)];
  return assembly('magnetometer boom', [-0.3, -0.98, BASE], grouped('payload', [
    cylinder('magnetometer boom canister', 'bare-metal', 'x', [0.14, 0, 0], 0.28, 0.14, { massKg: 4 }),
    latticeGirder('magnetometer boom', 'x', [0.28 + 4.06, 0, 0], 8.12, polygon(3, 0.1, 90), 0.406, { memberM: 0.012, massKg: 5 }),
    sphere('inboard magnetometer', 'gold-foil', [7.7, 0, 0.14], 0.07, { massKg: 1.2 }),
    sphere('outboard magnetometer', 'gold-foil', [8.5, 0, 0], 0.07, { massKg: 1.2 })
  ]), { mount: aim(along) });
}

/** How a deployment is shared out, as for every folding wing: the yoke swings out, then the panel opens, then the drive turns to the Sun. */
const YOKE_DONE = 0.3;
const PANEL_BEGIN = 0.25;
const PANEL_DONE = 0.9;

/**
 * The one wing, on the south side (published): a yoke panel of 2.311 by
 * 1.832 m and a main panel of 2.705 by 3.868 m, both with cells, reaching
 * 6.0 m from the body. The yoke swings out a quarter turn and the main panel
 * opens half a turn about the hinges between them (published). The yoke
 * also carries the platform that keeps the solar X-ray imager on the Sun.
 */
function wing(): Assembly {
  const arm = 0.3;
  const strung = (part: Part): Part => ({ ...part, strips: { along: 'y' as const, count: 10, gapM: 0.014 } } as Part);
  const main: Assembly = {
    label: 'solar array main panel',
    originM: [arm + 1.832 - 0.1, 0, BLANKET_THICKNESS_M],
    drive: { kind: 'hinge', axis: 'y', stowedDeg: -180, from: PANEL_BEGIN, to: PANEL_DONE },
    parts: grouped('power', [strung({ ...panel('solar array main panel', [3.868 / 2, 0, 0], 3.868, 2.705), massKg: 42 })])
  };
  // Published: a platform on the yoke that keeps the solar X-ray imager, the X-ray and ultraviolet sensors and the
  // precision Sun sensor on the Sun. It stands beside the yoke panel, clear of its cells.
  const platform = assembly('X-ray positioner', [0.75, -1.305, 0], grouped('payload', [
    box('X-ray positioner platform', 'composite', [0, 0, 0.02], [0.5, 0.28, 0.04], { massKg: 5 }),
    cylinder('solar X-ray imager', 'black-blanket', 'z', [-0.12, 0, 0.44], 0.8, 0.1, { massKg: 26 }),
    box('X-ray and ultraviolet sensors', 'gold-foil', [0.13, 0, 0.14], [0.2, 0.24, 0.2], { massKg: 12 }),
    box('precision Sun sensor', 'bare-metal', [0.13, 0, 0.28], [0.1, 0.1, 0.08], { massKg: 0.6, group: 'attitude' })
  ]));
  const yoke: Assembly = {
    label: 'solar array yoke',
    originM: [0.1, 0, 0],
    drive: { kind: 'hinge', axis: 'y', stowedDeg: 90, from: 0, to: YOKE_DONE },
    parts: grouped('power', [
      box('solar array yoke arm', 'bare-metal', [arm / 2 - 0.05, 0, -0.03], [arm, 0.1, 0.06]),
      box('X-ray positioner arm', 'bare-metal', [0.75, -0.66, -0.035], [0.08, 1.32, 0.05]),
      strung({ ...panel('solar array yoke panel', [arm - 0.1 + 1.832 / 2, 0, 0], 1.832, 2.311), massKg: 17 })
    ]),
    children: [main, platform]
  };
  return {
    label: 'solar array',
    originM: [0, HY, 0.1],
    mount: heading('+y'),
    drive: { kind: 'sun', axis: 'x', normal: 'z', from: PANEL_DONE },
    parts: grouped('power', [cylinder('solar array drive', 'bare-metal', 'x', [0.05, 0, 0], 0.1, 0.09)]),
    children: [yoke]
  };
}

/** The plain shape drawn while the satellite is small on screen. */
function fromAfar(): SpacecraftModel {
  const lean = BOOM_LEAN_DEG;
  return {
    id: 'goes-n-distant', name: 'GOES-N series weather satellite', kind: 'weather', massKg: 1_545.7, massBasis: 'dry',
    sources: GOES_N_SOURCES, assumptions: 'A stand-in for the detailed model while it is small on screen.',
    attitude: 'nadir', cd: 2.2, cr: 1.3, joints: [],
    parts: [
      box('body', 'gold-foil', [0, 0, 0], [2 * HX, 2 * HY, TOP - BASE]),
      box('optical bench and instruments', 'gold-foil', [0, -0.4, (BENCH - 0.08 + PORT) / 2], [2.9, 1.5, PORT - BENCH + 0.08]),
      cylinder('apogee engine', 'dark', 'z', [0, 0, BASE - 0.225], 0.45, 0.14, { sides: 10 })
    ],
    assemblies: [
      assembly('solar array', [0, HY, 0.1], [
        panel('solar array yoke panel', [0.3 + 1.832 / 2, 0, 0], 1.832, 2.311), panel('solar array main panel', [0.3 + 1.832 + 3.868 / 2, 0, 0], 3.868, 2.705)
      ], { mount: heading('+y'), drive: { kind: 'sun', axis: 'x', normal: 'z' } }),
      assembly('magnetometer boom', [-0.3, -0.98, BASE], [cylinder('magnetometer boom', 'bare-metal', 'x', [4.285, 0, 0], 8.57, 0.05, { sides: 6 })], {
        mount: aim([0, -SIN(lean), -COS(lean)])
      })
    ]
  };
}

export function goesNSeries(): SpacecraftModel {
  const fired = thrusters();
  const spun = wheels();
  const carried = instruments();
  const aerials = antennas();
  const fixed: Part[] = [...structure(), ...tanks(), ...equipment(), ...carried.parts, ...aerials.parts, ...environmentMonitor()];
  const moving: Assembly[] = [
    wing(),
    magnetometerBoom(),
    ...fired.map((one) => groupedAssembly('propulsion', one.assembly)),
    ...spun.map((one) => one.assembly),
    ...carried.assemblies,
    ...aerials.assemblies
  ];
  const { parts, assemblies } = withMassBudget(fixed, moving, GOES_N_BUDGET_KG);
  return {
    id: 'goes-n',
    name: 'GOES-N series (GOES-13 to 15)',
    kind: 'weather',
    massKg: Object.values(GOES_N_BUDGET_KG).reduce((sum, value) => sum + value, 0),
    massBasis: 'dry',
    sources: GOES_N_SOURCES,
    assumptions: 'Published: 1,545.7 kg dry; 8.4 m from the array\'s tip to the far radiator, 9.1 m from the Imager\'s port to '
      + 'the boom\'s tip and 2.9 m deep; the box on corner posts with a cruciform and thrust tube; four spherical tanks of '
      + '367.8 litres and two helium tanks; one 490 N engine and twelve 9.25 N thrusters by corner post; four wheels '
      + 'outside the aft corners; the optical bench with the Imager, the Sounder, three star trackers and the inertial '
      + 'unit; the wing\'s two panels and the platform on its yoke; the battery aft; the 8.5 m boom. Representative: the '
      + 'bus\'s north-south width, where the tanks stand, each thruster\'s height, the wheels\' cant, the instruments\' '
      + 'shapes, the way the boom leans, the boxes, and each subsystem\'s share of the dry mass.',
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
