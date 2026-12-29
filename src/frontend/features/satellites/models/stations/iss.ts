import { assembly, box, cylinder, dish, moved, pointed, sharingMass, sphere, truss } from '../partBuilders';
import type { Assembly, Part, SpacecraftModel } from '../spacecraftModel';
import { arm, from, panel, panelWing, progress, ring, salyutCore, shell, sidePort, soyuz, tksHull, trackingWing } from './common';

/**
 * The International Space Station as it flew at the end of 2026: every
 * pressurized module, the full truss, eight array wings on their alpha and
 * beta joints with the roll-out arrays in front of them, the radiators, the
 * arms and five visiting craft.
 *
 * Body frame: +X forward, +Y starboard, +Z toward the Earth. The module line
 * runs along X through the origin, which is the centre of Unity; the truss
 * lies along Y above it.
 *
 * Published figures (module lengths, diameters and masses, truss segment
 * lengths and masses, wing, radiator and arm sizes) are from the pages in
 * `ISS_SOURCES`, read 2026-12-26. Cone lengths, exactly where on a module a
 * port or an antenna sits, the sizes of equipment boxes and the pose of the
 * arms are representative.
 */

export const ISS_SOURCES = [
  'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/',
  'https://www.nasa.gov/wp-content/uploads/2022/06/508318main_iss_ref_guide_nov2010.pdf',
  'https://en.wikipedia.org/wiki/Integrated_Truss_Structure',
  'https://en.wikipedia.org/wiki/Electrical_system_of_the_International_Space_Station',
  'https://www.nasa.gov/wp-content/uploads/2021/02/473486main_iss_atcs_overview.pdf',
  'https://ntrs.nasa.gov/archive/nasa/casi.ntrs.nasa.gov/20100021932.pdf',
  'https://nescacademy.nasa.gov/flightsim/2015/bodies'
] as const;

/** Where the truss runs: over Destiny, above the module line. */
const TRUSS_X = 7;
const TRUSS_Z = -4.9;
/** Half-width of a truss segment, m: 4.6 m across. */
const TRUSS_R = 2.3;
/** From the centre of a six-sided segment to its flat faces. */
const TRUSS_FLAT = TRUSS_R * Math.cos(Math.PI / 6);
/** Radius of the US, European and Japanese modules that are 4.3 m across. */
const MODULE_R = 2.15;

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
      { ...panel('roll-out array blanket', [9.15, 0, 0], 18.3, 6.0), areaFactor: 0 },
      box('roll-out array tip beam', 'bare-metal', [18.375, 0, 0], [0.15, 6.2, 0.15])
    ], 280), { drive: { kind: 'extend', axis: 'x', from: 0.55, to: 1 } })]
  });
}

/**
 * One of the eight original wings, written along +X from the centre of the
 * truss: a mast canister, then a lattice mast 32 m long with a blanket either
 * side, 35 m by 11.6 m in all (published: 35 m by 12 m, 1,088 kg). The whole
 * wing turns about its mast (the beta joint).
 */
function arrayWing(label: string, yM: number, direction: '+z' | '-z'): Assembly {
  const segments = 8;
  const gap = 0.09;
  const mastM = 31.8;
  const each = (mastM - gap * (segments - 1)) / segments;
  const blankets: Part[] = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < segments; i += 1) {
      blankets.push(panel(`${label} blanket`, [i * (each + gap) + each / 2, side * 3.5, 0.02], each, 4.6));
    }
    // The amber backing shows between the cell panels and from behind.
    blankets.push({ ...panel(`${label} blanket backing`, [mastM / 2, side * 3.5, -0.01], mastM, 4.6, 'array-back'), areaFactor: 0 });
  }
  const drawnOut = sharingMass([
    truss(`${label} mast`, 'x', [mastM / 2, 0, 0], mastM, [0.8, 0.8], 2.9),
    ...blankets,
    box(`${label} tip beam`, 'bare-metal', [mastM + 0.025, 0, 0], [0.15, 11.6, 0.15])
  ], 800);
  const root = sharingMass([
    cylinder(`${label} gimbal`, 'bare-metal', 'x', [1.05, 0, 0], 2.1, 0.45),
    cylinder(`${label} mast canister`, 'gold-foil', 'x', [3.2, 0, 0], 2.2, 0.6),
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

/** A radiator of flat panels running out along -X from the origin, in the plane of X and Y. */
function radiatorPanels(label: string, panels: number, panelXM: number, widthYM: number, yM = 0): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < panels; i += 1) {
    // Alternate panels sit a hand's width high and low, as the folds of the deployed stack do.
    parts.push(box(label, 'radiator', [-(i + 0.5) * panelXM, yM, i % 2 === 0 ? 0.04 : -0.04], [panelXM - 0.04, widthYM, 0.06], { densityFactor: 0.4 }));
  }
  parts.push(box(`${label} spine`, 'bare-metal', [-(panels * panelXM) / 2, yM, 0], [panels * panelXM, 0.12, 0.1]));
  return parts;
}

