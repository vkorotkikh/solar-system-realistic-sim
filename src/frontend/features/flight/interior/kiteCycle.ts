import { MathUtils } from 'three';

export type CyclePose = {
  inner: number;
  outer: number;
  mist: number;
  label: string;
  progress: number;
  done: boolean;
};

export const cycleSeconds = 12;
export const washSeconds = 6;

function elapsed(seconds: number, duration: number) {
  return Number.isFinite(seconds) ? MathUtils.clamp(seconds, 0, duration) : 0;
}

function spray(t: number, start: number, end: number) {
  return MathUtils.smoothstep(t, start, start + .3) - MathUtils.smoothstep(t, end - .3, end);
}

/** The crew stays at cabin pressure throughout the wash. The outer hatch stays sealed. */
export function sampleCrewWash(seconds: number): CyclePose {
  const t = elapsed(seconds, washSeconds);
  const done = t === washSeconds;
  let inner = 0, mist = 0;
  let label: string;
  if (t < 1.5) {
    label = t === 0 ? 'Inner hatch open' : 'Closing inner hatch';
    inner = 1 - MathUtils.smoothstep(t, 0, 1.5);
  } else if (t < 4.5) {
    label = 'Decontaminating';
    mist = spray(t, 1.5, 4.5);
  } else {
    label = done ? 'Decontamination complete' : 'Opening inner hatch';
    inner = MathUtils.smoothstep(t, 4.5, washSeconds);
  }
  return { inner, outer: 0, mist, label, progress: t / washSeconds, done };
}

/** Sample one D03 inspection cycle in elapsed real seconds, independent of flight time. */
export function sampleCycle(seconds: number): CyclePose {
  const t = elapsed(seconds, cycleSeconds);
  const done = t === cycleSeconds;
  // Both hatches default to shut. Each phase can open one hatch or run the spray.
  let inner = 0, outer = 0, mist = 0;
  let label: string;
  if (t < 1.5) {
    label = t === 0 ? 'Inner hatch open' : 'Closing inner hatch';
    inner = 1 - MathUtils.smoothstep(t, 0, 1.5);
  } else if (t < 2) {
    label = 'Sealing inner hatch';
  } else if (t < 3) {
    label = 'Venting chamber';
  } else if (t < 4.5) {
    label = 'Opening outer hatch';
    outer = MathUtils.smoothstep(t, 3, 4.5);
  } else if (t < 6) {
    label = 'Outer hatch open';
    outer = 1;
  } else if (t < 7.5) {
    label = 'Closing outer hatch';
    outer = 1 - MathUtils.smoothstep(t, 6, 7.5);
  } else if (t < 8) {
    label = 'Sealing outer hatch';
  } else if (t < 9) {
    label = 'Restoring pressure';
  } else if (t < 10.5) {
    label = 'Decontaminating';
    mist = spray(t, 9, 10.5);
  } else {
    label = done ? 'Cycle complete' : 'Opening inner hatch';
    inner = MathUtils.smoothstep(t, 10.5, cycleSeconds);
  }
  return { inner, outer, mist, label, progress: t / cycleSeconds, done };
}
