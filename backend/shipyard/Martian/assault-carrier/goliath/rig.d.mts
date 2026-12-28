import type { Group } from 'three';

/** Metres covered in a full 2π cycle at stride = 1. */
export const strideLength: number;

export type GoliathWeapon = 'wrist' | 'rifle' | 'missile';

export interface GoliathPose {
  time?: number;
  gaitPhase?: number;
  stride?: number;
  /** Radians counterclockwise from the suit's forward (-Y) axis to its velocity. */
  travelAngle?: number;
  /** Extra foot separation in metres per side while starting or stopping. */
  stepOffset?: number;
  /** Horizontal distance in metres to the closest obstacle from the suit axis. */
  clearance?: number;
  /** Blend from latched rack pose (0) to the on-duty stance (1). */
  ready?: number;
  /** Allow a wider resting arm spread on the cinematic turntable. */
  display?: boolean;
  airborne?: boolean;
  /** Blend from deck contact (0) to free flight (1). Defaults to the airborne state. */
  airBlend?: number;
  boost?: boolean;
  headYaw?: number;
  /** View and aim pitch in radians, positive up. */
  headPitch?: number;
  /** Select an aiming pose on a field rig. Omit to lower both arms. */
  weapon?: GoliathWeapon;
  /** Recoil amplitude from 0 to 1. */
  kick?: number;
}

export function createGoliath(options?: {
  detail?: 'hero' | 'rack';
  /** Equip the hero with the range rifle and enable weapon poses. */
  field?: boolean;
}): {
  root: Group;
  pose(options?: GoliathPose): void;
  dispose(): void;
};
