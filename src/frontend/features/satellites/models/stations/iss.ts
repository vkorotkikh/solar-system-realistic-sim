import {
  assembly, box, chamfered, cylinder, dish, latticeGirder, loft, moved, pointed, revolve, rod, sharingMass, sphere, truss, weighed,
  type Heading
} from '../partBuilders';
import type { Assembly, Part, Point2, SpacecraftModel } from '../spacecraftModel';
import {
  from, panel, panelWing, progress, ring, roboticArm, salyutCore, shell, sidePort, soyuz, tksHull, trackingWing, type ArmSpec
} from './common';
import { internationalSpaceStationFromAfar } from './issDistant';

/**
 * The International Space Station as it flew at the end of 2026: every
 * pressurized module, the truss as an open lattice in its segments, with
 * its rotary joints, rails and equipment, eight array wings on their alpha
 * and beta joints with the roll-out arrays in front of them, the radiators
 * in their hinged panels, the arms, and the six craft docked on 21 December
 * 2026, each of which can be attached or left off.
 *
 * Body frame: +X forward, +Y starboard, +Z toward the Earth. The module line
 * runs along X through the origin, which is the centre of Unity; the truss
 * lies along Y above it.
 *
 * Published figures (module lengths, diameters and masses, truss segment
 * lengths and masses, wing, radiator and arm sizes) are from the pages in
 * `ISS_SOURCES`, read 2026-12-26. Cone lengths, exactly where on a module a
 * port or an antenna sits, the sizes of equipment boxes, the member sizes
 * and bay counts of the lattice and the pose of the arms are representative.
 */

export const ISS_SOURCES = [
  'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/',
  'https://www.nasa.gov/wp-content/uploads/2022/06/508318main_iss_ref_guide_nov2010.pdf',
  'https://en.wikipedia.org/wiki/Integrated_Truss_Structure',
  'https://en.wikipedia.org/wiki/Electrical_system_of_the_International_Space_Station',
  'https://www.nasa.gov/wp-content/uploads/2021/02/473486main_iss_atcs_overview.pdf',
  'https://ntrs.nasa.gov/archive/nasa/casi.ntrs.nasa.gov/20100021932.pdf',
  'https://nescacademy.nasa.gov/flightsim/2015/bodies',
  // Truss segments, rotary joints, equipment assemblies, wings and radiators: the assembly flights' press kits.
  'https://www.nasa.gov/wp-content/uploads/2023/05/spk-112-press-kit.pdf',
  'https://www.nasa.gov/wp-content/uploads/2023/05/154433main-sts115-press-kit3.pdf',
  // The arms, the mobile base and its transporter.
  'https://www.nasa.gov/international-space-station/mobile-servicing-system/',
  'https://www.asc-csa.gc.ca/eng/iss/canadarm2/canadarm-canadarm2-comparative-table.asp',
  'https://www.asc-csa.gc.ca/eng/iss/dextre/data-sheet.asp',
  'https://en.wikipedia.org/wiki/European_Robotic_Arm',
  'https://iss.jaxa.jp/en/about/kibo/rms',
  // The craft docked, and the Dragon's move to Harmony's space-facing port on 21 December 2026.
  'https://www.nasa.gov/blogs/spacestation/2026/12/21/crew-redocks-dragon-spacecraft-to-different-station-port/'
] as const;

/** Where the truss runs: over Destiny, above the module line. */
const TRUSS_X = 7;
const TRUSS_Z = -4.9;
/**
 * The truss in cross-section: an elongated hexagon with flat faces forward
 * and aft and a ridge above and below (published for S0; the forward face
 * carries the transporter's rails). Half-depth, half-height of the flat
 * faces and half-height at the ridges, m: 4 m deep and 4.6 m high, of the
 * size the press kits give (13 to 16 ft).
 */
const TRUSS_A = 2.0;
const TRUSS_B = 1.3;
const TRUSS_C = 2.3;
/** The six longerons, as (x, z) about the truss centre line. */
const TRUSS_SECTION: readonly Point2[] = [
  [TRUSS_A, -TRUSS_B], [0, -TRUSS_C], [-TRUSS_A, -TRUSS_B], [-TRUSS_A, TRUSS_B], [0, TRUSS_C], [TRUSS_A, TRUSS_B]
];
/** The box truss of a photovoltaic module's equipment assembly: 4.6 m square here (published: 16 ft). */
const IEA_HALF = 2.3;
const IEA_SECTION: readonly Point2[] = [[-IEA_HALF, -IEA_HALF], [IEA_HALF, -IEA_HALF], [IEA_HALF, IEA_HALF], [-IEA_HALF, IEA_HALF]];
/** Radius of the US, European and Japanese modules that are 4.3 m across. */
const MODULE_R = 2.15;
/** Where the mobile transporter is parked along the truss, m, and how far forward the deck of the base on it stands. */
const MOBILE_BASE_Y = 7;
const MOBILE_BASE_DECK_X = TRUSS_X + TRUSS_A + 0.2 + 0.97;
/** Clear space left between two truss segments, where they are bolted together, m. */
const SEGMENT_GAP_M = 0.14;

/**
 * One truss segment between two stations along Y: an open lattice with a
 * longeron along each corner, battens and diagonals, closed at each end by a
 * bulkhead frame. `centre` is the truss centre line as (x, z).
 */
function latticeSegment(label: string, yFrom: number, yTo: number, bays: number, centre: Point2, outline: readonly Point2[] = TRUSS_SECTION): Part[] {
  const low = Math.min(yFrom, yTo) + SEGMENT_GAP_M / 2;
  const high = Math.max(yFrom, yTo) - SEGMENT_GAP_M / 2;
  const frameM = 0.14;
  const frame = (y: number): Part => loft(`${label} bulkhead`, 'truss', 'y', [centre[0], y, centre[1]], [
    { atM: -frameM / 2, outline }, { atM: frameM / 2, outline }
  ], { wallM: 0.3 });
  const length = high - low - 2 * frameM;
  return [
    latticeGirder(`${label} lattice`, 'y', [centre[0], (low + high) / 2, centre[1]], length, outline, length / bays, { memberM: 0.13 }),
    frame(low + frameM / 2), frame(high - frameM / 2)
  ];
}

/** The fitting that bolts two truss segments together across the gap between them, at station `y`: a narrower frame. */
function splice(label: string, y: number, centre: Point2, outline: readonly Point2[] = TRUSS_SECTION): Part {
  const inner = outline.map(([u, v]): Point2 => [u * 0.86, v * 0.86]);
  const half = SEGMENT_GAP_M / 2 + 0.03;
  return loft(`${label} attachment`, 'ring', 'y', [centre[0], y, centre[1]], [{ atM: -half, outline: inner }, { atM: half, outline: inner }], { wallM: 0.2 });
}

// ── The array wings ───────────────────────────────────────────────────────────

/** One roll-out array: 19 m by 6 m (published), on two booms, drawn out along +X. */
function rollOutArray(): Assembly {
  return assembly('roll-out array', [5.3, 0, 1.0], sharingMass([
    box('roll-out array root beam', 'bare-metal', [0.15, 0, 0], [0.3, 6.2, 0.3])
  ], 60), {
    // Canted ten degrees toward the Sun side of the wing behind it.
    mount: [{ axis: 'y', deg: -10 }],
    children: [assembly('roll-out array blanket', [0.3, 0, 0], sharingMass([
      cylinder('roll-out array boom', 'bare-metal', 'x', [9.15, 3.05, 0], 18.3, 0.09),
      cylinder('roll-out array boom', 'bare-metal', 'x', [9.15, -3.05, 0], 18.3, 0.09),
      // It lies in front of the wing behind it, so the pair casts little more shadow than that wing alone.
      { ...panel('roll-out array blanket', [9.15, 0, 0], 18.3, 6.0), areaFactor: 0, strips: { along: 'x', count: 30, gapM: 0.05 } },
      { ...panel('roll-out array backing', [9.15, 0, -0.02], 18.3, 6.0, 'array-back'), areaFactor: 0 },
      box('roll-out array tip beam', 'bare-metal', [18.375, 0, 0], [0.15, 6.2, 0.15])
    ], 280), { drive: { kind: 'extend', axis: 'x', from: 0.55, to: 1 } })]
  });
}

/** Pleats of one blanket: 82 active panels (published). */
const BLANKET_PANELS = 82;

