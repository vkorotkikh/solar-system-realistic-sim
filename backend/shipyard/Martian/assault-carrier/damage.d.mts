import type { Object3D } from 'three';

/** Local metres from the stern. +X starboard, +Y dorsal, +Z bow. */
export type DamagePoint = [number, number, number];

export interface DamageShot {
  kind: 'rail' | 'blast';
  origin: DamagePoint;
  direction: DamagePoint;
  /** Fictional drill intensity in (0, 1]. Defaults to 1. */
  energy?: number;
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
  /** Bind the unmodified Scirocco root at any world pose. Null uses a hull envelope. */
  setHull(ship: Object3D | null): void;
  readonly history: DamageEvent[];
  readonly compartments: DamageCompartment[];
  /** Health in layout.nozzles order. */
  readonly drives: number[];
  readonly hull: number;
  readonly pressure: number;
  readonly thrust: number;
  readonly attitude: number;
  /** Fraction of the maximum leak rate. */
  readonly tankLeak: number;
}

export function createDamage(ship?: Object3D | null): DamageState;
export const damagePresets: { name: string; origin: DamagePoint; direction: DamagePoint }[];
