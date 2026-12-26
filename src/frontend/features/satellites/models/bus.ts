import { WHEEL_LAYOUT } from '../control/actuators';
import type { Vec3 } from '../physics/vec';
import {
  closure, grouped, inside, pipe, reactionWheel, starTracker, tank, thruster, withMassBudget, type FittedThruster, type FittedWheel
} from './kit';
import { box, chamfered, cylinder, loft, revolve } from './partBuilders';
import {
  detachedParts, partMassesKg,
  type Assembly, type Axis, type Part, type PartGroup, type Point2, type SpacecraftKind, type SpacecraftModel, type Strips, type Surface
} from './spacecraftModel';

/**
 * A satellite's body built as a bus rather than drawn as one box: a frame of
 * decks and corner posts under closure panels that can be left off, with the
 * tanks, the reaction wheels, shelves of electronics and the batteries
 * inside, and the thrusters in the corners. The wheels spin about the axes
 * the control physics gives them and the thrusters fire from where they are
 * drawn.
 *
 * Nothing here is any one spacecraft's own layout. It is how a three-axis
 * satellite is usually put together, scaled to the body the model already
 * had, and it fills exactly the box that body filled: the corners are cut
 * back so the thrusters and star trackers sit inside the published size. A
 * round body keeps its round skin, and its thrusters stand in the corners of
 * the box round it. The model's mass, its other parts and what each of them
 * weighs stay as they were; the bus takes the mass the body had and shares it
 * by subsystem.
 */

export interface BusOptions {
  /** Reaction wheels: three along the body axes, four leaning in about +Z, or six round +Z. Default 4. */
  wheels?: 3 | 4 | 6;
  /** The axis the bus is stacked along. Default: Z, or the body's longest axis where that is a quarter longer. */
  stack?: Axis;
  /** Larger thrusters beside the attitude thrusters on the -X side, which push the body along +X. Four or none. */
  orbitThrusters?: 0 | 4;
}

/**
 * Shares of a bus's dry mass by subsystem: representative of a three-axis
 * satellite with its solar arrays and instruments left out, which the models
 * carry as parts of their own.
 */
export const BUS_DRY_SHARE: Readonly<Record<PartGroup, number>> = {
  structure: 0.24, propulsion: 0.07, attitude: 0.07, power: 0.16, thermal: 0.05, payload: 0.2, communications: 0.08, avionics: 0.13
};

/** Kilograms in a cubic metre of hydrazine, and of monomethylhydrazine and nitrogen tetroxide in equal volumes. */
const HYDRAZINE_KG_M3 = 1_004;
const BIPROPELLANT_KG_M3 = 1_160;
/** Oxidiser to fuel by mass in tanks of equal volume: 1,440 to 880 kg/m³. */
const OXIDISER_SHARE = 1_440 / (1_440 + 880);
/** How full a tank is filled. */
const FILL = 0.9;

