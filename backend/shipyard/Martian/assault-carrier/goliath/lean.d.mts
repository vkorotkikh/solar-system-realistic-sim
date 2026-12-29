import type { Box3, Ray, Vector3 } from 'three';

export const maxTilt: number;

export interface LeanController {
  /** Eye position before the upper body tilts, in deck-local metres. */
  readonly base: Vector3;
  /** Signed fraction of the full tilt after collision checks. */
  readonly amount: number;
  /** Pass a fresh copy of the unshifted eye each frame. Only eye is moved. */
  update(eye: Vector3, right: Vector3, input: number, dt: number): void;
  reset(): void;
}

interface LeanObstacle {
  x: number;
  y: number;
  hx: number;
  hy: number;
  angle?: number;
  c?: number;
  s?: number;
  minZ?: number;
  maxZ?: number;
  height?: number;
  open?: boolean;
}

export function createObstacleLean(obstacles: readonly LeanObstacle[]): LeanController;
export function createLean(field: {
  hall: Box3;
  confined(from: Vector3, to: Vector3): boolean;
  blocked(from: Vector3, to: Vector3, padding: number): boolean;
}): LeanController;
export function hitOperator(ray: Ray, eye: Vector3,
  stance: Pick<LeanController,'base' | 'amount'> | undefined, end: Vector3): boolean;
