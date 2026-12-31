import type { BufferGeometry, Matrix4, Mesh, Object3D } from 'three';

/** Local metres from the stern. +X starboard, +Y dorsal, +Z bow. */
export type DamagePoint = [number, number, number];

export interface DamageShot {
  kind: 'rail' | 'blast';
  origin: DamagePoint;
  direction: DamagePoint;
  /** Fictional drill intensity in (0, 1]. Defaults to 1. */
  energy?: number;
}

export interface DamageMesh {
  mesh: Mesh;
  /** Mesh-local coordinates to hull metres, including the independent boat scale. */
  matrix: Matrix4;
  /** Unmodified displayed asset. Restore this buffer on repair. */
  source: BufferGeometry;
  /** Canonical surface, subdivided only where the original spans several plates. */
  geometry: BufferGeometry;
  /** Triangle indices into geometry. Omitted for the whole mesh. */
  faces?: Uint32Array;
}

export interface DamagePart {
  id: string;
  name: string;
  kind: 'armor' | 'structure' | 'railgun' | 'dropship';
  center: DamagePoint;
  bounds: { min: DamagePoint; max: DamagePoint };
  meshes: DamageMesh[];
  readonly health: number;
  readonly disabled: boolean;
  readonly launched: boolean;
  /** Last contact survives history eviction for a rebound hull. */
  readonly lastHit?: { point: DamagePoint; direction: DamagePoint };
}

export interface DamagePartHit {
  id: string;
  name: string;
  kind: DamagePart['kind'];
  point: DamagePoint;
  loss: number;
  /** Health immediately after this event, even if more hits follow. */
  health: number;
}

export interface DamageEvent {
  id: number;
  kind: DamageShot['kind'];
  direction: DamagePoint;
  entry: DamagePoint;
  entryNormal: DamagePoint;
  exit: DamagePoint | null;
  exitNormal: DamagePoint | null;
  /** Exit, stopped round, or blast centre. */
  end: DamagePoint;
  radius: number;
  breachRadius: number;
  energy: number;
  remainingEnergy: number;
  entryPartId?: string;
  exitPartId?: string;
  parts: DamagePartHit[];
  affected: { id: string; name: string; point: DamagePoint; loss: number }[];
}

export interface DamageCompartment {
  id: string;
  name: string;
  health: number;
  /** Pressure relative to nominal, null for unpressurized machinery. */
  pressure: number | null;
}

export interface DamageState {
  impact(shot: DamageShot): DamageEvent | null;
  step(seconds: number): void;
  reset(): void;
  /** Release cuts on repair or before unbinding. Returns an unsubscribe function. */
  onReset(listener: (reason: 'repair' | 'unbind') => void): () => void;
  /** Bind the unmodified Scirocco root at any world pose. Null uses a hull envelope. */
  setHull(ship: Object3D | null): void;
  /** Boat indices are zero-based. Repair does not recall a launched boat. */
  setLaunched(index: number, launched: boolean): void;
  dropHealth(index: number): number;
  canLaunch(index: number): boolean;
  /** Bindings stay stable until setHull, including across repairs. */
  readonly parts: DamagePart[];
  readonly history: DamageEvent[];
  readonly compartments: DamageCompartment[];
  /** Health in layout.nozzles order. */
  readonly drives: number[];
  readonly hull: number;
  readonly pressure: number;
  readonly thrust: number;
  readonly attitude: number;
  /** Fraction of the maximum CO₂ leak rate, weighted by main and nacelle tank capacity. */
  readonly tankLeak: number;
}

export function createDamage(ship?: Object3D | null): DamageState;
export function isPartDisabled(health: number): boolean;
export const damagePresets: {
  name: string;
  origin: DamagePoint;
  direction: DamagePoint;
  partId?: string;
  focus?: DamagePoint;
}[];
