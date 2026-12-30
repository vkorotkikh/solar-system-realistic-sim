export const minSensitivity: number, maxSensitivity: number, defaultSensitivity: number;
export function createMouseSettings(): {
  readonly sensitivity: number;
  readonly gain: number;
  readonly invertY: boolean;
  readonly reducedMotion: boolean;
  setSensitivity(value: number): void;
  setInvertY(value: boolean): void;
  setReducedMotion(value: boolean): void;
};