/**
 * Everything outboard of an alpha joint, which turns it once an orbit: the
 * segment that carries the first pair of wings, a short spacer, a long spacer
 * and the outer segment with the second pair. `side` is +1 to starboard.
 */
function outboardTruss(side: 1 | -1): Assembly {
  const name = side === 1 ? 'S' : 'P';
  const y = (value: number): number => side * value;
  const equipmentBoxes = (segment: string, yCentre: number): Part[] => [-1, 1].flatMap((face) => [-1.6, 0, 1.6].map((offset) => (
    box(`${segment} battery`, 'white-paint', [face * 2.25, y(yCentre + offset), 0.9], [0.5, 1.0, 1.0])
  )));
  const inner = sharingMass([
    box(`${name}4 segment`, 'truss', [0, y(3.75), 0], [4.2, 7.5, 4.2], { densityFactor: 0.2 }),
    ...equipmentBoxes(`${name}4`, 3.75)
  ], 5_907);
  const spacer = [truss(`${name}5 spacer`, 'y', [0, y(9.2), 0], 3.4, [4.0, 4.0], 1.7, { massKg: side === 1 ? 1_818 : 1_864, memberM: 0.1 })];
  const outer = sharingMass([
    truss(`${name}6 long spacer`, 'y', [0, y(13.4), 0], 5.0, [4.0, 4.0], 1.67, { memberM: 0.1 }),
    box(`${name}6 segment`, 'truss', [0, y(19.55), 0], [4.2, 7.3, 4.2], { densityFactor: 0.2 }),
    ...equipmentBoxes(`${name}6`, 19.55)
  ], 12_907);
  const coolers = [3.2, 18.4].flatMap((yCentre, index) => sharingMass(
    moved(radiatorPanels(`${name}${index === 0 ? 4 : 6} array radiator`, 7, 1.94, 3.12), [-2.1, y(yCentre), 0]), 741
  ));
  return {
    label: `${name === 'S' ? 'starboard' : 'port'} alpha joint`,
    originM: [TRUSS_X, y(28.0), TRUSS_Z],
    drive: { kind: 'sun', axis: 'y', normal: 'x' },
    parts: [...inner, ...spacer, ...outer, ...coolers],
    children: [
      arrayWing(`${name}4 upper wing`, y(5.0), '-z'), arrayWing(`${name}4 lower wing`, y(5.0), '+z'),
      arrayWing(`${name}6 upper wing`, y(20.7), '-z'), arrayWing(`${name}6 lower wing`, y(20.7), '+z')
    ]
  };
}

/** The three big radiators on a rotating beam under each inner truss segment: 23.3 m by 3.4 m each (published). */
function heatRejectionRadiator(side: 1 | -1): Assembly {
  const name = side === 1 ? 'S1' : 'P1';
  const units = [-3.6, 0, 3.6].flatMap((offset) => sharingMass(radiatorPanels(`${name} radiator`, 8, 2.9, 3.4, offset), 1_120));
  return {
    label: `${name} radiator beam`,
    originM: [TRUSS_X - TRUSS_R, side * 13.55, TRUSS_Z + 0.4],
    // Keeps the panels edge-on to the Sun.
    drive: { kind: 'edge-on', axis: 'y', normal: 'z' },
    parts: [
      ...sharingMass([box(`${name} radiator beam`, 'bare-metal', [-0.15, 0, 0], [0.5, 11.2, 0.5])], 500),
      ...moved(units, [-0.4, 0, 0])
    ]
  };
}

