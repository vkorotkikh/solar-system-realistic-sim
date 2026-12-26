import type { ReadonlyVec3, Vec3 } from '../../physics/vec';
import { axisRotation, rotate } from '../assembly';
import { grouped, inside, insideAssembly, pipe, reactionWheel, starTracker, withMassBudget, type FittedWheel } from '../kit';
import { PANEL_DENSITY, assembly, box, cylinder, dish, latticeGirder, loft, polygon, revolve, rod } from '../partBuilders';
import type { Assembly, LoftPart, Part, PartGroup, Point2, SpacecraftModel, Surface } from '../spacecraftModel';

/**
 * The Hubble Space Telescope, built down to what is inside it: the light
 * shield, forward shell, equipment section doors and aft shroud as shells
 * that can be left off, and within them the optical telescope (primary and
 * secondary mirrors, main ring, metering truss, the three baffles), the
 * instruments behind the primary in their frame, and the twelve bays of the
 * equipment section with the batteries and the four reaction wheels.
 *
 * Body frame: +X along the line of sight (Hubble's V1), +Y along the wings'
 * masts (V2), +Z toward one high-gain antenna (V3).
 *
 * Published (`HUBBLE_SOURCES`, read 2026-12-26): 13.2 m long and 4.3 m across
 * the aft end; 11,110 kg at launch. Light shield 4.00 m long and 3.05 m
 * across; forward shell 3.96 m and 3.08 m; equipment section 1.56 m long,
 * 4.27 m outside and 3.06 m inside; aft shroud 3.5 m and 4.27 m. A 2.4 m
 * primary mirror of 818 kg with a 0.6 m hole, and a 0.3 m secondary 4.907 m
 * in front of it, on a graphite-epoxy truss of 48 tubes and three rings,
 * 4.9 m long and 2.7 m across; a titanium main ring 2.9 m across, 0.38 m
 * deep and 544 kg; a main baffle of 2.7 by 4.8 m, a central baffle of 3 m
 * through the hole and a conical one on the secondary; a focal plane
 * structure of 2.1 by 3.04 m behind the ring, with the focus 1.5 m behind
 * the primary. Ten equipment bays and two trunnion bays, the trunnion bays
 * between 10 and 1 and between 4 and 5: computer in bay 1, batteries in 2
 * and 3, power control in 4, communications in 5, reaction wheels in 6 and
 * 9, mechanism control in 7, pointing electronics in 8, instrument data
 * handling in 10; nine more bays on the forward shell for the telescope's
 * own electronics. Four wheels of 59 cm and 45 kg, two to a bay, their axes
 * 20° off the plane across the line of sight, the two bays a quarter turn
 * apart. Four magnetic torquer bars of 2.5 m and 45 kg round the forward
 * shell, a quarter turn apart; two magnetometers at the front of the light
 * shield; five coarse Sun sensors on the light shield and the aft shroud.
 * Three fine guidance sensors of 0.5 by 1 by 1.6 m and 220 kg and one
 * instrument in the radial bays; four instruments of 0.9 by 0.9 by 2.2 m in
 * the axial bays, two of them 397 and 374 kg. Three rate sensor units and
 * three fixed-head star trackers on the -V3 side of the aft shroud. Two
 * wings of 7.1 by 2.6 m and 290 kg, of four panels each; two dishes of 1.3 m
 * on masts on +V3 and -V3; low-gain antennas on the light shield and the
 * aft bulkhead; six batteries in two modules of three; an aperture door of
 * 3 m that opens to 105°; two grapple fixtures beside the antenna drives.
 * No propulsion.
 *
 * Representative: which way round the bays are numbered, how the bays'
 * boxes are sized and placed, where in their bays the wheels sit, the
 * instruments' order round the axis and the masses of three of them, the
 * wings' and dishes' mast lengths, the radiators on the aft shroud, the
 * baffle vanes, the handrails, the trunnions' and Sun sensors' places, and
 * each subsystem's share of the published mass. The main baffle is drawn
 * 0.1 m narrower than published so that it sits inside the truss. The
 * shells' wall thicknesses are set so that the moments of inertia land near
 * the mass properties report that followed the 2002 servicing mission
 * (37,058, 86,955 and 93,524 kg m² about V1, V2 and V3, with the wings a
 * quarter turn from where this model rests them): the model comes within
 * 2 % of each.
 */