/**
 * One of the eight original wings, written along +X from the centre of the
 * truss: the beta gimbal, a mast canister, then a lattice mast 32 m long
 * with a pleated blanket either side, 35 m by 11.6 m in all (published: 35 m
 * by 12 m, 1,088 kg; 82 panels to a blanket). The whole wing turns about its
 * mast (the beta joint).
 */
function arrayWing(label: string, yM: number, direction: '+z' | '-z'): Assembly {
  const mastM = 31.8;
  const blankets: Part[] = [];
  for (const side of [1, -1]) {
    blankets.push({
      ...panel(`${label} blanket`, [mastM / 2, side * 3.5, 0.02], mastM, 4.6), strips: { along: 'x', count: BLANKET_PANELS, gapM: 0.05 }
    });
    // The amber backing shows between the pleats and from behind.
    blankets.push({ ...panel(`${label} blanket backing`, [mastM / 2, side * 3.5, -0.01], mastM, 4.6, 'array-back'), areaFactor: 0 });
    // The cables that hold a blanket taut run from its box to the tip beam along its outer edge.
    blankets.push(box(`${label} guide wire`, 'bare-metal', [mastM / 2, side * 5.78, 0.02], [mastM, 0.02, 0.02], { areaFactor: 0, fine: true }));
  }
  const drawnOut = sharingMass([
    truss(`${label} mast`, 'x', [mastM / 2, 0, 0], mastM, [0.8, 0.8], mastM / 20),
    ...blankets,
    box(`${label} tip beam`, 'bare-metal', [mastM + 0.025, 0, 0], [0.15, 11.6, 0.15])
  ], 800);
  const root = sharingMass([
    // The gimbal: a housing 0.9 m across (published) between the truss and the canister.
    truss(`${label} gimbal support`, 'x', [0.6, 0, 0], 1.2, [0.9, 0.9], 0.6, { memberM: 0.09 }),
    box(`${label} gimbal`, 'white-paint', [1.65, 0, 0], [0.9, 0.9, 0.9]),
    cylinder(`${label} gimbal bearing`, 'ring', 'x', [2.15, 0, 0], 0.12, 0.55, { areaFactor: 0 }),
    cylinder(`${label} mast canister`, 'gold-foil', 'x', [3.25, 0, 0], 2.1, 0.6),
    cylinder(`${label} mast canister band`, 'bare-metal', 'x', [4.28, 0, 0], 0.1, 0.66, { areaFactor: 0 }),
    box(`${label} root beam`, 'bare-metal', [4.45, 0, 0], [0.3, 11.6, 0.3]),
    box(`${label} blanket box`, 'white-paint', [4.4, 3.5, 0], [0.4, 4.6, 0.5]),
    box(`${label} blanket box`, 'white-paint', [4.4, -3.5, 0], [0.4, 4.6, 0.5]),
    box(`${label} roll-out array bracket`, 'bare-metal', [5.45, 0, 0.5], [0.3, 0.3, 1.0])
  ], 288);
  return {
    label,
    originM: [0, yM, 0],
    // Local +X runs out along the wing; the cells end up facing the parent's +X.
    mount: direction === '-z' ? [{ axis: 'y', deg: 90 }] : [{ axis: 'y', deg: -90 }, { axis: 'x', deg: 180 }],
    drive: { kind: 'sun', axis: 'x', normal: 'z' },
    parts: root,
    children: [
      assembly(`${label} mast and blankets`, [4.6, 0, 0], drawnOut, { drive: { kind: 'extend', axis: 'x', from: 0, to: 0.6 } }),
      rollOutArray()
    ]
  };
}

/**
 * A radiator of hinged panels running out along -X from the origin, in the
 * plane of X and Y: its base, the panels folded like a concertina and not
 * quite flat, and the scissor beam down each edge that drew them out.
 */
function radiatorPanels(label: string, panels: number, panelXM: number, widthYM: number, yM = 0): Part[] {
  const length = panels * panelXM;
  const baseM = 0.5;
  const scissor = (side: 1 | -1): Part => ({
    ...latticeGirder(
      `${label} scissor beam`, 'x', [-baseM - length / 2, yM + side * (widthYM / 2 + 0.015), 0], length, [[0, -0.16], [0, 0.16]], panelXM,
      { memberM: 0.05, fine: true }
    ),
    surface: 'bare-metal'
  });
  return [
    box(`${label} base`, 'bare-metal', [-baseM / 2, yM, 0], [baseM, widthYM * 0.92, 0.4]),
    box(label, 'radiator', [-baseM - length / 2, yM, 0], [length, widthYM, 0.06], {
      densityFactor: 0.4, strips: { along: 'x', count: panels, gapM: 0.14, tiltDeg: 5 }
    }),
    scissor(1), scissor(-1)
  ];
}

/** The fittings of a photovoltaic module's equipment assembly, about its centre at `yCentre` in the alpha joint's frame. */
function powerEquipment(segment: string, yCentre: number): Part[] {
  const parts: Part[] = [];
  for (const face of [1, -1] as const) {
    // One power channel on each face: three lithium-ion batteries with their adapter plates (published), and its electronics.
    for (const [index, offset] of [-1.45, 0, 1.45].entries()) {
      parts.push(
        box(`${segment} battery`, 'white-paint', [face * (IEA_HALF - 0.32), yCentre + offset, 1.05], [0.5, 1.05, 0.95]),
        box(`${segment} battery adapter plate`, 'bare-metal', [face * (IEA_HALF - 0.12), yCentre + offset, -0.2], [0.14, 1.05, 0.95], { areaFactor: 0, fine: true })
      );
      if (index !== 1) parts.push(box(`${segment} charge unit`, 'silver-foil', [face * (IEA_HALF - 0.36), yCentre + offset, -1.35], [0.6, 1.0, 0.8]));
    }
    parts.push(box(`${segment} switching unit`, 'white-paint', [face * (IEA_HALF - 0.4), yCentre, -1.35], [0.7, 0.9, 0.7]));
  }
  parts.push(
    box(`${segment} converter unit`, 'gold-foil', [0, yCentre + 1.2, -IEA_HALF + 0.5], [1.2, 0.9, 0.7]),
    box(`${segment} converter unit`, 'gold-foil', [0, yCentre - 1.2, -IEA_HALF + 0.5], [1.2, 0.9, 0.7]),
    // The pump that sends ammonia through the module's own radiator.
    box(`${segment} coolant pump`, 'white-paint', [-IEA_HALF + 0.55, yCentre, 0.2], [0.8, 1.0, 0.6]),
    cylinder(`${segment} coolant line`, 'bare-metal', 'y', [-IEA_HALF + 0.15, yCentre, 0.75], 3.6, 0.04, { areaFactor: 0, fine: true })
  );
  return parts;
}

/**
 * Everything outboard of an alpha joint, which turns it once an orbit: the
 * equipment assembly that carries the first pair of wings, a short spacer, a
 * long spacer and the outer equipment assembly with the second pair. Each
 * pair of wings stands on its gimbals at the outboard end of its equipment
 * assembly (published). `side` is +1 to starboard.
 */
