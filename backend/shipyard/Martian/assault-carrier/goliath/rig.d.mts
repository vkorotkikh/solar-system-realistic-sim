import type { Group } from 'three';

/** Metres covered in a full 2π cycle at stride = 1. */
export const strideLength: number;
/** Vertical distance in metres that the visor drops at full crouch. */
export const crouchDrop: number;

export type GoliathWeapon = 'wrist' | 'rifle' | 'missile';

export interface GoliathPose {
  time?: number;
  gaitPhase?: number;
  /** Fraction of a full walking stride. Sprints extend ground travel up to 1.65. */
  stride?: number;
  /** Radians counterclockwise from the suit's forward (-Y) axis to its velocity. */
  travelAngle?: number;
  /** Extra foot separation in metres per side while starting or stopping. */
  stepOffset?: number;
  /** Horizontal distance in metres to the closest obstacle from the suit axis. */
  clearance?: number;
  /** Blend from latched rack pose (0) to the on-duty stance (1). */
  ready?: number;
  /** Blend from standing (0) to a 68 cm lower visor behind cover (1). */
  crouch?: number;
  /** Signed upper-body peek, from left (-1) to right (+1). */
  peek?: number;
  /** Low carry during a grounded run, from 0 (on target) to 1 (full sprint). */
  sprint?: number;
  /** Blend from a stride into a braced knee slide on the deck. */
  slide?: number;
  /** Allow a wider resting arm spread on the cinematic turntable. */
  display?: boolean;
  airborne?: boolean;
  /** Blend from deck contact (0) to free flight (1). Defaults to the airborne state. */
  airBlend?: number;
  /** Vertical velocity in metres per second, positive away from the deck. */
  verticalSpeed?: number;
  /** Approach to contact, from 0 in free flight to 1 for a hard touchdown. */
  brace?: number;
  /** Compression of the legs on landing, from 0 to 1 at maximum load. */
  landing?: number;
  /** Delayed upper-body response to the same impulse, normalized to 0–1. */
  rebound?: number;
  /** Instantaneous plume power, either on/off or a fraction from 0 to 1. */
  boost?: boolean | number;
  /** Smoothed thrust fraction for body posture. Defaults to the current boost. */
  thrust?: number;
  headYaw?: number;
  /** View and aim pitch in radians, positive up. */
  headPitch?: number;
  /** Select an aiming pose on a field rig. Omit to lower both arms. */
  weapon?: GoliathWeapon;
  /** Recoil amplitude from 0 to 1. */
  kick?: number;
  /** Progress through the rifle reload cycle. Zero while idle. */
  reload?: number;
  /** Full magazines remaining on the vest. */
  rifleSpares?: number;
  /** Zero-based pocket selected for this reload. */
  rifleSlot?: number;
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
