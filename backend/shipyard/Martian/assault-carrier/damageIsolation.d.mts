import type { DamageState } from './damage.mjs';

export function createIsolationControls(container: HTMLElement, options?: {
  beforeChange?: () => void;
  onChange?: () => void;
  signal?: AbortSignal;
}): (model: DamageState) => void;
