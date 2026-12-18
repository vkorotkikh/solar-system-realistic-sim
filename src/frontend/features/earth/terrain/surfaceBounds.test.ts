/// <reference types="node" />

import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { coverageReader, nodeCount, readSurfaceBounds, validateSurfaceBounds, verifyBoundsHash, verifySurfaceSupport } from './surfaceBounds';

describe('surface bounds admission', () => {
  it('rejects unsupported contracts and arbitrary paths before fetching', () => {
    expect(() => readSurfaceBounds({}, 10, new Map())).toThrow(/contract/);
    expect(() => readSurfaceBounds({ contract: 'surface-support-v1', sampling: 'solid-water-proxy-v1', floatAllowanceMetres: 0.25,
      coordinateAllowanceTexels: 1 / 16, usableFaceSize: 2048, sourceIdentity: '0'.repeat(64), solid: { file: '../bounds.i16', bytes: 1, sha256: '0'.repeat(64) } }, 10, new Map())).toThrow(/descriptor/);
  });
  it('rejects corrupt bytes even when byte length agrees', async () => {
    await expect(verifyBoundsHash(new ArrayBuffer(4), { file: 'bounds-solid', bytes: 4, sha256: '0'.repeat(64) })).rejects.toThrow(/corrupt/);
  });
  it('verifies the source, each ordered buffer and the actual ranges before admitting terrain', async () => {
    const count = nodeCount(2);
    const solid = new Int16Array(count * 2), proxy = new Int16Array(count * 2), clear = new Uint8Array(count);
    for (let i = 0; i < count; i++) solid[2 * i] = -100;
    const buffers = [solid.buffer, proxy.buffer, clear.buffer];
    const identity = 'test base';
    const file = (file: string, data: ArrayBuffer) => ({
      file, bytes: data.byteLength, sha256: createHash('sha256').update(new Uint8Array(data)).digest('hex'),
    });
    const descriptor = {
      contract: 'surface-support-v1', sampling: 'solid-water-proxy-v1',
      floatAllowanceMetres: 0.25, coordinateAllowanceTexels: 1 / 16, usableFaceSize: 2048,
      sourceIdentity: createHash('sha256').update(identity).digest('hex'),
      solid: file('solid', solid.buffer), proxy: file('proxy', proxy.buffer), noPackedSeaSupport: file('coverage', clear.buffer),
    } as const;
    await expect(verifySurfaceSupport(buffers, identity, descriptor, 2)).resolves.toBeUndefined();
    await expect(verifySurfaceSupport(buffers, 'stale base', descriptor, 2)).rejects.toThrow(/source identity/);
    await expect(verifySurfaceSupport(buffers.slice(0, 2), identity, descriptor, 2)).rejects.toThrow(/coverage/);
    for (const [i, name] of ['solid', 'proxy', 'coverage'].entries()) {
      const corrupt = buffers.map(buffer => buffer.slice(0));
      new Uint8Array(corrupt[i])[0] ^= 1;
      await expect(verifySurfaceSupport(corrupt, identity, descriptor, 2)).rejects.toThrow(name);
    }
    // Matching hashes still cannot certify malformed data.
    clear[0] = 1;
    const invalid = { ...descriptor, noPackedSeaSupport: file('coverage', clear.buffer) };
    await expect(verifySurfaceSupport(buffers, identity, invalid, 2)).rejects.toThrow(/range or coverage record/);
  });
  it('checks parent extrema and coverage and refuses inverted or invalid records', () => {
    const count = nodeCount(3), solid = new Int16Array(count * 2), proxy = new Int16Array(count * 2), clear = new Uint8Array(count).fill(1);
    expect(() => validateSurfaceBounds(solid, proxy, clear, 3)).not.toThrow();
    proxy[2 * (count - 1) + 1] = 5;
    expect(() => validateSurfaceBounds(solid, proxy, clear.fill(0), 3)).toThrow(/parent/);
    proxy.fill(0); solid[0] = 1;
    expect(() => validateSurfaceBounds(solid, proxy, clear, 3)).toThrow(/range/);
    solid.fill(0); clear.fill(1); clear[count - 1] = 0;
    expect(() => validateSurfaceBounds(solid, proxy, clear, 3)).toThrow(/coverage/);
  });
  it('queries ancestors without converting a sea-free-support bit into a water-body claim', () => {
    const clear = new Uint8Array(nodeCount(3));
    clear[nodeCount(2) + (5 * 4 + 1) * 4 + 3] = 1;
    const read = coverageReader(clear, 3);
    expect(read(5, 4, 13, 6)).toBe(true);
    expect(read(5, 4, 12, 8)).toBe(false);
  });
});
