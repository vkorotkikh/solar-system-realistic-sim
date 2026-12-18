/// <reference types="node" />

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { neighbour } from './cubeFaces';
import { edgeTable, renderCubeFacesModule } from './cubeFacesModule';

// The rule the generated GLSL's neighbourTexel applies, written out here to check the table it uses:
// for the edge a step leaves by, the face across and its i, j from k, the index along the edge
// (code 0 is 0, 1 is n - 1, 2 is k, 3 is n - 1 - k).
function acrossByTable(table: readonly (readonly [number, number, number])[], face: number, i: number, j: number, n: number) {
  const edge = i < 0 ? 0 : i >= n ? 1 : j < 0 ? 2 : 3;
  const k = edge < 2 ? j : i;
  const [across, codeI, codeJ] = table[face * 4 + edge];
  const value = (code: number) => [0, n - 1, k, n - 1 - k][code];
  return { face: across, i: value(codeI), j: value(codeJ) };
}

describe('the generated cube-face GLSL module', () => {
  it('is what `node src/frontend/features/earth/sim/gen_cube_faces.mjs` writes from shared/cube-faces.json today', () => {
    expect(readFileSync(new URL('./generated/cubeFaces.ts', import.meta.url), 'utf8')).toBe(renderCubeFacesModule());
  });

  it.each([8, 64, 512])('crosses every face edge where the geometry does (N = %i)', (n) => {
    const table = edgeTable();
    for (let face = 0; face < 6; face++) for (let k = 0; k < n; k++) {
      for (const [i, j] of [[-1, k], [n, k], [k, -1], [k, n]]) {
        const got = acrossByTable(table, face, i, j, n), want = neighbour(face, i, j, n);
        if (got.face !== want.face || got.i !== want.i || got.j !== want.j) expect({ face, i, j, got }).toEqual({ face, i, j, got: want });
      }
    }
  });
});