export const HUBBLE_SOURCES = [
  'https://esahubble.org/about/general/fact_sheet/',
  'https://science.nasa.gov/mission/hubble/observatory/design/',
  'https://www.nasa.gov/pdf/327688main_09_SM4_Media_Guide_rev1.pdf',
  'https://lhea.gsfc.nasa.gov/archive/sm3b/art/pdf/media-guide/sec5.pdf',
  'https://arxiv.org/pdf/1203.0002',
  'https://ntrs.nasa.gov/api/citations/20160013581/downloads/20160013581.pdf',
  'https://ntrs.nasa.gov/api/citations/19870020440/downloads/19870020440.pdf',
  'https://ntrs.nasa.gov/api/citations/20080023343/downloads/20080023343.pdf',
  'https://ntrs.nasa.gov/api/citations/20070032890/downloads/20070032890.pdf',
  'https://science.nasa.gov/mission/hubble/observatory/design/electrical-power/'
] as const;

/** Stations along the line of sight, m: the aft bulkhead, the three joints between sections, and the rim of the light shield. */
const AFT = -6.6;
const SHROUD_END = AFT + 3.5;
const BAYS_END = SHROUD_END + 1.56;
const SHELL_END = BAYS_END + 3.96;
const RIM = SHELL_END + 4.0;
/** Outside radii of the sections. */
const WIDE = 2.135;
const SHELL = 1.54;
const SHIELD = 1.525;
/** Inside radius of the equipment section's barrel. */
const BARREL = 1.53;
/** Where the front face of the primary mirror sits, and the middle of the equipment section. */
const PRIMARY = -2.3;
const BAYS = (SHROUD_END + BAYS_END) / 2;

export const HUBBLE_BUDGET_KG: Readonly<Record<PartGroup, number>> = {
  structure: 3_400, propulsion: 0, attitude: 1_200, power: 1_250, thermal: 120, payload: 4_170, communications: 250, avionics: 720
};

const DEG = Math.PI / 180;

/** A direction or a point written with +Z pointing out from the line of sight, turned `clockDeg` round it into the body frame. */
function atClock(clockDeg: number, v: ReadonlyVec3): Vec3 {
  return rotate(axisRotation('x', clockDeg * DEG), v);
}

/**
 * A box turned `clockDeg` round the line of sight: its centre and size are
 * written along the line of sight, across, and out from it.
 */
function turned(
  label: string, surface: Surface, clockDeg: number, centreM: ReadonlyVec3, sizeM: ReadonlyVec3,
  extra: Partial<Omit<LoftPart, 'shape' | 'label' | 'surface' | 'centreM' | 'axis' | 'sections'>> = {}
): LoftPart {
  const corner = (across: number, out: number): Point2 => {
    const at = atClock(clockDeg, [0, centreM[1] + across, centreM[2] + out]);
    return [at[1], at[2]];
  };
  const [w, h] = [sizeM[1] / 2, sizeM[2] / 2];
  const outline = [corner(w, h), corner(-w, h), corner(-w, -h), corner(w, -h)];
  return loft(label, surface, 'x', [centreM[0], 0, 0], [{ atM: -sizeM[0] / 2, outline }, { atM: sizeM[0] / 2, outline }], extra);
}

/** A panel of a round shell, `arcDeg` wide in flat strips of ten degrees, its outer corners at `radiusM`. */
function shellPanel(
  label: string, surface: Surface, clockDeg: number, arcDeg: number, x: number, lengthM: number, radiusM: number,
  extra: Partial<Omit<LoftPart, 'shape' | 'label' | 'surface' | 'centreM' | 'axis' | 'sections'>> = {}
): LoftPart[] {
  const strips = Math.round(arcDeg / 10);
  const face = radiusM * Math.cos(5 * DEG);
  return Array.from({ length: strips }, (_, k) => (
    turned(label, surface, clockDeg + (k - (strips - 1) / 2) * 10, [x, 0, face - 0.012], [lengthM, 2 * radiusM * Math.sin(5 * DEG), 0.024], extra)
  ));
}

/** A thin band round the outside of a shell. Left off with the hull. */
function band(label: string, x: number, radiusM: number): Part {
  return revolve(label, 'bare-metal', 'x', [x - 0.03, 0, 0], [[0, radiusM], [0, radiusM + 0.012], [0.06, radiusM + 0.012], [0.06, radiusM], [0, radiusM]], {
    skin: true, sides: 36, group: 'structure', densityFactor: 0.3
  });
}

