/**
 * The Kuiper belt from JPL's catalog of known trans-Neptunian objects, built by
 * scripts/build_kuiper_catalog.py into public/data/kuiper-catalog/. The eight named objects
 * keep their Horizons-checked orbits from NAMED_KBOS; the catalog holds everyone else with a
 * JPL orbit condition code of 0-7.
 */
import {
  KBOClass, NAMED_KBOS, generateBinaryCompanion, mulberry32, packedColorForKBO, surfaceColorFromClass,
  type KBODef, type KuiperBeltPopulation,
} from './kuiperBelt';
import { sha256Hex } from './sha256';

export const KUIPER_CATALOG_BIN = 'data/kuiper-catalog/kuiper_sbdb_tno.bin';
export const KUIPER_CATALOG_META = 'data/kuiper-catalog/kuiper_sbdb_tno.meta.json';
const MAGIC = 'KBOC';
const VERSION = 1;
const HEADER_BYTES = 12;
const STRIDE_BYTES = 96;
const FLAG_COLD_CLASSICAL = 4;
/** NAMED_KBOS order: Eris, Makemake, Haumea, Sedna, Quaoar, Orcus, Gonggong, Varuna. */
const NAMED_SPKIDS = [20136199, 20136472, 20136108, 20090377, 20050000, 20090482, 20225088, 20020000] as const;

export interface KuiperCatalogMeta {
  stored_count: number;
  checksum_sha256: string;
  named_satellites: Record<string, number>;
  counts: { with_satellites: number };
}

export interface KuiperCatalogRecord {
  sourceId: number; epochJd: number; aAu: number; e: number; iDeg: number;
  ascendingNodeDeg: number; argPeriapsisDeg: number; meanAnomalyDeg: number; periodDays: number;
  hMag: number; diameterKm: number; albedo: number;
  conditionCode: number; satellites: number; orbitBin: KBOClass; coldClassical: boolean;
}

export class KuiperCatalogError extends Error {}

export function decodeKuiperCatalog(buffer: ArrayBuffer, meta: KuiperCatalogMeta): KuiperCatalogRecord[] {
  const view = new DataView(buffer);
  if (buffer.byteLength < HEADER_BYTES) throw new KuiperCatalogError('Kuiper catalog is shorter than its header');
  const magic = String.fromCharCode(...new Uint8Array(buffer, 0, 4));
  const count = view.getUint32(8, true);
  if (magic !== MAGIC || view.getUint8(4) !== VERSION || view.getUint8(6) !== STRIDE_BYTES) {
    throw new KuiperCatalogError('Kuiper catalog header is not KBOC v1 with 96-byte records');
  }
  if (count !== meta.stored_count || buffer.byteLength !== HEADER_BYTES + count * STRIDE_BYTES) {
    throw new KuiperCatalogError(`Kuiper catalog holds ${count} records in ${buffer.byteLength} bytes; metadata says ${meta.stored_count}`);
  }
  const records: KuiperCatalogRecord[] = [];
  for (let i = 0, at = HEADER_BYTES; i < count; i++, at += STRIDE_BYTES) {
    const f64 = (k: number) => view.getFloat64(at + 4 + k * 8, true);
    const flags = view.getUint8(at + 95);
    records.push({
      sourceId: view.getUint32(at, true), epochJd: f64(0), aAu: f64(1), e: f64(2), iDeg: f64(3),
      ascendingNodeDeg: f64(4), argPeriapsisDeg: f64(5), meanAnomalyDeg: f64(6), periodDays: f64(7),
      hMag: f64(8), diameterKm: f64(9), albedo: f64(10),
      conditionCode: view.getUint8(at + 92), satellites: view.getUint8(at + 93), orbitBin: view.getUint8(at + 94) as KBOClass,
      coldClassical: (flags & FLAG_COLD_CLASSICAL) !== 0,
    });
  }
  return records;
}