function outboardTruss(side: 1 | -1): Assembly {
  const name = side === 1 ? 'S' : 'P';
  const y = (value: number): number => side * value;
  // Stations along the truss from the joint, m. The long spacer is drawn 6.2 m, short of its published
  // 8.5 m, so that the wings span the 109 m NASA gives for the station.
  const station = { inner: [0.45, 5.05], innerWings: 5.5, spacer: [5.95, 9.35], long: [9.35, 15.55], outer: [15.55, 20.15], outerWings: 20.7 } as const;
  // The frame at the outboard end of an equipment assembly that the two gimbals stand on, from `fromY` out to `toY`.
  const gimbalPlatform = (segment: string, at: number, fromY: number, toY: number): Part[] => [
    truss(`${segment} gimbal platform`, 'y', [0, y((fromY + toY) / 2), 0], toY - fromY, [2.2, 2.4], (toY - fromY) / 2, { memberM: 0.1 }),
    box(`${segment} gimbal electronics`, 'white-paint', [0.75, y(at), 0], [0.5, 0.7, 0.9]),
    box(`${segment} gimbal electronics`, 'white-paint', [-0.75, y(at), 0], [0.5, 0.7, 0.9])
  ];
  const squareSplice = (label: string, at: number): Part => splice(label, y(at), [0, 0], IEA_SECTION);
  const centred = (range: readonly [number, number]): number => (range[0] + range[1]) / 2;
  // The joint's outboard race ring and the struts that carry the truss on it.
  const race: Part[] = [
    revolve(`${name} alpha joint outboard race`, 'ring', 'y', [0, y(0.14), 0], [[-0.12, 1.42], [0.12, 1.42], [0.12, 1.6], [-0.12, 1.6], [-0.12, 1.42]], { sides: 36 }),
    ...[45, 135, 225, 315].map((deg) => {
      const angle = (deg * Math.PI) / 180;
      return rod(`${name} alpha joint strut`, 'bare-metal', [1.5 * Math.cos(angle), y(0.2), 1.5 * Math.sin(angle)],
        [IEA_HALF * Math.sign(Math.cos(angle)), y(0.55), IEA_HALF * Math.sign(Math.sin(angle))], 0.07, { sides: 6 });
    })
  ];
  const inner = sharingMass([
    ...race,
    ...latticeSegment(`${name}4`, y(station.inner[0]), y(station.inner[1]), 2, [0, 0], IEA_SECTION),
    ...powerEquipment(`${name}4`, y(centred(station.inner))),
    ...gimbalPlatform(`${name}4`, station.innerWings, station.inner[1] - SEGMENT_GAP_M / 2, station.spacer[0] + SEGMENT_GAP_M / 2)
  ], 5_907);
  const spacerLength = station.spacer[1] - station.spacer[0] - SEGMENT_GAP_M;
  const spacer = [truss(`${name}5 spacer`, 'y', [0, y(centred(station.spacer)), 0], spacerLength, [4.0, 4.0], spacerLength / 2, {
    massKg: side === 1 ? 1_818 : 1_864, memberM: 0.1
  })];
  const longLength = station.long[1] - station.long[0] - SEGMENT_GAP_M;
  const outer = sharingMass([
    truss(`${name}6 long spacer`, 'y', [0, y(centred(station.long)), 0], longLength, [4.0, 4.0], longLength / 4, { memberM: 0.1 }),
    ...latticeSegment(`${name}6`, y(station.outer[0]), y(station.outer[1]), 2, [0, 0], IEA_SECTION),
    ...powerEquipment(`${name}6`, y(centred(station.outer))),
    ...gimbalPlatform(`${name}6`, station.outerWings, station.outer[1] - SEGMENT_GAP_M / 2, station.outerWings + 0.55),
    squareSplice(`${name}5 to ${name}6`, station.long[0]), squareSplice(`${name}6 spacer`, station.long[1])
  ], 12_907);
  const coolers = [station.inner, station.outer].flatMap((range, index) => sharingMass(
    moved(radiatorPanels(`${name}${index === 0 ? 4 : 6} array radiator`, 7, 1.87, 3.12), [-IEA_HALF, y(centred(range)), 0]), 741
  ));
  return {
    label: `${name === 'S' ? 'starboard' : 'port'} alpha joint`,
    originM: [TRUSS_X, y(28.0), TRUSS_Z],
    drive: { kind: 'sun', axis: 'y', normal: 'x' },
    parts: [...inner, ...spacer, ...outer, ...coolers],
    children: [
      arrayWing(`${name}4 upper wing`, y(station.innerWings), '-z'), arrayWing(`${name}4 lower wing`, y(station.innerWings), '+z'),
      arrayWing(`${name}6 upper wing`, y(station.outerWings), '-z'), arrayWing(`${name}6 lower wing`, y(station.outerWings), '+z')
    ]
  };
}

/**
 * The three big radiators on a rotating beam behind each inner truss
 * segment: three units of eight hinged panels, each unit 23.3 m by 3.4 m
 * (published).
 */
function heatRejectionRadiator(side: 1 | -1): Assembly {
  const name = side === 1 ? 'S1' : 'P1';
  const units = [-3.6, 0, 3.6].flatMap((offset) => sharingMass(radiatorPanels(`${name} radiator`, 8, 2.85, 3.4, offset), 1_120));
  return {
    label: `${name} radiator beam`,
    originM: [TRUSS_X - TRUSS_A - 0.25, side * 13.55, TRUSS_Z + 0.4],
    // Keeps the panels edge-on to the Sun.
    drive: { kind: 'edge-on', axis: 'y', normal: 'z' },
    parts: [
      ...sharingMass([
        box(`${name} radiator beam`, 'bare-metal', [-0.15, 0, 0], [0.5, 11.2, 0.5]),
        // Flexible hoses carry the ammonia across the joint to each unit.
        ...[-3.6, 0, 3.6].map((offset) => cylinder(`${name} radiator hose`, 'silver-foil', 'x', [-0.5, offset + 1.2, 0.3], 0.6, 0.06, { areaFactor: 0, fine: true }))
      ], 500),
      ...moved(units, [-0.4, 0, 0])
    ]
  };
}

// ── The fixed truss and what rides on it ─────────────────────────────────────

/** A tank with domed ends lying along Y. */
function tank(label: string, centreM: readonly [number, number, number], lengthM: number, radiusM: number): Part {
  const straight = lengthM / 2 - radiusM;
  const dome = Array.from({ length: 5 }, (_, i): Point2 => {
    const angle = ((i + 1) / 5) * (Math.PI / 2);
    return [straight + radiusM * Math.sin(angle), radiusM * Math.cos(angle)];
  });
  const profile: Point2[] = [...dome.map(([s, r]): Point2 => [-s, r]).reverse(), [-straight, radiusM], [straight, radiusM], ...dome];
  return revolve(label, 'white-paint', 'y', centreM, profile, { smooth: true, sides: 20 });
}

/** What the inner truss segment on one side carries for the cooling loop (published list; places representative). */
function coolingLoopEquipment(side: 1 | -1): Part[] {
  const name = side === 1 ? 'S1' : 'P1';
  const y = (value: number): number => side * value;
  const top = TRUSS_Z - TRUSS_B;
  return [
    // The ammonia tank assembly on the zenith side: two tanks on a pallet.
    box(`${name} ammonia tank pallet`, 'bare-metal', [TRUSS_X - 0.6, y(10.2), top + 0.55], [1.9, 2.4, 0.12]),
    tank(`${name} ammonia tank`, [TRUSS_X - 1.05, y(10.2), top + 0.05], 2.1, 0.42),
    tank(`${name} ammonia tank`, [TRUSS_X - 0.15, y(10.2), top + 0.05], 2.1, 0.42),
    box(`${name} nitrogen tank pallet`, 'bare-metal', [TRUSS_X + 0.9, y(16.3), top + 0.55], [1.2, 1.9, 0.12]),
    tank(`${name} nitrogen tank`, [TRUSS_X + 0.9, y(16.3), top + 0.1], 1.6, 0.38),
    box(`${name} pump module`, 'white-paint', [TRUSS_X - 0.9, y(13.6), TRUSS_Z + 1.3], [1.3, 1.75, 0.9]),
    // The rotary joint that turns the radiator beam: 1.7 by 1.4 by 1.3 m (published).
    box(`${name} radiator rotary joint`, 'bare-metal', [TRUSS_X - TRUSS_A + 0.55, y(13.55), TRUSS_Z + 0.4], [1.4, 1.7, 1.3]),
    cylinder(`${name} coolant line`, 'bare-metal', 'y', [TRUSS_X - TRUSS_A + 0.3, y(13.55), TRUSS_Z - 0.9], 12.6, 0.05, { areaFactor: 0, fine: true }),
    cylinder(`${name} coolant line`, 'bare-metal', 'y', [TRUSS_X - TRUSS_A + 0.3, y(13.55), TRUSS_Z - 1.05], 12.6, 0.05, { areaFactor: 0, fine: true }),
    // An S-band antenna on a short mast, and a camera on a stanchion at the outboard lower corner.
    cylinder(`${name} S-band antenna mast`, 'bare-metal', 'z', [TRUSS_X + 0.9, y(8.2), TRUSS_Z - TRUSS_C - 0.45], 0.9, 0.05),
    cylinder(`${name} S-band antenna`, 'white-paint', 'z', [TRUSS_X + 0.9, y(8.2), TRUSS_Z - TRUSS_C - 1.15], 0.5, 0.16),
    cylinder(`${name} camera stanchion`, 'bare-metal', 'z', [TRUSS_X + TRUSS_A - 0.2, y(19.6), TRUSS_Z + TRUSS_B + 0.75], 1.5, 0.05, { fine: true }),
    box(`${name} camera`, 'white-paint', [TRUSS_X + TRUSS_A - 0.2, y(19.6), TRUSS_Z + TRUSS_B + 1.6], [0.5, 0.3, 0.3], { fine: true })
  ];
}

