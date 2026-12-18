import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import reference from './fixtures/browser_decode_reference.json';

// TERRAIN_DIR=<staged pack with tiles> EARTH_TILE_BROWSER_TEST=1 npx vitest run src/frontend/features/earth/tiles/reader.browser.test.ts
// Serve only the reader and worker. No full app build, textures or GPU are required.
it.skipIf(process.env.EARTH_TILE_BROWSER_TEST !== '1')('decodes the six T20 references in Chromium through the staged dev and preview routes', async () => {
  const { build, createServer, preview } = await import('vite');
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch({ args: ['--disable-gpu'] });
  const outDir = await mkdtemp(join(tmpdir(), 'earth-tile-worker-'));
  const entry = 'src/frontend/features/earth/tiles/reader.ts';
  const base = '/sol/';
  const configFile = resolve('vite.config.ts');
  const listen = { host: '127.0.0.1', port: 0 };
  try {
    await build({
      configFile: false, base, publicDir: false, logLevel: 'error',
      build: {
        outDir, rollupOptions: {
          input: resolve(entry), preserveEntrySignatures: 'strict', output: { entryFileNames: 'reader.js' },
        },
      },
    });
    for (const production of [false, true]) {
      const server = production
        ? await preview({ configFile, base, build: { outDir }, preview: listen })
        : await createServer({ configFile, base, server: listen, optimizeDeps: { noDiscovery: true } }).then(s => s.listen());
      try {
        const address = server.httpServer!.address();
        if (!address || typeof address === 'string') throw new Error('Missing HTTP listener');
        const page = await browser.newPage();
        const ranges: number[] = [];
        page.on('response', response => { if (response.url().endsWith('.bundle')) ranges.push(response.status()); });
        const moduleUrl = base + (production ? 'reader.js' : entry);
        const body = `<!doctype html><script type="module">import * as reader from '${moduleUrl}'; window.reader = reader;</script>`;
        await page.route('**/test-tiles.html', route => route.fulfill({ contentType: 'text/html', body }));
        await page.goto(`http://127.0.0.1:${address.port}${base}test-tiles.html`);
        const results = await page.evaluate(async reference => {
          const { TileReader } = (window as Window & { reader?: typeof import('./reader') }).reader!;
          const root = new URL('terrain/', document.baseURI);
          const { headers } = await fetch(new URL('base/terrain-base.json', root), { method: 'HEAD' });
          const signal = new AbortController().signal;
          const reader = await TileReader.open(new URL('tiles/', root).href, signal, headers.get('X-Terrain-Pack')!);
          const hash = async (data: Uint8Array | Uint16Array) => {
            const digest = await crypto.subtle.digest('SHA-256', data.buffer as ArrayBuffer);
            return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
          };
          try {
            const results = [];
            for (let i = 0; i < reference.length; i += 4) {
              results.push(...await Promise.all(reference.slice(i, i + 4).map(async row => {
                const { x, y, level, bundle } = row;
                const tile = await reader.read({ face: Number(bundle.split('-')[1]), level: level as 8 | 9, x, y }, signal);
                return [await hash(tile.heights[0]), await hash(tile.flags[0])];
              })));
            }
            return results;
          } finally { reader.dispose(); }
        }, reference);
        expect(results).toEqual(reference.map(row => [row.heightsSha256, row.flagsSha256]));
        expect(ranges).toEqual(reference.map(() => 206));
        await page.close();
      } finally { await server.close(); }
    }
  } finally {
    await browser.close();
    await rm(outDir, { recursive: true, force: true });
  }
}, 45_000);