/** The shells: left off when the hull is opened. Thin honeycomb under silvered blanket. */
function shells(): Part[] {
  const shell = { skin: true, shellM: 0.012, sides: 36, group: 'structure' as const };
  const disc = { skin: true, sides: 36, group: 'structure' as const, densityFactor: 0.2 };
  return [
    revolve('aft shroud', 'silver-foil', 'x', [AFT, 0, 0], [[0, WIDE], [SHROUD_END - AFT, WIDE]], shell),
    revolve('aft bulkhead', 'silver-foil', 'x', [AFT, 0, 0], [[0, 0], [0, WIDE], [0.04, WIDE], [0.04, 0]], disc),
    revolve('equipment section forward bulkhead', 'silver-foil', 'x', [BAYS_END - 0.03, 0, 0], [[0, SHELL], [0, WIDE], [0.03, WIDE], [0.03, SHELL], [0, SHELL]], disc),
    revolve('forward shell', 'silver-foil', 'x', [BAYS_END, 0, 0], [[0, SHELL], [SHELL_END - BAYS_END, SHELL]], shell),
    // The light shield is the lightest of the shells: thin sheet, with nothing hung on it but its vanes.
    revolve('light shield', 'silver-foil', 'x', [SHELL_END, 0, 0], [[0, SHIELD], [RIM - SHELL_END, SHIELD]], { ...shell, shellM: 0.007 }),
    // The stiffening bands that show on the outside of the tube.
    ...[0.9, 1.9, 2.9].map((x) => band('light shield band', SHELL_END + x, SHIELD)),
    ...[1.0, 2.0, 3.0].map((x) => band('forward shell band', BAYS_END + x, SHELL)),
    band('shell joint band', SHELL_END, SHELL + 0.01),
    // The doors the crews changed the instruments through, either side of the aft shroud, and the smaller ones over the radial bays.
    ...shellPanel('axial instrument door', 'silver-foil', 90, 60, AFT + 1.45, 2.3, WIDE + 0.014, { skin: true, group: 'structure', densityFactor: 0.3 }),
    ...shellPanel('axial instrument door', 'silver-foil', 270, 60, AFT + 1.45, 2.3, WIDE + 0.014, { skin: true, group: 'structure', densityFactor: 0.3 }),
    ...[0, 90, 270].flatMap((clock) => (
      shellPanel('guidance sensor door', 'silver-foil', clock, 30, PRIMARY - 0.95, 0.62, WIDE + 0.014, { skin: true, group: 'structure', densityFactor: 0.3 })
    ))
  ];
}

/** What carries the load: the equipment section's barrel and frames, the joints between shells, the trunnions, the crew's rails. */
function structure(): Part[] {
  const ring = (label: string, x: number, inner: number, outer: number, long: number, surface: Surface = 'bare-metal'): Part => (
    revolve(label, surface, 'x', [x, 0, 0], [[0, inner], [0, outer], [long, outer], [long, inner], [0, inner]], { sides: 36 })
  );
  const rail = (clock: number, radius: number, from: number, to: number): Part => {
    const out = atClock(clock, [0, 0, radius + 0.07]);
    return rod('handrail', 'gold-foil', [from, out[1], out[2]], [to, out[1], out[2]], 0.016, { fine: true, sides: 6 });
  };
  return [
    revolve('equipment section barrel', 'composite', 'x', [SHROUD_END, 0, 0], [[0, BARREL], [BAYS_END - SHROUD_END, BARREL]], { shellM: 0.01, sides: 36, areaFactor: 0 }),
    ...inside([
      ring('equipment section aft frame', SHROUD_END, BARREL, WIDE - 0.03, 0.04),
      ring('equipment section forward frame', BAYS_END - 0.08, BARREL, WIDE - 0.03, 0.04),
      ring('shell joint frame', SHELL_END - 0.03, SHIELD - 0.08, SHIELD - 0.012, 0.06),
      ring('aft shroud frame', AFT + 1.2, WIDE - 0.1, WIDE - 0.015, 0.05),
      ring('aft shroud frame', AFT + 2.4, WIDE - 0.1, WIDE - 0.015, 0.05)
    ]),
    { ...ring('aperture rim', RIM - 0.06, SHIELD - 0.06, SHIELD + 0.03, 0.06), densityFactor: 0.4 },
    // The ring added on the last servicing mission for a later craft to take hold of, on the aft bulkhead.
    ring('capture ring', AFT - 0.1, 0.86, 0.94, 0.1),
    // Published: two grapple fixtures beside the antenna drives.
    cylinder('grapple fixture', 'bare-metal', 'z', [BAYS_END + 3.2, 0, SHELL + 0.05], 0.1, 0.17),
    rod('grapple pin', 'bare-metal', [BAYS_END + 3.2, 0, SHELL + 0.1], [BAYS_END + 3.2, 0, SHELL + 0.26], 0.02, { sides: 8 }),
    cylinder('grapple fixture', 'bare-metal', 'z', [BAYS_END + 3.2, 0, -SHELL - 0.05], 0.1, 0.17),
    rod('grapple pin', 'bare-metal', [BAYS_END + 3.2, 0, -SHELL - 0.1], [BAYS_END + 3.2, 0, -SHELL - 0.26], 0.02, { sides: 8 }),
    // Handrails for the crews that serviced it (published: 225 feet of them).
    ...[70, 110, 250, 290].flatMap((clock) => [
      rail(clock, SHELL, BAYS_END + 1.1, SHELL_END - 0.5),
      rail(clock, SHIELD, SHELL_END + 0.5, RIM - 0.6)
    ]),
    ...[45, 135, 225, 315].map((clock) => rail(clock, WIDE, AFT + 0.5, SHROUD_END - 0.4))
  ];
}

