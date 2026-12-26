import type { Vec3 } from '../physics/vec';
import { BUS_DRY_SHARE } from './bus';
import { grouped, inside, pipe, tank, thruster, withMassBudget, type FittedThruster } from './kit';
import { box, cylinder, revolve, rod } from './partBuilders';
import { partMassesKg, type Assembly, type Part, type PartGroup, type SpacecraftModel, type Surface } from './spacecraftModel';

/**
 * The drum of a spinning satellite built as what such a drum is rather than
 * drawn as one solid cylinder: a skin of solar cells that can be left off,
 * round a central tube and an equipment platform across the middle, with the
 * hydrazine tanks through the platform, the electronics on both of its faces
 * and the thrusters at the rim.
 *
 * Nothing here is any one spacecraft's own layout. It is how a spin-stabilised
 * satellite is usually put together, scaled to the drum the model already
 * had and filling exactly the cylinder that drum filled. Everything is set
 * out in opposite pairs of equal mass, so the drum stays balanced about its
 * spin axis. The model's mass, its other parts and what each of them weighs
 * stay as they were; the drum takes the mass the cylinder had and shares it
 * by subsystem.
 *
 * A spinner has no reaction wheels and the control physics gives it no
 * steering, so its thrusters are drawn and weighed but fire nothing.
 */

const HYDRAZINE_KG_M3 = 1_004;
/** Hydrazine carried, as a share of the spacecraft's mass: what the hardware table takes where nothing is published. */
export const DRUM_PROPELLANT_SHARE = 0.05;
/** What the four tanks could hold, as a share of the spacecraft's mass, nine tenths full. */
const TANK_SHARE = 0.08;
const FILL = 0.9;

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Whether a model's first part is the plain drum of a spinning satellite, turning about body Z. */
export function hasDrumBody(model: SpacecraftModel): boolean {
  const body = model.parts[0];
  return Boolean(body) && model.attitude === 'spin' && body.shape === 'cylinder' && body.axis === 'z'
    && body.endRadiusM === undefined && !body.hollow && /\bdrum\b/.test(body.label);
}

