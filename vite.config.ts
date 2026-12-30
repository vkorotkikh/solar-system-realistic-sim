import { readFileSync, readdirSync } from 'node:fs';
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
      'three/addons/geometries/RoundedBoxGeometry.js',
      'three/addons/modifiers/TessellateModifier.js',
    ],
  },
  plugins: [earthTerrainRoute(), {
    name: 'martian-shipyards',
    apply: 'build',
    // Keep the offline pages together. Their links work in the production
    // viewer, in Vite development and directly from the shipyard directory.
    generateBundle() {
      const yard = new URL('./backend/shipyard/Martian/battlecruiser-heavy-v3/', import.meta.url);
      const plans = readdirSync(new URL('plans/', yard)).filter(name => /^deck-\d+\.svg$/.test(name));
      for (const file of [
        'index.html', 'range.html', 'arsia-2126.html', 'flight-physics.html',
        'views/shipyard.html', 'views/range-discharge.webm', 'views/kite.png', 'views/pdc-layout.png',
        ...plans.map(name => 'plans/' + name),
      ]) {
        this.emitFile({ type: 'asset', fileName: 'shipyard/arsia/' + file, source: readFileSync(new URL(file, yard)) });
      }
      const carrier = new URL('./backend/shipyard/Martian/assault-carrier/', import.meta.url);
      const views = readdirSync(new URL('views/', carrier)).filter(name => name.endsWith('.jpg'));
      for (const file of ['index.html', 'flight-physics.html', 'gallery.html', 'goliath.html', ...views.map(name => 'views/' + name)]) {
        this.emitFile({ type: 'asset', fileName: 'shipyard/scirocco/' + file, source: readFileSync(new URL(file, carrier)) });
      }
      const precursor = new URL('./backend/shipyard/Martian/precursor/', import.meta.url);
      const photos = readdirSync(new URL('views/', precursor)).filter(name => name.endsWith('.jpg'));
      for (const file of ['index.html', 'gallery.html', 'deployment.mp4', ...photos.map(name => 'views/' + name)]) {
        this.emitFile({ type: 'asset', fileName: 'shipyard/precursor/' + file, source: readFileSync(new URL(file, precursor)) });
      }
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