/** The fixed half of an alpha joint on the end of S3 or P3: the inboard race ring, 3.2 m across (published), its twelve bearings, two drives and covers. */
function alphaJointInboard(side: 1 | -1): Part[] {
  const name = side === 1 ? 'starboard' : 'port';
  const y = (value: number): number => side * value;
  const around = (count: number, radius: number, each: (cos: number, sin: number, index: number) => Part): Part[] => (
    Array.from({ length: count }, (_, i) => {
      const angle = ((i + 0.5) / count) * 2 * Math.PI;
      return each(radius * Math.cos(angle), radius * Math.sin(angle), i);
    })
  );
  return sharingMass([
    revolve(`${name} alpha joint inboard race`, 'ring', 'y', [TRUSS_X, y(27.5), TRUSS_Z], [[-0.12, 1.42], [0.12, 1.42], [0.12, 1.6], [-0.12, 1.6], [-0.12, 1.42]], { sides: 36 }),
    // Twelve trundle bearings hold the two rings together; two drives turn the outboard one (published counts).
    ...around(12, 1.72, (x, z) => box(`${name} alpha joint bearing`, 'bare-metal', [TRUSS_X + x, y(27.82), TRUSS_Z + z], [0.28, 0.42, 0.28], { fine: true })),
    box(`${name} alpha joint drive`, 'gold-foil', [TRUSS_X, y(27.75), TRUSS_Z - 2.05], [0.7, 0.5, 0.5]),
    box(`${name} alpha joint drive`, 'gold-foil', [TRUSS_X, y(27.75), TRUSS_Z + 2.05], [0.7, 0.5, 0.5]),
    // Cables and coolant cross the joint through its hub.
    cylinder(`${name} alpha joint hub`, 'bare-metal', 'y', [TRUSS_X, y(27.6), TRUSS_Z], 0.8, 0.4),
    ...[45, 135, 225, 315].map((deg) => {
      const angle = (deg * Math.PI) / 180;
      return rod(`${name} alpha joint strut`, 'bare-metal', [TRUSS_X + 1.5 * Math.cos(angle), y(27.45), TRUSS_Z + 1.5 * Math.sin(angle)],
        [TRUSS_X + TRUSS_SECTION[deg < 180 ? (deg < 90 ? 5 : 3) : (deg < 270 ? 2 : 0)][0], y(27.15), TRUSS_Z + TRUSS_SECTION[deg < 180 ? (deg < 90 ? 5 : 3) : (deg < 270 ? 2 : 0)][1]],
        0.07, { sides: 6 });
    })
  ], 1_161);
}

function fixedTruss(): Part[] {
  const centre: Point2 = [TRUSS_X, TRUSS_Z];
  const forward = TRUSS_X + TRUSS_A;
  const parts: Part[] = [
    // S0, the centre segment: five bays (published), with the power switching it carries.
    ...sharingMass([
      ...latticeSegment('S0 truss', -6.7, 6.7, 5, centre),
      // Four main bus switching units on the two forward sloping faces, four converters aft (published counts).
      ...[-1, 1].flatMap((up) => [-2.6, 2.6].map((yAt) => (
        box('S0 bus switching unit', 'white-paint', [TRUSS_X + 0.95, yAt, TRUSS_Z + up * 1.55], [0.9, 1.1, 0.7])
      ))),
      ...[-1, 1].flatMap((up) => [-4.9, 4.9].map((yAt) => (
        box('S0 converter unit', 'gold-foil', [TRUSS_X - 0.95, yAt, TRUSS_Z + up * 1.5], [0.8, 1.0, 0.7])
      ))),
      box('S0 rate gyro assembly', 'silver-foil', [TRUSS_X, -0.8, TRUSS_Z + 0.2], [0.5, 0.6, 0.4]),
      box('S0 rate gyro assembly', 'silver-foil', [TRUSS_X, 0.8, TRUSS_Z + 0.2], [0.5, 0.6, 0.4]),
      ...[[-0.6, -2.2], [0.6, -2.2], [-0.6, 2.2], [0.6, 2.2]].map(([xAt, yAt]) => (
        cylinder('S0 navigation antenna', 'white-paint', 'z', [TRUSS_X + xAt, yAt, TRUSS_Z - TRUSS_C + 0.25], 0.12, 0.2)
      )),
      // A radiator panel 6.4 m long on the aft face (published: 21 ft).
      box('S0 radiator', 'radiator', [TRUSS_X - TRUSS_A - 0.05, 0, TRUSS_Z], [0.06, 6.4, 2.2], { densityFactor: 0.4 }),
      // Trays of cables and coolant lines run the length of the segment.
      box('S0 utility tray', 'bare-metal', [TRUSS_X - 0.8, 0, TRUSS_Z - TRUSS_B - 0.35], [0.5, 12.6, 0.08], { areaFactor: 0 }),
      box('S0 utility tray', 'bare-metal', [TRUSS_X - 0.8, 0, TRUSS_Z + TRUSS_B + 0.35], [0.5, 12.6, 0.08], { areaFactor: 0 })
    ], 13_971),
    ...sharingMass([...latticeSegment('S1 truss', 6.7, 20.4, 5, centre), ...coolingLoopEquipment(1)], 12_500),
    ...sharingMass([...latticeSegment('P1 truss', -6.7, -20.4, 5, centre), ...coolingLoopEquipment(-1)], 12_380),
    // S3 and P3: four bulkheads and six longerons (published), so three bays.
    ...sharingMass([
      ...latticeSegment('S3 truss', 20.4, 27.2, 3, centre),
      loft('S3 truss bulkhead', 'truss', 'y', [TRUSS_X, 22.7, TRUSS_Z], [{ atM: -0.05, outline: TRUSS_SECTION }, { atM: 0.05, outline: TRUSS_SECTION }], { wallM: 0.22 }),
      loft('S3 truss bulkhead', 'truss', 'y', [TRUSS_X, 24.9, TRUSS_Z], [{ atM: -0.05, outline: TRUSS_SECTION }, { atM: 0.05, outline: TRUSS_SECTION }], { wallM: 0.22 })
    ], 5_900),
    ...sharingMass([
      ...latticeSegment('P3 truss', -20.4, -27.2, 3, centre),
      loft('P3 truss bulkhead', 'truss', 'y', [TRUSS_X, -22.7, TRUSS_Z], [{ atM: -0.05, outline: TRUSS_SECTION }, { atM: 0.05, outline: TRUSS_SECTION }], { wallM: 0.22 }),
      loft('P3 truss bulkhead', 'truss', 'y', [TRUSS_X, -24.9, TRUSS_Z], [{ atM: -0.05, outline: TRUSS_SECTION }, { atM: 0.05, outline: TRUSS_SECTION }], { wallM: 0.22 })
    ], 5_900),
    ...alphaJointInboard(1), ...alphaJointInboard(-1),
    ...[['S0 to S1', 6.7], ['S0 to P1', -6.7], ['S1 to S3', 20.4], ['P1 to P3', -20.4]].map(([label, at]) => (
      { ...splice(label as string, at as number, centre), massKg: 60 }
    ))
  ];
  // Struts carry S0 on Destiny: two pairs spread fore and aft and a pair to the sides.
  const foot = TRUSS_Z + TRUSS_B;
  for (const x of [-1.5, 1.5]) {
    for (const yAt of [-1.6, 1.6]) {
      parts.push(rod('S0 strut', 'bare-metal', [TRUSS_X + Math.sign(x) * TRUSS_A, yAt * 1.6, foot], [TRUSS_X + x, yAt * 0.5, -MODULE_R * 0.92], 0.09, { massKg: 40, sides: 6 }));
    }
  }
  for (const yAt of [-1, 1]) {
    parts.push(rod('S0 strut', 'bare-metal', [TRUSS_X, yAt * 3.4, TRUSS_Z + TRUSS_C], [TRUSS_X, yAt * 1.2, -MODULE_R * 0.85], 0.09, { massKg: 40, sides: 6 }));
  }
  // The rails of the mobile transporter along the edges of the forward face, 2.6 m apart: the width of the transporter (published).
  for (const z of [-TRUSS_B, TRUSS_B]) {
    parts.push(box('transporter rail', 'bare-metal', [forward + 0.1, 0, TRUSS_Z + z], [0.16, 54.2, 0.16], { massKg: 300 }));
  }
  // The transporter itself, 2.74 by 2.62 by 0.97 m and 885 kg, and the base on it, 5.7 by 4.5 m and 1,450 kg (published).
  const baseY = MOBILE_BASE_Y;
  const deck = MOBILE_BASE_DECK_X;
  parts.push(
    box('mobile transporter', 'bare-metal', [forward + 0.2 + 0.485, baseY, TRUSS_Z], [0.97, 2.74, 2.62], { massKg: 885, densityFactor: 0.4 }),
    ...sharingMass([
      loft('mobile base', 'white-paint', 'x', [deck + 0.3, baseY, TRUSS_Z], [
        { atM: -0.3, outline: chamfered(2.85, 2.25, 0.7) }, { atM: 0.3, outline: chamfered(2.85, 2.25, 0.7) }
      ]),
      // Four grapple fixtures for the arm to stand on, and the latch that holds a payload.
      ...[[-1.9, -1.45], [1.9, -1.45], [-1.9, 1.45], [1.9, 1.45]].map(([yAt, zAt]) => (
        cylinder('mobile base grapple fixture', 'bare-metal', 'x', [deck + 0.75, baseY + yAt, TRUSS_Z + zAt], 0.3, 0.42, { fine: true })
      )),
      cylinder('mobile base payload latch', 'white-paint', 'x', [deck + 1.05, baseY, TRUSS_Z + 1.3], 0.9, 0.3),
      box('mobile base camera', 'bare-metal', [deck + 0.9, baseY - 2.4, TRUSS_Z - 1.9], [0.5, 0.3, 0.3], { fine: true }),
      box('mobile base stowage frame', 'bare-metal', [deck + 0.9, baseY, TRUSS_Z - 0.2], [0.6, 1.6, 1.2], { densityFactor: 0.3 })
    ], 1_450),
    // The two carts that crew and equipment ride along the rails, either side of the transporter.
    ...[-3.2, 12.6].map((yAt) => box('crew and equipment cart', 'bare-metal', [forward + 0.5, yAt, TRUSS_Z], [0.7, 2.4, 2.6], { massKg: 283, densityFactor: 0.3 }))
  );
  // External stowage: two carriers each on S3 and P3, and the cosmic-ray spectrometer on S3.
  const deckZ = TRUSS_C + 0.2;
  const carrier = (label: string, yCentre: number, up: 1 | -1): Part[] => sharingMass([
    box(label, 'bare-metal', [TRUSS_X, yCentre, TRUSS_Z + up * deckZ], [4.3, 3.6, 0.4]),
    box(`${label} cargo`, 'white-paint', [TRUSS_X - 1.0, yCentre - 0.9, TRUSS_Z + up * (deckZ + 0.8)], [1.6, 1.4, 1.2]),
    box(`${label} cargo`, 'gold-foil', [TRUSS_X + 1.0, yCentre + 0.7, TRUSS_Z + up * (deckZ + 0.7)], [1.4, 1.6, 1.0]),
    box(`${label} cargo`, 'white-paint', [TRUSS_X + 1.1, yCentre - 1.0, TRUSS_Z + up * (deckZ + 0.6)], [1.2, 1.2, 0.8])
  ], 5_000);
  parts.push(
    ...carrier('logistics carrier 1', -24.9, 1), ...carrier('logistics carrier 3', -24.9, -1),
    ...carrier('logistics carrier 4', 25.2, 1),
    ...sharingMass([
      box('logistics carrier 2', 'bare-metal', [TRUSS_X, 25.3, TRUSS_Z - deckZ], [4.3, 3.2, 0.4]),
      box('logistics carrier 2 cargo', 'white-paint', [TRUSS_X, 25.3, TRUSS_Z - deckZ - 0.7], [2.0, 2.0, 1.0])
    ], 4_000),
    ...sharingMass([
      box('Alpha Magnetic Spectrometer', 'silver-foil', [TRUSS_X, 22.0, TRUSS_Z - deckZ - 1.3], [3.2, 3.0, 3.0]),
      cylinder('Alpha Magnetic Spectrometer magnet', 'white-paint', 'z', [TRUSS_X, 22.0, TRUSS_Z - deckZ - 3.2], 0.8, 1.3),
      box('Alpha Magnetic Spectrometer radiator', 'radiator', [TRUSS_X, 20.46, TRUSS_Z - deckZ - 1.8], [3.6, 0.08, 2.6]),
      box('Alpha Magnetic Spectrometer radiator', 'radiator', [TRUSS_X, 23.54, TRUSS_Z - deckZ - 1.8], [3.6, 0.08, 2.6])
    ], 7_500)
  );
  return parts;
}

