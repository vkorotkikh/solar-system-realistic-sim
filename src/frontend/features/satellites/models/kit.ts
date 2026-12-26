import type { ThrusterRole } from '../control/actuators';
import type { ReadonlyVec3, Vec3 } from '../physics/vec';
import { aim, assembly, box, cylinder, revolve, rod } from './partBuilders';
import {
  partVolumeM3,
  type Assembly, type Axis, type BoxPart, type Part, type PartGroup, type Point2, type RevolvePart, type RodPart, type Surface,
  type ThrusterFitting, type WheelFitting
} from './spacecraftModel';

/**
 * The pieces a spacecraft is put together from once it is modelled down to
 * what is inside its hull: closure panels that can be left off, tanks with
 * their domes, thrusters as nozzles at the places they fire from, reaction
 * wheels in their housings on the axes they spin about, equipment boxes, heat
 * pipes, star trackers and horns.
 *
 * A thruster or a wheel comes back as the assembly to draw and the fitting
 * the control physics reads, made from one set of numbers, so what is drawn
 * is what acts.
 */

const unit = (v: ReadonlyVec3): Vec3 => {
  const length = Math.hypot(v[0], v[1], v[2]);
  if (!(length > 0)) throw new RangeError('A direction has no length');
  return [v[0] / length, v[1] / length, v[2] / length];
};

/** Put parts in a subsystem, but for those that already name their own. */
export function grouped<T extends Part>(group: PartGroup, parts: readonly T[]): T[] {
  return parts.map((part) => (part.group ? part : { ...part, group }));
}

/**
 * Parts that sit inside the hull: they cast no shadow of their own on the
 * flow or the sunlight, whatever the hull is drawn as.
 */
export function inside<T extends Part>(parts: readonly T[]): T[] {
  return parts.map((part) => ({ ...part, areaFactor: 0 }));
}

/** The same for everything an assembly holds, however deep. */
export function insideAssembly(whole: Assembly): Assembly {
  return {
    ...whole,
    parts: inside(whole.parts),
    ...(whole.children ? { children: whole.children.map(insideAssembly) } : {})
  };
}

/** The same for one subsystem's assembly. */
export function groupedAssembly(group: PartGroup, whole: Assembly): Assembly {
  return {
    ...whole,
    parts: grouped(group, whole.parts),
    ...(whole.children ? { children: whole.children.map((child) => groupedAssembly(group, child)) } : {})
  };
}

/**
 * An outer panel or blanket: part of the skin, left off when the hull is
 * opened. A sandwich panel is light for its volume.
 */
export function closure(label: string, surface: Surface, centreM: ReadonlyVec3, sizeM: ReadonlyVec3, extra: Partial<BoxPart> = {}): BoxPart {
  return { ...box(label, surface, centreM, sizeM, { densityFactor: 0.12, group: 'structure' }), skin: true, ...extra };
}

/** The outline of a tank with a rounded dome at each end, from 0 to its length along its axis. */
export function capsuleProfile(radiusM: number, lengthM: number, steps = 5): Point2[] {
  const dome = Math.min(radiusM, lengthM / 2);
  const points: Point2[] = [[0, 0]];
  for (let i = 1; i <= steps; i += 1) {
    const angle = (Math.PI / 2) * (i / steps);
    points.push([dome * (1 - Math.cos(angle)), radiusM * Math.sin(angle)]);
  }
  for (let i = steps - 1; i >= 0; i -= 1) {
    const angle = (Math.PI / 2) * (i / steps);
    points.push([lengthM - dome * (1 - Math.cos(angle)), radiusM * Math.sin(angle)]);
  }
  return points;
}

/** Volume of that tank, m³: a cylinder between two half-ellipsoid domes. */
export function capsuleVolumeM3(radiusM: number, lengthM: number): number {
  const dome = Math.min(radiusM, lengthM / 2);
  return Math.PI * radiusM * radiusM * (lengthM - 2 * dome) + (4 / 3) * Math.PI * radiusM * radiusM * dome;
}

