import type { ReadonlyVec3, Vec3 } from '../physics/vec';
import { solidMeasure } from './solids';
import {
  partVolumeM3, type Assembly, type Axis, type BoxPart, type CylinderPart, type DishPart, type JointDrive, type LoftPart,
  type LoftSection, type Part, type Point2, type RevolvePart, type RodPart, type SpherePart, type Surface, type TrussPart, type Turn
} from './spacecraftModel';

const DEG = Math.PI / 180;

/** Short ways to write parts and assemblies, shared by every model file. */

export const PANEL_THICKNESS_M = 0.04;
/** Mass per volume of a thin panel relative to a filled equipment box. */
export const PANEL_DENSITY = 0.5;

type Extra<T> = Partial<Omit<T, 'shape' | 'label' | 'surface' | 'centreM'>>;

export function box(label: string, surface: Surface, centreM: ReadonlyVec3, sizeM: ReadonlyVec3, extra: Extra<BoxPart> = {}): BoxPart {
  return { shape: 'box', label, surface, centreM, sizeM, ...extra };
}

export function cylinder(
  label: string, surface: Surface, axis: Axis, centreM: ReadonlyVec3, lengthM: number, radiusM: number,
  extra: Extra<CylinderPart> = {}
): CylinderPart {
  return { shape: 'cylinder', label, surface, axis, centreM, lengthM, radiusM, ...extra };
}

export function sphere(label: string, surface: Surface, centreM: ReadonlyVec3, radiusM: number, extra: Extra<SpherePart> = {}): SpherePart {
  return { shape: 'sphere', label, surface, centreM, radiusM, ...extra };
}

export function dish(label: string, axis: Axis, facing: 1 | -1, centreM: ReadonlyVec3, radiusM: number, depthM = radiusM * 0.3): DishPart {
  return { shape: 'dish', label, surface: 'white-paint', axis, facing, centreM, radiusM, depthM, densityFactor: 0.3 };
}

/** A lattice girder along `axis`; `sectionM` runs along the other two axes in x, y, z order. */
export function truss(
  label: string, axis: Axis, centreM: ReadonlyVec3, lengthM: number, sectionM: readonly [number, number], bayM: number,
  extra: Extra<TrussPart> = {}
): TrussPart {
  return { shape: 'truss', label, surface: 'truss', axis, centreM, lengthM, sectionM, bayM, ...extra };
}

/** A lattice girder with a longeron along each corner of `outline`, written in the two cross axes about its centre line. */
export function latticeGirder(
  label: string, axis: Axis, centreM: ReadonlyVec3, lengthM: number, outline: readonly Point2[], bayM: number,
  extra: Extra<TrussPart> = {}
): TrussPart {
  const us = outline.map((point) => Math.abs(point[0]));
  const vs = outline.map((point) => Math.abs(point[1]));
  return {
    shape: 'truss', label, surface: 'truss', axis, centreM, lengthM, sectionM: [2 * Math.max(...us), 2 * Math.max(...vs)], bayM, outline,
    ...extra
  };
}

const AXIS_INDEX = { x: 0, y: 1, z: 2 } as const;

/**
 * A hull section lofted between outlines. `originM` is where the sections'
 * own coordinates are measured from; the part comes back centred on the box
 * that holds it, as every part is.
 */
export function loft(
  label: string, surface: Surface, axis: Axis, originM: ReadonlyVec3, sections: readonly LoftSection[], extra: Extra<LoftPart> = {}
): LoftPart {
  const raw: LoftPart = { shape: 'loft', label, surface, axis, centreM: originM, sections, ...extra };
  const { lowM, highM } = solidMeasure(raw);
  const shift: Vec3 = [(lowM[0] + highM[0]) / 2, (lowM[1] + highM[1]) / 2, (lowM[2] + highM[2]) / 2];
  const a = AXIS_INDEX[axis];
  const [u, v] = axis === 'x' ? [1, 2] : axis === 'y' ? [0, 2] : [0, 1];
  return {
    ...raw,
    centreM: [originM[0] + shift[0], originM[1] + shift[1], originM[2] + shift[2]],
    sections: sections.map((section) => ({
      atM: section.atM - shift[a], outline: section.outline.map(([p, q]): Point2 => [p - shift[u], q - shift[v]])
    }))
  };
}

/** A rectangle with its corners cut off: half-widths `w` and `h` about (`u`, `v`), chamfer `c`. Eight corners, counter-clockwise. */
export function chamfered(w: number, h: number, c: number, u = 0, v = 0): Point2[] {
  const cut = Math.min(c, 0.7 * w, 0.7 * h);
  return [
    [u + w, v + h - cut], [u + w - cut, v + h], [u + cut - w, v + h], [u - w, v + h - cut],
    [u - w, v + cut - h], [u + cut - w, v - h], [u + w - cut, v - h], [u + w, v + cut - h]
  ];
}

/** A regular outline of `sides` corners at `radiusM`, the first turned `phaseDeg` from the first cross axis. */
export function polygon(sides: number, radiusM: number, phaseDeg = 0): Point2[] {
  return Array.from({ length: sides }, (_, i): Point2 => {
    const angle = (phaseDeg * Math.PI) / 180 + (i / sides) * 2 * Math.PI;
    return [radiusM * Math.cos(angle), radiusM * Math.sin(angle)];
  });
}