/** The optical telescope: mirrors, main ring, truss, baffles and the frame that holds the instruments at the focus. */
function telescope(): Part[] {
  const secondary = PRIMARY + 4.907;
  return grouped('payload', inside([
    // Published: 2.4 m across with a 0.6 m hole, 818 kg.
    revolve('primary mirror', 'mirror', 'x', [PRIMARY - 0.3, 0, 0], [[0, 0.3], [0, 1.2], [0.26, 1.2], [0.3, 0.3], [0, 0.3]], { sides: 48, massKg: 818 }),
    // Published: a titanium box beam 2.9 m across and 0.38 m deep, 544 kg. The mirror sits inside it.
    revolve('main ring', 'titanium', 'x', [PRIMARY - 0.38, 0, 0], [[0, 1.22], [0, 1.45], [0.38, 1.45], [0.38, 1.22], [0, 1.22]], { sides: 36, massKg: 544 }),
    // Published: 0.3 m across, 4.907 m in front of the primary.
    revolve('secondary mirror', 'mirror', 'x', [secondary, 0, 0], [[0, 0], [0, 0.155], [0.05, 0.155], [0.05, 0]], { sides: 24, massKg: 12 }),
    cylinder('secondary mirror housing', 'black-blanket', 'x', [secondary + 0.2, 0, 0], 0.3, 0.2, { massKg: 18 }),
    ...[45, 135, 225, 315].map((clock) => {
      const out = atClock(clock, [0, 0, 1]);
      return rod('secondary spider vane', 'dark', [secondary + 0.2, out[1] * 0.2, out[2] * 0.2], [secondary + 0.2, out[1] * 1.36, out[2] * 1.36], 0.012, { massKg: 1.5, sides: 4 });
    }),
    // Published: graphite-epoxy, 4.9 m long and 2.7 m across, 48 tubes and three rings.
    {
      ...latticeGirder('metering truss', 'x', [PRIMARY + 2.45, 0, 0], 4.9, polygon(16, 1.37, 11.25), 4.9 / 3, { memberM: 0.05, massKg: 115 }),
      surface: 'composite' as const
    },
    // Published: an aluminium tube 2.7 m across and 4.8 m long on the front of the main ring.
    revolve('main baffle', 'black-blanket', 'x', [PRIMARY, 0, 0], [[0, 1.3], [4.8, 1.3]], { shellM: 0.003, sides: 36, massKg: 130 }),
    ...[0.6, 1.4, 2.2, 3.0, 3.8, 4.6].map((x) => (
      revolve('main baffle vane', 'dark', 'x', [PRIMARY + x, 0, 0], [[0, 1.3], [0.01, 1.22]], { shellM: 0.002, sides: 36, massKg: 1.2, fine: true })
    )),
    // Published: a cone 3 m long through the hole in the primary, and a conical baffle on the secondary.
    revolve('central baffle', 'black-blanket', 'x', [PRIMARY - 0.3, 0, 0], [[0, 0.29], [3.0, 0.17]], { shellM: 0.002, sides: 24, massKg: 14 }),
    revolve('secondary baffle', 'black-blanket', 'x', [secondary - 1.1, 0, 0], [[0, 0.3], [1.1, 0.17]], { shellM: 0.002, sides: 24, massKg: 6 }),
    // Published: 2.1 m across and 3.04 m long, hung off the back of the main ring. It takes what is left of the payload's mass.
    {
      ...latticeGirder('focal plane structure', 'x', [PRIMARY - 0.38 - 1.52, 0, 0], 3.04, [[1.05, 1.05], [-1.05, 1.05], [-1.05, -1.05], [1.05, -1.05]], 0.76, { memberM: 0.06 }),
      surface: 'composite' as const
    },
    // Vanes in the light shield, forward of the telescope.
    ...[0.5, 1.2, 1.9, 2.6, 3.3].map((x) => (
      revolve('light shield vane', 'dark', 'x', [SHELL_END + x, 0, 0], [[0, SHIELD - 0.012], [0.01, SHIELD - 0.14]], { shellM: 0.002, sides: 36, massKg: 2, fine: true, skin: true })
    ))
  ]));
}

