import { WHEEL_LAYOUT } from '../control/actuators';
import type { Vec3 } from '../physics/vec';
import { BUS_DRY_SHARE } from './bus';
import { grouped, inside, pipe, reactionWheel, starTracker, tank, thruster, withMassBudget, type FittedThruster, type FittedWheel } from './kit';
import { box, cylinder, revolve } from './partBuilders';
import { partMassesKg, type Assembly, type Part, type PartGroup, type Point2, type SpacecraftModel } from './spacecraftModel';

/**
 * The service module of a telescope whose light passes through it, built as
 * the ring it is rather than drawn as one solid cylinder: a blanket that can
 * be left off, two ring decks and a wall round the light path, the mirror
 * modules in that path, and the tanks, reaction wheels and electronics in the
 * ring round it, with the thrusters at its rim.
 *
 * Nothing here is the spacecraft's own drawing. It is a representative layout
 * scaled to the module the model already had, filling exactly the cylinder
 * that module filled. The model's mass, its other parts and what each of them
 * weighs stay as they were; the module takes the mass the cylinder had and
 * shares it by subsystem. The wheels spin about the axes the control physics
 * gives them and the thrusters fire from where they are drawn.
 */

const HYDRAZINE_KG_M3 = 1_004;
const FILL = 0.9;
/** Hydrazine in a launch mass without an apogee engine, as the bus builder takes it. */
const LAUNCH_SHARE = 0.1;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Whether a model is a telescope tube along X with a plain, wider service module as its second part. */
export function hasRingModule(model: SpacecraftModel): boolean {
  const [tube, module] = model.parts;
  return Boolean(tube) && Boolean(module) && tube.shape === 'cylinder' && tube.axis === 'x' && tube.hollow === true
    && /telescope tube/.test(tube.label) && module.shape === 'cylinder' && module.axis === 'x' && !module.hollow
    && module.endRadiusM === undefined && /service module/.test(module.label) && module.radiusM > 1.5 * tube.radiusM;
}

export interface RingModuleOptions {
  /** What each of the three mirror modules weighs, kg, where that is published. Otherwise they share the payload's mass with its boxes. */
  mirrorModuleKg?: number;
}

