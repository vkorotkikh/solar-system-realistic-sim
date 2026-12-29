import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NAMED_KBOS } from './kuiperBelt';
import { KuiperCatalogError, decodeKuiperCatalog, loadKuiperCatalog, populationFromCatalog, type KuiperCatalogMeta } from './kuiperCatalog';

const dir = new URL('../../public/data/kuiper-catalog/', import.meta.url);
const meta: KuiperCatalogMeta = JSON.parse(readFileSync(new URL('kuiper_sbdb_tno.meta.json', dir), 'utf8'));
const binary = readFileSync(new URL('kuiper_sbdb_tno.bin', dir));
const bytes = () => binary.buffer.slice(binary.byteOffset, binary.byteOffset + binary.byteLength) as ArrayBuffer;

function fakeFetch(binaryBytes: ArrayBuffer, metaBody: unknown) {
  return (async (url: string) => url.endsWith('.meta.json')
    ? new Response(JSON.stringify(metaBody), { status: 200 })
    : new Response(binaryBytes, { status: 200 })) as unknown as typeof fetch;
}

describe('the JPL Kuiper catalog', () => {
  it('decodes every record the metadata promises, with finite orbits', () => {
    const records = decodeKuiperCatalog(bytes(), meta);
    expect(records).toHaveLength(meta.stored_count);
    for (const r of records) {
      expect(r.aAu).toBeGreaterThan(25);
      expect(r.e).toBeGreaterThanOrEqual(0);
      expect(r.e).toBeLessThan(1);
      expect(Number.isFinite(r.periodDays) && Number.isFinite(r.diameterKm) && r.diameterKm > 0).toBe(true);
      expect(r.conditionCode).toBeLessThanOrEqual(7);
    }
  });

  it('makes the population the app draws: the named eight first, then the catalog, partners only for real binaries', () => {
    const population = populationFromCatalog(decodeKuiperCatalog(bytes(), meta), meta);
    expect(population.populationModel).toBe('jpl_sbdb_known_objects');
    expect(population.count).toBe(NAMED_KBOS.length + meta.stored_count);
    population.kbos.slice(0, NAMED_KBOS.length).forEach((kbo, i) => expect(kbo.orbit).toEqual(NAMED_KBOS[i].orbit));
    const namedWithMoons = Object.values(meta.named_satellites).filter(n => n > 0).length;
    expect(population.binaryCount).toBe(meta.counts.with_satellites + namedWithMoons);
    const records = decodeKuiperCatalog(bytes(), meta);
    population.kbos.slice(NAMED_KBOS.length).forEach((kbo, i) => expect(Boolean(kbo.binary)).toBe(records[i].satellites > 0));
    expect(population.kbos.some(kbo => Math.abs(kbo.orbit.aAu - 39.6) < 0.2 && kbo.diameterKm > 2300)).toBe(false); // no Pluto
  });

  it('is the same population on every load', () => {
    const a = populationFromCatalog(decodeKuiperCatalog(bytes(), meta), meta);
    const b = populationFromCatalog(decodeKuiperCatalog(bytes(), meta), meta);
    expect(a).toEqual(b);
  });

  it('loads through fetch and refuses bytes whose checksum differs', async () => {
    const population = await loadKuiperCatalog('/', fakeFetch(bytes(), meta));
    expect(population.count).toBe(NAMED_KBOS.length + meta.stored_count);
    const tampered = new Uint8Array(bytes());
    tampered[200] ^= 1;
    await expect(loadKuiperCatalog('/', fakeFetch(tampered.buffer, meta))).rejects.toThrow(/checksum/);
  });

  it('asks for the metadata and the binary at once, so neither queues behind the other', async () => {
    const asked: string[] = [];
    let releaseMeta!: () => void;
    const metaHeld = new Promise<void>(resolve => { releaseMeta = resolve; });
    const fetchImpl = (async (url: string) => {
      asked.push(url);
      if (url.endsWith('.meta.json')) { await metaHeld; return new Response(JSON.stringify(meta), { status: 200 }); }
      return new Response(bytes(), { status: 200 });
    }) as unknown as typeof fetch;
    const loading = loadKuiperCatalog('/', fetchImpl);
    await Promise.resolve();
    expect(asked).toHaveLength(2); // the binary was requested while the metadata was still held
    releaseMeta();
    expect((await loading).count).toBe(NAMED_KBOS.length + meta.stored_count);
  });

  it('gives up when the catalog does not arrive in time', async () => {
    const never = ((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    })) as unknown as typeof fetch;
    await expect(loadKuiperCatalog('/', never, 20)).rejects.toThrow('Kuiper catalog timed out after 20 ms');
  });

  it('stops the other request when one fails', async () => {
    let binarySignal: AbortSignal | undefined;
    const fetchImpl = ((url: string, init?: RequestInit) => {
      if (url.endsWith('.meta.json')) return Promise.resolve(new Response('missing', { status: 404 }));
      binarySignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)));
    }) as unknown as typeof fetch;
    await expect(loadKuiperCatalog('/', fetchImpl)).rejects.toThrow(/HTTP 404/);
    expect(binarySignal?.aborted).toBe(true);
  });

  it('refuses a binary whose header or size does not match the metadata', () => {
    expect(() => decodeKuiperCatalog(bytes(), { ...meta, stored_count: meta.stored_count + 1 })).toThrow(KuiperCatalogError);
    const wrongMagic = new Uint8Array(bytes());
    wrongMagic[0] = 0x58;
    expect(() => decodeKuiperCatalog(wrongMagic.buffer, meta)).toThrow(/header/);
    expect(() => decodeKuiperCatalog(bytes().slice(0, 500), meta)).toThrow(KuiperCatalogError);
  });
});
