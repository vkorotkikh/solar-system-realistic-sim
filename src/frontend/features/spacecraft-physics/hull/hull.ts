import type { Sourced } from './materials';
import type { Shield } from './shields';

/**
 * A spacecraft as the impact and cabin physics see it: what it holds
 * (compartments), what protects each part of it (zones, each with one
 * shield), and where its walls are (flat elements in the body frame).
 *
 * Nothing here knows which spacecraft it is. A craft plugs in by handing a
 * `HullBuilder` its compartments, shields and wall surfaces; the station
 * does it from its 3D model, a ship from a list of cylinders and plates.
 */
export type Vec3 = [number, number, number];
export type ReadonlyVec3 = readonly [number, number, number];

/** A volume that holds something a hole would let out, or equipment a hole would damage. */
export interface Compartment {
  id: string;
  name: string;
  /** `cabin`: people breathe it. `tank`: propellant or gas. `equipment`: unpressurised. */
  kind: 'cabin' | 'tank' | 'equipment';
  /** Free volume, m³. For a cabin, the air a leak has to empty. */
  volumeM3: number;
  volume: Sourced;
}

/** A stretch of wall with one shield over one compartment. */
export interface Zone {
  id: string;
  name: string;
  compartmentId: string;
  shieldId: string;
}

/** One flat piece of wall. */
export interface HullElement {
  /** Index into the hull's zones. */
  zone: number;
  a: Vec3;
  b: Vec3;
  c: Vec3;
  /** Outward unit normal. */
  normal: Vec3;
  centroid: Vec3;
  areaM2: number;
}

export interface Hull {
  id: string;
  name: string;
  /** What the body axes are, in words. */
  axes: string;
  compartments: readonly Compartment[];
  shields: Readonly<Record<string, Shield>>;
  zones: readonly Zone[];
  elements: readonly HullElement[];
  /**
   * Everything that can stand between space and a wall: nine numbers a
   * triangle. The walls themselves are in it, and so is whatever else was
   * added with `blocker` (a truss, an array, another vehicle).
   */
  blockers: Float64Array;
  /** Mass, kg, and centre of mass, m, when the craft gives them: for the push of a hit and of a leak. */
  massKg?: number;
  centreOfMassM?: ReadonlyVec3;
  /** Inertia tensor about the centre of mass, kg·m², row by row. */
  inertiaKgM2?: readonly [number, number, number, number, number, number, number, number, number];
}

