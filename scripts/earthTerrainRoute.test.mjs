import { createHash } from 'node:crypto';
import {
  mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createServer, preview } from 'vite';
import { MAX_RANGE } from './earthTerrainRoute.ts';

const sha256 = data => createHash('sha256').update(data).digest('hex');
const sourceSha256 = sha256('fixture');
const manifest = 'base/terrain-base.json';
const face = 'base/faces/f0.u16';
const colour = 'colour/f0.bc1';
const probe = { method: 'HEAD', headers: { 'X-Terrain-Probe': '1' } };

function stage(dir) {
  const files = [];
  function add(name, data) {
    const path = join(dir, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    files.push({ name, bytes: Buffer.byteLength(data), sha256: sha256(data) });
  }
  add(manifest, JSON.stringify({ format: 2, surfaceBounds: { sourceIdentity: sourceSha256 } }));
  const large = Buffer.alloc(MAX_RANGE + 1);
  large[large.length - 1] = 42;
  add(face, large);
  add('colour/colour.json', '{"format":1}');
  add(colour, Buffer.from([3, 5, 7, 9]));
  add('static/heights.json', '{"schemaVersion":2}');
  add('static/earth_inland_water_8192.png', 'image');
  add('tiles/tiles.json', '{"format":1}');
  add('tiles/coverage.bin', Buffer.from([0, 9]));
  add('tiles/L5-5-31-0.index.json', '[[8,1,2]]');
  add('tiles/L5-5-31-0.bundle', Buffer.from([2, 4, 6, 8]));
  add('tiles/L5-5-32-0.bundle', 'private');
  add('tiles/.build.lock', 'private');
  add('base/backup.json', 'private');
  add('downloads/grid.zip', 'private');
  add('../outside', 'private');
  files.push({ ...files.at(-1), name: 'base/quality.u8' }, { ...files.at(-1), name: 'base/460/f0-0-0.u16' });
  symlinkSync(join(dir, '../outside'), join(dir, 'base/quality.u8'));
  symlinkSync(dirname(dir), join(dir, 'base/460'), 'dir');
  writeFileSync(join(dir, '../f0-0-0.u16'), 'private');
  writeFileSync(join(dir, 'colour/f1.bc1'), 'unlisted');
  const index = JSON.stringify({ format: 1, sourceSha256, schemas: { base: 2, static: 2, colour: 1, tiles: 1 }, files });
  writeFileSync(join(dir, 'terrain-index.json'), index);
  return sha256(index);
}

// Use the actual config with tiny HTML roots. Keep raw request paths, including
// traversal attempts that a browser's URL parser would normalize away.
async function launch(mode, base, root, dir) {
  mkdirSync(join(root, 'dist'), { recursive: true });
  writeFileSync(join(root, 'index.html'), '<p>dev</p>');
  writeFileSync(join(root, 'dist/index.html'), '<p>preview</p>');
  const network = { port: 0, allowedHosts: true }; // Exercise the route's own host checks.
  const config = {
    configFile: resolve('vite.config.ts'), root, base, logLevel: 'silent',
    server: network, preview: network, optimizeDeps: { noDiscovery: true },
  };
  vi.stubEnv('TERRAIN_DIR', dir);
  try {
    if (mode === 'preview') return await preview(config);
    const server = await createServer(config);
    await server.listen();
    return server;
  } finally {
    vi.unstubAllEnvs();
  }
}

function ask(server, path, { method = 'GET', headers } = {}) {
  const { port } = server.httpServer.address();
  return new Promise((resolveReply, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => resolveReply({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe.each([['dev', '/'], ['dev', '/sol/'], ['preview', '/'], ['preview', '/sol/']])(
  '%s at %s', (mode, base) => {
    let server, root, dir, pack;
    const get = (name, opts) => ask(server, `${base}terrain/${name}`, opts);
    beforeAll(async () => {
      root = mkdtempSync(join(tmpdir(), 'terrain-route-'));
      dir = join(root, 'pack');
      pack = stage(dir);
      server = await launch(mode, base, join(root, 'app'), dir);
    });
    afterAll(async () => {
      await server?.close();
      rmSync(root, { recursive: true, force: true });
    });

    it('keeps the app reachable and serves the installed manifest before SPA fallback', async () => {
      expect(server.httpServer.address().address).toBe('127.0.0.1');
      expect((await ask(server, base)).body.toString()).toContain(`<p>${mode}</p>`);
      const result = await get(manifest);
      expect(result.status).toBe(200);
      expect(JSON.parse(result.body).format).toBe(2);
      expect(result.headers['content-type']).toBe('application/json');
      const info = await get(manifest, probe);
      expect(info.status).toBe(200);
      expect(info.headers['x-terrain-pack']).toBe(pack);
      expect(info.headers['content-length']).toBe(String(result.body.length));
      expect(info.body.length).toBe(0);
      expect((await get('static/earth_inland_water_8192.png')).headers['content-type']).toBe('image/png');
    });

    it('denies arbitrary names, symlinks, foreign hosts and cross-origin requests', async () => {
      for (const path of ['../outside', '%2e%2e/outside', 'base%2fterrain-base.json', `${manifest}?x`,
        'base/backup.json', 'downloads/grid.zip', 'terrain-index.json', 'base/quality.u8', 'base/460/f0-0-0.u16',
        'tiles/.build.lock', 'colour/f1.bc1', '']) expect((await get(path)).status, path).toBe(404);
      for (const headers of [{ host: 'localhost.evil' }, { origin: 'http://localhost:9090' }, { 'sec-fetch-site': 'cross-site' }]) {
        const reply = await get(manifest, { headers });
        expect(reply.status).toBe(421);
        expect(reply.headers).not.toHaveProperty('access-control-allow-origin');
      }
      const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
      expect((await get(manifest, { headers: { origin } })).status).toBe(200);
      for (const method of ['POST', 'PATCH', 'OPTIONS', 'DELETE']) expect((await get(manifest, { method })).status).toBe(405);
    });

    it('serves only staged L5 tiles, including 206 reads inside small bundles', async () => {
      expect((await get('tiles/tiles.json', probe)).status).toBe(200);
      expect((await get('tiles/coverage.bin')).body).toEqual(Buffer.from([0, 9]));
      expect((await get('tiles/L5-5-31-0.index.json')).headers['content-type']).toBe('application/json');
      const path = 'tiles/L5-5-31-0.bundle';
      expect((await get(path)).status).toBe(200);
      const part = await get(path, { headers: { range: 'bytes=1-2' } });
      expect(part.status).toBe(206);
      expect(part.headers['content-range']).toBe('bytes 1-2/4');
      expect(part.body).toEqual(Buffer.from([4, 6]));
      expect((await get('tiles/L5-5-32-0.bundle')).status).toBe(404);
    });

    it('serves exactly one bounded range, including for small files', async () => {
      const info = await get(face, { method: 'HEAD' });
      expect(info.status).toBe(200);
      expect(info.headers['content-length']).toBe(String(MAX_RANGE + 1));
      expect(info.body.length).toBe(0);
      for (const range of ['', 'bytes=1-2,3-4', 'bytes=-3', 'bytes=0-', 'bytes=9-2', 'bytes=1-9007199254740992',
        `bytes=0-${MAX_RANGE}`, `bytes=${MAX_RANGE}-${MAX_RANGE + 1}`]) {
        const reply = await get(face, { headers: range ? { range } : {} });
        expect(reply.status, range).toBe(416);
        expect(reply.headers['content-range']).toBe(`bytes */${MAX_RANGE + 1}`);
      }
      const part = await get(face, { headers: { range: `bytes=1-${MAX_RANGE}`, 'accept-encoding': 'gzip' } });
      expect(part.status).toBe(206);
      expect(part.headers).toMatchObject({
        'content-range': `bytes 1-${MAX_RANGE}/${MAX_RANGE + 1}`, 'content-length': String(MAX_RANGE),
        'cache-control': 'no-store', 'content-type': 'application/octet-stream', 'x-terrain-pack': pack,
      });
      expect(part.headers).not.toHaveProperty('content-encoding');
      expect(part.body.length).toBe(MAX_RANGE);
      expect(part.body.at(-1)).toBe(42);
      expect((await get(colour)).body).toEqual(Buffer.from([3, 5, 7, 9]));
      const tail = await get(colour, { headers: { range: 'bytes=3-3' } });
      expect(tail.status).toBe(206);
      expect(tail.body).toEqual(Buffer.from([9]));
    });
  },
);

it('refuses changed files and stale manifests without leaking disk paths', async () => {
  const root = mkdtempSync(join(tmpdir(), 'terrain-change-'));
  const dir = join(root, 'pack');
  stage(dir);
  const server = await launch('dev', '/', join(root, 'app'), dir);
  const get = (name, opts) => ask(server, `/terrain/${name}`, opts);
  try {
    const path = join(dir, colour);
    renameSync(path, path + '.old');
    writeFileSync(path, Buffer.from([1, 2, 3, 4]));
    expect((await get(colour)).status).toBe(409);
    truncateSync(join(dir, face), 1);
    const short = await get(face, { headers: { range: 'bytes=0-2' } });
    expect(short.status).toBe(409);
    expect(short.body.length).toBe(0);
    writeFileSync(join(dir, manifest), '{}');
    expect((await get(manifest, probe)).status).toBe(409);
    expect((await get('static/heights.json')).status).toBe(409);
  } finally {
    await server.close();
    rmSync(root, { recursive: true, force: true });
  }
});

it.each(['base/terrain-base.json', 'colour/colour.json', 'terrain-index.json'])(
  'excludes a damaged %s at startup', async name => {
    const root = mkdtempSync(join(tmpdir(), 'terrain-damaged-'));
    const dir = join(root, 'pack');
    stage(dir);
    const path = join(dir, name);
    writeFileSync(path, Buffer.alloc(readFileSync(path).length, 32));
    const server = await launch('preview', '/', join(root, 'app'), dir);
    try {
      expect((await ask(server, '/terrain/' + colour)).status).toBe(404);
      expect((await ask(server, '/terrain/' + manifest)).status).toBe(name.startsWith('colour/') ? 200 : 404);
    } finally {
      await server.close();
      rmSync(root, { recursive: true, force: true });
    }
  },
);

it.each(['dev', 'preview'])('%s without a pack answers discovery quietly and normal requests with 404', async mode => {
  const root = mkdtempSync(join(tmpdir(), 'terrain-empty-'));
  let server;
  try {
    server = await launch(mode, '/', root, undefined);
    expect((await ask(server, `/terrain/${manifest}`, probe)).status).toBe(204);
    expect((await ask(server, `/terrain/${manifest}`)).status).toBe(404);
    expect((await ask(server, '/terrain/tiles/tiles.json', probe)).status).toBe(204);
    expect((await ask(server, '/terrain/anything', probe)).status).toBe(404);
  } finally {
    await server?.close();
    rmSync(root, { recursive: true, force: true });
  }
});
