import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { PLANET_SURFACE_SOURCES } from '../src/frontend/features/planetary/planetSurfaceMaps.ts';

// Pinned across simulator 40a702b0 and Earth fa58c92. Both renderers must use the
// same orbital inputs so geography and shading can be compared at identical poses.
const hashes = {
  albedo: '5fdc0bba838a3e3aac82667c6ac254a46d86ab77614cdd1e615362e1c39bb3b9',
  normal: '5ef7315ef7958dfc2b01e935621b7e7068ff0cbf43c7a9c39a7356925cc7dc53',
  water: '139be0b02648ba6f0d2972420454878b36958d50e934996f344feaa03b0f4f6d',
  clouds: 'd9c4ccbfa9bd62e1c361c847b0e7eedbbda4eb24c859be12d890b46529bad453',
};
test.each(Object.entries(hashes))('shared Earth %s matches its pinned source', (kind, digest) => {
  const file = PLANET_SURFACE_SOURCES.earth[kind];
  const data = readFileSync(new URL('../public/textures/surfaces/' + file, import.meta.url));
  expect(createHash('sha256').update(data).digest('hex')).toBe(digest);
});