// ── The fixed truss and what rides on it ─────────────────────────────────────

function fixedTruss(): Part[] {
  const segment = (label: string, yCentre: number, length: number, massKg: number): Part => (
    // Six-sided, a flat face up and a flat face down.
    cylinder(label, 'truss', 'y', [TRUSS_X, yCentre, TRUSS_Z], length, TRUSS_R, { sides: 6, phaseDeg: 30, massKg })
  );
  const parts: Part[] = [
    segment('S0 truss', 0, 13.4, 13_971),
    segment('S1 truss', 13.55, 13.7, 12_500),
    segment('P1 truss', -13.55, 13.7, 12_380),
    segment('S3 truss', 23.8, 6.8, 5_900),
    segment('P3 truss', -23.8, 6.8, 5_900),
    cylinder('starboard alpha joint ring', 'ring', 'y', [TRUSS_X, 27.6, TRUSS_Z], 0.8, 1.7, { massKg: 1_100 }),
    cylinder('port alpha joint ring', 'ring', 'y', [TRUSS_X, -27.6, TRUSS_Z], 0.8, 1.7, { massKg: 1_100 })
  ];
  // Four struts carry S0 on Destiny.
  for (const x of [-1.6, 1.6]) {
    for (const y of [-1.2, 1.2]) {
      parts.push(box('S0 strut', 'bare-metal', [TRUSS_X + x, y, (-MODULE_R + TRUSS_Z + TRUSS_FLAT) / 2], [0.25, 0.25, -TRUSS_Z - TRUSS_FLAT - MODULE_R + 0.2], { massKg: 40 }));
    }
  }
  // The rails of the mobile transporter along the forward face.
  for (const z of [-1.3, 1.3]) {
    parts.push(box('transporter rail', 'bare-metal', [TRUSS_X + 2.05, 0, TRUSS_Z + z], [0.15, 54, 0.15], { massKg: 300 }));
  }
  parts.push(...sharingMass([
    box('mobile base', 'white-paint', [TRUSS_X + 2.55, -4, TRUSS_Z], [0.9, 3.4, 3.8]),
    box('special purpose manipulator', 'white-paint', [TRUSS_X + 3.6, -5, TRUSS_Z - 0.6], [1.2, 0.9, 3.5])
  ], 3_100));
  // External stowage: two carriers each on S3 and P3, and the cosmic-ray spectrometer on S3.
  const carrier = (label: string, yCentre: number, up: 1 | -1): Part[] => sharingMass([
    box(label, 'bare-metal', [TRUSS_X, yCentre, TRUSS_Z + up * (TRUSS_FLAT + 0.2)], [4.3, 4.9, 0.4]),
    box(`${label} cargo`, 'white-paint', [TRUSS_X - 1.0, yCentre - 1.2, TRUSS_Z + up * (TRUSS_FLAT + 1.0)], [1.6, 1.6, 1.2]),
    box(`${label} cargo`, 'gold-foil', [TRUSS_X + 1.0, yCentre + 1.0, TRUSS_Z + up * (TRUSS_FLAT + 0.9)], [1.4, 2.0, 1.0]),
    box(`${label} cargo`, 'white-paint', [TRUSS_X + 1.1, yCentre - 1.3, TRUSS_Z + up * (TRUSS_FLAT + 0.8)], [1.2, 1.2, 0.8])
  ], 5_000);
  parts.push(
    ...carrier('logistics carrier 1', -24.6, 1), ...carrier('logistics carrier 3', -24.6, -1),
    ...carrier('logistics carrier 4', 24.6, 1),
    ...sharingMass([
      box('logistics carrier 2', 'bare-metal', [TRUSS_X, 25.3, TRUSS_Z - TRUSS_FLAT - 0.2], [4.3, 3.2, 0.4]),
      box('logistics carrier 2 cargo', 'white-paint', [TRUSS_X, 25.3, TRUSS_Z - TRUSS_FLAT - 0.9], [2.0, 2.0, 1.0])
    ], 4_000),
    ...sharingMass([
      box('Alpha Magnetic Spectrometer', 'silver-foil', [TRUSS_X, 22.0, TRUSS_Z - TRUSS_FLAT - 1.5], [3.2, 3.0, 3.0]),
      cylinder('Alpha Magnetic Spectrometer magnet', 'white-paint', 'z', [TRUSS_X, 22.0, TRUSS_Z - TRUSS_FLAT - 3.4], 0.8, 1.3),
      box('Alpha Magnetic Spectrometer radiator', 'radiator', [TRUSS_X, 20.46, TRUSS_Z - TRUSS_FLAT - 2.0], [3.6, 0.08, 2.6]),
      box('Alpha Magnetic Spectrometer radiator', 'radiator', [TRUSS_X, 23.54, TRUSS_Z - TRUSS_FLAT - 2.0], [3.6, 0.08, 2.6])
    ], 7_500)
  );
  return parts;
}

