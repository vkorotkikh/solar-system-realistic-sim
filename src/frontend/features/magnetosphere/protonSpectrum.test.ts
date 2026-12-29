import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { magnetopause } from './boundary';
import { BEAM_COUNT, protonLaunch } from './protonSpectrum';
import { ESCAPE_RE, LAUNCH_RE, traceProton } from './protons';

const indices = Array.from({ length: BEAM_COUNT }, (_, i) => i);
const epochs = [-1e10, -12345.6, 0, 12345.6, 1e10];

describe('synthetic energetic proton launches', () => {
  it('samples every log interval from 100 keV to 1 GeV even at staggered times', () => {
    for (const epoch of epochs) {
      const bins = indices.map(i => {
        const { energyMeV } = protonLaunch(i, 'mixed', epoch + 4 * 3600 * i / BEAM_COUNT);
        return Math.floor(BEAM_COUNT * Math.log10(energyMeV / 0.1) / 4);
      });
      expect(bins.sort((a, b) => a - b)).toEqual(indices);
    }
  });

  it.each([10, 100, 1000])('changes only kinetic energy for the %i MeV comparison', energyMeV => {
    for (const i of indices) {
      const mixed = protonLaunch(i, 'mixed', 86400);
      expect(protonLaunch(i, energyMeV, 86400)).toEqual({ ...mixed, energyMeV });
    }
  });

  it('launches sunward of Earth and keeps five straight control crossings as angles change', () => {
    const boundary = magnetopause({ speedKmS: 420, densityCm3: 5, bzNt: 0 });
    const north = new Vector3(0, 0, 1);
    for (const epoch of epochs) {
      const outcomes = indices.map(i => {
        const beam = protonLaunch(i, 'mixed', epoch);
        expect(beam.startRe.x).toBe(LAUNCH_RE);
        expect(beam.startRe.length()).toBeLessThan(ESCAPE_RE);
        expect(beam.direction.length()).toBeCloseTo(1, 12);
        expect(beam.direction.x).toBeLessThan(-Math.cos(4 * Math.PI / 180));
        return traceProton({ ...beam, north, boundary, fieldOn: false }).outcome;
      });
      expect(outcomes.filter(o => o === 'atmosphere')).toHaveLength(5);
      expect(outcomes.filter(o => o === 'escaped')).toHaveLength(6);
    }
  });

  it('evolves continuously and replays the same ray after a seek or reverse', () => {
    const time = -38 * 3600;
    for (const i of indices) {
      const a = protonLaunch(i, 'mixed', time);
      const b = protonLaunch(i, 'mixed', time + 4 * 3600);
      expect(a.energyMeV).not.toBe(b.energyMeV);
      expect(a.direction).not.toEqual(b.direction);
      expect(a.startRe.clone().cross(a.direction).length()).not.toBe(b.startRe.clone().cross(b.direction).length());

      const nearby = protonLaunch(i, 'mixed', time + 0.25);
      expect(a.startRe.distanceTo(nearby.startRe)).toBeGreaterThan(0);
      expect(a.startRe.distanceTo(nearby.startRe)).toBeLessThan(0.001);
      expect(a.direction.distanceTo(nearby.direction)).toBeLessThan(1e-5);
      expect(a.energyMeV / nearby.energyMeV).toBeCloseTo(1, 4);
      expect(protonLaunch(i, 'mixed', time)).toEqual(a);
    }
  });

  it('rejects invalid beam indices, times and unsupported energies', () => {
    for (const i of [-1, 1.5, BEAM_COUNT]) expect(() => protonLaunch(i, 'mixed', 0)).toThrow(RangeError);
    expect(() => protonLaunch(0, 'mixed', NaN)).toThrow(RangeError);
    for (const energy of [0.01, 1001, NaN]) expect(() => protonLaunch(0, energy, 0)).toThrow(RangeError);
  });
});
