import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { defineConfig } from 'vite';
import { earthTerrainRoute } from './scripts/earthTerrainRoute';

export default defineConfig({
  // Concurrent browser servers must not invalidate each other's lazy interior imports.
  cacheDir: process.env.E2E_CACHE_PORT ? 'node_modules/.vite-e2e-' + process.env.E2E_CACHE_PORT : undefined,
  server: { host: '127.0.0.1', cors: false },
  preview: { host: '127.0.0.1', cors: false },
  // Discover lazy ship interiors on startup. A late optimization reload would reset a live flight.
  optimizeDeps: {
    include: [
      'three/examples/jsm/loaders/GLTFLoader.js',
      'three/examples/jsm/utils/BufferGeometryUtils.js',
      'three/examples/jsm/geometries/RoundedBoxGeometry.js',
    ],
  },
  plugins: [earthTerrainRoute(), {
    name: 'arsia-range-links',
    apply: 'build',
    // Vite copies the standalone trainer as a hashed URL asset. Its links
    // stay relative so the same pages can also run directly from disk.
    generateBundle(_, bundle) {
      const range = Object.keys(bundle).find(file => /^range-[\w-]+\.html$/.test(basename(file)));
      if (!range) return;
      const folder = dirname(range);
      const yard = new URL('./backend/shipyard/Martian/battlecruiser-heavy-v3/', import.meta.url);
      const study = readFileSync(new URL('arsia-2126.html', yard), 'utf8');
      const movie = 'views/range-discharge.webm';
      this.emitFile({
        type: 'asset', fileName: folder + '/arsia-2126.html',
        source: study.replaceAll('href="range.html#', 'href="' + basename(range) + '#'),
      });
      this.emitFile({ type: 'asset', fileName: folder + '/' + movie, source: readFileSync(new URL(movie, yard)) });
    },
  }],
  build: {
    // three.js is one ~533 kB minified module even after tree-shaking (the app
    // uses 48 of its exports; the whole library is 715 kB) and cannot be split
    // further. 550 kB admits that chunk; any chunk growing past it still warns.
    chunkSizeWarningLimit: 550,
    rollupOptions: {
      output: {
        // Splitting does not change first-load bytes: every chunk below is
        // module-preloaded. Long-lived chunks stay cached across deploys of app
        // code and download in parallel.
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'three';
          if (id.endsWith('/src/data/moons.json')) return 'moon-catalog';
          return undefined;
        },
      },
    },
  },
});