export interface TankSpec {
  label: string;
  axis: Axis;
  centreM: ReadonlyVec3;
  radiusM: number;
  lengthM: number;
  /** Its own mass, empty. */
  massKg: number;
  surface?: Surface;
}

/** A pressure vessel with its domes, inside the hull. */
export function tank({ label, axis, centreM, radiusM, lengthM, massKg, surface = 'titanium' }: TankSpec): RevolvePart {
  const start: Vec3 = [centreM[0], centreM[1], centreM[2]];
  start['xyz'.indexOf(axis)] -= lengthM / 2;
  return {
    ...revolve(label, surface, axis, start, capsuleProfile(radiusM, lengthM), { smooth: true, massKg, group: 'propulsion' }),
    areaFactor: 0
  };
}

/** An electronics box bolted inside the hull. */
export function equipmentBox(
  label: string, centreM: ReadonlyVec3, sizeM: ReadonlyVec3, massKg: number, group: PartGroup = 'avionics', surface: Surface = 'black-box'
): BoxPart {
  return box(label, surface, centreM, sizeM, { massKg, group, areaFactor: 0 });
}

/** A heat pipe or a propellant line run from point to point inside the hull. */
export function pipe(label: string, fromM: ReadonlyVec3, toM: ReadonlyVec3, radiusM = 0.012, surface: Surface = 'copper', group: PartGroup = 'thermal'): RodPart {
  return rod(label, surface, fromM, toM, radiusM, { areaFactor: 0, fine: true, group, sides: 6 });
}

/** The outline of a nozzle bell, from its throat at minus its length to its exit at 0. */
export function bellProfile(throatRadiusM: number, exitRadiusM: number, lengthM: number, steps = 5): Point2[] {
  const points: Point2[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const s = i / steps;
    // A bell opens fast at the throat and straightens toward the exit.
    points.push([-lengthM * (1 - s), throatRadiusM + (exitRadiusM - throatRadiusM) * Math.sqrt(s)]);
  }
  return points;
}

export interface ThrusterSpec {
  label: string;
  /** Centre of the nozzle's exit, in the frame the thruster is mounted in, m. */
  exitM: ReadonlyVec3;
  /** The way the jet leaves. The spacecraft is pushed the other way. */
  exhaust: ReadonlyVec3;
  /** Thrust, N, and specific impulse, s. Left out where the hardware table rates the thruster. */
  thrustN?: number;
  ispS?: number;
  role: ThrusterRole;
  /** Radius of the nozzle's exit and length of its bell, m. */
  exitRadiusM: number;
  bellM: number;
  /** Mass of the thruster with its valve, kg. */
  massKg: number;
  /** What the bell is made of: a radiation-cooled bell is dark, a small steel one bare. */
  bell?: Surface;
  /** Small thrusters are drawn only up close. */
  fine?: boolean;
}

export interface FittedThruster {
  assembly: Assembly;
  fitting: ThrusterFitting;
}

/**
 * A thruster: its bell, the chamber behind the throat and the valve behind
 * that, drawn along the jet with the exit at `exitM`. The fitting fires from
 * the same point along the same line.
 */