/** Z1 on top of Unity: an open frame with the four control moment gyros and the Ku-band dish. */
function z1Truss(): Part[] {
  const top = -MODULE_R - 4.6;
  return sharingMass([
    truss('Z1 truss', 'z', [0, 0, -MODULE_R - 2.4], 4.2, [4.2, 4.2], 2.1, { memberM: 0.14 }),
    box('Z1 truss deck', 'truss', [0, 0, -MODULE_R - 0.15], [4.2, 4.2, 0.3], { densityFactor: 0.4 }),
    box('Z1 truss deck', 'truss', [0, 0, top + 0.05], [4.2, 4.2, 0.12], { densityFactor: 0.4 }),
    // The plasma contactors and the early ammonia lines sit inside the frame.
    box('Z1 equipment', 'gold-foil', [0, 0, -MODULE_R - 1.4], [2.2, 2.2, 1.6], { densityFactor: 0.5 }),
    ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => (
      sphere('control moment gyro', 'bare-metal', [x * 1.3, y * 1.3, top + 0.8], 0.75, { massKg: 272 })
    )),
    cylinder('Ku-band antenna boom', 'bare-metal', 'z', [-1.6, 1.6, top - 1.4], 2.8, 0.1),
    dish('Ku-band antenna', 'x', -1, [-1.83, 1.6, top - 3.2], 0.9),
    cylinder('S-band antenna boom', 'bare-metal', 'z', [1.6, -1.6, top - 0.8], 1.6, 0.08),
    box('S-band antenna', 'white-paint', [1.6, -1.6, top - 1.8], [0.5, 0.5, 0.5])
  ], 8_755);
}

// ── Visiting craft ────────────────────────────────────────────────────────────

/** Crew Dragon from its docking ring: capsule and trunk, 8.1 m by 4 m (published), about 12 t docked. */
function dragon(label: string): Part[] {
  return sharingMass([
    ring(`${label} docking ring`, 0, 0.75, 0.25),
    cylinder(`${label} nose`, 'white-paint', 'x', [0.75, 0, 0], 1.0, 0.75, { endRadiusM: 1.25 }),
    cylinder(`${label} capsule`, 'white-paint', 'x', [2.75, 0, 0], 3.0, 1.25, { endRadiusM: 2.0 }),
    cylinder(`${label} heat shield`, 'dark', 'x', [4.35, 0, 0], 0.2, 2.0),
    cylinder(`${label} trunk`, 'white-paint', 'x', [6.25, 0, 0], 3.6, 1.83, { hollow: true }),
    // Cells cover the half of the trunk that is kept to the Sun.
    box(`${label} trunk cells`, 'solar-cell', [6.25, 0, -1.6], [3.4, 2.2, 0.5], { densityFactor: 0.1, areaFactor: 0 }),
    box(`${label} fin`, 'white-paint', [7.4, 1.95, 0], [1.3, 0.5, 0.08]),
    box(`${label} fin`, 'white-paint', [7.4, -1.95, 0], [1.3, 0.5, 0.08]),
    box(`${label} fin`, 'white-paint', [7.4, 0, 1.95], [1.3, 0.08, 0.5]),
    box(`${label} fin`, 'white-paint', [7.4, 0, -1.95], [1.3, 0.08, 0.5])
  ], 12_000);
}

/**
 * Cygnus from its berthing ring, with its two round arrays: 6.39 m by 3.07 m,
 * or 7.89 m for the longer Cygnus XL (published).
 */