/** Z1 on top of Unity: the four control moment gyros and the Ku-band dish. */
function z1Truss(): Part[] {
  const top = -MODULE_R - 4.6;
  return sharingMass([
    box('Z1 truss', 'truss', [0, 0, -MODULE_R - 2.3], [4.2, 4.2, 4.6], { densityFactor: 0.3 }),
    ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => (
      sphere('control moment gyro', 'bare-metal', [x * 1.3, y * 1.3, top + 0.3], 0.75, { massKg: 272 })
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

/** Cygnus from its berthing ring: 6.39 m by 3.07 m (published), with its two round arrays. */
function cygnus(): Part[] {
  return sharingMass([
    ring('Cygnus berthing ring', 0, 1.25, 0.25),
    cylinder('Cygnus cargo module', 'silver-foil', 'x', [0.55, 0, 0], 0.6, 1.25, { endRadiusM: 1.535 }),
    cylinder('Cygnus cargo module', 'silver-foil', 'x', [2.85, 0, 0], 4.0, 1.535),
    cylinder('Cygnus service module', 'gold-foil', 'x', [5.6, 0, 0], 1.5, 1.6),
    cylinder('Cygnus engine', 'dark', 'x', [6.37, 0, 0], 0.04, 0.4),
    box('Cygnus array arm', 'bare-metal', [5.6, 2.3, 0], [0.1, 1.5, 0.1]),
    box('Cygnus array arm', 'bare-metal', [5.6, -2.3, 0], [0.1, 1.5, 0.1]),
    cylinder('Cygnus array', 'solar-cell', 'z', [5.6, 4.85, 0], 0.03, 1.85, { sides: 10, densityFactor: 0.5 }),
    cylinder('Cygnus array', 'solar-cell', 'z', [5.6, -4.85, 0], 0.03, 1.85, { sides: 10, densityFactor: 0.5 })
  ], 7_000);
}

// ── The pressurized modules ──────────────────────────────────────────────────

function russianSegment(): Assembly[] {
  const zaryaStart = -4.61;
  const zvezdaStart = zaryaStart - 12.99;
  const ballX = zvezdaStart - 1.25;
  const zaryaBallX = zaryaStart - 1.3;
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
    // Poisk on Zvezda's upper port, with a Progress on it.
    pointed('Poisk', [ballX, 0, -1.3], '-z', sharingMass([
      ring('Poisk port', 0, 0.75, 0.2),
      cylinder('Poisk', 'white-paint', 'x', [2.025, 0, 0], 3.65, 1.275),
      ring('Poisk outer port', 3.85, 0.75, 0.2)
    ], 3_670)),
    pointed('Progress at Poisk', [ballX, 0, -1.3 - 4.05], '-z', progress('Progress')),
    // Nauka below: 13.12 m by 4.25 m, arrays spanning 23.9 m (published), with the node Prichal on its end.
    pointed('Nauka', [ballX, 0, 1.3], '+z', sharingMass([
      ...tksHull('Nauka', 13.12, 2.125),
      box('Nauka airlock and radiator', 'radiator', [6.0, 0, 2.2], [3.0, 2.2, 0.2], { densityFactor: 0.3 })
    ], 24_200 - 2 * 250 - 630), [
      trackingWing('Nauka starboard array', [4.4, 2.1, 0], '+y', sharingMass(naukaWing, 250)),
      trackingWing('Nauka port array', [4.4, -2.1, 0], '-y', sharingMass(naukaWing, 250)),
      // The European Robotic Arm: 11.3 m long (published), folded at its elbow along the hull.
      {
        ...arm('European Robotic Arm', 5.4, 0.13, -150), originM: [8.0, -2.3, 0], mount: [{ axis: 'z', deg: -8 }]
      }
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
    // Rassvet below Zarya: 6.0 m by 2.35 m (published), with a Soyuz on it.
    pointed('Rassvet', [zaryaBallX, 0, 1.3], '+z', sharingMass([
      ring('Rassvet port', 0, 0.75, 0.2),
      cylinder('Rassvet', 'white-paint', 'x', [3.0, 0, 0], 5.6, 1.175),
      ring('Rassvet outer port', 5.8, 0.75, 0.2),
      box('Rassvet stowed airlock', 'white-paint', [3.2, 0, 1.6], [2.0, 1.4, 0.9], { densityFactor: 0.3 })
    ], 5_075)),
    pointed('Soyuz at Rassvet', [zaryaBallX, 0, 1.3 + 6.0], '+z', soyuz('Soyuz')),
    pointed('Progress at Zvezda', [zvezdaStart - 13.1, 0, 0], '-x', progress('Progress'))
  ];
}

function usSegment(): { parts: Part[]; assemblies: Assembly[] } {
  const harmonyStart = 2.75 + 8.5;
  const harmonyX = harmonyStart + 3.35;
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
    pointed('Crew Dragon', [harmonyStart + 6.7 + 2.96, 0, 0], '+x', dragon('Crew Dragon')),
    pointed('PMA-3', [harmonyX, 0, -MODULE_R - 0.25], '-z', [...pma('PMA-3', 1_183), ...dockingAdapter('docking adapter 3')]),
    pointed('Cygnus', [0, 0, MODULE_R + 0.3], '+z', cygnus()),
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
      // The Japanese arm: 10 m long (published).
      { ...arm('Kibo arm', 4.9, 0.14, 95), originM: [10.6, 0.9, -2.2], mount: [{ axis: 'y', deg: 50 }] }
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

export function internationalSpaceStation(): SpacecraftModel {
  const us = usSegment();
  // Canadarm2 on the mobile base: 17.6 m long and 0.35 m across (published), reaching forward and up.
  const canadarm: Assembly = {
    ...arm('Canadarm2', 7.6, 0.175, -105), originM: [TRUSS_X + 3.0, -3.0, TRUSS_Z - 1.0],
    mount: [{ axis: 'y', deg: 55 }, { axis: 'z', deg: 20 }]
  };
  return {
    id: 'iss',
    name: 'International Space Station',
    kind: 'station',
    massKg: 419_725,
    massBasis: 'on orbit, with the five visiting craft drawn (NASA)',
    sources: ISS_SOURCES,
    assumptions: 'Published: 109 m end to end and 73 m across the arrays; the length, diameter and mass of each '
      + 'module and truss segment; wings of 35 by 12 m, roll-out arrays of 19 by 6 m, radiators of 23.3 by 3.4 m; '
      + 'Canadarm2 17.6 m. Representative: cone and port positions, equipment boxes, the pose of the arms, which '
      + 'craft are docked where. Masses with no published figure, and the outfitting of the US, European and '
      + 'Japanese modules, are shares of what is left of the published total.',
    attitude: 'nadir',
    feathersInShadow: true,
    cd: 2.2,
    cr: 1.3,
    parts: [...us.parts, ...fixedTruss()],
    joints: [],
    assemblies: [
      ...us.assemblies,
      ...russianSegment(),
      outboardTruss(1), outboardTruss(-1),
      heatRejectionRadiator(1), heatRejectionRadiator(-1),
      { ...canadarm, parts: sharingMass(canadarm.parts, 900), children: canadarm.children?.map((child) => ({ ...child, parts: sharingMass(child.parts, 900) })) }
    ]
  };
}
