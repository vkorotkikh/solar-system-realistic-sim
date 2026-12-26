import type { ReadonlyVec3, Vec3 } from '../physics/vec';
import {
  partVolumeM3, type Assembly, type Axis, type BoxPart, type CylinderPart, type DishPart, type JointDrive, type Part,
  type SpherePart, type Surface, type TrussPart, type Turn
} from './spacecraftModel';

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
