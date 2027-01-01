import assert from 'node:assert/strict';
import { vi } from 'vitest';

// Use the real worker handler, including structured-clone transfer and detachment.
// Each caller restores its globals and resets the module registry after the test.
export async function bootWorker() {
  vi.resetModules();
  const posted = [], transfers = [];
  const scope = { onmessage: null, postMessage(message, options = {}) {
    const buffers = options.transfer ?? [];
    const before = buffers.map(buffer => buffer.byteLength);
    posted.push(structuredClone(message, { transfer: buffers }));
    transfers.push({ before, after: buffers.map(buffer => buffer.byteLength) });
  } };
  vi.stubGlobal('self', scope);
  await import('../src/frontend/features/planetary/satellitePropagationWorker.ts');
  assert.equal(typeof scope.onmessage, 'function');
  return { posted, transfers, send(message) {
    const start = posted.length;
    scope.onmessage({ data: structuredClone(message) });
    return posted.slice(start);
  } };
}

export function disposeOwner(system) {
  system.disableWorker();
  const geometries = new Set([system.markerGeometry]), materials = new Set();
  system.group.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (material) materials.add(material);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  system.group.clear();
}
