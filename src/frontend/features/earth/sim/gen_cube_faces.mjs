// Regenerate cube-face GLSL and the numeric area and length fields of the point fixtures.
// Run node src/frontend/features/earth/sim/gen_cube_faces.mjs from the repository root.
// Loads the TypeScript through Vite, which resolves the repository's extensionless imports.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false, root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error',
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom',
});
try {
  const { renderCubeFacesModule } = await vite.ssrLoadModule('/sim/cubeFacesModule.ts');
  writeFileSync(new URL('./generated/cubeFaces.ts', import.meta.url), renderCubeFacesModule());

  const { cellKm2, cellSteradians, edgeKm } = await vite.ssrLoadModule('/sim/cubeFaces.ts');
  const points = new URL('../shared/cube-faces-points.json', import.meta.url);
  const fixture = JSON.parse(readFileSync(points, 'utf8'));
  fixture.points = fixture.points.map((p) => ({
    ...p, cellSteradians: cellSteradians(p.face, p.i, p.j), cellKm2: cellKm2(p.face, p.i, p.j), edgeKm: edgeKm(p.face, p.i, p.j),
  }));
  writeFileSync(points, `${JSON.stringify(fixture, null, 1)}\n`);
} finally {
  await vite.close();
}