export function subtract(a: ReadonlyVec3, b: ReadonlyVec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function cross(a: ReadonlyVec3, b: ReadonlyVec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function dot(a: ReadonlyVec3, b: ReadonlyVec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function length(a: ReadonlyVec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function unit(a: ReadonlyVec3): Vec3 {
  const size = length(a);
  if (!(size > 0)) throw new Error('A direction needs a length.');
  return [a[0] / size, a[1] / size, a[2] / size];
}

/** Picks the zone of a piece of wall from which way it faces and where it is. */
export type ZonePicker = (normal: ReadonlyVec3, centroid: ReadonlyVec3) => string;

/**
 * Collects a hull. Walls are cut into strips no deeper than `maxEdgeM`,
 * so that shadowing is decided piece by piece.
 */
export class HullBuilder {
  private readonly compartments = new Map<string, Compartment>();
  private readonly shields = new Map<string, Shield>();
  private readonly zones: Zone[] = [];
  private readonly zoneIndex = new Map<string, number>();
  private readonly elements: HullElement[] = [];
  private readonly blockers: number[] = [];

  constructor(
    private readonly id: string, private readonly name: string, private readonly axes: string, private readonly maxEdgeM = 1.5
  ) {}

  compartment(compartment: Compartment): this {
    this.compartments.set(compartment.id, compartment);
    return this;
  }

  shield(shield: Shield): this {
    this.shields.set(shield.id, shield);
    return this;
  }

  zone(zone: Zone): this {
    if (!this.compartments.has(zone.compartmentId)) throw new Error(`Zone ${zone.id} names an unknown compartment ${zone.compartmentId}.`);
    if (!this.shields.has(zone.shieldId)) throw new Error(`Zone ${zone.id} names an unknown shield ${zone.shieldId}.`);
    if (this.zoneIndex.has(zone.id)) throw new Error(`Zone ${zone.id} is given twice.`);
    this.zoneIndex.set(zone.id, this.zones.length);
    this.zones.push(zone);
    return this;
  }

  /** Something that casts a shadow and is not itself assessed. Triangles as nine numbers each. */
  blocker(triangles: ArrayLike<number>): this {
    for (let k = 0; k < triangles.length; k += 1) this.blockers.push(triangles[k]);
    return this;
  }

  /**
   * Wall surface, as triangles wound anticlockwise seen from outside (nine
   * numbers each). `zone` is a zone's id, or a function that picks one for
   * each piece.
   */
  wall(triangles: ArrayLike<number>, zone: string | ZonePicker): this {
    this.blocker(triangles);
    for (let k = 0; k + 8 < triangles.length; k += 9) {
      this.piece(
        [triangles[k], triangles[k + 1], triangles[k + 2]],
        [triangles[k + 3], triangles[k + 4], triangles[k + 5]],
        [triangles[k + 6], triangles[k + 7], triangles[k + 8]],
        zone
      );
    }
    return this;
  }

  /** Adds a triangle, cut down first if it is longer than `maxEdgeM`. */
  private piece(a: Vec3, b: Vec3, c: Vec3, zone: string | ZonePicker): void {
    const ab = length(subtract(b, a));
    const bc = length(subtract(c, b));
    const ca = length(subtract(a, c));
    if (Math.max(ab, bc, ca) > this.maxEdgeM) {
      // Turn it so that a is the corner facing the shortest side, and cut across in strips along that side.
      if (ab <= bc && ab <= ca) { this.strips(c, a, b, Math.max(bc, ca), zone); return; }
      if (ca <= ab && ca <= bc) { this.strips(b, c, a, Math.max(ab, bc), zone); return; }
      this.strips(a, b, c, Math.max(ab, ca), zone);
      return;
    }
    this.flat(a, b, c, zone);
  }

  /** Keeps one triangle as it is. */
  private flat(a: Vec3, b: Vec3, c: Vec3, zone: string | ZonePicker): void {
    const n = cross(subtract(b, a), subtract(c, a));
    const twiceArea = length(n);
    if (!(twiceArea > 1e-12)) return;
    const normal: Vec3 = [n[0] / twiceArea, n[1] / twiceArea, n[2] / twiceArea];
    const centroid: Vec3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    const id = typeof zone === 'string' ? zone : zone(normal, centroid);
    const index = this.zoneIndex.get(id);
    if (index === undefined) throw new Error(`Wall given to unknown zone ${id}.`);
    this.elements.push({ zone: index, a, b, c, normal, centroid, areaM2: twiceArea / 2 });
  }

  /** Cuts a triangle parallel to its side bc into strips no deeper than `maxEdgeM`; long narrow triangles stay few and well shaped. */
  private strips(a: Vec3, b: Vec3, c: Vec3, longestM: number, zone: string | ZonePicker): void {
    const count = Math.max(2, Math.ceil(longestM / this.maxEdgeM));
    const at = (from: Vec3, to: Vec3, share: number): Vec3 => [
      from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share
    ];
    for (let k = 0; k < count; k += 1) {
      const p0 = at(a, b, k / count);
      const q0 = at(a, c, k / count);
      const p1 = at(a, b, (k + 1) / count);
      const q1 = at(a, c, (k + 1) / count);
      this.flat(p0, p1, q1, zone);
      if (k > 0) this.flat(p0, q1, q0, zone);
    }
  }

  build(extra: Pick<Hull, 'massKg' | 'centreOfMassM' | 'inertiaKgM2'> = {}): Hull {
    const used = new Set(this.elements.map((element) => element.zone));
    for (let index = 0; index < this.zones.length; index += 1) {
      if (!used.has(index)) throw new Error(`Zone ${this.zones[index].id} has no wall.`);
    }
    return {
      id: this.id, name: this.name, axes: this.axes,
      compartments: [...this.compartments.values()],
      shields: Object.fromEntries(this.shields),
      zones: this.zones,
      elements: this.elements,
      blockers: Float64Array.from(this.blockers),
      ...extra
    };
  }
}

/** Wall area of each zone, m², in the order of the hull's zones. */
export function zoneAreasM2(hull: Hull): number[] {
  const areas = hull.zones.map(() => 0);
  for (const element of hull.elements) areas[element.zone] += element.areaM2;
  return areas;
}