function cygnus(label: string, lengthM: number, massKg: number): Part[] {
  const cargo = lengthM - 2.39;
  const service = 0.85 + cargo + 0.75;
  return sharingMass([
    ring(`${label} berthing ring`, 0, 1.25, 0.25),
    cylinder(`${label} cargo module`, 'silver-foil', 'x', [0.55, 0, 0], 0.6, 1.25, { endRadiusM: 1.535 }),
    cylinder(`${label} cargo module`, 'silver-foil', 'x', [0.85 + cargo / 2, 0, 0], cargo, 1.535),
    cylinder(`${label} service module`, 'gold-foil', 'x', [service, 0, 0], 1.5, 1.6),
    cylinder(`${label} engine`, 'dark', 'x', [service + 0.77, 0, 0], 0.04, 0.4),
    box(`${label} array arm`, 'bare-metal', [service, 2.3, 0], [0.1, 1.5, 0.1]),
    box(`${label} array arm`, 'bare-metal', [service, -2.3, 0], [0.1, 1.5, 0.1]),
    cylinder(`${label} array`, 'solar-cell', 'z', [service, 4.85, 0], 0.03, 1.85, { sides: 10, densityFactor: 0.5 }),
    cylinder(`${label} array`, 'solar-cell', 'z', [service, -4.85, 0], 0.03, 1.85, { sides: 10, densityFactor: 0.5 })
  ], massKg);
}

/** The ports a visiting craft can be attached to. */
export type IssPort = 'harmony-forward' | 'harmony-zenith' | 'unity-nadir' | 'rassvet' | 'poisk' | 'prichal' | 'zvezda-aft';
export type VisitingCraft = 'crew-dragon' | 'cargo-dragon' | 'cygnus' | 'cygnus-xl' | 'soyuz' | 'progress';

/** One craft at one port. */
export interface Docked {
  port: IssPort;
  craft: VisitingCraft;
  /** What it is called: the assembly's label. */
  name: string;
}

/**
 * What NASA's station blog listed on 21 December 2026, the day the Crew-13
 * Dragon was moved to Harmony's space-facing port: six craft, with Harmony's
 * forward port left clear. The port of each comes from its arrival post.
 */
export const ISS_DOCKED_DECEMBER_2026: readonly Docked[] = [
  { port: 'harmony-zenith', craft: 'crew-dragon', name: 'Crew-13 Dragon' },
  { port: 'unity-nadir', craft: 'cygnus-xl', name: 'Cygnus XL' },
  { port: 'prichal', craft: 'soyuz', name: 'Soyuz MS-29' },
  { port: 'zvezda-aft', craft: 'progress', name: 'Progress 95' },
  { port: 'poisk', craft: 'progress', name: 'Progress 96' },
  { port: 'rassvet', craft: 'progress', name: 'Progress 97' }
];

/** Docked mass of each kind of craft, kg. Representative: a ferry's mass changes through its stay. */
const CRAFT_KG: Record<VisitingCraft, number> = {
  'crew-dragon': 12_000, 'cargo-dragon': 12_000, cygnus: 7_000, 'cygnus-xl': 7_300, soyuz: 7_080, progress: 7_290
};

/** Stations along the module line, m: where Zarya and Zvezda start, their docking balls, and Harmony. */
const ZARYA_START = -4.61;
const ZVEZDA_START = ZARYA_START - 12.99;
const ZVEZDA_BALL_X = ZVEZDA_START - 1.25;
const ZARYA_BALL_X = ZARYA_START - 1.3;
const HARMONY_START = 2.75 + 8.5;
const HARMONY_X = HARMONY_START + 3.35;

/** Where each port's ring faces space, body frame, and the way a craft on it points. */
const PORTS: Record<IssPort, { originM: readonly [number, number, number]; direction: Heading }> = {
  'harmony-forward': { originM: [HARMONY_START + 6.7 + 2.96, 0, 0], direction: '+x' },
  'harmony-zenith': { originM: [HARMONY_X, 0, -MODULE_R - 0.25 - 2.96], direction: '-z' },
  'unity-nadir': { originM: [0, 0, MODULE_R + 0.3], direction: '+z' },
  rassvet: { originM: [ZARYA_BALL_X, 0, 1.3 + 6.0], direction: '+z' },
  poisk: { originM: [ZVEZDA_BALL_X, 0, -1.3 - 4.05], direction: '-z' },
  prichal: { originM: [ZVEZDA_BALL_X, 0, 1.3 + 13.12 + 3.7], direction: '+z' },
  'zvezda-aft': { originM: [ZVEZDA_START - 13.1, 0, 0], direction: '-x' }
};

function craftParts(craft: VisitingCraft, name: string): Part[] {
  switch (craft) {
    case 'crew-dragon':
    case 'cargo-dragon':
      return dragon(name);
    case 'cygnus':
      return cygnus(name, 6.39, CRAFT_KG.cygnus);
    case 'cygnus-xl':
      return cygnus(name, 7.89, CRAFT_KG['cygnus-xl']);
    case 'soyuz':
      return soyuz(name, CRAFT_KG.soyuz);
    case 'progress':
      return progress(name, CRAFT_KG.progress);
  }
}

/** A visiting craft as its own assembly at its port: attach one by listing it, detach it by leaving it out. */
export function dockedCraft(docked: Docked): Assembly {
  const port = PORTS[docked.port];
  return pointed(docked.name, port.originM, port.direction, craftParts(docked.craft, docked.name));
}

/** Mass of a set of visiting craft, kg. */
export function dockedMassKg(docked: readonly Docked[]): number {
  return docked.reduce((sum, entry) => sum + CRAFT_KG[entry.craft], 0);
}

// ── The arms ──────────────────────────────────────────────────────────────────

/** Canadarm2: 17.6 m (NASA: 57.7 ft), booms 0.35 m across, seven joints, 1,497 kg (published). */
const CANADARM2: ArmSpec = {
  boomM: 6.25, boomRadiusM: 0.175, jointRadiusM: 0.22, jointLengthM: 0.45, effectorRadiusM: 0.3, effectorLengthM: 1.0,
  pose: { shoulderYaw: 60, shoulderPitch: 65, elbow: -110, wristPitch: 25, wristYaw: 0 }
};
/** The European arm: 11.3 m, 630 kg, seven joints, the same at both ends (published). */
const EUROPEAN_ARM: ArmSpec = {
  boomM: 3.95, boomRadiusM: 0.125, jointRadiusM: 0.16, jointLengthM: 0.3, effectorRadiusM: 0.2, effectorLengthM: 0.6,
  pose: { shoulderYaw: 0, shoulderPitch: 0, elbow: -150, wristPitch: 0, wristYaw: 0 }
};
/** The Japanese main arm: 10 m, 780 kg, six joints (published). */
const KIBO_ARM: ArmSpec = {
  boomM: 3.35, boomRadiusM: 0.15, jointRadiusM: 0.15, jointLengthM: 0.3, effectorRadiusM: 0.24, effectorLengthM: 0.6,
  pose: { shoulderYaw: 0, shoulderPitch: 0, elbow: -100, wristPitch: 50, wristYaw: 0 }
};
/** One of Dextre's two arms: 3.51 m (published). */
const DEXTRE_ARM: ArmSpec = {
  boomM: 0.93, boomRadiusM: 0.08, jointRadiusM: 0.09, jointLengthM: 0.15, effectorRadiusM: 0.13, effectorLengthM: 0.45, baseEffector: false,
  pose: { shoulderYaw: 0, shoulderPitch: -35, elbow: 70, wristPitch: -20, wristYaw: 0 }
};

/**
 * Dextre, the two-armed handler, from the grapple fixture it stands on along
 * +X: 3.7 m tall, 2.37 m across the shoulders, arms of 3.51 m, 1,662 kg
 * (published: CSA for the sizes, NASA for the mass).
 */
