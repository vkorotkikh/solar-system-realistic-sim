import { describe, expect, it } from 'vitest';
import { spacecraftModelById } from '../models/spacecraftCatalog';
import { controlHardwareFor } from './controlHardware';
import { PLUME_LEAST_LEVEL, plumeDrawnLengthM, plumeLengthM, thrusterPlumes } from './plumes';

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('thruster plumes', () => {
  it('start at each nozzle and point the way the gas goes, against the push', () => {
    for (const id of ['iss', 'mir', 'tiangong', 'gps-iif', 'goes-r']) {
      const { thrusters } = controlHardwareFor(spacecraftModelById(id))!;
      const plumes = thrusterPlumes(thrusters);
      expect(plumes).toHaveLength(thrusters.length);
      plumes.forEach((plume, index) => {
        expect(plume.apexM).toEqual([...thrusters[index].positionM]);
        expect(dot(plume.axis, thrusters[index].direction)).toBeCloseTo(-1, 12);
        // A right-handed frame for the cone: across, over, axis.
        expect(Math.hypot(...plume.across)).toBeCloseTo(1, 12);
        expect(Math.hypot(...plume.over)).toBeCloseTo(1, 12);
        expect(dot(plume.across, plume.axis)).toBeCloseTo(0, 12);
        expect(dot(plume.over, plume.axis)).toBeCloseTo(0, 12);
        expect(dot(plume.across, plume.over)).toBeCloseTo(0, 12);
        const cross = [
          plume.across[1] * plume.over[2] - plume.across[2] * plume.over[1],
          plume.across[2] * plume.over[0] - plume.across[0] * plume.over[2],
          plume.across[0] * plume.over[1] - plume.across[1] * plume.over[0]
        ];
        expect(dot(cross, plume.axis)).toBeCloseTo(1, 12);
      });
    }
  });

  it('are sized by thrust: under two metres for a station thruster, a hand\'s width for a Hall thruster', () => {
    expect(plumeLengthM(130)).toBeCloseTo(1.77, 2);
    expect(plumeLengthM(22)).toBeCloseTo(0.98, 2);
    expect(plumeLengthM(0.08)).toBeCloseTo(0.151, 3);
    expect(plumeLengthM(1e-6)).toBe(0.15);
    expect(plumeLengthM(1e6)).toBe(6);
    const [plume] = thrusterPlumes([{ label: 'jet', positionM: [1, 2, 3], direction: [0, 0, 1], thrustN: 130, ispS: 290, role: 'attitude' }]);
    expect(plume.radiusM / plume.lengthM).toBeCloseTo(0.18, 12);
    expect(plume.axis).toEqual([-0, -0, -1]);
  });

  it('are drawn from two fifths of their length at the least throttle to all of it at full, and not at all below that', () => {
    const [plume] = thrusterPlumes([{ label: 'jet', positionM: [0, 0, 0], direction: [1, 0, 0], thrustN: 22, ispS: 220, role: 'attitude' }]);
    expect(plumeDrawnLengthM(plume, 0)).toBe(0);
    expect(plumeDrawnLengthM(plume, PLUME_LEAST_LEVEL / 2)).toBe(0);
    expect(plumeDrawnLengthM(plume, Number.NaN)).toBe(0);
    expect(plumeDrawnLengthM(plume, PLUME_LEAST_LEVEL) / plume.lengthM).toBeCloseTo(0.412, 3);
    expect(plumeDrawnLengthM(plume, 1)).toBe(plume.lengthM);
    expect(plumeDrawnLengthM(plume, 3)).toBe(plume.lengthM);
  });
});