/** The instruments behind the primary: four in the axial bays, one and three guidance sensors in the radial bays. */
function instruments(): { parts: Part[]; assemblies: Assembly[] } {
  // Published: the focus lies 1.5 m behind the primary. The axial instruments start there and run aft.
  const axialX = PRIMARY - 1.4 - 1.1;
  const radialX = PRIMARY - 0.38 - 0.57;
  const parts: Part[] = inside([
    ...grouped('payload', [
      // Published: 0.9 by 0.9 by 2.2 m; 397 kg and 374 kg for the first two.
      box('Advanced Camera for Surveys', 'white-paint', [axialX, 0.5, 0.5], [2.2, 0.9, 0.9], { massKg: 397 }),
      box('Space Telescope Imaging Spectrograph', 'black-box', [axialX, -0.5, 0.5], [2.2, 0.9, 0.9], { massKg: 374 }),
      box('Cosmic Origins Spectrograph', 'white-paint', [axialX, 0.5, -0.5], [2.2, 0.9, 0.9], { massKg: 386 }),
      box('near-infrared camera', 'gold-foil', [axialX, -0.5, -0.5], [2.2, 0.9, 0.9], { massKg: 370 }),
      // The one instrument in a radial bay, on the -V3 side, with its radiator in the shroud's skin.
      box('Wide Field Camera 3', 'white-paint', [radialX, 0, -1.25], [0.5, 1.0, 1.6], { massKg: 404 })
    ]),
    ...grouped('attitude', [
      // Published: three, a quarter turn apart round the focus, 0.5 by 1 by 1.6 m and 220 kg.
      box('fine guidance sensor', 'black-box', [radialX, 1.25, 0], [0.5, 1.6, 1.0], { massKg: 220 }),
      box('fine guidance sensor', 'black-box', [radialX, -1.25, 0], [0.5, 1.6, 1.0], { massKg: 220 }),
      box('fine guidance sensor', 'black-box', [radialX, 0, 1.25], [0.5, 1.0, 1.6], { massKg: 220 }),
      // Published: three rate sensor units, with two gyros each, on the -V3 side behind the equipment section.
      ...[-0.45, 0, 0.45].map((y) => box('rate sensor unit', 'gold-foil', [PRIMARY - 2.2, y, -1.2], [0.32, 0.3, 0.26], { massKg: 11 })),
      box('rate sensor shelf', 'composite', [PRIMARY - 2.55, 0, -1.07], [1.3, 1.5, 0.04], { massKg: 14 })
    ]),
    // The cooler that keeps the near-infrared camera cold, and its lines out to the radiator on the shroud.
    ...grouped('thermal', [
      box('cryocooler', 'bare-metal', [AFT + 0.45, -0.5, -0.5], [0.5, 0.6, 0.6]),
      pipe('coolant line', [AFT + 0.45, -0.5, -0.2], [AFT + 0.45, -0.5, 1.2], 0.02, 'copper', 'thermal'),
      pipe('coolant line', [AFT + 0.45, -0.5, 1.2], [AFT + 0.45, 0, WIDE - 0.02], 0.02, 'copper', 'thermal')
    ])
  ]);
  // Published: three fixed-head star trackers beside the rate sensors, looking out through the shroud.
  const trackers = ([[-0.5, [0, -0.42, -0.91]], [0, [0, 0, -1]], [0.5, [0, 0.42, -0.91]]] as const).map(([y, boresight], index) => (
    insideAssembly(starTracker({ label: `fixed-head star tracker ${index + 1}`, baseM: [PRIMARY - 2.95, y, -1.09], boresight, massKg: 9 }))
  ));
  return { parts, assemblies: trackers };
}

/** The slots round the equipment section, a twelfth of a turn each: ten bays, and a trunnion bay between 4 and 5 and between 10 and 1 (published). */
const SLOTS = [1, 2, 3, 4, 0, 5, 6, 7, 8, 9, 10, 0] as const;
const clockOf = (bay: number): number => (SLOTS as readonly number[]).indexOf(bay) * 30;

/** What each bay holds (published), as boxes of representative size: label, size along the bay, across it and out, and subsystem. */
const BAY_BOXES: Readonly<Record<number, readonly (readonly [string, number, number, number, PartGroup])[]>> = {
  1: [['flight computer', 0.55, 0.42, 0.3, 'avionics'], ['data management unit', 0.65, 0.5, 0.32, 'avionics']],
  2: [['battery', 0.42, 0.78, 0.34, 'power'], ['battery', 0.42, 0.78, 0.34, 'power'], ['battery', 0.42, 0.78, 0.34, 'power']],
  3: [['battery', 0.42, 0.78, 0.34, 'power'], ['battery', 0.42, 0.78, 0.34, 'power'], ['battery', 0.42, 0.78, 0.34, 'power']],
  4: [['power control unit', 1.1, 0.75, 0.36, 'power']],
  5: [['transponder', 0.4, 0.4, 0.26, 'communications'], ['transponder', 0.4, 0.4, 0.26, 'communications'], ['solid-state recorder', 0.45, 0.5, 0.26, 'avionics']],
  6: [['wheel drive electronics', 1.2, 0.2, 0.18, 'attitude']],
  7: [['mechanism control unit', 0.6, 0.55, 0.3, 'avionics'], ['solar array drive electronics', 0.5, 0.5, 0.3, 'power']],
  8: [['pointing and safemode electronics', 0.7, 0.6, 0.32, 'attitude'], ['solid-state recorder', 0.45, 0.5, 0.26, 'avionics']],
  9: [['wheel drive electronics', 1.2, 0.2, 0.18, 'attitude']],
  10: [['instrument control and data handling unit', 0.75, 0.6, 0.34, 'avionics'], ['gyro electronics', 0.45, 0.45, 0.28, 'attitude']]
};

