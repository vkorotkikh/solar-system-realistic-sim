// Node-only. The staged inventory is private, as are downloads, manifest backups
// and unrelated files. Request text is a map key and never becomes a disk path.
import { createHash } from 'node:crypto';
import { constants, lstatSync, readFileSync, realpathSync, type BigIntStats } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join, resolve } from 'node:path';
import { TLSSocket } from 'node:tls';
import type { Plugin, PreviewServer, ViteDevServer } from 'vite';

export const MAX_RANGE = 8 * 1024 * 1024;
const BASE = 'base/terrain-base.json';
const PRODUCTS = new Map([
  ['base', { manifest: BASE, schema: 2 }],
  ['colour', { manifest: 'colour/colour.json', schema: 1 }],
  ['static', { manifest: 'static/heights.json', schema: 2 }],
  ['tiles', { manifest: 'tiles/tiles.json', schema: 1 }],
]);
const SHA256 = /^[a-f0-9]{64}$/;
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex');

function allowedPayload(name: string) {
  return /^base\/(?:faces\/f[0-5]\.u16|460\/f[0-5]-[0-3]-[0-3]\.u16|quality\.u8|bounds\.i16)$/.test(name)
    || /^base\/(?:bounds-(?:solid|proxy)-[a-f0-9]{64}\.i16|coverage-no-packed-sea-[a-f0-9]{64}\.u8)$/.test(name)
    || /^colour\/f[0-5]\.bc1$/.test(name)
    || name === 'tiles/coverage.bin'
    || /^tiles\/L5-[0-5](?:-(?:[0-9]|[12][0-9]|3[01])){2}\.(?:bundle|index\.json)$/.test(name)
    || name === 'static/heights.f16' || name === 'static/earth_inland_water_8192.png';
}

interface Entry { path: string; stat: BigIntStats; bytes: number }

function snapshot(path: string): Entry | undefined {
  try {
    const stat = lstatSync(path, { bigint: true });
    if (stat.isFile() && realpathSync.native(path) === path) return { path, stat, bytes: Number(stat.size) };
  } catch { /* A missing or inaccessible member is unavailable. */ }
}

// stage-earth-terrain.py verifies the large payloads offline. Check the small
// manifests against its catalog at startup, without walking or hashing the pack.
function inventory(dir: string) {
  const folder = resolve(dir);
  if (!lstatSync(folder).isDirectory()) return;
  const root = realpathSync.native(folder);
  const index = snapshot(join(root, 'terrain-index.json'));
  if (!index || index.bytes > MAX_RANGE) return;
  const data = readFileSync(index.path);
  const catalog = JSON.parse(data.toString('utf8'));
  if (catalog.format !== 1 || catalog.schemas?.base !== 2 || !SHA256.test(catalog.sourceSha256)
    || !Array.isArray(catalog.files)) return;

  const files = new Map<string, Entry>();
  for (const { name, bytes, sha256 } of catalog.files) {
    if (typeof name !== 'string') continue;
    const kind = name.split('/', 1)[0];
    const product = PRODUCTS.get(kind);
    if (!product || catalog.schemas[kind] !== product.schema) continue;
    if (name !== product.manifest && !allowedPayload(name)) continue;
    if (files.has(name) || !Number.isSafeInteger(bytes) || bytes <= 0 || !SHA256.test(sha256)) return;
    const entry = snapshot(join(root, name));
    if (!entry || bytes !== entry.bytes) continue;
    if (name === product.manifest) {
      if (bytes > MAX_RANGE) continue;
      const manifest = readFileSync(entry.path);
      if (digest(manifest) !== sha256) continue;
      const metadata = JSON.parse(manifest.toString('utf8'));
      if ((metadata.format ?? metadata.schemaVersion) !== product.schema) continue;
      if (name === BASE && metadata.surfaceBounds?.sourceIdentity !== catalog.sourceSha256) return;
    }
    files.set(name, entry);
  }
  const base = files.get(BASE);
  if (base) return { index, base, files, id: digest(data) };
}

function unchanged(entry: Entry, stat: BigIntStats) {
  const old = entry.stat;
  return stat.isFile() && old.dev === stat.dev && old.ino === stat.ino && old.size === stat.size
    && old.mtimeNs === stat.mtimeNs && old.ctimeNs === stat.ctimeNs;
}