const AXES: readonly Axis[] = ['x', 'y', 'z'];
const SIDE: readonly (readonly [string, string])[] = [['aft', 'forward'], ['port', 'starboard'], ['zenith', 'Earth-facing']];
const QUADRANTS: readonly (readonly [number, number])[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
const BOX_FINISHES: readonly Surface[] = ['black-box', 'gold-foil', 'bare-metal', 'black-box', 'white-paint', 'black-box', 'bare-metal'];

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** What the payload's boxes are called, by what the satellite is for. */
const PAYLOAD_BOXES: Partial<Record<SpacecraftKind, readonly [string, string, string]>> = {
  navigation: ['atomic clock', 'navigation signal generator', 'L-band amplifier'],
  weather: ['imager electronics', 'sounder electronics', 'instrument data transmitter'],
  communications: ['travelling-wave tube amplifier', 'receiver', 'frequency converter'],
  relay: ['travelling-wave tube amplifier', 'receiver', 'frequency converter'],
  'earth-observation': ['instrument electronics', 'solid-state recorder', 'X-band transmitter'],
  science: ['instrument electronics', 'solid-state recorder', 'instrument power supply'],
  observatory: ['instrument electronics', 'solid-state recorder', 'fine guidance electronics']
};

/** The boxes in the order they are placed, so that the first four cover power, computing, radio and payload. */
function boxList(kind: SpacecraftKind, batteryOnShelf: boolean): (readonly [string, PartGroup])[] {
  const payload = PAYLOAD_BOXES[kind] ?? ['payload electronics', 'payload data handler', 'payload power supply'];
  return [
    ['power control unit', 'power'], ['spacecraft computer', 'avionics'], ['transponder', 'communications'], [payload[0], 'payload'],
    ...(batteryOnShelf ? [['battery pack', 'power'], ['battery pack', 'power']] as const : []),
    ['inertial reference unit', 'attitude'], [payload[1], 'payload'], ['command and telemetry unit', 'communications'],
    ['wheel drive electronics', 'attitude'], [payload[2], 'payload'], ['solar array drive electronics', 'power'],
    ['backup spacecraft computer', 'avionics'], ['backup transponder', 'communications'], [payload[0], 'payload'],
    ['thruster valve driver', 'avionics'], ['power distribution unit', 'power'], [payload[1], 'payload']
  ];
}

/** What the boxes beyond that list are, in turn: a long bay holds more of the ordinary ones. */
const MORE_BOXES: readonly (readonly [string, PartGroup])[] = [
  ['payload electronics', 'payload'], ['power converter', 'power'], ['remote interface unit', 'avionics'],
  ['signal processor', 'payload'], ['radio-frequency unit', 'communications'], ['data handling unit', 'avionics']
];

/** True for a model whose first part is a body `fittedOut` can build as a bus: one box or one plain cylinder, not a spinning drum. */
export function hasBusBody(model: SpacecraftModel): boolean {
  const body = model.parts[0];
  if (!body || model.attitude === 'spin' || !/\b(body|bus)\b/.test(body.label)) return false;
  return body.shape === 'box' || (body.shape === 'cylinder' && body.endRadiusM === undefined);
}

/**
 * The same spacecraft with its body, the first of its parts, built as a bus.
 * The plain model it was is kept as the stand-in drawn from afar.
 *
 * The launch adapter ring sits in a recess at the foot of the stack, so that
 * it stays inside the body's box. Where another part of the model stands on
 * that face clear of the ring, the recess would leave it hanging, and the bus
 * is built with a flush deck and no ring instead.
 */
export function fittedOut(model: SpacecraftModel, options: BusOptions = {}): SpacecraftModel {
  const recessed = busOf(model, options, true);
  return detachedParts(recessed).length === 0 ? recessed : busOf(model, options, false);
}

function busOf(model: SpacecraftModel, options: BusOptions, withRing: boolean): SpacecraftModel {
  const body = model.parts[0];
  if (!hasBusBody(model) || (body.shape !== 'box' && body.shape !== 'cylinder')) {
    throw new RangeError(`${model.id}: only a body that is one box or one cylinder can be fitted out`);
  }
  const busKg = partMassesKg(model).get(body) as number;
  const round = body.shape === 'cylinder';
  const size: Vec3 = body.shape === 'box' ? [body.sizeM[0], body.sizeM[1], body.sizeM[2]] : [2 * body.radiusM, 2 * body.radiusM, 2 * body.radiusM];
  if (body.shape === 'cylinder') size[AXES.indexOf(body.axis)] = body.lengthM;
  const c0 = body.centreM;

  // The bus in its own terms: w along the stack from the launch ring up, u and v across it.
  const longest = [0, 1, 2].sort((a, b) => size[b] - size[a])[0];
  const W = body.shape === 'cylinder' ? AXES.indexOf(body.axis)
    : options.stack ? AXES.indexOf(options.stack) : size[longest] > 1.25 * size[2] ? longest : 2;
  const [U, V] = W === 0 ? [1, 2] : W === 1 ? [0, 2] : [0, 1];
  const stack = AXES[W];
  const hu = size[U] / 2;
  const hv = size[V] / 2;
  const hw = size[W] / 2;
  const at = (u: number, v: number, w: number): Vec3 => {
    const point: Vec3 = [c0[0], c0[1], c0[2]];
    point[U] += u;
    point[V] += v;
    point[W] += w;
    return point;
  };
  const sized = (du: number, dv: number, dw: number): Vec3 => {
    const lengths: Vec3 = [0, 0, 0];
    lengths[U] = du;
    lengths[V] = dv;
    lengths[W] = dw;
    return lengths;
  };
  const slab = (label: string, surface: Surface, outline: readonly Point2[], fromW: number, toW: number, extra: Partial<Part> = {}): Part => ({
    ...loft(label, surface, stack, c0, [{ atM: fromW, outline }, { atM: toW, outline }]), ...extra
  } as Part);
  /** A deck or a shelf across the stack, `insetM` in from the body's outline: cut at the corners, or round. */
  const plate = (label: string, surface: Surface, insetM: number, fromW: number, toW: number, extra: Partial<Part> = {}): Part => (round
    ? { ...cylinder(label, surface, stack, at(0, 0, (fromW + toW) / 2), toW - fromW, hu - insetM), ...extra } as Part
    : slab(label, surface, chamfered(hu - insetM, hv - insetM, chamfer), fromW, toW, extra));

  const small = 2 * Math.min(hu, hv);
  /** 1 for a bus 2.4 m across: what the fittings are scaled by. */
  const unit = clamp(small / 2.4, 0.3, 1.2);
  // Inside a round body the equipment keeps clear of the eight-sided outline that fits round it, whose corner faces touch
  // the skin halfway round each quadrant: that is where its thrusters and star trackers stand.
  const chamfer = round ? (2 - Math.SQRT2) * hu : clamp(0.09 * small, 0.06, 0.2);
  const skinM = clamp(0.012 * small, 0.008, 0.025);
  const deckM = clamp(0.016 * small, 0.012, 0.04);
  const ringM = withRing ? clamp(0.04 * small, 0.03, 0.1) : 0;
  const base = -hw + ringM;
  const top = hw;
  const tall = top - base;
  const mid = (base + top) / 2;
  const roof = top - deckM;
  const floor = base + deckM;
  const gap = 0.02 * unit;
  const webM = 0.012 * unit;
  const finish = body.surface;
  const foil = finish === 'gold-foil' || finish === 'silver-foil';
  const diagonal = Math.hypot(hu, hv);
  /** From a face in to where a box can reach and still clear the cut corner. */
  const edge = chamfer / 2 + skinM + 0.012 * unit;

  // ── Propellant and tanks ────────────────────────────────────────────────────
  // A body with an apogee engine carries fuel and oxidiser in four tanks round a thrust tube; any other, hydrazine in one.
  const bipropellant = model.parts.some((part) => /apogee (engine|motor)/.test(part.label));
  const statedKg = /([\d,.]+) kg of (?:propellant|hydrazine|fuel|xenon)/.exec(model.massBasis);
  const launchShare = /launch/.test(model.massBasis) ? (bipropellant ? 0.5 : 0.1) : 0;
  const propellantKg = Math.min(statedKg ? Number(statedKg[1].replace(/,/g, '')) : launchShare * model.massKg, 0.7 * busKg);
  const capacityKg = Math.max(propellantKg, (bipropellant ? 0.3 : 0.08) * model.massKg);
  const volumeM3 = capacityKg / (bipropellant ? BIPROPELLANT_KG_M3 : HYDRAZINE_KG_M3) / FILL;
  const dryKg = busKg - propellantKg;
  const budget = Object.fromEntries(
    (Object.keys(BUS_DRY_SHARE) as PartGroup[]).map((group) => [group, BUS_DRY_SHARE[group] * dryKg])
  ) as Record<PartGroup, number>;
  const propulsionKg = budget.propulsion;
  budget.propulsion += propellantKg;

  const capsule = (eachM3: number, widestM: number, longestM: number): { r: number; length: number } => {
    const round = Math.cbrt((3 * eachM3) / (4 * Math.PI));
    const r = Math.min(round, widestM);
    const length = r < round ? Math.min(2 * r + (eachM3 - (4 / 3) * Math.PI * r ** 3) / (Math.PI * r * r), longestM) : 2 * r;
    return { r, length: Math.max(length, 2 * r) };
  };
  const longestTankM = 0.6 * tall - 0.12 * unit;
  let tubeR = 0;
  /** Radius about the stack axis that the propulsion bay's webs and pockets have to clear. */
  let coreR: number;
  let bayM: number;
  let tankR: number;
  let tankM: number;
  /** Where the four tanks of a bipropellant bus stand off the stack axis, m. */
  let qu = 0;
  let qv = 0;
  if (bipropellant) {
    // A tank has to clear a web on two sides, a panel on two and the cut corner.
    const widest = Math.min((Math.min(hu, hv) - skinM - 2 * gap - webM / 2) / 2, (hu + hv - chamfer - 2 * skinM - 2 * webM) / (2 + Math.SQRT2));
    ({ r: tankR, length: tankM } = capsule(volumeM3 / 4, widest, longestTankM));
    qu = hu - skinM - gap - tankR;
    qv = hv - skinM - gap - tankR;
    const over = qu + qv + Math.SQRT2 * tankR - (hu + hv - chamfer - 2 * skinM);
    if (over > 0) {
      qu -= over / 2;
      qv -= over / 2;
    }
    qu = Math.max(qu, tankR + webM);
    qv = Math.max(qv, tankR + webM);
    tubeR = Math.max(0.05, Math.min(0.24 * Math.min(hu, hv), Math.hypot(qu, qv) - tankR - 0.01));
    coreR = tubeR;
    bayM = tankM + 0.1 * unit;
  } else {
    ({ r: tankR, length: tankM } = capsule(volumeM3, 0.5 * Math.min(hu, hv), longestTankM));
    coreR = tankR + gap;
    bayM = Math.max(tankM + 0.1 * unit, 0.28 * tall);
  }
  /** A pocket in each quadrant, between the middle (or the thrust tube) and the cut corner. */
  const pocketOf = (clearR: number): { a: number; b: number; pu: number; pv: number } => {
    const a = clearR > 0 ? (clearR * hu) / diagonal : 0.03 * unit;
    const b = clearR > 0 ? (clearR * hv) / diagonal : 0.03 * unit;
    return { a, b, pu: hu - edge - a, pv: hv - edge - b };
  };
  const upper = pocketOf(tubeR > 0 ? tubeR + 0.015 : 0);
  const lower = pocketOf(coreR + 0.01);
  const count = options.wheels ?? 4;
  const widestWheelM = Math.min(0.38 * Math.min(upper.pu, upper.pv), 0.2 * unit);
  // The propulsion bay, with the wheels on the shelf over it, sits at the middle of the stack where that leaves room
  // for shelves of equipment both over and under it: the tanks and the boxes then balance about the middle, as the
  // plain body did. In a short stack the bay stands on the lower deck.
  const spare = roof - floor - (2 * deckM + bayM + 2.6 * widestWheelM + 0.06);
  const bayLow = spare / 2 >= 0.3 * unit ? floor + spare / 2 + deckM : floor;
  /** The shelf over the propulsion bay, which is the floor of the equipment bay above: its lower and upper faces. */
  const shelfLow = bayLow + bayM;
  const shelfTop = shelfLow + deckM;
  const skirtM = 0.08 * unit + 0.25 * tankR;
  const propulsion: Part[] = [];
  if (bipropellant) {
    QUADRANTS.forEach(([su, sv], index) => {
      const fuel = index % 2 === 0;
      const label = `${fuel ? 'fuel' : 'oxidiser'} tank ${index < 2 ? 1 : 2}`;
      propulsion.push(
        tank({
          label, axis: stack, centreM: at(su * qu, sv * qv, bayLow + 0.08 * unit + tankM / 2), radiusM: tankR, lengthM: tankM,
          massKg: 0.08 * propulsionKg + (propellantKg * (fuel ? 1 - OXIDISER_SHARE : OXIDISER_SHARE)) / 2
        }),
        ...inside(grouped('propulsion', [
          cylinder(`${label} skirt`, 'composite', stack, at(su * qu, sv * qv, bayLow + skirtM / 2), skirtM, 0.66 * tankR, { hollow: true })
        ]))
      );
    });
  } else {
    propulsion.push(
      tank({
        label: 'hydrazine tank', axis: stack, centreM: at(0, 0, bayLow + 0.08 * unit + tankM / 2), radiusM: tankR, lengthM: tankM,
        massKg: 0.4 * propulsionKg + propellantKg
      }),
      ...inside(grouped('propulsion', [
        cylinder('hydrazine tank skirt', 'composite', stack, at(0, 0, bayLow + skirtM / 2), skirtM, 0.66 * tankR, { hollow: true })
      ]))
    );
  }

  // ── Frame and skin ──────────────────────────────────────────────────────────
  const withinM = skinM + 0.004;
  const postM = clamp(0.028 * small, 0.018, 0.07);
  const postAt = (h: number): number => h - chamfer / 2 - postM / 2 - 0.71 * skinM;
  const cool = W === 1 ? 0 : 1;
  const tiles: Strips = { along: stack, count: clamp(Math.round(tall / (0.22 * unit)), 3, 14), gapM: 0.01 * unit };
  const quilt: Strips = { along: stack, count: clamp(Math.round(tall / (0.45 * unit)), 2, 8), gapM: 0.005 * unit, tiltDeg: 1.2 };
  // The skin runs past the lower deck to the foot of the stack, as a skirt round the launch ring.
  const sidePanel = (axis: number, sign: number): Part => {
    const name = SIDE[axis][sign > 0 ? 1 : 0];
    const centre = axis === U ? at(sign * (hu - skinM / 2), 0, 0) : at(0, sign * (hv - skinM / 2), 0);
    const lengths = axis === U ? sized(skinM, 2 * (hv - chamfer), 2 * hw) : sized(2 * (hu - chamfer), skinM, 2 * hw);
    return axis === cool && foil
      ? closure(`${name} radiator panel`, 'mirror', centre, lengths, { strips: tiles, group: 'thermal' })
      : closure(`${name} closeout panel`, finish, centre, lengths, foil ? { strips: quilt } : {});
  };
  const k = skinM / Math.SQRT2;
  const cornerPanel = (su: number, sv: number): Part => slab('corner closeout panel', finish, [
    [su * hu, sv * (hv - chamfer)], [su * (hu - chamfer), sv * hv], [su * (hu - chamfer - k), sv * (hv - k)], [su * (hu - k), sv * (hv - chamfer - k)]
  ], -hw, top, { skin: true, densityFactor: 0.12, group: 'structure' });
  const webFrom = coreR;
  // Round parts one behind another are each taken as a screen with gaps, and together would stop more of the flow than
  // the disc they share. So a round bus casts its skin's shadow alone, which is the shadow the plain cylinder cast.
  const behind = round ? { areaFactor: 0 } : {};
  const structure: Part[] = [
    plate(`${SIDE[W][0]} deck`, finish, 0, base, floor, { group: 'structure', densityFactor: 0.3, ...behind }),
    plate(`${SIDE[W][1]} deck`, finish, 0, roof, top, { group: 'structure', densityFactor: 0.3, ...behind }),
    ...(withRing ? [revolve('launch adapter ring', 'ring', stack, at(0, 0, -hw), (() => {
      const outer = Math.min(0.6 * Math.min(hu, hv), 0.6);
      const inner = outer - 0.04 * unit;
      return [[0, inner], [0, outer], [ringM, outer], [ringM, inner], [0, inner]] as Point2[];
    })(), { group: 'structure', ...behind })] : []),
    ...inside(grouped('structure', [
      ...QUADRANTS.map(([su, sv]) => box('corner post', 'bare-metal', at(su * postAt(hu), sv * postAt(hv), mid), sized(postM, postM, roof - floor))),
      plate('equipment bay shelf', 'composite', withinM, shelfLow, shelfTop, { densityFactor: 0.3 }),
      ...[1, -1].flatMap((sign) => [
        box('shear web', 'composite', at(sign * (webFrom + hu - skinM) / 2, 0, (bayLow + shelfLow) / 2), sized(hu - skinM - webFrom, webM, bayM), { densityFactor: 0.3 }),
        box('shear web', 'composite', at(0, sign * (webFrom + hv - skinM) / 2, (bayLow + shelfLow) / 2), sized(webM, hv - skinM - webFrom, bayM), { densityFactor: 0.3 })
      ]),
      ...(bayLow > floor ? [plate('propulsion bay floor', 'composite', withinM, bayLow - deckM, bayLow, { densityFactor: 0.3 })] : []),
      ...(tubeR > 0 ? [revolve('thrust tube', 'composite', stack, at(0, 0, floor), [[0, tubeR], [roof - floor, tubeR]], { shellM: 0.004 * unit })] : [])
    ]))
  ];
  // A round skin is one open tube the size of the body, weighed as a wall as thick as a panel.
  const skin: Part[] = round
    ? [{
      ...cylinder(foil ? 'hull blanket' : 'hull shell', finish, stack, at(0, 0, 0), 2 * hw, hu, {
        hollow: true, openEnded: true, densityFactor: (0.12 * 2 * skinM) / hu, group: 'structure'
      }),
      skin: true
    }]
    : [sidePanel(U, 1), sidePanel(U, -1), sidePanel(V, 1), sidePanel(V, -1), ...QUADRANTS.map(([su, sv]) => cornerPanel(su, sv))];

  // ── The equipment bay: wheels on its floor, shelves of boxes above ──────────
  const rw = Math.max(0.02, Math.min(widestWheelM, (roof - shelfTop - 0.06) / 2.6));
  const axes = count === 3 ? WHEEL_LAYOUT.orthogonal() : count === 6 ? WHEEL_LAYOUT.hexagonal() : WHEEL_LAYOUT.pyramid();
  const wheelKg = (0.55 * budget.attitude) / count;
  const firstLevel = shelfTop + 2.6 * rw + 0.06;
  const room = roof - firstLevel;
  // A long bay gets taller boxes on its shelves rather than ever more shelves.
  const levels = room >= 0.25 * unit ? clamp(Math.floor(room / (0.42 * unit)), 1, 6) : 0;
  const pitch = levels > 0 ? room / levels : 0;
  const underShelf = !bipropellant && Math.min(lower.pu, lower.pv) >= 2.5 * rw && bayM >= 2.6 * rw + 0.1;
  if (count === 6 && !underShelf && (levels === 0 || pitch < 2.6 * rw + 0.06)) {
    throw new RangeError(`${model.id}: no room in the bus for six reaction wheels`);
  }
  const wheels: FittedWheel[] = [];
  const equipment: Part[] = [];
  axes.forEach((axis, index) => {
    const [su, sv] = QUADRANTS[index < 4 ? index : index === 4 ? 0 : 2];
    const pocket = index >= 4 && underShelf ? lower : upper;
    const u = su * (pocket.a + pocket.pu / 2);
    const v = sv * (pocket.b + pocket.pv / 2);
    const seat = index < 4 ? shelfTop : underShelf ? shelfLow : firstLevel + 0.6 * deckM;
    const way = index >= 4 && underShelf ? -1 : 1;
    wheels.push(reactionWheel({
      label: `reaction wheel ${index + 1}`, centreM: at(u, v, seat + way * (1.3 * rw + 0.03)), axis, radiusM: rw, heightM: 0.8 * rw, massKg: wheelKg
    }));
    equipment.push(...inside(grouped('attitude', [
      box('reaction wheel bracket', 'bare-metal', at(u, v, seat + way * 0.3 * rw), sized(1.2 * rw, 1.2 * rw, 0.6 * rw), { densityFactor: 0.3 })
    ])));
  });

  // Batteries stand in the propulsion bay where one tank leaves its quadrants free; otherwise they take two places on a shelf.
  const batteryBelow = !bipropellant && Math.min(lower.pu, lower.pv) >= 0.1 * unit;
  if (batteryBelow) {
    const tallest = Math.min(0.26 * unit, 0.5 * bayM);
    QUADRANTS.forEach(([su, sv], index) => {
      if (count === 6 && underShelf && index % 2 === 0) return;
      equipment.push(...inside(grouped('power', [box('battery pack', 'bare-metal',
        at(su * (lower.a + lower.pu / 2), sv * (lower.b + lower.pv / 2), bayLow + tallest / 2),
        sized(Math.min(0.8 * lower.pu, 0.5 * unit), Math.min(0.8 * lower.pv, 0.5 * unit), tallest))])));
    });
  }
  const names = boxList(model.kind, !batteryBelow);
  let placed = 0;
  const shelfM = 0.6 * deckM;
  const roomy = Math.min(upper.pu, upper.pv) >= 0.08 * unit;
  /** A place for a box: where it stands and how much height it has. */
  interface Slot { u: number; v: number; standsAt: number; headroomM: number }
  const alongU = upper.pu >= upper.pv;
  const two = Math.max(upper.pu, upper.pv) >= 0.5 * unit;
  const footprint = alongU ? [upper.pu * (two ? 0.42 : 0.84), upper.pv * 0.84] : [upper.pu * 0.84, upper.pv * (two ? 0.42 : 0.84)];
  /** Rows of places from one level of the stack up to another, each on a shelf of its own but for a row that stands on a deck. */
  const slotsFrom = (fromW: number, rows: number, rowM: number, onDeck: boolean, wheelsOnFirst: boolean): Slot[][] => (
    Array.from({ length: roomy ? rows : 0 }, (_, level): Slot[] => {
      const low = fromW + level * rowM;
      const thick = onDeck && level === 0 ? 0 : shelfM;
      if (thick > 0) {
        equipment.push(...inside(grouped('structure', [plate('equipment shelf', 'composite', withinM, low, low + thick, { densityFactor: 0.3 })])));
      }
      // A fifth and sixth wheel take two places on the first shelf where they cannot hang under the bay's floor.
      const quadrants = wheelsOnFirst && level === 0 ? QUADRANTS.filter((_quadrant, index) => index % 2 === 1) : QUADRANTS;
      return quadrants.flatMap(([su, sv]) => (two ? [0.26, 0.74] : [0.5]).map((share): Slot => ({
        u: su * (upper.a + upper.pu * (alongU ? share : 0.5)), v: sv * (upper.b + upper.pv * (alongU ? 0.5 : share)),
        standsAt: low + thick, headroomM: rowM - thick
      })));
    })
  );
  const above = slotsFrom(firstLevel, levels, pitch, false, count === 6 && !underShelf).flat();
  // Under a propulsion bay that sits at the middle of the stack, more shelves, the lowest row standing on the lower deck.
  const under = bayLow - deckM - floor;
  const underRows = under >= 0.25 * unit ? clamp(Math.floor(under / (0.42 * unit)), 1, 6) : 0;
  const below = slotsFrom(floor, underRows, underRows > 0 ? under / underRows : 0, true, false).reverse().flat();
  // The boxes are named in turn over and under the tanks, working outward from them, so that every subsystem is
  // spread over both ends of the stack and the bus balances about its middle.
  for (let index = 0; index < Math.max(above.length, below.length); index += 1) {
    for (const slot of [above[index], below[index]]) {
      if (!slot) continue;
      const [label, group] = names[placed] ?? MORE_BOXES[(placed - names.length) % MORE_BOXES.length];
      const high = slot.headroomM * [0.72, 0.55, 0.64, 0.5][placed % 4];
      equipment.push({
        ...box(label, BOX_FINISHES[placed % BOX_FINISHES.length], at(slot.u, slot.v, slot.standsAt + high / 2), sized(footprint[0], footprint[1], high)),
        areaFactor: 0, group
      });
      placed += 1;
    }
  }
  // Heat pipes in the radiator panels, one at the height of each row of equipment.
  const heatPipes: Part[] = [];
  if (foil && !round) {
    for (const sign of [1, -1]) {
      for (let row = 0; row <= levels; row += 1) {
        const w = row === 0 ? shelfTop + 1.3 * rw : firstLevel + (row - 0.5) * pitch;
        heatPipes.push(cool === U
          ? pipe('heat pipe', at(sign * (hu - skinM - 0.006), -(hv - chamfer - 0.02), w), at(sign * (hu - skinM - 0.006), hv - chamfer - 0.02, w), 0.006 * unit + 0.003)
          : pipe('heat pipe', at(-(hu - chamfer - 0.02), sign * (hv - skinM - 0.006), w), at(hu - chamfer - 0.02, sign * (hv - skinM - 0.006), w), 0.006 * unit + 0.003));
      }
    }
  }

  // ── Thrusters, in the corners the hull is cut back at ───────────────────────
  // Eight fire along ±X, one at each corner of the body, and four along ±Z at four of them. Fired in pairs they turn the
  // body about any axis without pushing it, and none fires along Y, where the solar arrays are.
  const exitR = clamp(0.012 * small, 0.008, 0.03);
  const bellM = 2.8 * exitR;
  const longM = bellM * 1.5 + Math.max(bellM * 0.35, 0.03);
  /** How far in from a face a thruster's axis has to be for its nozzle and its valve to stay inside the body's box. */
  const clear = (radiusM: number): number => Math.max(radiusM, 1.2 * Math.max(0.45 * radiusM, 0.012)) + 0.003;
  /** A thruster firing across the stack stands out of the cut corner by most of its length; one firing along it lies against it. */
  const across = (radiusM: number): number => Math.max(clear(radiusM), chamfer - (0.8 * longM * radiusM) / exitR);
  const along = (radiusM: number): number => Math.max(clear(radiusM), chamfer / 2 - 0.85 * radiusM);
  const insetX = Math.max(0.12 * tall, longM + exitR + 0.02);
  const seatOf = (firing: number, signs: readonly number[], inset: number, radiusM: number): Vec3 => {
    const point: Vec3 = [c0[0], c0[1], c0[2]];
    const inFromFace = firing === W ? along(radiusM) : across(radiusM);
    for (let axis = 0; axis < 3; axis += 1) {
      if (axis === W) point[axis] += axis === firing ? (signs[axis] > 0 ? top : -hw + Math.max(0, ringM - 0.6 * longM)) : mid + signs[axis] * (tall / 2 - inset);
      else point[axis] += axis === firing ? (signs[axis] * size[axis]) / 2 : signs[axis] * (size[axis] / 2 - inFromFace);
    }
    return point;
  };
  const corner = (signs: readonly number[]): string => signs.map((sign, axis) => `${sign > 0 ? '+' : '-'}${'XYZ'[axis]}`).join(' ');
  const thrusterKg = (0.35 * propulsionKg) / (12 + 2 * (options.orbitThrusters ?? 0));
  const jets: FittedThruster[] = [];
  const jet = (label: string, firing: number, signs: readonly number[], inset: number, role: 'attitude' | 'translation', radiusM: number, massKg: number): void => {
    const exhaust: Vec3 = [0, 0, 0];
    exhaust[firing] = signs[firing];
    jets.push(thruster({
      label, exitM: seatOf(firing, signs, inset, radiusM), exhaust, role, exitRadiusM: radiusM, bellM: (bellM * radiusM) / exitR, massKg, fine: true
    }));
  };
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      for (const sz of [1, -1]) {
        jet(`attitude thruster firing along ${sx > 0 ? '+' : '-'}X, ${corner([sx, sy, sz])} corner`, 0, [sx, sy, sz], insetX, 'attitude', exitR, thrusterKg);
      }
    }
  }
  const insetZ = W === 1 ? insetX + 2 * exitR + 0.04 : insetX;
  for (const signs of [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]) {
    jet(`attitude thruster firing along ${signs[2] > 0 ? '+' : '-'}Z, ${corner(signs)} corner`, 2, signs, insetZ, 'attitude', exitR, thrusterKg);
  }
  if (options.orbitThrusters) {
    if (W === 0) throw new RangeError(`${model.id}: orbit thrusters are only drawn on a bus that is not stacked along X`);
    const other = W === 2 ? 1 : 2;
    for (const a of [1, -1]) {
      for (const b of [1, -1]) {
        const signs = [-1, 0, 0];
        signs[other] = a;
        signs[W] = b;
        jet(`orbit thruster, ${corner(signs).replace(' 0', '')}`, 0, signs, 0.3 * tall, 'translation', Math.min(1.6 * exitR, 0.3 * chamfer), 2 * thrusterKg);
      }
    }
  }

  // Feed lines along the lower deck to each corner and up the posts.
  const lines: Part[] = [];
  for (const [su, sv] of QUADRANTS) {
    const cu = su * (hu - edge);
    const cv = sv * (hv - edge);
    lines.push(
      pipe('thruster feed line', at(su * lower.a, sv * lower.b, floor + 0.01), at(cu, cv, floor + 0.01), 0.004 * unit + 0.002, 'bare-metal', 'propulsion'),
      pipe('thruster feed line', at(cu, cv, floor + 0.01), at(cu, cv, roof - 0.01), 0.004 * unit + 0.002, 'bare-metal', 'propulsion')
    );
  }
  // Helium for the bipropellant tanks, lying on the bay's floor either side of the thrust tube.
  if (bipropellant) {
    const heR = Math.min(0.085 * unit, 1.2 * rw);
    const free = upper.a + upper.pu / 2 - 1.3 * rw - 0.01;
    const heLong = Math.min(0.7 * unit, 2 * free);
    if (heLong >= 2.4 * heR) {
      for (const sv of [1, -1]) {
        const centre = at(0, sv * (tubeR + heR + 0.01), shelfTop + heR + 0.005);
        propulsion.push(tank({ label: `helium tank ${sv > 0 ? 1 : 2}`, axis: AXES[U], centreM: centre, radiusM: heR, lengthM: heLong, massKg: 0.04 * propulsionKg, surface: 'composite' }));
      }
    }
  }

  // ── Star trackers, looking out of two cut corners away from the Earth ───────
  const trackers: Assembly[] = [];
  const trackerKg = 0.05 * budget.attitude;
  for (const side of [1, -1]) {
    // Stacked along Z, the corners are the two forward ones and the heads tip toward zenith; otherwise the two zenith ones.
    const signs: [number, number] = W === 2 ? [1, side] : U === 2 ? [-1, side] : [side, -1];
    const boresight: Vec3 = [0, 0, 0];
    boresight[U] = signs[0] * (W === 2 ? 0.5 : Math.SQRT1_2);
    boresight[V] = signs[1] * (W === 2 ? 0.5 : Math.SQRT1_2);
    if (W === 2) boresight[2] = -Math.SQRT1_2;
    trackers.push(starTracker({
      label: `star tracker ${side > 0 ? 1 : 2}`, baseM: at(signs[0] * (hu - chamfer / 2), signs[1] * (hv - chamfer / 2), mid), boresight,
      massKg: trackerKg, scale: Math.min(1, (W === 2 ? 1.7 : 1.5) * chamfer)
    }));
  }

  // ── Weigh it ────────────────────────────────────────────────────────────────
  const parts: Part[] = [...structure, ...skin, ...propulsion, ...equipment, ...grouped('thermal', heatPipes), ...lines];
  const assemblies: Assembly[] = [...wheels.map((wheel) => wheel.assembly), ...jets.map((fitted) => fitted.assembly), ...trackers];
  const present = new Set<PartGroup>();
  const note = (part: Part): void => { present.add(part.group ?? 'structure'); };
  parts.forEach(note);
  assemblies.forEach((whole) => whole.parts.forEach(note));
  for (const group of Object.keys(budget) as PartGroup[]) {
    // A bus too small to hold a subsystem's boxes carries that share in its structure.
    if (!present.has(group)) {
      budget.structure += budget[group];
      budget[group] = 0;
    }
  }
  const weighed = withMassBudget(parts, assemblies, budget);

  return {
    ...model,
    assumptions: `${model.assumptions} Inside the body, the frame, the tanks, the wheels, the boxes and where the thrusters sit `
      + 'are a usual layout scaled to the body, not this spacecraft\'s own.',
    parts: [...weighed.parts, ...model.parts.slice(1)],
    assemblies: [...(model.assemblies ?? []), ...weighed.assemblies],
    fittings: { thrusters: jets.map((fitted) => fitted.fitting), wheels: wheels.map((wheel) => wheel.fitting) },
    distant: { ...model, id: `${model.id}-distant` }
  };
}