const BOX_FINISH: readonly Surface[] = ['black-box', 'gold-foil', 'white-paint', 'bare-metal'];

/** The equipment section: each bay's door, the walls between bays, and what the bays hold. */
function bays(): Part[] {
  const long = BAYS_END - SHROUD_END;
  const parts: Part[] = [];
  SLOTS.forEach((number, slot) => {
    const clock = slot * 30;
    const label = number ? `bay ${number}` : 'trunnion bay';
    // The door: published as a metre across. Left off with the hull.
    parts.push(...shellPanel(`${label} door`, 'silver-foil', clock, 30, BAYS, long - 0.08, WIDE, { skin: true, group: 'structure', densityFactor: 0.3 }));
    parts.push(turned('bay door edge', 'bare-metal', clock + 15, [BAYS, 0, WIDE - 0.005], [long - 0.08, 0.05, 0.03], { skin: true, group: 'structure', densityFactor: 0.3 }));
    parts.push({ ...turned('bay wall', 'composite', clock + 15, [BAYS, 0, (BARREL + WIDE) / 2 - 0.02], [long - 0.08, 0.015, WIDE - BARREL - 0.06], { densityFactor: 0.15, group: 'structure' }), areaFactor: 0 });
    const boxes = BAY_BOXES[number] ?? [];
    const wheelBay = number === 6 || number === 9;
    let x = -boxes.reduce((sum, one) => sum + one[1] + 0.06, -0.06) / 2;
    boxes.forEach(([name, along, across, out, group], index) => {
      // In the wheel bays the electronics lie along one wall, clear of the wheels.
      const centre: Vec3 = [BAYS + x + along / 2, wheelBay ? 0.33 : 0, BARREL + 0.012 + out / 2];
      const surface = name === 'battery' ? 'bare-metal' : BOX_FINISH[(slot + index) % BOX_FINISH.length];
      parts.push({ ...turned(name, surface, clock, centre, [along, across, out], { group }), areaFactor: 0 });
      x += along + 0.06;
    });
    if (!number) {
      // A trunnion bay carries the fitting the telescope was held by in the Shuttle's bay.
      parts.push({ ...turned('trunnion fitting', 'bare-metal', clock, [BAYS, 0, BARREL + 0.27], [0.5, 0.5, 0.5], { densityFactor: 0.4, group: 'structure' }), areaFactor: 0 });
      const out = atClock(clock, [0, 0, 1]);
      parts.push(rod('trunnion', 'bare-metal', [BAYS, out[1] * (WIDE - 0.1), out[2] * (WIDE - 0.1)], [BAYS, out[1] * (WIDE + 0.2), out[2] * (WIDE + 0.2)], 0.055, { sides: 12, group: 'structure' }));
    }
  });
  return parts;
}

/**
 * Four wheels, two in bay 6 and two in bay 9 (published), 59 cm across and
 * 45 kg (published). Each spins about a line out through its bay's door,
 * leaning 20° toward the front or the back (published: 20° off the plane
 * across the line of sight, the pairs a quarter turn apart).
 */
function wheels(): FittedWheel[] {
  const out: FittedWheel[] = [];
  for (const number of [6, 9]) {
    const clock = clockOf(number);
    [1, -1].forEach((way, index) => {
      const centre = atClock(clock, [way * 0.38, -0.12, BARREL + 0.3]);
      out.push(reactionWheel({
        label: `reaction wheel ${(number === 6 ? 0 : 2) + index + 1}`,
        centreM: [BAYS + centre[0], centre[1], centre[2]],
        axis: atClock(clock, [way * Math.sin(20 * DEG), 0, Math.cos(20 * DEG)]),
        radiusM: 0.295, heightM: 0.22, massKg: 45
      }));
    });
  }
  return out;
}