/** The same spacecraft with its service module, the second of its parts, built out. The plain model it was is kept as the stand-in drawn from afar. */
export function ringModuleFittedOut(model: SpacecraftModel, options: RingModuleOptions = {}): SpacecraftModel {
  const [tube, module] = model.parts;
  if (!hasRingModule(model) || tube.shape !== 'cylinder' || module.shape !== 'cylinder') {
    throw new RangeError(`${model.id}: only a plain service module round a telescope tube along X can be fitted out`);
  }
  const moduleKg = partMassesKg(model).get(module) as number;
  const c0 = module.centreM;
  const hx = module.lengthM / 2;
  const outer = module.radiusM;
  const inner = tube.radiusM;
  /** A point `x` along the module from its middle, at a radius and an angle round the light path, the angle in sixteenths of a turn from +Y. */
  const at = (x: number, radiusM: number, sixteenths: number): Vec3 => {
    const angle = (sixteenths * Math.PI) / 8;
    return [c0[0] + x, c0[1] + radiusM * Math.cos(angle), c0[2] + radiusM * Math.sin(angle)];
  };

  const unit = clamp((outer - inner) / 0.85, 0.3, 1.2);
  const skinM = 0.02 * unit;
  const deckM = 0.03 * unit;
  const within = outer - skinM;
  const midway = (inner + within) / 2;
  const room = within - inner;

  // ── Mass by subsystem ───────────────────────────────────────────────────────
  const propellantKg = Math.min(/launch/.test(model.massBasis) ? LAUNCH_SHARE * model.massKg : 0, 0.7 * moduleKg);
  // Mirrors of a published mass are weighed at it, and the shares are of what is left without them and the propellant.
  const mirrorsKg = 3 * (options.mirrorModuleKg ?? 0);
  const dryKg = moduleKg - propellantKg - mirrorsKg;
  if (dryKg <= 0) throw new RangeError(`${model.id}: the service module's ${moduleKg} kg cannot hold its mirrors and its propellant`);
  const budget = Object.fromEntries(
    (Object.keys(BUS_DRY_SHARE) as PartGroup[]).map((group) => [group, BUS_DRY_SHARE[group] * dryKg])
  ) as Record<PartGroup, number>;
  const propulsionDryKg = budget.propulsion;
  budget.propulsion += propellantKg;
  budget.payload += mirrorsKg;

  // ── Structure ───────────────────────────────────────────────────────────────
  const ring = (label: string, fromX: number): Part => revolve(label, 'composite', 'x', [c0[0] + fromX, c0[1], c0[2]], [
    [0, inner], [0, within], [deckM, within], [deckM, inner], [0, inner]
  ] as Point2[], { group: 'structure', densityFactor: 0.3, areaFactor: 0 });
  const structure: Part[] = [
    // The blanket alone casts the module's shadow, as the plain cylinder did: what is behind it screens nothing more.
    {
      ...cylinder('service module blanket', module.surface, 'x', c0, 2 * hx, outer, {
        hollow: true, openEnded: true, densityFactor: (0.12 * 2 * skinM) / outer, group: 'structure'
      }),
      skin: true
    },
    ring('aft ring deck', -hx),
    ring('forward ring deck', hx - deckM),
    ...inside(grouped('structure', [
      revolve('light path wall', 'composite', 'x', [c0[0] - hx + deckM, c0[1], c0[2]], [[0, inner], [2 * (hx - deckM), inner]], { shellM: 0.004 * unit }),
      cylinder('mirror support platform', 'composite', 'x', at(0.2 * hx, 0, 0), 2 * deckM, inner - 0.004 * unit, { densityFactor: 0.3 }),
      ...[1, 3, 5, 7, 9, 11, 13, 15].map((sixteenths) => box(
        'longeron', 'bare-metal', at(0, within - 0.03 * unit, sixteenths), [2 * (hx - deckM) - 0.02, 0.03 * unit, 0.03 * unit], { densityFactor: 0.5 }
      ))
    ]))
  ];

  // ── Mirror modules: three nests of shells in the light path ─────────────────
  const mirrorR = 0.36 * inner;
  const mirrorM = Math.min(0.6, 1.2 * hx);
  const payload: Part[] = [];
  [4, 28 / 3, 44 / 3].forEach((sixteenths, index) => {
    const centre = at(0.2 * hx, 0.52 * inner, sixteenths);
    // A module's stated mass is shared over its three shells by their radii, which is by their area.
    const shares = [1, 0.7, 0.4];
    shares.forEach((share, shell) => {
      const massKg = options.mirrorModuleKg === undefined ? {} : { massKg: (options.mirrorModuleKg * share) / (shares[0] + shares[1] + shares[2]) };
      payload.push(cylinder(`mirror module ${index + 1}${shell > 0 ? ' inner shells' : ''}`, 'mirror', 'x', centre, mirrorM, share * mirrorR, {
        hollow: true, group: 'payload', densityFactor: 0.5, ...(shell > 0 ? { fine: true } : {}), ...massKg
      }));
    });
  });

  // ── Tanks: four on the diagonals of the ring ────────────────────────────────
  const capacityM3 = Math.max(propellantKg, 0.08 * model.massKg) / (HYDRAZINE_KG_M3 * FILL);
  const tankR = Math.min(Math.cbrt((3 * (capacityM3 / 4)) / (4 * Math.PI)), room / 2 - 0.04, hx - deckM - 0.02);
  const tankKg = (propellantKg + 0.45 * propulsionDryKg) / 4;
  const propulsion: Part[] = [];
  for (const diagonal of [2, 6, 10, 14]) {
    propulsion.push(tank({
      label: `hydrazine tank ${(diagonal + 2) / 4}`, axis: 'x', centreM: at(-0.1 * hx, midway, diagonal), radiusM: tankR, lengthM: 2 * tankR, massKg: tankKg
    }));
    // A line from each tank to the next, across the ring just clear of the light path's wall.
    propulsion.push(pipe('propellant line', at(-hx + deckM + 0.03, midway, diagonal), at(-hx + deckM + 0.03, midway, diagonal + 4), 0.004 * unit + 0.002, 'bare-metal', 'propulsion'));
  }

  // ── Reaction wheels: four on the ring's aft deck, one each side, above and below ──
  const wheelR = Math.min(0.17 * unit, room / 2 - 0.12, (hx - deckM) / 2.6);
  const wheelKg = (0.6 * budget.attitude) / 4;
  const wheels: FittedWheel[] = [];
  const equipment: Part[] = [];
  WHEEL_LAYOUT.pyramid().forEach((axis, index) => {
    const centre = at(-0.45 * hx, midway, 4 * index);
    wheels.push(reactionWheel({ label: `reaction wheel ${index + 1}`, centreM: centre, axis, radiusM: wheelR, heightM: 0.8 * wheelR, massKg: wheelKg }));
    equipment.push(box(
      'reaction wheel bracket', 'bare-metal', [c0[0] - hx + deckM + 0.15 * wheelR, centre[1], centre[2]], [0.3 * wheelR, 1.2 * wheelR, 1.2 * wheelR],
      { group: 'attitude', densityFactor: 0.3 }
    ));
  });

  // ── Boxes in the forward half of the ring, each with its like opposite it ───
  const square = Math.min(0.32 * unit, 0.6 * room);
  const long = 0.55 * hx;
  const pair = (label: string, group: PartGroup, sixteenths: number): void => {
    for (const [index, turn] of [sixteenths, sixteenths + 8].entries()) {
      equipment.push(box(`${label} ${index + 1}`, group === 'power' ? 'black-box' : 'bare-metal', at(0.55 * hx, midway + 0.1 * room, turn), [long, square, square], { group }));
    }
  };
  pair('battery', 'power', 1);
  pair('power control unit', 'power', 5);
  pair('transponder', 'communications', 3);
  pair('data handling unit', 'avionics', 7);
  pair('attitude control computer', 'avionics', 0);
  pair('instrument control unit', 'payload', 4);
  // Heat pipes round the forward deck, from box to box.
  for (let turn = 0; turn < 16; turn += 2) {
    equipment.push(pipe('heat pipe', at(hx - deckM - 0.02, within - 0.04, turn), at(hx - deckM - 0.02, within - 0.04, turn + 2), 0.006 * unit + 0.002));
  }

  // ── Thrusters at the rim, halfway round each quarter ────────────────────────
  // Eight fire along ±X, one at each end of the four diagonals, and four along ±Z. Fired in pairs they turn the
  // spacecraft about any axis without pushing it, and none fires along Y, where the solar wings are.
  const exitR = clamp(0.012 * 2 * outer, 0.008, 0.03);
  const bellM = 2.8 * exitR;
  const reach = (within - 1.5 * exitR - 0.01) * Math.SQRT1_2;
  /** How far along Z a thruster that fires that way has its exit, for the nozzle's rim to lie just inside the blanket. */
  const throughAt = Math.sqrt(within ** 2 - (reach + exitR) ** 2);
  const thrusterKg = (0.35 * propulsionDryKg) / 12;
  const jets: FittedThruster[] = [];
  const corner = (signs: readonly number[]): string => signs.map((sign, axis) => `${sign > 0 ? '+' : '-'}${'XYZ'[axis]}`).join(' ');
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      for (const sz of [1, -1]) {
        jets.push(thruster({
          label: `attitude thruster firing along ${sx > 0 ? '+' : '-'}X, ${corner([sx, sy, sz])} corner`,
          exitM: [c0[0] + sx * hx, c0[1] + sy * reach, c0[2] + sz * reach], exhaust: [sx, 0, 0], role: 'attitude', exitRadiusM: exitR, bellM,
          massKg: thrusterKg, fine: true
        }));
      }
    }
  }
  for (const signs of [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]) {
    jets.push(thruster({
      label: `attitude thruster firing along ${signs[2] > 0 ? '+' : '-'}Z, ${corner(signs)} corner`,
      exitM: [c0[0] + signs[0] * 0.45 * hx, c0[1] + signs[1] * reach, c0[2] + signs[2] * throughAt], exhaust: [0, 0, signs[2]], role: 'attitude',
      exitRadiusM: exitR, bellM, massKg: thrusterKg, fine: true
    }));
  }

  // ── Star trackers on the forward deck, looking the way the telescope looks ──
  const trackers: Assembly[] = [1, -1].map((side) => starTracker({
    label: `star tracker ${side > 0 ? 1 : 2}`, baseM: [c0[0] + hx, c0[1] + side * 0.55 * midway, c0[2] - 0.8 * midway], boresight: [1, 0, 0],
    massKg: 0.05 * budget.attitude
  }));

  // ── Weigh it ────────────────────────────────────────────────────────────────
  const parts: Part[] = [...structure, ...inside(payload), ...propulsion, ...inside(equipment)];
  const assemblies: Assembly[] = [...wheels.map((wheel) => wheel.assembly), ...jets.map((fitted) => fitted.assembly), ...trackers];
  const weighed = withMassBudget(parts, assemblies, budget);

  return {
    ...model,
    assumptions: `${model.assumptions} Inside the service module, the mirror modules, the tanks, the wheels, the boxes and where the `
      + 'thrusters sit are a representative layout round the telescope\'s light path, not this spacecraft\'s own.',
    parts: [tube, ...weighed.parts, ...model.parts.slice(2)],
    assemblies: [...(model.assemblies ?? []), ...weighed.assemblies],
    fittings: { thrusters: jets.map((fitted) => fitted.fitting), wheels: wheels.map((wheel) => wheel.fitting) },
    distant: { ...model, id: `${model.id}-distant` }
  };
}