export function thruster(spec: ThrusterSpec): FittedThruster {
  const { label, exitM, thrustN, ispS, role, exitRadiusM: exit, bellM, massKg, bell = 'bare-metal', fine = false } = spec;
  const exhaust = unit(spec.exhaust);
  const throat = Math.max(exit * 0.22, 0.004);
  const chamber = Math.max(exit * 0.45, 0.012);
  const chamberM = bellM * 0.5;
  const valveM = Math.max(bellM * 0.35, 0.03);
  const sides = exit > 0.08 ? 20 : 10;
  const extra = { group: 'propulsion' as const, ...(fine ? { fine: true } : {}) };
  const parts: Part[] = [
    revolve(`${label} bell`, bell, 'x', [0, 0, 0], bellProfile(throat, exit, bellM, exit > 0.08 ? 6 : 4), { sides, smooth: true, shellM: 0.0015, ...extra }),
    cylinder(`${label} chamber`, 'bare-metal', 'x', [-bellM - chamberM / 2, 0, 0], chamberM, chamber, { ...extra }),
    box(`${label} valve`, 'black-box', [-bellM - chamberM - valveM / 2, 0, 0], [valveM, chamber * 2.4, chamber * 2.4], { ...extra })
  ];
  // The mass is the thruster's own: shared over its three parts by volume, the bell as the thin shell it is.
  const volumes = [0.02, 1, 1.4];
  const total = volumes[0] + volumes[1] + volumes[2];
  const weighed = parts.map((part, index) => ({ ...part, massKg: (massKg * volumes[index]) / total }));
  return {
    assembly: assembly(label, exitM, weighed, { mount: aim(exhaust) }),
    fitting: {
      label, positionM: [exitM[0], exitM[1], exitM[2]], exhaust, role,
      ...(thrustN === undefined ? {} : { thrustN }), ...(ispS === undefined ? {} : { ispS })
    }
  };
}

export interface WheelSpec {
  label: string;
  /** Centre of the rotor, in the frame the wheel is mounted in, m. */
  centreM: ReadonlyVec3;
  /** Spin axis. */
  axis: ReadonlyVec3;
  /** Radius and height of the housing, m. */
  radiusM: number;
  heightM: number;
  massKg: number;
}

export interface FittedWheel {
  assembly: Assembly;
  fitting: WheelFitting;
}

/**
 * A reaction wheel in its housing: a drum with a domed lid about the spin
 * axis, on a plate carried by three isolators. Inside the hull.
 */
export function reactionWheel({ label, centreM, axis, radiusM: r, heightM: h, massKg }: WheelSpec): FittedWheel {
  const spin = unit(axis);
  const housing = revolve(`${label} housing`, 'bare-metal', 'x', [0, 0, 0], [
    [-h / 2, 0], [-h / 2, r], [h * 0.2, r], [h * 0.38, r * 0.82], [h / 2, r * 0.45], [h / 2, 0]
  ], { sides: 20, massKg: massKg * 0.88 });
  const plate = box(`${label} mounting plate`, 'composite', [-h / 2 - 0.012, 0, 0], [0.024, r * 2.3, r * 2.3], { massKg: massKg * 0.06 });
  const isolators = [0, 1, 2].map((k) => {
    const angle = (2 * Math.PI * k) / 3 + Math.PI / 6;
    return cylinder(`${label} isolator`, 'dark', 'x', [-h / 2 - 0.045, r * 0.95 * Math.cos(angle), r * 0.95 * Math.sin(angle)], 0.042, r * 0.16, {
      massKg: (massKg * 0.06) / 3, fine: true
    });
  });
  const parts = inside(grouped('attitude', [housing, plate, ...isolators]));
  return {
    assembly: assembly(label, centreM, parts, { mount: aim(spin) }),
    fitting: { label, positionM: [centreM[0], centreM[1], centreM[2]], axis: spin }
  };
}

export interface TrackerSpec {
  label: string;
  /** Where the head's base sits, m. */
  baseM: ReadonlyVec3;
  /** The way it looks. */
  boresight: ReadonlyVec3;
  massKg: number;
  /** Size against the usual head, which is 0.32 m long and 0.2 m across its baffle. Default 1. */
  scale?: number;
}

/** A star tracker's optical head: a short body and a flared baffle that keeps stray light out. */
export function starTracker({ label, baseM, boresight, massKg, scale: k = 1 }: TrackerSpec): Assembly {
  const parts: Part[] = [
    cylinder(`${label} body`, 'black-blanket', 'x', [0.06 * k, 0, 0], 0.12 * k, 0.06 * k, { massKg: massKg * 0.7 }),
    revolve(`${label} baffle`, 'dark', 'x', [0.12 * k, 0, 0], [[0, 0.055 * k], [0.1 * k, 0.075 * k], [0.2 * k, 0.1 * k]], {
      sides: 14, massKg: massKg * 0.3, shellM: 0.001
    })
  ];
  return assembly(label, baseM, grouped('attitude', parts), { mount: aim(boresight) });
}