/** Outside the hull: torquer bars, magnetometers, Sun sensors, antennas, the telescope's own equipment bays, the radiators. */
function fittings(): Part[] {
  const torquers = [45, 135, 225, 315].map((clock) => {
    const out = atClock(clock, [0, 0, SHELL + 0.09]);
    // Published: 2.5 m long, 45 kg, a quarter turn apart round the forward shell.
    return rod('magnetic torquer bar', 'gold-foil', [BAYS_END + 1.1, out[1], out[2]], [BAYS_END + 3.6, out[1], out[2]], 0.04, { massKg: 45, group: 'attitude', sides: 10 });
  });
  const dishes = ([1, -1] as const).flatMap((side) => grouped('communications', [
    rod('high-gain antenna mast', 'bare-metal', [BAYS_END + 2.6, 0, side * SHELL], [BAYS_END + 2.6, 0, side * (SHELL + 1.5)], 0.035, { sides: 8 }),
    box('high-gain antenna gimbal', 'gold-foil', [BAYS_END + 2.6, 0, side * (SHELL + 1.58)], [0.2, 0.2, 0.16]),
    // Published before launch as a 1.3 m dish.
    dish('high-gain antenna', 'z', side, [BAYS_END + 2.6, 0, side * (SHELL + 1.76)], 0.65, 0.2)
  ]));
  // Published: nine bays on the forward shell for the telescope's own electronics.
  const telescopeBays = Array.from({ length: 9 }, (_, k) => (
    turned('telescope equipment bay', k % 2 ? 'gold-foil' : 'silver-foil', 100 + k * 20, [BAYS_END + 0.45, 0, SHELL + 0.12], [0.7, 0.45, 0.24], { group: 'avionics' })
  ));
  return [
    ...torquers,
    ...grouped('attitude', [
      // Published: two magnetometers at the front of the light shield.
      box('magnetometer', 'gold-foil', [RIM - 0.3, SHIELD + 0.07, 0], [0.2, 0.14, 0.16], { massKg: 3 }),
      box('magnetometer', 'gold-foil', [RIM - 0.3, -SHIELD - 0.07, 0], [0.2, 0.14, 0.16], { massKg: 3 }),
      // Published: five coarse Sun sensors, on the light shield and the aft shroud.
      box('coarse Sun sensor', 'bare-metal', [RIM - 0.6, 0, SHIELD + 0.04], [0.1, 0.1, 0.08]),
      box('coarse Sun sensor', 'bare-metal', [RIM - 1.4, 0, -SHIELD - 0.04], [0.1, 0.1, 0.08]),
      box('coarse Sun sensor', 'bare-metal', [AFT - 0.04, 0, 1.6], [0.08, 0.1, 0.1]),
      box('coarse Sun sensor', 'bare-metal', [AFT - 0.04, 1.4, -0.8], [0.08, 0.1, 0.1]),
      box('coarse Sun sensor', 'bare-metal', [AFT - 0.04, -1.4, -0.8], [0.08, 0.1, 0.1]),
      // Where the star trackers look out through the shroud.
      ...[-0.72, 0, 0.72].map((y) => (
        cylinder('star tracker light shade', 'dark', 'z', [PRIMARY - 2.95, y, -Math.sqrt(WIDE * WIDE - y * y) - 0.01], 0.12, 0.13, { hollow: true, openEnded: true })
      ))
    ]),
    ...dishes,
    ...grouped('communications', [
      // Published: two low-gain antennas, cones half a turn apart: one on the light shield, one on the aft bulkhead.
      revolve('low-gain antenna', 'white-paint', 'x', [AFT - 0.28, 0.55, 0.3], [[0, 0], [0.28, 0.09], [0.28, 0]], { sides: 12 }),
      revolve('low-gain antenna', 'white-paint', 'y', [RIM - 0.9, SHIELD, 0], [[0, 0], [0, 0.09], [0.28, 0]], { sides: 12 })
    ]),
    ...telescopeBays,
    ...grouped('thermal', [
      ...shellPanel('Wide Field Camera 3 radiator', 'radiator', 180, 50, PRIMARY - 0.95, 0.8, WIDE + 0.035),
      ...shellPanel('cooling system radiator', 'radiator', 0, 30, AFT + 1.75, 2.6, WIDE + 0.1),
      ...[-1, 1].flatMap((end) => [-0.3, 0.3].map((y) => (
        rod('radiator stand-off', 'bare-metal', [AFT + 1.75 + end * 1.1, y, Math.sqrt(WIDE * WIDE - y * y) - 0.02], [AFT + 1.75 + end * 1.1, y, WIDE + 0.07], 0.02, { sides: 6 })
      )))
    ])
  ];
}

/** The aperture door, open as far as it goes: 105° (published). Hinged on the rim's -V3 side. */
function apertureDoor(): Assembly {
  return assembly('aperture door', [RIM, 0, -SHIELD], [
    revolve('aperture door', 'silver-foil', 'x', [0, 0, SHIELD], [[0, 0], [0, 1.5], [0.04, 1.5], [0.04, 0]], { sides: 36, densityFactor: 0.2 }),
    box('aperture door hinge', 'bare-metal', [0.02, 0, 0.03], [0.1, 0.5, 0.1])
  ], { mount: [{ axis: 'y', deg: 105 }] });
}

