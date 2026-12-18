import { describe, expect, it } from 'vitest';
import { surfaceUv } from './surfaceUv';

// The body-fixed frame of planetShaders.ts: +Y north, longitude 0 on +Z, east toward +X.
// u = longitude / 360 + 0.5, v = latitude / 180 + 0.5; expected values are worked out by hand.
const DEG = Math.PI / 180;
const direction = (latDeg: number, lonDeg: number): [number, number, number] => [
  Math.cos(latDeg * DEG) * Math.sin(lonDeg * DEG), Math.sin(latDeg * DEG), Math.cos(latDeg * DEG) * Math.cos(lonDeg * DEG)];

describe('surfaceUv, the CPU twin of the shader map lookup', () => {
  it.each([
    ['0 N 0 E (Greenwich on the equator)', [0, 0, 1], 0.5, 0.5],
    ['0 N 90 E', [1, 0, 0], 0.75, 0.5],
    ['0 N 90 W', [-1, 0, 0], 0.25, 0.5],
    ['0 N 180 E', [0, 0, -1], 1, 0.5],
    ['Quito, 0.1807 S 78.4678 W', direction(-0.1807, -78.4678), 0.2820338889, 0.4989961111],
    ['89.999 N 30 E, 0.001 deg from the pole', direction(89.999, 30), 0.5833333333, 0.9999944444],
    ['89.999 S 150 W', direction(-89.999, -150), 0.0833333333, 0.0000055556],
  ] as const)('%s', (_, [x, y, z], u, v) => {
    const [gotU, gotV] = surfaceUv(x, y, z);
    expect(gotU).toBeCloseTo(u, 8);
    expect(gotV).toBeCloseTo(v, 8);
  });

  it('puts the poles at the top and bottom of the map; their longitude is undefined', () => {
    expect(surfaceUv(0, 1, 0)[1]).toBe(1);
    expect(surfaceUv(0, -1, 0)[1]).toBe(0);
  });

  it('meets the map edge at 180 degrees from both sides', () => {
    expect(surfaceUv(...direction(0, 179.9))[0]).toBeCloseTo(0.5 + 179.9 / 360, 10);
    expect(surfaceUv(...direction(0, -179.9))[0]).toBeCloseTo(0.5 - 179.9 / 360, 10);
  });

  it('takes any length of vector', () => {
    const [u, v] = surfaceUv(...direction(-0.1807, -78.4678).map((c) => c * 6371) as [number, number, number]);
    expect(u).toBeCloseTo(0.28203389, 8);
    expect(v).toBeCloseTo(0.49899611, 8);
  });
});