/**
 * A profile turned about `axis`. The profile's places along the axis are
 * measured from `originM`; the part comes back centred on its own length.
 */
export function revolve(
  label: string, surface: Surface, axis: Axis, originM: ReadonlyVec3, profile: readonly Point2[], extra: Extra<RevolvePart> = {}
): RevolvePart {
  const along = profile.map((point) => point[0]);
  const middle = (Math.min(...along) + Math.max(...along)) / 2;
  const centreM: Vec3 = [originM[0], originM[1], originM[2]];
  centreM[AXIS_INDEX[axis]] += middle;
  return { shape: 'revolve', label, surface, axis, centreM, profile: profile.map(([s, r]): Point2 => [s - middle, r]), ...extra };
}

/** A round bar from one point to another. */
export function rod(label: string, surface: Surface, fromM: ReadonlyVec3, toM: ReadonlyVec3, radiusM: number, extra: Extra<RodPart> = {}): RodPart {
  return {
    shape: 'rod', label, surface, radiusM,
    centreM: [(fromM[0] + toM[0]) / 2, (fromM[1] + toM[1]) / 2, (fromM[2] + toM[2]) / 2],
    spanM: [toM[0] - fromM[0], toM[1] - fromM[1], toM[2] - fromM[2]],
    ...extra
  };
}

/** The same parts moved by an offset. */
export function moved<T extends Part>(parts: readonly T[], offsetM: ReadonlyVec3): T[] {
  return parts.map((part) => ({
    ...part,
    centreM: [part.centreM[0] + offsetM[0], part.centreM[1] + offsetM[1], part.centreM[2] + offsetM[2]] as Vec3
  }));
}

/** Split one published mass over a group of parts by volume times density factor. Parts with a mass of their own keep it. */
export function sharingMass<T extends Part>(parts: readonly T[], massKg: number): T[] {
  let stated = 0;
  let weight = 0;
  for (const part of parts) {
    if (part.massKg !== undefined) stated += part.massKg;
    else weight += partVolumeM3(part) * (part.densityFactor ?? 1);
  }
  const rest = massKg - stated;
  if (rest < 0 || weight <= 0) throw new RangeError(`Parts already hold ${stated} kg of the ${massKg} kg to share`);
  return parts.map((part) => (part.massKg !== undefined
    ? part
    : { ...part, massKg: (rest * partVolumeM3(part) * (part.densityFactor ?? 1)) / weight }));
}

/** Split one published mass over everything an assembly holds, however deep, by volume times density factor. */
export function weighed(whole: Assembly, massKg: number): Assembly {
  const all: Part[] = [];
  const gather = (node: Assembly): void => {
    all.push(...node.parts);
    for (const child of node.children ?? []) gather(child);
  };
  gather(whole);
  const shared = sharingMass(all, massKg);
  let next = 0;
  const rebuild = (node: Assembly): Assembly => {
    const parts = node.parts.map(() => shared[next++]);
    return node.children ? { ...node, parts, children: node.children.map(rebuild) } : { ...node, parts };
  };
  return rebuild(whole);
}

/** A body direction along one axis. */
export type Heading = '+x' | '-x' | '+y' | '-y' | '+z' | '-z';

/** The turns that carry an assembly's own +X onto a direction of its parent's frame. */
export function heading(direction: Heading): Turn[] {
  switch (direction) {
    case '+x': return [];
    case '-x': return [{ axis: 'z', deg: 180 }];
    case '+y': return [{ axis: 'z', deg: 90 }];
    case '-y': return [{ axis: 'z', deg: -90 }];
    case '+z': return [{ axis: 'y', deg: -90 }];
    case '-z': return [{ axis: 'y', deg: 90 }];
  }
}

/**
 * The turns that carry an assembly's own +X onto any direction of its
 * parent's frame: a turn about Z to the direction's bearing, then a tilt
 * about the turned Y. For a thruster canted off the axes, or a wheel leaning
 * in from a corner.
 */
export function aim(direction: ReadonlyVec3): Turn[] {
  const length = Math.hypot(direction[0], direction[1], direction[2]);
  if (!(length > 0)) throw new RangeError('A direction to aim along has no length');
  const [x, y, z] = [direction[0] / length, direction[1] / length, direction[2] / length];
  const turns: Turn[] = [];
  const bearing = Math.atan2(y, x) / DEG;
  const tilt = -Math.asin(Math.max(-1, Math.min(1, z))) / DEG;
  if (Math.hypot(x, y) > 1e-12 && Math.abs(bearing) > 1e-12) turns.push({ axis: 'z', deg: bearing });
  if (Math.abs(tilt) > 1e-12) turns.push({ axis: 'y', deg: tilt });
  return turns;
}

export interface AssemblyOptions {
  mount?: readonly Turn[];
  drive?: JointDrive;
  children?: readonly Assembly[];
}

export function assembly(label: string, originM: ReadonlyVec3, parts: readonly Part[], options: AssemblyOptions = {}): Assembly {
  return { label, originM, parts, ...options };
}

/** Something written along its own +X, set down with that axis along a direction of the parent's frame. */
export function pointed(
  label: string, originM: ReadonlyVec3, direction: Heading, parts: readonly Part[], children: readonly Assembly[] = [],
  extraTurns: readonly Turn[] = []
): Assembly {
  return { label, originM, mount: [...heading(direction), ...extraTurns], parts, children };
}