function dextre(): Assembly {
  const side = (way: 1 | -1): Assembly => ({
    ...roboticArm(`Dextre ${way === 1 ? 'right' : 'left'} arm`, DEXTRE_ARM),
    originM: [2.75, way * 1.185, 0],
    // The arms reach out to one side of the body and toe in toward each other.
    mount: [{ axis: 'y', deg: 75 }, { axis: 'z', deg: way * -12 }]
  });
  return weighed({
    label: 'Dextre',
    originM: [0, 0, 0],
    parts: [
      cylinder('Dextre base effector', 'white-paint', 'x', [0.45, 0, 0], 0.9, 0.3),
      cylinder('Dextre body roll joint', 'bare-metal', 'x', [1.05, 0, 0], 0.3, 0.34),
      box('Dextre lower body', 'white-paint', [1.75, 0, 0], [1.1, 0.7, 0.8]),
      // Tool holsters either side and the platform it parks a spare on.
      box('Dextre tool holster', 'bare-metal', [1.6, 0.5, 0.1], [0.7, 0.3, 0.5]),
      box('Dextre tool holster', 'bare-metal', [1.6, -0.5, 0.1], [0.7, 0.3, 0.5]),
      box('Dextre stowage platform', 'bare-metal', [1.5, 0, 0.45], [0.9, 1.0, 0.1]),
      box('Dextre upper body', 'white-paint', [2.6, 0, 0], [0.6, 0.9, 0.7]),
      cylinder('Dextre shoulders', 'white-paint', 'y', [2.75, 0, 0], 2.37, 0.2),
      box('Dextre camera and lights', 'bare-metal', [2.75, 0, -0.45], [0.3, 1.2, 0.25], { fine: true }),
      cylinder('Dextre grapple fixture', 'bare-metal', 'x', [3.325, 0, 0], 0.75, 0.3)
    ],
    children: [side(1), side(-1)]
  }, 1_662);
}

// ── The pressurized modules ──────────────────────────────────────────────────

function russianSegment(): Assembly[] {
  const zaryaStart = ZARYA_START;
  const zvezdaStart = ZVEZDA_START;
  const ballX = ZVEZDA_BALL_X;
  const zaryaBallX = ZARYA_BALL_X;
  const zvezdaWing = panelWing('Zvezda array', 13.4, 2.84, 4, 1.0);
  const naukaWing = panelWing('Nauka array', 9.8, 3.0, 4, 1.0);
  return [
    // Zarya: 12.99 m by 4.1 m (published). Its own arrays are folded back to clear the radiators.
    pointed('Zarya', [zaryaStart, 0, 0], '-x', sharingMass([
      ...tksHull('Zarya', 12.99, 2.05, { noseBall: true }),
      cylinder('Zarya nadir port', 'ring', 'z', [1.3, 0, 1.15], 0.3, 0.75),
      panel('Zarya folded array', [6.8, 3.7, 0], 3.35, 3.4),
      panel('Zarya folded array', [6.8, -3.7, 0], 3.35, 3.4)
    ], 24_968)),
    // Zvezda: 13.1 m by 4.15 m, arrays spanning 29.7 m (published).
    pointed('Zvezda', [zvezdaStart, 0, 0], '-x', sharingMass([
      ...salyutCore('Zvezda', { sidePorts: ['+z', '-z'] }),
      cylinder('Zvezda antenna boom', 'bare-metal', 'z', [11.0, 0, -2.9], 1.7, 0.06),
      dish('Zvezda high-gain antenna', 'z', -1, [11.0, 0, -3.83], 0.6)
    ], 24_604 - 2 * 300), [
      trackingWing('Zvezda starboard array', [3.95, -1.4, 0], '-y', sharingMass(zvezdaWing, 300)),
      trackingWing('Zvezda port array', [3.95, 1.4, 0], '+y', sharingMass(zvezdaWing, 300))
    ]),
    // Poisk on Zvezda's upper port.
    pointed('Poisk', [ballX, 0, -1.3], '-z', sharingMass([
      ring('Poisk port', 0, 0.75, 0.2),
      cylinder('Poisk', 'white-paint', 'x', [2.025, 0, 0], 3.65, 1.275),
      ring('Poisk outer port', 3.85, 0.75, 0.2)
    ], 3_670)),
    // Nauka below: 13.12 m by 4.25 m, arrays spanning 23.9 m (published), with the node Prichal on its end.
    pointed('Nauka', [ballX, 0, 1.3], '+z', sharingMass([
      ...tksHull('Nauka', 13.12, 2.125),
      box('Nauka airlock and radiator', 'radiator', [6.0, 0, 2.2], [3.0, 2.2, 0.2], { densityFactor: 0.3 }),
      // The base point the European arm stands on.
      box('Nauka arm base point', 'bare-metal', [7.7, -2.2, 0], [0.5, 0.3, 0.5], { densityFactor: 0.3 })
    ], 24_200 - 2 * 250 - 630), [
      trackingWing('Nauka starboard array', [4.4, 2.1, 0], '+y', sharingMass(naukaWing, 250)),
      trackingWing('Nauka port array', [4.4, -2.1, 0], '-y', sharingMass(naukaWing, 250)),
      // The European Robotic Arm, folded at its elbow along the hull.
      { ...weighed(roboticArm('European Robotic Arm', EUROPEAN_ARM), 630), originM: [7.45, -2.5, 0], mount: [{ axis: 'z', deg: -8 }] }
    ]),
    pointed('Prichal', [ballX, 0, 1.3 + 13.12], '+z', sharingMass([
      ring('Prichal port', 0, 0.75, 0.2),
      sphere('Prichal', 'white-paint', [1.85, 0, 0], 1.65),
      ring('Prichal nadir port', 3.5, 0.75, 0.2),
      cylinder('Prichal side port', 'ring', 'y', [1.85, 1.7, 0], 0.3, 0.75),
      cylinder('Prichal side port', 'ring', 'y', [1.85, -1.7, 0], 0.3, 0.75),
      cylinder('Prichal side port', 'ring', 'z', [1.85, 0, 1.7], 0.3, 0.75),
      cylinder('Prichal side port', 'ring', 'z', [1.85, 0, -1.7], 0.3, 0.75)
    ], 3_890)),
    // Rassvet below Zarya: 6.0 m by 2.35 m (published).
    pointed('Rassvet', [zaryaBallX, 0, 1.3], '+z', sharingMass([
      ring('Rassvet port', 0, 0.75, 0.2),
      cylinder('Rassvet', 'white-paint', 'x', [3.0, 0, 0], 5.6, 1.175),
      ring('Rassvet outer port', 5.8, 0.75, 0.2),
      box('Rassvet stowed airlock', 'white-paint', [3.2, 0, 1.6], [2.0, 1.4, 0.9], { densityFactor: 0.3 })
    ], 5_075))
  ];
}