/** Colour, shape and partner are illustrative, seeded by the JPL id so they never change. */
function catalogKbo(record: KuiperCatalogRecord): KBODef {
  const rand = mulberry32(record.sourceId);
  // Cold classicals are mostly red (generator rule); every other bin takes the generic mix.
  const surfaceColor = surfaceColorFromClass(record.coldClassical ? KBOClass.Classical : KBOClass.Scattered, rand);
  const d = record.diameterKm;
  const irregularity = d > 500 ? 0.02 + rand() * 0.06 : d > 100 ? 0.06 + rand() * 0.15 : 0.10 + rand() * 0.25;
  return {
    orbit: {
      epochJd: record.epochJd, aAu: record.aAu, e: record.e, iDeg: record.iDeg,
      ascendingNodeDeg: record.ascendingNodeDeg, argPeriapsisDeg: record.argPeriapsisDeg,
      meanAnomalyDeg: record.meanAnomalyDeg, periodDays: record.periodDays,
    },
    dynClass: record.orbitBin, surfaceColor, diameterKm: d, albedo: record.albedo,
    color: packedColorForKBO(surfaceColor, rand), irregularity,
    // JPL lists a satellite; its orbit is not in the catalog, so the partner's size and separation are modelled.
    binary: record.satellites > 0 ? generateBinaryCompanion(d, surfaceColor, rand) : null,
  };
}

export function populationFromCatalog(records: readonly KuiperCatalogRecord[], meta: KuiperCatalogMeta): KuiperBeltPopulation {
  const named = NAMED_KBOS.map((kbo, i): KBODef => (meta.named_satellites[String(NAMED_SPKIDS[i])] ?? 0) > 0
    ? { ...kbo, binary: generateBinaryCompanion(kbo.diameterKm, kbo.surfaceColor, mulberry32(NAMED_SPKIDS[i])) }
    : kbo);
  const kbos = [...named, ...records.map(catalogKbo)];
  return {
    count: kbos.length, binaryCount: kbos.filter(kbo => kbo.binary != null).length, kbos, seed: null,
    populationModel: 'jpl_sbdb_known_objects',
  };
}

/** The app's base path, with a trailing slash. */
export const KUIPER_ASSET_BASE_URL = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
/**
 * Startup waits for this catalog, so the limit is the asteroid catalog's startup deadline: the two
 * download side by side, and this one never holds the page longer than that one may. Past it the
 * page starts with the modelled belt.
 */
export const KUIPER_CATALOG_TIMEOUT_MS = 10_000;

export async function loadKuiperCatalog(
  baseUrl: string = KUIPER_ASSET_BASE_URL, fetchImpl: typeof fetch = (...args) => fetch(...args),
  timeoutMs = KUIPER_CATALOG_TIMEOUT_MS,
): Promise<KuiperBeltPopulation> {
  // Not AbortSignal.timeout: browsers without it would always fall back to the modelled belt.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new KuiperCatalogError(`Kuiper catalog timed out after ${timeoutMs} ms`)), timeoutMs);
  const { signal } = controller;
  const get = async (path: string) => {
    const response = await fetchImpl(`${baseUrl}${path}`, { signal });
    if (!response.ok) throw new KuiperCatalogError(`Kuiper catalog request failed: ${path} (HTTP ${response.status})`);
    return response;
  };
  try {
    // Both requests go out at once: asked for after the metadata, the binary would queue behind the page's other preloads.
    const [meta, buffer] = await Promise.all([
      get(KUIPER_CATALOG_META).then(response => response.json() as Promise<KuiperCatalogMeta>),
      get(KUIPER_CATALOG_BIN).then(response => response.arrayBuffer()),
    ]);
    if (await sha256Hex(buffer) !== meta.checksum_sha256) throw new KuiperCatalogError('Kuiper catalog checksum does not match its metadata');
    return populationFromCatalog(decodeKuiperCatalog(buffer, meta), meta);
  } finally {
    clearTimeout(timer);
    controller.abort(); // Stops the other request when one has failed; nothing is left to stop after success.
  }
}
