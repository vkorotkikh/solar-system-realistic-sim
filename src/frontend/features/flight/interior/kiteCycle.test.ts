import { describe, expect, it } from 'vitest';
import { cycleSeconds, sampleCrewWash, sampleCycle, washSeconds } from './kiteCycle';

describe('Kite airlock inspection', () => {
  it('starts with the cabin accessible and returns there on invalid input', () => {
    const ready = { inner: 1, outer: 0, mist: 0, label: 'Inner hatch open', progress: 0, done: false };
    for (const t of [0, -1, NaN, Infinity, -Infinity]) expect(sampleCycle(t)).toEqual(ready);
  });

  it('seals each hatch before changing pressure and washes before reopening the cabin', () => {
    const phases: [number, string, number, number, number][] = [
      [.75, 'Closing inner hatch', .5, 0, 0],
      [1.5, 'Sealing inner hatch', 0, 0, 0],
      [2, 'Venting chamber', 0, 0, 0],
      [3, 'Opening outer hatch', 0, 0, 0],
      [3.75, 'Opening outer hatch', 0, .5, 0],
      [4.5, 'Outer hatch open', 0, 1, 0],
      [6, 'Closing outer hatch', 0, 1, 0],
      [6.75, 'Closing outer hatch', 0, .5, 0],
      [7.5, 'Sealing outer hatch', 0, 0, 0],
      [8, 'Restoring pressure', 0, 0, 0],
      [9, 'Decontaminating', 0, 0, 0],
      [9.75, 'Decontaminating', 0, 0, 1],
      [10.5, 'Opening inner hatch', 0, 0, 0],
      [11.25, 'Opening inner hatch', .5, 0, 0],
    ];
    for (const [t, label, inner, outer, mist] of phases) {
      expect(sampleCycle(t)).toEqual({ label, inner, outer, mist, progress: t / cycleSeconds, done: false });
    }
  });

  it('keeps the hatches and spray mutually exclusive through every transition', () => {
    for (let frame = 0; frame <= cycleSeconds * 60; frame++) {
      const { inner, outer, mist } = sampleCycle(frame / 60);
      const fractions = [inner, outer, mist];
      expect(fractions.every(x => x >= 0 && x <= 1)).toBe(true);
      expect(fractions.filter(x => x > 0).length).toBeLessThanOrEqual(1);
    }
  });

  it('stops after one cycle and can be replayed from any point', () => {
    const hold = sampleCycle(5);
    const complete = { inner: 1, outer: 0, mist: 0, label: 'Cycle complete', progress: 1, done: true };
    expect(sampleCycle(cycleSeconds)).toEqual(complete);
    expect(sampleCycle(cycleSeconds + 5)).toEqual(complete);
    expect(sampleCycle(5)).toEqual(hold);
  });
});

describe('Kite crew wash', () => {
  it('closes the inner hatch, sprays, then restores cabin access at six seconds', () => {
    expect(washSeconds).toBe(6);
    const phases: [number, string, number, number][] = [
      [0, 'Inner hatch open', 1, 0],
      [.75, 'Closing inner hatch', .5, 0],
      [1.5, 'Decontaminating', 0, 0],
      [1.8, 'Decontaminating', 0, 1],
      [4.2, 'Decontaminating', 0, 1],
      [4.5, 'Opening inner hatch', 0, 0],
      [5.25, 'Opening inner hatch', .5, 0],
      [6, 'Decontamination complete', 1, 0],
    ];
    for (const [t, label, inner, mist] of phases) {
      expect(sampleCrewWash(t)).toEqual({ label, inner, outer: 0, mist, progress: t / 6, done: t === 6 });
    }
    expect(sampleCrewWash(7)).toEqual(sampleCrewWash(6));
    for (const t of [-1, NaN, Infinity, -Infinity]) expect(sampleCrewWash(t)).toEqual(sampleCrewWash(0));
  });

  it('never vents or opens the outer hatch, even when replaying the wash', () => {
    for (let frame = washSeconds * 60; frame >= 0; frame--) {
      const { label, inner, outer, mist } = sampleCrewWash(frame / 60);
      expect(outer).toBe(0);
      expect(label).not.toMatch(/vent|pressure/i);
      if (mist > 0) expect(inner).toBe(0);
    }
  });
});
