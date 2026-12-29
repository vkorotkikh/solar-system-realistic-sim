/**
 * Keeps each orbit download between the provider's updates.
 *
 * CelesTrak looks for new element sets once every two hours, answers a second
 * download of the same data with HTTP 403, and blocks an address that collects
 * too many such errors. The page used to ask for every group on every load, so
 * a reload inside two hours lost the satellites and added to the error count.
 * Here a group that loaded is kept for two hours, and after a refusal nothing
 * is asked for two hours.
 * https://celestrak.org/NORAD/documentation/gp-data-formats.php
 */

/** How long a download stands in for the next one, and how long a refusal is respected, ms. */
export const ORBIT_DATA_REFRESH_MS = 2 * 3_600_000;

const KEY_PREFIX = 'orbit-data:v1:';

/** The part of the browser's Storage that the cache uses. */
export interface OrbitDataStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The server answered, with a status that is not a success. */
export class OrbitDownloadError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'OrbitDownloadError';
    this.status = status;
  }
}

export interface OrbitDownload<T> {
  records: T[];
  /** When the text behind the records was downloaded, ms since 1970 on the wall clock. */
  fetchedAtMs: number;
  /**
   * 'download': asked just now. 'kept': inside two hours of the last download,
   * so nothing was asked. 'kept-stale': older than that, and a newer copy could
   * not be had.
   */
  origin: 'download' | 'kept' | 'kept-stale';
}

export interface OrbitLoadOptions<T> {
  /** Returns the body; throws OrbitDownloadError for an HTTP error status and anything else for a network failure. */
  download: (url: string) => Promise<string>;
  parse: (text: string) => T[];
  /** Null: download every time and keep nothing. */
  store: OrbitDataStore | null;
  /** Wall clock, ms since 1970. */
  nowMs: number;
}

interface StoredEntry {
  text?: string;
  fetchedAtMs?: number;
  refusedAtMs?: number;
  refusedStatus?: number;
}

function readEntry(store: OrbitDataStore, key: string): StoredEntry {
  try {
    const value: unknown = JSON.parse(store.getItem(key) ?? 'null');
    if (!value || typeof value !== 'object') return {};
    const entry = value as Record<string, unknown>;
    const number = (field: string): number | undefined => {
      const item = entry[field];
      return typeof item === 'number' && Number.isFinite(item) ? item : undefined;
    };
    return {
      text: typeof entry.text === 'string' ? entry.text : undefined,
      fetchedAtMs: number('fetchedAtMs'),
      refusedAtMs: number('refusedAtMs'),
      refusedStatus: number('refusedStatus')
    };
  } catch {
    // Storage switched off, or something else under the key: start again.
    return {};
  }
}

function writeEntry(store: OrbitDataStore, key: string, entry: StoredEntry): void {
  try {
    store.setItem(key, JSON.stringify(entry));
  } catch {
    // Full or switched off: the next load downloads again.
  }
}

/** True from the stamped time until two hours after it. A stamp in the future is not trusted. */
function within(stampMs: number | undefined, nowMs: number): boolean {
  return stampMs !== undefined && nowMs >= stampMs && nowMs - stampMs < ORBIT_DATA_REFRESH_MS;
}

/** The records behind one address, downloaded only when the kept copy is two hours old and no refusal is fresh. */
export async function loadOrbitRecords<T>(url: string, options: OrbitLoadOptions<T>): Promise<OrbitDownload<T>> {
  const { download, parse, store, nowMs } = options;
  if (!store) return { records: parse(await download(url)), fetchedAtMs: nowMs, origin: 'download' };

  const key = KEY_PREFIX + url;
  const entry = readEntry(store, key);
  const keptRecords = entry.text !== undefined && entry.fetchedAtMs !== undefined && entry.fetchedAtMs <= nowMs
    ? parse(entry.text) : [];
  const kept = (origin: 'kept' | 'kept-stale'): OrbitDownload<T> => (
    { records: keptRecords, fetchedAtMs: entry.fetchedAtMs as number, origin }
  );
  if (keptRecords.length > 0 && within(entry.fetchedAtMs, nowMs)) return kept('kept');

  if (within(entry.refusedAtMs, nowMs)) {
    if (keptRecords.length > 0) return kept('kept-stale');
    const agoMin = Math.round((nowMs - (entry.refusedAtMs as number)) / 60_000);
    const waitMin = Math.round(ORBIT_DATA_REFRESH_MS / 60_000) - agoMin;
    throw new OrbitDownloadError(
      `Orbit download refused (${entry.refusedStatus ?? 'no records'}) ${agoMin} min ago; next request in ${waitMin} min`,
      entry.refusedStatus ?? 0
    );
  }

  const keptFields: StoredEntry = keptRecords.length > 0 ? { text: entry.text, fetchedAtMs: entry.fetchedAtMs } : {};
  let text: string;
  try {
    text = await download(url);
  } catch (error: unknown) {
    // A status is the server's answer and will not change on a retry. A network failure may: nothing is noted for it.
    if (error instanceof OrbitDownloadError) {
      writeEntry(store, key, { ...keptFields, refusedAtMs: nowMs, refusedStatus: error.status });
    }
    if (keptRecords.length > 0) return kept('kept-stale');
    throw error;
  }

  const records = parse(text);
  if (records.length === 0) {
    // A message in place of data: treated as a refusal, so the same request is not sent again at once.
    writeEntry(store, key, { ...keptFields, refusedAtMs: nowMs });
    return keptRecords.length > 0 ? kept('kept-stale') : { records, fetchedAtMs: nowMs, origin: 'download' };
  }
  writeEntry(store, key, { text, fetchedAtMs: nowMs });
  return { records, fetchedAtMs: nowMs, origin: 'download' };
}

/** The browser's local storage, or null where there is none (a worker, a test, storage switched off). */
export function browserOrbitDataStore(): OrbitDataStore | null {
  try {
    const storage = (globalThis as { localStorage?: OrbitDataStore }).localStorage;
    return storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function' ? storage : null;
  } catch {
    return null;
  }
}
