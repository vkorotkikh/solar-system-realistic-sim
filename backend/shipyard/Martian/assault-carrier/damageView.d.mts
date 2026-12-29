import type { Group } from 'three';
import type { DamageEvent } from './damage.mjs';

export interface DamageView {
  readonly group: Group;
  /** Sync hull-local effects. Returns true while another animation frame is needed. */
  update(history: readonly DamageEvent[], dtSeconds: number, cutaway?: boolean): boolean;
  dispose(): void;
}

export function createDamageView(): DamageView;