/** A horn antenna: a waveguide feed and a flared mouth, looking along `boresight`. */
export function horn(label: string, baseM: ReadonlyVec3, boresight: ReadonlyVec3, mouthRadiusM: number, lengthM: number, massKg: number): Assembly {
  const feed = Math.max(mouthRadiusM * 0.25, 0.02);
  const parts: Part[] = [
    cylinder(`${label} feed`, 'bare-metal', 'x', [lengthM * 0.15, 0, 0], lengthM * 0.3, feed, { massKg: massKg * 0.4 }),
    revolve(`${label} mouth`, 'white-paint', 'x', [lengthM * 0.3, 0, 0], [[0, feed], [lengthM * 0.7, mouthRadiusM]], { sides: 16, massKg: massKg * 0.6, shellM: 0.0015 })
  ];
  return assembly(label, baseM, grouped('communications', parts), { mount: aim(boresight) });
}

/** What each subsystem of a model weighs, kg, from the masses its parts were given or share. */
export function massBudgetKg(masses: ReadonlyMap<Part, number>): Record<PartGroup | 'other', number> {
  const budget: Record<PartGroup | 'other', number> = {
    structure: 0, propulsion: 0, attitude: 0, power: 0, thermal: 0, payload: 0, communications: 0, avionics: 0, other: 0
  };
  for (const [part, massKg] of masses) budget[part.group ?? 'other'] += massKg;
  return budget;
}

/**
 * Give every part a mass from a budget by subsystem. A part that states its
 * own mass keeps it; the rest of its subsystem's budget is shared among the
 * subsystem's other parts by volume times density factor. A part with no
 * subsystem counts as structure. The budget's total is the spacecraft's mass.
 */
export function withMassBudget(
  parts: readonly Part[], assemblies: readonly Assembly[], budgetKg: Readonly<Record<PartGroup, number>>
): { parts: Part[]; assemblies: Assembly[] } {
  const all: Part[] = [...parts];
  const gather = (node: Assembly): void => {
    all.push(...node.parts);
    for (const child of node.children ?? []) gather(child);
  };
  for (const node of assemblies) gather(node);

  const stated: Record<string, number> = {};
  const weight: Record<string, number> = {};
  for (const part of all) {
    const group = part.group ?? 'structure';
    if (part.massKg !== undefined) stated[group] = (stated[group] ?? 0) + part.massKg;
    else weight[group] = (weight[group] ?? 0) + partVolumeM3(part) * (part.densityFactor ?? 1);
  }
  const perWeight: Record<string, number> = {};
  for (const group of Object.keys(budgetKg) as PartGroup[]) {
    const rest = budgetKg[group] - (stated[group] ?? 0);
    const shared = weight[group] ?? 0;
    if (rest < -1e-9) throw new RangeError(`The ${group} parts already hold ${stated[group]} kg of a budget of ${budgetKg[group]} kg`);
    if (shared <= 0 && rest > 1e-6) throw new RangeError(`No ${group} part is left to take ${rest} kg of the budget`);
    perWeight[group] = shared > 0 ? rest / shared : 0;
  }
  const weigh = <T extends Part>(part: T): T => {
    const group = part.group ?? 'structure';
    if (part.massKg !== undefined) return part.group ? part : { ...part, group };
    return { ...part, group, massKg: perWeight[group] * partVolumeM3(part) * (part.densityFactor ?? 1) };
  };
  const rebuild = (node: Assembly): Assembly => ({
    ...node,
    parts: node.parts.map(weigh),
    ...(node.children ? { children: node.children.map(rebuild) } : {})
  });
  return { parts: parts.map(weigh), assemblies: assemblies.map(rebuild) };
}