/** The same spacecraft with its drum, the first of its parts, built out. The plain model it was is kept as the stand-in drawn from afar. */
export function drumFittedOut(model: SpacecraftModel): SpacecraftModel {
  const body = model.parts[0];
  if (!hasDrumBody(model) || body.shape !== 'cylinder') throw new RangeError(`${model.id}: only a plain drum turning about Z can be fitted out`);
  const drumKg = partMassesKg(model).get(body) as number;
  const R = body.radiusM;
  const hw = body.lengthM / 2;
  const c0 = body.centreM;
  const at = (x: number, y: number, w: number): Vec3 => [c0[0] + x, c0[1] + y, c0[2] + w];
  /** A point at a radius and an angle round the spin axis, the angle in eighths of a turn from +X. */
  const round = (radiusM: number, eighths: number, w: number): Vec3 => {
    const angle = (eighths * Math.PI) / 4;
    return at(radiusM * Math.cos(angle), radiusM * Math.sin(angle), w);
  };

  const unit = clamp(R / 1.2, 0.3, 1.2);
  const skinM = 0.02 * unit;
  const deckM = 0.03 * unit;
  const within = R - skinM;
  const roof = hw - deckM;
  const tubeR = 0.3 * R;
  const face = deckM / 2 + 0.01;

  // ── Mass by subsystem ───────────────────────────────────────────────────────
  const propellantKg = Math.min(DRUM_PROPELLANT_SHARE * model.massKg, 0.5 * drumKg);
  const dryKg = drumKg - propellantKg;
  const budget = Object.fromEntries(
    (Object.keys(BUS_DRY_SHARE) as PartGroup[]).map((group) => [group, BUS_DRY_SHARE[group] * dryKg])
  ) as Record<PartGroup, number>;
  const propulsionDryKg = budget.propulsion;
  budget.propulsion += propellantKg;

  // ── Thrusters: two firing out through the rim at the platform, two along the spin axis at each end ──
  const exitR = clamp(0.024 * R, 0.008, 0.03);
  const bellM = 2.8 * exitR;
  const longM = bellM * 1.5 + Math.max(bellM * 0.35, 0.03);
  const thrusterKg = (0.35 * propulsionDryKg) / 6;
  const jets: FittedThruster[] = [];
  for (const side of [1, -1]) {
    jets.push(thruster({
      label: `radial thruster, ${side > 0 ? '+' : '-'}Y rim`, exitM: at(0, side * (R - 0.003), 0), exhaust: [0, side, 0], role: 'translation',
      exitRadiusM: exitR, bellM, massKg: thrusterKg, fine: true
    }));
    for (const end of [1, -1]) {
      // Between the boxes, three sixteenths of a turn round from the radial thruster on its side.
      const seat = round(0.86 * within, side > 0 ? 3.5 : 7.5, end * (hw - 0.003));
      jets.push(thruster({
        label: `axial thruster, ${end > 0 ? '+' : '-'}Z end, ${side > 0 ? '+' : '-'}Y side`, exitM: seat, exhaust: [0, 0, end], role: 'attitude',
        exitRadiusM: exitR, bellM, massKg: thrusterKg, fine: true
      }));
    }
  }

  // ── Tanks: four spheres through the platform, close round the tube on the diagonals ──
  const eachM3 = (TANK_SHARE * model.massKg) / (HYDRAZINE_KG_M3 * FILL) / 4;
  const tankR = Math.min(Math.cbrt((3 * eachM3) / (4 * Math.PI)), (within - tubeR) / 2 - 0.03, roof - 0.02);
  const tankAt = tubeR + tankR + 0.02;
  const tankKg = (propellantKg + 0.45 * propulsionDryKg) / 4;
  const propulsion: Part[] = [];
  for (const diagonal of [1, 3, 5, 7]) {
    propulsion.push(tank({
      label: `hydrazine tank ${(diagonal + 1) / 2}`, axis: 'z', centreM: round(tankAt, diagonal, 0), radiusM: tankR, lengthM: 2 * tankR, massKg: tankKg
    }));
    // A line from each tank to the next, round the tube.
    propulsion.push(pipe(
      'propellant line', round(tankAt, diagonal, -tankR - 0.01), round(tankAt, diagonal + 2, -tankR - 0.01), 0.004 * unit + 0.002, 'bare-metal', 'propulsion'
    ));
  }

  // ── Boxes on both faces of the platform, each with its like opposite it ─────
  const high = clamp(0.3 * unit, 0.08, roof - face - longM - 0.03);
  // On the axes: as far out as its outer corners allow. On the diagonals: a square footprint outboard of the tanks.
  const wide = 0.55 * (within - tubeR);
  const deep = 0.36 * (within - tubeR);
  const onAxisAt = Math.sqrt((within - 0.01) ** 2 - (wide / 2) ** 2) - deep / 2;
  const square = clamp((within - 0.03 - (tankAt + tankR)) / Math.SQRT2, 0.05, 0.3 * unit);
  const diagonalAt = within - 0.01 - square / Math.SQRT2;
  const equipment: Part[] = [];
  const pair = (label: string, group: PartGroup, surface: Surface, eighths: number, end: 1 | -1): void => {
    for (const [index, turn] of [eighths, eighths + 4].entries()) {
      const onAxis = turn % 2 === 0;
      const alongX = turn % 4 === 0;
      const size: Vec3 = onAxis ? [alongX ? deep : wide, alongX ? wide : deep, high] : [square, square, high];
      equipment.push(box(`${label} ${index + 1}`, surface, round(onAxis ? onAxisAt : diagonalAt, turn, end * (face + high / 2)), size, { group }));
    }
  };
  pair('battery pack', 'power', 'black-box', 0, 1);
  pair('transponder', 'communications', 'bare-metal', 2, 1);
  pair('payload electronics unit', 'payload', 'gold-foil', 1, 1);
  pair('data handling unit', 'avionics', 'black-box', 3, 1);
  pair('power conditioning unit', 'power', 'bare-metal', 0, -1);
  pair('telemetry and command unit', 'avionics', 'black-box', 2, -1);
  pair('amplifier', 'communications', 'white-paint', 1, -1);
  pair('payload signal processor', 'payload', 'black-box', 3, -1);
  // A weather satellite's radiometer looks out along the tube.
  if (model.kind === 'weather') {
    equipment.push(cylinder('radiometer telescope', 'dark', 'z', at(0, 0, 0), 1.4 * hw, 0.8 * tubeR, { hollow: true, group: 'payload', densityFactor: 0.1 }));
  }
  // What tells the drum where it points and keeps its wobble down: sensors looking out at the rim, dampers along it.
  for (const side of [1, -1]) {
    equipment.push(
      box(`Sun sensor ${side > 0 ? 1 : 2}`, 'black-box', at(side * (within - 0.04 * unit), 0, 0), [0.06 * unit, 0.08 * unit, 0.08 * unit], { group: 'attitude', fine: true }),
      box(`Earth sensor ${side > 0 ? 1 : 2}`, 'dark', round(within - 0.05 * unit, side > 0 ? 2.5 : 6.5, 0), [0.07 * unit, 0.07 * unit, 0.1 * unit], { group: 'attitude', fine: true }),
      rod(`nutation damper ${side > 0 ? 1 : 2}`, 'bare-metal', round(0.93 * within, side > 0 ? 1.5 : 5.5, -0.35 * hw), round(0.93 * within, side > 0 ? 1.5 : 5.5, 0.35 * hw), 0.012 * unit, { group: 'attitude', fine: true })
    );
  }

  // ── Structure ───────────────────────────────────────────────────────────────
  // The skin alone casts the drum's shadow, as the plain cylinder did: what is behind it screens nothing more.
  const structure: Part[] = [
    cylinder('end deck, -Z', 'composite', 'z', at(0, 0, -hw + deckM / 2), deckM, within, { group: 'structure', densityFactor: 0.3, areaFactor: 0 }),
    cylinder('end deck, +Z', 'composite', 'z', at(0, 0, hw - deckM / 2), deckM, within, { group: 'structure', densityFactor: 0.3, areaFactor: 0 }),
    {
      ...cylinder(body.label.replace(/^drum\b/, 'drum skin'), body.surface, 'z', at(0, 0, 0), 2 * hw, R, {
        hollow: true, openEnded: true, densityFactor: (0.12 * 2 * skinM) / R, group: 'structure'
      }),
      skin: true
    },
    ...inside(grouped('structure', [
      revolve('central tube', 'composite', 'z', at(0, 0, -roof), [[0, tubeR], [2 * roof, tubeR]], { shellM: 0.004 * unit }),
      cylinder('equipment platform', 'composite', 'z', at(0, 0, 0), deckM, within, { densityFactor: 0.3 }),
      ...[0.5, 2.5, 4.5, 6.5].flatMap((eighths) => [1, -1].map((end) => rod(
        'platform strut', 'bare-metal', round(tubeR, eighths, end * (roof - 0.02)), round(0.95 * within, eighths, end * (deckM / 2)), 0.012 * unit, { fine: true }
      )))
    ]))
  ];

  // ── Weigh it ────────────────────────────────────────────────────────────────
  const parts: Part[] = [...structure, ...propulsion, ...inside(equipment)];
  const assemblies: Assembly[] = jets.map((fitted) => fitted.assembly);
  const present = new Set<PartGroup>();
  const note = (part: Part): void => { present.add(part.group ?? 'structure'); };
  parts.forEach(note);
  assemblies.forEach((whole) => whole.parts.forEach(note));
  for (const group of Object.keys(budget) as PartGroup[]) {
    // A subsystem with no part of its own in the drum, such as its thermal blankets, is carried in the structure.
    if (!present.has(group)) {
      budget.structure += budget[group];
      budget[group] = 0;
    }
  }
  const weighed = withMassBudget(parts, assemblies, budget);

  return {
    ...model,
    assumptions: `${model.assumptions} Inside the drum, the tube, the platform, the tanks, the boxes and where the thrusters sit `
      + 'are a usual layout for a spinning satellite scaled to the drum, not this spacecraft\'s own.',
    parts: [...weighed.parts, ...model.parts.slice(1)],
    assemblies: [...(model.assemblies ?? []), ...weighed.assemblies],
    distant: { ...model, id: `${model.id}-distant` }
  };
}
