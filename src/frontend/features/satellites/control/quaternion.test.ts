import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../physics/vec';
import {
  angleBetween, conjugate, identityQuaternion, multiplyQuaternions, normalizeQuaternion, quaternionFromAxes,
  quaternionFromAxisAngle, rotateByInverse, rotateByQuaternion, rotationVectorBetween, slerp, type Quaternion
} from './quaternion';

const q = (): Quaternion => [1, 0, 0, 0];
const close = (got: readonly number[], want: readonly number[], digits = 12) => {
  for (let k = 0; k < want.length; k += 1) expect(got[k]).toBeCloseTo(want[k], digits);
};

describe('attitude quaternions', () => {
  it('turn a vector the right-handed way about an axis', () => {
    const quarter = quaternionFromAxisAngle(q(), [0, 0, 1], Math.PI / 2);
    close(rotateByQuaternion([0, 0, 0], quarter, [1, 0, 0]), [0, 1, 0]);
    close(rotateByInverse([0, 0, 0], quarter, [0, 1, 0]), [1, 0, 0]);
    // In place.
    const v: Vec3 = [1, 2, 3];
    close(rotateByQuaternion(v, quarter, v), [-2, 1, 3]);
    close(rotateByQuaternion([0, 0, 0], identityQuaternion(), [4, 5, 6]), [4, 5, 6]);
  });

  it('compose so that the right-hand turn is made first, in the body', () => {
    const yaw = quaternionFromAxisAngle(q(), [0, 0, 1], Math.PI / 2);
    const pitch = quaternionFromAxisAngle(q(), [0, 1, 0], Math.PI / 2);
    const both = multiplyQuaternions(q(), yaw, pitch);
    // The body's x axis: pitched down to -z, which the yaw leaves alone.
    close(rotateByQuaternion([0, 0, 0], both, [1, 0, 0]), [0, 0, -1]);
    // A turn and its conjugate undo each other.
    close(multiplyQuaternions(q(), both, conjugate(q(), both)), [1, 0, 0, 0]);
  });

  it('are built from a frame\'s axes, whichever way it faces', () => {
    const frames: [Vec3, Vec3, Vec3][] = [
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
      [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
      [[-1, 0, 0], [0, -1, 0], [0, 0, 1]],
      [[-1, 0, 0], [0, 1, 0], [0, 0, -1]],
      [[1, 0, 0], [0, -1, 0], [0, 0, -1]],
      [[0, 0.6, 0.8], [0, -0.8, 0.6], [1, 0, 0]]
    ];
    for (const [x, y, z] of frames) {
      const built = quaternionFromAxes(q(), x, y, z);
      expect(Math.hypot(...built)).toBeCloseTo(1, 12);
      close(rotateByQuaternion([0, 0, 0], built, [1, 0, 0]), x);
      close(rotateByQuaternion([0, 0, 0], built, [0, 1, 0]), y);
      close(rotateByQuaternion([0, 0, 0], built, [0, 0, 1]), z);
    }
  });

  it('give the turn between two attitudes in the first one\'s axes', () => {
    const from = quaternionFromAxisAngle(q(), [0, 0, 1], Math.PI / 2);
    const turn = quaternionFromAxisAngle(q(), [1, 0, 0], 0.3);
    const to = multiplyQuaternions(q(), from, turn);
    close(rotationVectorBetween([0, 0, 0], from, to), [0.3, 0, 0]);
    expect(angleBetween(from, to)).toBeCloseTo(0.3, 12);
    // The same attitude written with the other sign is no turn at all.
    const negated: Quaternion = [-to[0], -to[1], -to[2], -to[3]];
    close(rotationVectorBetween([0, 0, 0], to, negated), [0, 0, 0]);
    expect(angleBetween(to, negated)).toBeCloseTo(0, 7);
    // The short way round: 350 degrees one way is 10 the other.
    const far = multiplyQuaternions(q(), from, quaternionFromAxisAngle(q(), [0, 1, 0], (350 * Math.PI) / 180));
    close(rotationVectorBetween([0, 0, 0], from, far), [0, (-10 * Math.PI) / 180, 0]);
  });

  it('interpolate along the short way and stay unit length', () => {
    const a = quaternionFromAxisAngle(q(), [0, 1, 0], 0.2);
    const b = quaternionFromAxisAngle(q(), [0, 1, 0], 1.0);
    close(slerp(q(), a, b, 0.25), quaternionFromAxisAngle(q(), [0, 1, 0], 0.4));
    close(slerp(q(), a, b, 0), a);
    close(slerp(q(), a, b, 1), b);
    const negated: Quaternion = [-b[0], -b[1], -b[2], -b[3]];
    const half = slerp(q(), a, negated, 0.5);
    expect(angleBetween(half, quaternionFromAxisAngle(q(), [0, 1, 0], 0.6))).toBeCloseTo(0, 7);
    expect(Math.hypot(...normalizeQuaternion([2, 0, 0, 0]))).toBe(1);
  });
});
