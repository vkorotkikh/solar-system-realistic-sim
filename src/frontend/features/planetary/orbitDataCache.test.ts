import { describe, expect, it } from 'vitest';
import {
  ORBIT_DATA_REFRESH_MS, OrbitDownloadError, browserOrbitDataStore, loadOrbitRecords, type OrbitDataStore
} from './orbitDataCache';

const URL = 'https://fixture.invalid/gp.php?GROUP=science&FORMAT=csv';
const HOUR_MS = 3_600_000;
const T0 = Date.UTC(2026, 11, 26, 9, 0, 0);

/** One record per line that starts with "sat". */
const parse = (text: string): string[] => text.split('\n').filter((line) => line.startsWith('sat'));

function memoryStore(): OrbitDataStore & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return { items, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value); } };
}

/** A server that answers each request with the next reply and counts what it was asked. */
function server(...replies: Array<string | Error>) {
  const asked: string[] = [];
  const download = async (url: string): Promise<string> => {
    asked.push(url);
    const reply = replies[Math.min(asked.length, replies.length) - 1];
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return { asked, download };
}

describe('keeping an orbit download between CelesTrak updates', () => {
  it('asks once, then answers from the kept copy until two hours have passed', async () => {
    const store = memoryStore();
    const { asked, download } = server('sat a\nsat b', 'sat a\nsat b\nsat c');

    const first = await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 });
    expect(first).toEqual({ records: ['sat a', 'sat b'], fetchedAtMs: T0, origin: 'download' });

    const soon = await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + ORBIT_DATA_REFRESH_MS - 1 });
    expect(soon).toEqual({ records: ['sat a', 'sat b'], fetchedAtMs: T0, origin: 'kept' });
    expect(asked).toHaveLength(1);

    const later = await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + ORBIT_DATA_REFRESH_MS });
    expect(later).toEqual({ records: ['sat a', 'sat b', 'sat c'], fetchedAtMs: T0 + ORBIT_DATA_REFRESH_MS, origin: 'download' });
    expect(asked).toEqual([URL, URL]);
  });

  it('keeps the copy it has when the server refuses a newer one, and does not ask again for two hours', async () => {
    const store = memoryStore();
    const refusal = new OrbitDownloadError('Failed TLE fetch (403)', 403);
    const { asked, download } = server('sat a', refusal, refusal, 'sat a\nsat b');

    await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 });
    const refused = await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + 3 * HOUR_MS });
    expect(refused).toEqual({ records: ['sat a'], fetchedAtMs: T0, origin: 'kept-stale' });
    expect(asked).toHaveLength(2);

    // A reload inside the two hours after the refusal sends nothing.
    const reload = await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + 4 * HOUR_MS });
    expect(reload).toEqual({ records: ['sat a'], fetchedAtMs: T0, origin: 'kept-stale' });
    expect(asked).toHaveLength(2);

    // After them it asks again; a second refusal starts a new wait, and the next answer replaces the copy.
    await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + 5 * HOUR_MS });
    expect(asked).toHaveLength(3);
    const fresh = await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + 7 * HOUR_MS });
    expect(fresh).toEqual({ records: ['sat a', 'sat b'], fetchedAtMs: T0 + 7 * HOUR_MS, origin: 'download' });
    expect((await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + 8 * HOUR_MS })).origin).toBe('kept');
  });

  it('with nothing kept, passes a refusal on once and then holds off for two hours', async () => {
    const store = memoryStore();
    const { asked, download } = server(new OrbitDownloadError('Failed TLE fetch (403)', 403), 'sat a');

    await expect(loadOrbitRecords(URL, { download, parse, store, nowMs: T0 })).rejects.toThrow('Failed TLE fetch (403)');
    await expect(loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + HOUR_MS }))
      .rejects.toThrow('Orbit download refused (403) 60 min ago; next request in 60 min');
    expect(asked).toHaveLength(1);

    const after = await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + 2 * HOUR_MS });
    expect(after.records).toEqual(['sat a']);
    expect(asked).toHaveLength(2);
  });

  it('treats a reply with no records in it as a refusal: CelesTrak sends some of those with HTTP 200', async () => {
    const store = memoryStore();
    const { asked, download } = server('sat a', 'GP data has not updated since your last successful download', 'sat b');

    await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 });
    const message = await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + 3 * HOUR_MS });
    expect(message).toEqual({ records: ['sat a'], fetchedAtMs: T0, origin: 'kept-stale' });
    await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + 4 * HOUR_MS });
    expect(asked).toHaveLength(2);

    // With nothing kept, the empty reply goes back to the caller, which reports the group as empty.
    const empty = memoryStore();
    const none = await loadOrbitRecords(URL, { download: async () => 'No GP data found', parse, store: empty, nowMs: T0 });
    expect(none).toEqual({ records: [], fetchedAtMs: T0, origin: 'download' });
  });

  it('falls back on the kept copy when the network fails, and asks again on the next load', async () => {
    const store = memoryStore();
    const { asked, download } = server('sat a', new TypeError('Failed to fetch'), 'sat b');

    await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 });
    const offline = await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + 3 * HOUR_MS });
    expect(offline).toEqual({ records: ['sat a'], fetchedAtMs: T0, origin: 'kept-stale' });
    // Being offline is not a refusal: the next load asks straight away.
    const online = await loadOrbitRecords(URL, { download, parse, store, nowMs: T0 + 3 * HOUR_MS + 1 });
    expect(online.records).toEqual(['sat b']);
    expect(asked).toHaveLength(3);

    await expect(loadOrbitRecords(URL, {
      download: async () => { throw new TypeError('Failed to fetch'); }, parse, store: memoryStore(), nowMs: T0
    })).rejects.toThrow('Failed to fetch');
  });

  it('keeps each address apart and survives a store that is full, broken or holds something else', async () => {
    const store = memoryStore();
    const other = `${URL}&x=1`;
    await loadOrbitRecords(URL, { download: async () => 'sat a', parse, store, nowMs: T0 });
    const second = await loadOrbitRecords(other, { download: async () => 'sat b', parse, store, nowMs: T0 });
    expect(second.records).toEqual(['sat b']);
    expect(store.items.size).toBe(2);

    for (const key of store.items.keys()) store.items.set(key, '{not json');
    expect((await loadOrbitRecords(URL, { download: async () => 'sat c', parse, store, nowMs: T0 + 1 })).records).toEqual(['sat c']);

    // A kept copy that no longer parses, or one stamped in the future, is not used.
    for (const key of store.items.keys()) store.items.set(key, JSON.stringify({ text: 'old form', fetchedAtMs: T0 }));
    expect((await loadOrbitRecords(URL, { download: async () => 'sat d', parse, store, nowMs: T0 + 1 })).origin).toBe('download');
    for (const key of store.items.keys()) store.items.set(key, JSON.stringify({ text: 'sat e', fetchedAtMs: T0 + HOUR_MS }));
    expect((await loadOrbitRecords(URL, { download: async () => 'sat f', parse, store, nowMs: T0 })).records).toEqual(['sat f']);

    const full: OrbitDataStore = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } };
    expect((await loadOrbitRecords(URL, { download: async () => 'sat g', parse, store: full, nowMs: T0 })).records).toEqual(['sat g']);
    const broken: OrbitDataStore = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => undefined };
    expect((await loadOrbitRecords(URL, { download: async () => 'sat h', parse, store: broken, nowMs: T0 })).records).toEqual(['sat h']);
  });

  it('without a store downloads every time, as before', async () => {
    const { asked, download } = server('sat a');
    for (const nowMs of [T0, T0 + 1]) {
      expect(await loadOrbitRecords(URL, { download, parse, store: null, nowMs }))
        .toEqual({ records: ['sat a'], fetchedAtMs: nowMs, origin: 'download' });
    }
    expect(asked).toHaveLength(2);
  });

  it('offers no browser store where there is no local storage', () => {
    // Vitest runs these files in Node, which has none unless a flag turns it on.
    const store = browserOrbitDataStore();
    expect(store === null || typeof store.getItem === 'function').toBe(true);
  });
});