/**
 * The two wings (published: 7.1 by 2.6 m and 290 kg each, eight panels in
 * all), on masts either side of the forward shell, turning together about
 * the masts' line to face the Sun.
 */
function wings(): Assembly {
  const parts: Part[] = [];
  for (const side of [1, -1]) {
    parts.push(cylinder('array mast', 'bare-metal', 'y', [0, side * (SHELL + 0.66), 0], 1.34, 0.06));
    parts.push(box('array spine', 'bare-metal', [0, side * (SHELL + 2.6), -0.04], [7.1, 0.12, 0.05]));
    for (const along of [1, -1]) {
      for (const across of [1, -1]) {
        parts.push({
          ...box('solar panel', 'solar-cell', [along * 1.785, side * (SHELL + 2.6 + across * 0.66), 0], [3.53, 1.28, 0.03], { densityFactor: PANEL_DENSITY, massKg: 62 }),
          strips: { along: 'y' as const, count: 8, gapM: 0.012 }
        });
      }
    }
  }
  return assembly('solar arrays', [BAYS_END + 2.0, 0, 0], grouped('power', parts), { drive: { kind: 'sun', axis: 'y', normal: 'z' } });
}

/** The plain shape drawn while the telescope is small on screen. */
function fromAfar(): SpacecraftModel {
  return {
    id: 'hubble-distant', name: 'Hubble Space Telescope', kind: 'observatory', massKg: 11_110, massBasis: 'at launch (no propellant on board)',
    sources: HUBBLE_SOURCES, assumptions: 'A stand-in for the detailed model while it is small on screen.',
    attitude: 'inertial', cd: 2.2, cr: 1.3, joints: [],
    parts: [
      cylinder('aft shroud', 'silver-foil', 'x', [(AFT + BAYS_END) / 2, 0, 0], BAYS_END - AFT, WIDE, { sides: 16 }),
      cylinder('light shield', 'silver-foil', 'x', [(BAYS_END + RIM) / 2, 0, 0], RIM - BAYS_END, SHELL, { hollow: true, openEnded: true, sides: 16 }),
      cylinder('high-gain antenna', 'white-paint', 'z', [BAYS_END + 2.6, 0, SHELL + 1.76], 0.2, 0.1, { endRadiusM: 0.65, sides: 12, densityFactor: 0.3 }),
      cylinder('high-gain antenna', 'white-paint', 'z', [BAYS_END + 2.6, 0, -SHELL - 1.76], 0.2, 0.65, { endRadiusM: 0.1, sides: 12, densityFactor: 0.3 }),
      cylinder('high-gain antenna mast', 'bare-metal', 'z', [BAYS_END + 2.6, 0, 0], 2 * (SHELL + 1.6), 0.035, { sides: 6 })
    ],
    assemblies: [assembly('solar arrays', [BAYS_END + 2.0, 0, 0], [1, -1].flatMap((side) => [
      cylinder('array mast', 'bare-metal', 'y', [0, side * (SHELL + 0.66), 0], 1.34, 0.06, { sides: 6 }),
      box('solar panel', 'solar-cell', [0, side * (SHELL + 2.6), 0], [7.1, 2.6, 0.03], { densityFactor: PANEL_DENSITY })
    ]), { drive: { kind: 'sun', axis: 'y', normal: 'z' } })]
  };
}

export function hubbleSpaceTelescope(): SpacecraftModel {
  const spun = wheels();
  const carried = instruments();
  const fixed: Part[] = [...shells(), ...structure(), ...telescope(), ...carried.parts, ...bays(), ...fittings()];
  const moving: Assembly[] = [wings(), ...spun.map((one) => one.assembly), ...carried.assemblies, apertureDoor()];
  const { parts, assemblies } = withMassBudget(fixed, moving, HUBBLE_BUDGET_KG);
  return {
    id: 'hubble',
    name: 'Hubble Space Telescope',
    kind: 'observatory',
    massKg: Object.values(HUBBLE_BUDGET_KG).reduce((sum, value) => sum + value, 0),
    massBasis: 'at launch (no propellant on board)',
    sources: HUBBLE_SOURCES,
    assumptions: 'Published: 13.2 m long and 4.3 m across the aft end; each section\'s length and width; the mirrors, their '
      + 'spacing, the main ring, the truss and the baffles; what each equipment bay holds; four reaction wheels in two '
      + 'bays and four torquer bars; the instruments\' sizes and where they sit; the wings and the dishes. Representative: '
      + 'which way round the bays are numbered, the size and place of the boxes, where in their bays the wheels sit, the '
      + 'mast lengths, the radiators, and each subsystem\'s share of the mass.',
    attitude: 'inertial',
    cd: 2.2,
    cr: 1.3,
    parts,
    joints: [],
    assemblies,
    fittings: { thrusters: [], wheels: spun.map((one) => one.fitting) },
    distant: fromAfar()
  };
}
