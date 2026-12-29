import type { Group } from 'three';

/** Metres covered in a full 2π cycle at stride = 1. */
export const strideLength: number;

export interface GoliathPose {
  time?: number;
  gaitPhase?: number;
  stride?: number;
  /** Extra foot separation in metres per side while starting or stopping. */
  stepOffset?: number;
  /** Horizontal distance in metres to the closest obstacle from the suit axis. */
  clearance?: number;
  /** Blend from latched rack pose (0) to the on-duty stance (1). */
  ready?: number;
  /** Allow a wider resting arm spread on the cinematic turntable. */
  display?: boolean;
  airborne?: boolean;
  boost?: boolean;
  headYaw?: number;
  headPitch?: number;
}

export function createGoliath(options?: { detail?: 'hero' | 'rack' }): {
  root: Group;
  pose(options?: GoliathPose): void;
  dispose(): void;
};
