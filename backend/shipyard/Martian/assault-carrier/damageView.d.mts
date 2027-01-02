import type { Group } from 'three';
import type { DamageEvent, DamageState } from './damage.mjs';

export interface DamageView {
  readonly group: Group;
  /** Sync hull-local effects. Returns true while another animation frame is needed. */
  update(history: readonly DamageEvent[], dtSeconds: number, cutaway?: boolean, paused?: boolean): boolean;
  /** Restore the uncut model outside the drill and resume in place when reopened. */
  setActive(visible: boolean): void;
  dispose(): void;
}

export function createDamageView(damage?: DamageState): DamageView;