function usSegment(): { parts: Part[]; assemblies: Assembly[] } {
  const harmonyStart = HARMONY_START;
  const harmonyX = HARMONY_X;
  const pma = (label: string, massKg: number): Part[] => sharingMass([
    cylinder(label, 'dark', 'x', [0.93, 0, 0], 1.86, 0.95, { endRadiusM: 0.685 })
  ], massKg);
  const dockingAdapter = (label: string): Part[] => sharingMass([cylinder(label, 'ring', 'x', [1.86 + 0.55, 0, 0], 1.1, 0.8)], 526);
  const parts: Part[] = [
    // Along the flight direction: Unity 5.5 m, Destiny 8.5 m, Harmony 6.7 m, all 4.3 m across (published).
    ...from(-2.75, shell('Unity', 5.5, MODULE_R)),
    ...sidePort('Unity starboard port', 0, '+y', MODULE_R, MODULE_R + 0.25),
    ...sidePort('Unity port-side port', 0, '-y', MODULE_R, MODULE_R + 0.25),
    ...sidePort('Unity nadir port', 0, '+z', MODULE_R, MODULE_R + 0.3),
    ...from(2.75, shell('Destiny', 8.5, MODULE_R, { bands: [0.2, 0.4, 0.6, 0.8] })),
    cylinder('Destiny window', 'dark', 'z', [6.2, 0, MODULE_R], 0.1, 0.4, { massKg: 20 }),
    ...from(harmonyStart, shell('Harmony', 6.7, MODULE_R)),
    ...sidePort('Harmony starboard port', harmonyX, '+y', MODULE_R, MODULE_R + 0.25),
    ...sidePort('Harmony port-side port', harmonyX, '-y', MODULE_R, MODULE_R + 0.25),
    ...sidePort('Harmony zenith port', harmonyX, '-z', MODULE_R, MODULE_R + 0.25),
    ...sidePort('Harmony nadir port', harmonyX, '+z', MODULE_R, MODULE_R + 0.25),
    // Mating adapters: 1.86 m long, 1.9 m across narrowing to 1.37 m (published).
    ...from(harmonyStart + 6.7, [...pma('PMA-2', 1_376), ...dockingAdapter('docking adapter 2')]),
    cylinder('PMA-1', 'dark', 'x', [-2.75 - 0.93, 0, 0], 1.86, 0.685, { endRadiusM: 0.95, massKg: 1_589 }),
    ...z1Truss()
  ];
  const cupola = sharingMass([
    cylinder('Cupola', 'bare-metal', 'z', [4.9, 0, MODULE_R + 0.75], 1.5, 1.475, { endRadiusM: 1.0, sides: 6 }),
    cylinder('Cupola window', 'dark', 'z', [4.9, 0, MODULE_R + 1.52], 0.06, 0.8, { sides: 6 })
  ], 1_880);
  const assemblies: Assembly[] = [
    pointed('PMA-3', [harmonyX, 0, -MODULE_R - 0.25], '-z', [...pma('PMA-3', 1_183), ...dockingAdapter('docking adapter 3')]),
    // Columbus to starboard: 6.9 m by 4.5 m (published), payloads on its outer end.
    pointed('Columbus', [harmonyX, MODULE_R + 0.25, 0], '+y', [
      ...shell('Columbus', 6.9, 2.25, { bands: [0.33, 0.66] }),
      box('Columbus external payload', 'gold-foil', [6.3, 0, -2.6], [1.0, 1.2, 0.9], { massKg: 300 }),
      box('Columbus external payload', 'white-paint', [6.3, 0, 2.6], [1.0, 1.2, 0.9], { massKg: 300 })
    ]),
    // Kibo to port: laboratory 11.2 m by 4.4 m, logistics module 3.9 m, exposed facility 5.6 by 5 by 4 m (published).
    pointed('Kibo', [harmonyX, -MODULE_R - 0.25, 0], '-y', [
      ...shell('Kibo laboratory', 11.2, 2.2, { surface: 'white-paint', bands: [0.2, 0.4, 0.6, 0.8] }),
      cylinder('Kibo airlock', 'bare-metal', 'x', [11.5, 0, 0], 0.6, 1.0, { massKg: 150 }),
      box('Kibo exposed facility', 'bare-metal', [14.6, 0, 0.3], [5.6, 5.0, 1.0], { densityFactor: 0.3 }),
      ...[-1.9, 0, 1.9].flatMap((x) => [
        box('Kibo exposed payload', 'gold-foil', [14.6 + x, 1.7, -0.9], [1.0, 1.4, 1.4], { massKg: 400 }),
        box('Kibo exposed payload', 'white-paint', [14.6 + x, -1.7, -0.9], [1.0, 1.4, 1.4], { massKg: 400 })
      ])
    ], [
      pointed('Kibo logistics module', [2.6, 0, -2.2], '-z', shell('Kibo logistics module', 3.9, 2.2, { surface: 'white-paint', coneM: 0.3, bands: [0.5] })),
      // The Japanese main arm, reaching out over the exposed facility.
      { ...weighed(roboticArm('Kibo arm', KIBO_ARM), 780), originM: [10.6, 0.9, -2.2], mount: [{ axis: 'y', deg: 50 }] }
    ]),
    // Tranquility to port of Unity: 6.7 m by 4.3 m (published), with the Cupola, Leonardo, BEAM and Bishop.
    pointed('Tranquility', [0, -MODULE_R - 0.25, 0], '-y', [
      ...shell('Tranquility', 6.7, MODULE_R),
      ...cupola,
      ...sidePort('Tranquility forward port', 4.9, '+y', MODULE_R, MODULE_R + 0.25),
      ...sidePort('Tranquility aft port', 4.9, '-y', MODULE_R, MODULE_R + 0.25),
      cylinder('Bishop airlock', 'bare-metal', 'x', [6.7 + 0.9, 0, 0], 1.8, 1.0, { massKg: 1_059 })
    ], [
      pointed('Leonardo', [4.9, MODULE_R + 0.25, 0], '+y', shell('Leonardo', 6.67, 2.25, { bands: [0.3, 0.7] })),
      // BEAM: 4.01 m by 3.23 m (published), a white fabric shell.
      pointed('BEAM', [4.9, -MODULE_R - 0.25, 0], '-y', sharingMass(
        shell('BEAM', 4.01, 1.615, { surface: 'white-paint', coneM: 0.7, neckM: 1.0, bands: [] }), 1_413
      ))
    ]),
    // Quest to starboard of Unity: 5.5 m by 4.0 m (published), with its four gas tanks.
    pointed('Quest', [0, MODULE_R + 0.25, 0], '+y', sharingMass([
      ring('Quest berthing ring', 0, 1.25),
      cylinder('Quest equipment lock', 'silver-foil', 'x', [1.72, 0, 0], 3.0, 2.0),
      cylinder('Quest crew lock', 'white-paint', 'x', [4.36, 0, 0], 2.28, 1.0),
      ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([y, z]) => sphere('Quest gas tank', 'white-paint', [3.8, y * 1.25, z * 1.25], 0.5)),
      box('stowage platform 2', 'bare-metal', [4.2, 0, -2.0], [2.6, 4.3, 0.3], { densityFactor: 0.3 })
    ], 9_923))
  ];
  return { parts, assemblies };
}

/** NASA's figure for the station, kg, taken as the station with the craft of December 2026 docked. */
const ISS_REFERENCE_KG = 419_725;

/**
 * The station with a set of visiting craft. Each craft is an assembly of its
 * own at its port, so a different line-up is a different list; the mass is
 * the station's own plus what is docked.
 */
export function internationalSpaceStation(docked: readonly Docked[] = ISS_DOCKED_DECEMBER_2026): SpacecraftModel {
  const us = usSegment();
  // Canadarm2 stands on a grapple fixture of the mobile base, reaching up and out over the truss; Dextre stands on another.
  const canadarm: Assembly = {
    ...weighed(roboticArm('Canadarm2', CANADARM2), 1_497),
    originM: [MOBILE_BASE_DECK_X + 0.9, MOBILE_BASE_Y + 1.9, TRUSS_Z - 1.45]
  };
  const handler: Assembly = { ...dextre(), originM: [MOBILE_BASE_DECK_X + 0.9, MOBILE_BASE_Y - 1.9, TRUSS_Z + 1.45] };
  const names = docked.map((entry) => entry.name);
  return {
    id: 'iss',
    name: 'International Space Station',
    kind: 'station',
    massKg: ISS_REFERENCE_KG - dockedMassKg(ISS_DOCKED_DECEMBER_2026) + dockedMassKg(docked),
    massBasis: `on orbit, with ${names.length === 0 ? 'no craft docked' : names.join(', ')} (NASA's 419,725 kg taken with the six craft of December 2026)`,
    sources: ISS_SOURCES,
    assumptions: 'Published: 109 m across the arrays end to end and 73 m along a pair of wings; the length, diameter '
      + 'and mass of each module and truss segment; the truss as a hexagonal lattice with its rails on the forward '
      + 'face; alpha joints 3.2 m across with twelve bearings and two drives; wings of 35 by 12 m with 82 panels to a '
      + 'blanket, standing on gimbals at the outboard end of each equipment assembly; roll-out arrays of 19 by 6 m; '
      + 'three radiators of eight panels a side, 23.3 by 3.4 m each; Canadarm2 17.6 m, Dextre 3.7 m, the European arm '
      + '11.3 m, the Japanese arm 10 m; which craft are docked at which port. Representative: the depth and height '
      + 'of the truss section, where equipment sits on it, cone and port positions, the pose of the arms, the long '
      + 'spacers drawn 6.2 m (published 8.5 m) so that the wings span 109 m. Masses with no published figure, and '
      + 'the outfitting of the US, European and Japanese modules, are shares of what is left of the published total.',
    attitude: 'nadir',
    feathersInShadow: true,
    cd: 2.2,
    cr: 1.3,
    parts: [...us.parts, ...fixedTruss()],
    joints: [],
    assemblies: [
      ...us.assemblies,
      ...russianSegment(),
      ...docked.map(dockedCraft),
      outboardTruss(1), outboardTruss(-1),
      heatRejectionRadiator(1), heatRejectionRadiator(-1),
      canadarm, handler
    ],
    distant: internationalSpaceStationFromAfar()
  };
}