async function current(file: Entry) {
  return unchanged(file, await lstat(file.path, { bigint: true }));
}

function localRequest(req: IncomingMessage) {
  const { host, origin, 'sec-fetch-site': site } = req.headers;
  const protocol = req.socket instanceof TLSSocket ? 'https' : 'http';
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
    && /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/.test(host ?? '')
    && (origin === undefined || origin === `${protocol}://${host}`)
    && (site === undefined || site === 'same-origin' || site === 'none');
}

function oneRange(value: string, bytes: number): [number, number] | undefined {
  const match = /^bytes=(\d+)-(\d+)$/.exec(value);
  if (!match) return;
  const start = Number(match[1]), end = Number(match[2]);
  if (start <= end && end < bytes && end - start < MAX_RANGE) return [start, end];
}

async function readMember(entry: Entry, start: number, count: number) {
  const file = await open(entry.path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (await realpath(entry.path) !== entry.path || !unchanged(entry, await file.stat({ bigint: true }))) return;
    const buffer = Buffer.alloc(count);
    for (let offset = 0; offset < count;) {
      const { bytesRead } = await file.read(buffer, offset, count - offset, start + offset);
      if (!bytesRead) return;
      offset += bytesRead;
    }
    if (!count || unchanged(entry, await file.stat({ bigint: true }))) return buffer;
  } finally {
    await file.close();
  }
}

/** Mount before base stripping, SPA fallback, and compression in both servers. */
export function terrainMiddleware(dir: string | undefined, base = '/') {
  const prefix = `${base}terrain/`;
  let pack: ReturnType<typeof inventory>;
  if (dir) {
    try { pack = inventory(dir); } catch { /* A broken installation must not prevent app startup. */ }
  }
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url ?? '';
    if (!url.startsWith(prefix)) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (!localRequest(req)) return res.writeHead(421).end();
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end();

    const name = url.slice(prefix.length);
    const product = PRODUCTS.get(name.split('/', 1)[0]);
    const manifest = product && pack?.files.get(product.manifest);
    const entry = manifest && pack?.files.get(name);
    const head = req.method === 'HEAD';
    if (!pack || !entry) {
      // Normal startup with no optional pack should not produce browser errors.
      const probe = head && req.headers['x-terrain-probe'] === '1' && name === product?.manifest;
      return res.writeHead(probe ? 204 : 404).end();
    }
    const { bytes } = entry;
    const header = req.headers.range;
    const range = header === undefined ? undefined : oneRange(header, bytes);
    res.setHeader('Accept-Ranges', 'bytes');
    if (!range && (header !== undefined || (!head && bytes > MAX_RANGE))) {
      return res.writeHead(416, { 'Content-Range': `bytes */${bytes}` }).end();
    }
    const [start, end] = range ?? [0, bytes - 1];
    const length = end - start + 1;
    try {
      // A pack switch requires a restart. Never combine bytes from two installations.
      const data = await readMember(entry, start, head ? 0 : length);
      if (!data || !await current(pack.index) || !await current(pack.base)
        || (manifest !== pack.base && !await current(manifest))) return res.writeHead(409).end();
      res.setHeader('X-Terrain-Pack', pack.id);
      res.setHeader('Content-Type', name.endsWith('.json') ? 'application/json'
        : name.endsWith('.png') ? 'image/png' : 'application/octet-stream');
      res.setHeader('Content-Length', String(length));
      if (range) res.setHeader('Content-Range', `bytes ${start}-${end}/${bytes}`);
      res.writeHead(range ? 206 : 200).end(data);
    } catch {
      // Disk errors can include private filenames. Return no exception text.
      if (!res.headersSent) res.writeHead(409).end();
      else res.destroy();
    }
  };
}

export function earthTerrainRoute(dir = process.env.TERRAIN_DIR): Plugin {
  const install = (server: ViteDevServer | PreviewServer) => {
    server.middlewares.use(terrainMiddleware(dir, server.config.base));
  };
  return { name: 'earth-terrain-route', apply: 'serve', configureServer: install, configurePreviewServer: install };
}
