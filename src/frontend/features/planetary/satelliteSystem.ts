import {
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Sphere,
  Sprite,
  SpriteMaterial,
  SphereGeometry,
  Vector3
} from 'three';
import {
  AU_KM,
  J2000_JD,
  julianDateFromUnixMs,
  utcJulianDateToTdb
} from '../../../constants';
import { EARTH_RADIUS_KM, earthOrbitRadiusAu, type EarthScale } from '../earth/earthScale';
import { brouwerFromKozaiMeanMotion } from '../satellites/physics/elements';
import { OrbitDownloadError, loadOrbitRecords, type OrbitDataStore } from './orbitDataCache';
import {
  PRIMARY_MODELS,
  meanMotionFromSemimajorAxis,
  propagateAroundPrimary,
  secularAnglesAt,
  semimajorAxisFromMeanMotion,
  type PrimaryModel,
  type PropagatedSatellite
} from './satellitePropagationCore';

const TWO_PI = Math.PI * 2;
const DEG_TO_RAD = Math.PI / 180;
const DAY_SECONDS = 86_400;

// CSV, not two-line sets: a two-line set has five columns for the catalogue number, the numbers passed
// 99999 in July 2026, and CelesTrak serves newer objects only in its other formats.
// https://celestrak.org/NORAD/documentation/gp-data-formats.php
const celestrakGroup = (group: string) => `https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=csv`;
/**
 * CelesTrak groups drawn around the Earth. From `stations` only the two space
 * stations are kept and from `geo` as many as `maxGeoCount` allows (see
 * pickEarthSatellites); every record of the other groups is drawn.
 */
export const EARTH_ORBIT_SOURCES: Readonly<Record<string, string>> = {
  stations: celestrakGroup('stations'),
  geo: celestrakGroup('geo'),
  visual: celestrakGroup('visual'),
  gnss: celestrakGroup('gnss'),
  weather: celestrakGroup('weather'),
  science: celestrakGroup('science'),
  geodetic: celestrakGroup('geodetic'),
  resource: celestrakGroup('resource')
};
const SATELLITE_ICON_TEXTURES = new Map<string, CanvasTexture>();

export interface SatelliteCatalogEntry {
  id?: string;
  name?: string;
  category?: string;
  epochJd?: number;
  aKm?: number;
  altitudeKm?: number;
  e?: number;
  iDeg?: number;
  ascendingNodeDeg?: number;
  argPeriapsisDeg?: number;
  meanAnomalyDeg?: number;
  meanMotionRevDay?: number;
  periodHours?: number;
  periodDays?: number;
  frame?: string;
}

interface MarkerPixelSize {
  min: number;
  preferred: number;
  max: number;
}

interface MarkerColorOverrides {
  default?: string;
  [category: string]: string | undefined;
}

export interface NormalizedSatellite extends PropagatedSatellite {
  id: string;
  name: string;
  category: string;
  meanMotionRevDay: number;
  /** A two-line element set's drag term B*, per Earth radius, when the record came from one. */
  bstarPerEarthRadius?: number;
  /** Its first derivative of mean motion (the printed figure doubled), rev/day². */
  meanMotionDotRevDay2?: number;
}

/** The orbit a record describes at some time, as mean elements in its own frame. */
export interface SatelliteMeanElements {
  epochJd: number;
  aKm: number;
  e: number;
  iRad: number;
  raanRad: number;
  argPeriapsisRad: number;
  meanAnomalyRad: number;
}

interface SatelliteWorkerSnapshot {
  applyJ2: boolean;
  jd0: number;
  jd1: number;
  positions0: Float32Array;
  positions1: Float32Array;
  count: number;
}

interface SatelliteWorkerReadyMessage {
  type: 'ready';
  count: number;
}

interface SatelliteWorkerSnapshotMessage {
  type: 'snapshot';
  applyJ2: boolean;
  jd0: number;
  jd1: number;
  count: number;
  positions0: Float32Array | ArrayLike<number>;
  positions1: Float32Array | ArrayLike<number>;
}

type SatelliteWorkerMessage = SatelliteWorkerReadyMessage | SatelliteWorkerSnapshotMessage;

interface SatelliteViewState {
  camera?: { fov: number; position: Vector3; quaternion?: Quaternion; zoom?: number; aspect?: number };
  viewportHeight?: number;
  /** The final, post-controls Earth conversion for this frame. Never passed into propagation. */
  earthScale?: EarthScale | null;
}

interface TrailSamples {
  first: number;
  useJ2: boolean;
  kmPerAu: number;
  raw: Float64Array;
}

interface OrbitalSatelliteSystemOptions {
  primaryId?: string;
  /** Of the `geo` download, how many records are kept. Default 28; `Infinity` keeps the whole belt. */
  maxGeoCount?: number;
  /**
   * Records the host wants first. Within the `geo` download they come ahead of
   * the rest, so they are the ones kept and the ones the orbit-line budget
   * reaches; among themselves and among the rest, the most nearly stationary
   * come first.
   */
  preferred?: ((name: string) => boolean) | null;
  showOrbits?: boolean;
  useJ2?: boolean;
  /** Group name to URL. A download may be two-line element sets or CelesTrak's CSV; see parseOrbitText. */
  tleSources?: Readonly<Record<string, string>> | null;
  /** Where downloads are kept between the provider's updates. Default: nowhere, every load downloads. */
  orbitDataStore?: OrbitDataStore | null;
  catalogSatellites?: SatelliteCatalogEntry[];
  /**
   * Objects no longer in orbit, which no download lists. They are added after
   * everything else, whatever was loaded, and start out of the picture
   * (retired): whoever knows the date brings them in with `setRetired`.
   */
  historicSatellites?: SatelliteCatalogEntry[];
  useInstancing?: boolean;
  useWorkerPropagation?: boolean;
  workerLeadSeconds?: number;
  workerCadenceMs?: number;
  maxOrbitLines?: number;
  markerStyle?: string;
  markerPixelSize?: Partial<MarkerPixelSize> | null;
  markerBaseScaleAu?: number | null;
  markerColorOverrides?: MarkerColorOverrides | null;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function nowMs() {
  return globalThis.performance?.now?.() ?? Date.now();
}

/** Epoch day 1 is 1 January 00:00; null when the day is outside [1, days in year + 1). */
function tleEpochToJulian(epochYearTwoDigits: number, dayOfYearFloat: number): number | null {
  const twoDigitYear = Number(epochYearTwoDigits);
  const year = twoDigitYear >= 57 ? 1900 + twoDigitYear : 2000 + twoDigitYear;
  const startMs = Date.UTC(year, 0, 1, 0, 0, 0, 0);
  const daysInYear = (Date.UTC(year + 1, 0, 1) - startMs) / (DAY_SECONDS * 1_000);
  if (!(dayOfYearFloat >= 1 && dayOfYearFloat < daysInYear + 1)) return null;
  const dayWhole = Math.floor(dayOfYearFloat);
  const dayFraction = dayOfYearFloat - dayWhole;
  const unixMs = startMs + (dayWhole - 1 + dayFraction) * DAY_SECONDS * 1_000;
  return utcJulianDateToTdb(julianDateFromUnixMs(unixMs));
}

/** A TLE line is 69 columns; the last is the sum of the digits (a '-' counts 1) mod 10. */
function hasValidTleChecksum(line: string): boolean {
  if (line.length !== 69) return false;
  let sum = 0;
  for (let i = 0; i < 68; i += 1) {
    const code = line.charCodeAt(i);
    sum += code >= 48 && code <= 57 ? code - 48 : code === 45 ? 1 : 0;
  }
  return sum % 10 === line.charCodeAt(68) - 48;
}

/** FNV-1a over UTF-16 code units: short, ASCII and identical on every run. */
function hashName(name: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) hash = Math.imul(hash ^ name.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function sanitizeId(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  // The slug drops every non-ASCII letter, so "Метеор-М" and "Ресурс-П" would both
  // become "sat-" and "Метеор-М №2" and "Ресурс-П №2" both "sat-2". A name the slug
  // cannot carry gets a stable hash of the whole name; ASCII names are unchanged.
  return slug && !/[^\x00-\x7f]/.test(name) ? slug : [slug, hashName(name)].filter(Boolean).join('-');
}

function normalizeCatalogSatellite(entry: SatelliteCatalogEntry, primaryModel: PrimaryModel): NormalizedSatellite | null {
  const name = `${entry.name ?? 'Satellite'}`.trim();
  const id = entry.id ? `${entry.id}` : `sat-${sanitizeId(name)}`;
  const category = `${entry.category ?? 'science'}`;
  const periodHours = Number(entry.periodHours);
  const periodDays = Number(entry.periodDays);
  const altitudeKm = Number(entry.altitudeKm);
  const providedMeanMotionRevDay = typeof entry.meanMotionRevDay === 'number' && Number.isFinite(entry.meanMotionRevDay)
    ? entry.meanMotionRevDay
    : null;
  const providedAKm = typeof entry.aKm === 'number' && Number.isFinite(entry.aKm)
    ? entry.aKm
    : null;

  const meanMotionRevDay = providedMeanMotionRevDay
    ?? (
      Number.isFinite(periodHours)
        ? 24 / periodHours
        : Number.isFinite(periodDays)
          ? 1 / periodDays
          : null
    );

  const aKm = providedAKm
    ?? (
      Number.isFinite(altitudeKm)
        ? primaryModel.equatorialRadiusKm + altitudeKm
        : typeof meanMotionRevDay === 'number'
          ? semimajorAxisFromMeanMotion(meanMotionRevDay, primaryModel.muKm3S2)
          : null
    );

  if (typeof aKm !== 'number' || !Number.isFinite(aKm) || aKm <= 0) {
    return null;
  }

  const resolvedMeanMotion = typeof meanMotionRevDay === 'number' && Number.isFinite(meanMotionRevDay)
    ? meanMotionRevDay
    : meanMotionFromSemimajorAxis(aKm, primaryModel.muKm3S2);

  if (typeof resolvedMeanMotion !== 'number' || !Number.isFinite(resolvedMeanMotion) || resolvedMeanMotion <= 0) {
    return null;
  }

  const eccentricity = typeof entry.e === 'number' && Number.isFinite(entry.e)
    ? Math.max(0, Math.min(0.9999, entry.e))
    : 0;
  const inclinationDeg = typeof entry.iDeg === 'number' && Number.isFinite(entry.iDeg) ? entry.iDeg : 0;
  const ascendingNodeDeg = typeof entry.ascendingNodeDeg === 'number' && Number.isFinite(entry.ascendingNodeDeg)
    ? entry.ascendingNodeDeg
    : 0;
  const argPeriapsisDeg = typeof entry.argPeriapsisDeg === 'number' && Number.isFinite(entry.argPeriapsisDeg)
    ? entry.argPeriapsisDeg
    : 0;
  const meanAnomalyDeg = typeof entry.meanAnomalyDeg === 'number' && Number.isFinite(entry.meanAnomalyDeg)
    ? entry.meanAnomalyDeg
    : 0;

  return {
    id,
    name,
    category,
    epochJd: Number.isFinite(entry.epochJd) ? Number(entry.epochJd) : J2000_JD,
    aKm,
    e: eccentricity,
    iRad: inclinationDeg * DEG_TO_RAD,
    raanRad: ascendingNodeDeg * DEG_TO_RAD,
    argPeriapsisRad: argPeriapsisDeg * DEG_TO_RAD,
    meanAnomalyRad: meanAnomalyDeg * DEG_TO_RAD,
    meanMotionRevDay: resolvedMeanMotion,
    meanMotionRadSec: (resolvedMeanMotion * TWO_PI) / DAY_SECONDS,
    frame: `${entry.frame ?? 'ecliptic'}`.toLowerCase()
  };
}

/** A TLE field like " 36258-4": five digits with the decimal point assumed in front, then a power of ten. */
function parseAssumedDecimal(field: string): number | undefined {
  const match = /^([ +-])(\d{5})([+-]\d)$/.exec(field);
  if (!match) return undefined;
  return (match[1] === '-' ? -1 : 1) * Number(`0.${match[2]}`) * 10 ** Number(match[3]);
}

function parseTleElements(
  name: string,
  line1: string,
  line2: string,
  category: string,
  primaryModel: PrimaryModel
): NormalizedSatellite | null {
  if (!hasValidTleChecksum(line1) || !hasValidTleChecksum(line2)) return null;
  const catalogFields = [line1.slice(2, 7).trim(), line2.slice(2, 7).trim()];
  if (!catalogFields.every(value => /^[a-z0-9]{1,5}$/i.test(value))) return null;
  const [catalogId, secondCatalogId] = catalogFields.map(value => /^\d+$/.test(value)
    ? String(Number(value)) : value.toLowerCase());
  if (catalogId !== secondCatalogId) return null;
  const epochYear = Number(line1.slice(18, 20));
  const epochDay = Number(line1.slice(20, 32));
  const iDeg = Number(line2.slice(8, 16));
  const raanDeg = Number(line2.slice(17, 25));
  const e = Number(`0.${line2.slice(26, 33).trim()}`);
  const argPerigeeDeg = Number(line2.slice(34, 42));
  const meanAnomalyDeg = Number(line2.slice(43, 51));
  const meanMotionRevDay = Number(line2.slice(52, 63));

  if (
    !Number.isFinite(epochYear)
    || !Number.isFinite(epochDay)
    || !Number.isFinite(iDeg)
    || !Number.isFinite(raanDeg)
    || !Number.isFinite(e)
    || !Number.isFinite(argPerigeeDeg)
    || !Number.isFinite(meanAnomalyDeg)
    || !Number.isFinite(meanMotionRevDay)
    || meanMotionRevDay <= 0
  ) {
    return null;
  }

  const epochJd = tleEpochToJulian(epochYear, epochDay);
  if (epochJd === null) return null;
  const meanMotionDotHalf = Number(line1.slice(33, 43));
  return meanElementRecord({
    catalogId, name, category, epochJd, iDeg, raanDeg, e, argPerigeeDeg, meanAnomalyDeg, meanMotionRevDay,
    bstar: parseAssumedDecimal(line1.slice(53, 61)),
    meanMotionDotHalf: Number.isFinite(meanMotionDotHalf) ? meanMotionDotHalf : undefined
  }, primaryModel);
}

interface MeanElementFields {
  catalogId: string;
  name: string;
  category: string;
  epochJd: number;
  iDeg: number;
  raanDeg: number;
  e: number;
  argPerigeeDeg: number;
  meanAnomalyDeg: number;
  meanMotionRevDay: number;
  /** The drag term B*, per Earth radius. */
  bstar?: number;
  /** Half the rate of change of the mean motion, rev/day²: the figure both forms print. */
  meanMotionDotHalf?: number;
}

/** One record from the fields that a two-line element set and its CSV form share. */
function meanElementRecord(fields: MeanElementFields, primaryModel: PrimaryModel): NormalizedSatellite | null {
  const { catalogId, name, category, epochJd, iDeg, raanDeg, e, argPerigeeDeg, meanAnomalyDeg, meanMotionRevDay } = fields;
  const meanMotionRadSec = (meanMotionRevDay * TWO_PI) / DAY_SECONDS;
  // The mean motion of an element set is Kozai's: the whole mean anomaly rate,
  // J2's share included. Kepler's third law on it gives a semi-major axis that is
  // too small (0.5 km for the ISS); SGP4's first step recovers Brouwer's.
  const { aKm } = brouwerFromKozaiMeanMotion(meanMotionRadSec, e, iDeg * DEG_TO_RAD, primaryModel);
  if (!Number.isFinite(aKm) || aKm <= 0) return null;

  return {
    // Feed-local counters and display names are not physical identities. Element
    // set IDs intentionally migrate to catalog identity for named records as well.
    id: `sat-norad-${catalogId}`,
    name,
    category,
    epochJd,
    aKm,
    e,
    iRad: iDeg * DEG_TO_RAD,
    raanRad: raanDeg * DEG_TO_RAD,
    argPeriapsisRad: argPerigeeDeg * DEG_TO_RAD,
    meanAnomalyRad: meanAnomalyDeg * DEG_TO_RAD,
    meanMotionRevDay,
    meanMotionRadSec,
    meanMotionIncludesJ2: true,
    frame: 'equatorial',
    ...(fields.bstar === undefined ? {} : { bstarPerEarthRadius: fields.bstar }),
    ...(fields.meanMotionDotHalf === undefined ? {} : { meanMotionDotRevDay2: 2 * fields.meanMotionDotHalf })
  };
}

export function parseTleBlock(tleText: string, category: string, primaryModel: PrimaryModel): NormalizedSatellite[] {
  const lines = tleText
    .split('\n')
    .map((line: string) => line.trim())
    .filter((line: string) => line.length > 0);

  const satellites: NormalizedSatellite[] = [];

  for (let i = 0; i < lines.length;) {
    const unnamed = lines[i].startsWith('1 ');
    const name = unnamed ? `Satellite ${satellites.length + 1}` : lines[i];
    const line1 = lines[i + (unnamed ? 0 : 1)];
    const line2 = lines[i + (unnamed ? 1 : 2)];

    if ((!unnamed && name.startsWith('2 ')) || !line1?.startsWith('1 ') || !line2?.startsWith('2 ')) {
      i += 1;
      continue;
    }
    // Consume each complete record exactly once, including a final two-line set.
    i += unnamed ? 2 : 3;

    const parsed = parseTleElements(name, line1, line2, category, primaryModel);
    if (parsed) {
      satellites.push(parsed);
    }
  }

  return satellites;
}

/** "2026-12-25T06:00:00.5" in UTC, as the CSV form prints an epoch, to a Julian date in TDB; null if it is no such time. */
function isoUtcEpochToJulian(text: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)Z?$/.exec(text);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1, 6).map(Number);
  const second = Number(match[6]);
  if (hour > 23 || minute > 59 || second >= 61) return null;
  const midnight = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC rolls 30 February over into March: such a date is not a date.
  if (midnight.getUTCFullYear() !== year || midnight.getUTCMonth() !== month - 1 || midnight.getUTCDate() !== day) return null;
  const unixMs = midnight.getTime() + (hour * 3_600 + minute * 60 + second) * 1_000;
  return utcJulianDateToTdb(julianDateFromUnixMs(unixMs));
}

/** The cells of one CSV line; a cell in double quotes may hold commas, and "" inside it is one quote. */
function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (line[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') { cells.push(cell.trim()); cell = ''; } else cell += char;
  }
  cells.push(cell.trim());
  return cells;
}

const OMM_NUMBER_COLUMNS = [
  'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY'
] as const;
const OMM_NEEDED_COLUMNS = ['NORAD_CAT_ID', 'EPOCH', ...OMM_NUMBER_COLUMNS] as const;

/**
 * CelesTrak's CSV form of its element sets: one header line, then one line per
 * object, under the names of the CCSDS Orbit Mean-Elements Message. The numbers
 * are the two-line set's own (mean motion in rev/day, angles in degrees, epoch in
 * UTC); only the catalogue number is free to pass 99999. Columns are found by
 * name. A line that is not a usable record is skipped.
 */
export function parseOmmCsv(csvText: string, category: string, primaryModel: PrimaryModel): NormalizedSatellite[] {
  const lines = csvText.split('\n').map((line) => line.trim()).filter((line) => line.length > 0);
  if (lines.length === 0) return [];
  const columns = new Map(splitCsvLine(lines[0]).map((name, index) => [name.toUpperCase(), index]));
  if (!OMM_NEEDED_COLUMNS.every((name) => columns.has(name))) return [];

  const satellites: NormalizedSatellite[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const cell = (name: string): string => cells[columns.get(name) ?? -1] ?? '';
    const number = (name: string): number => (cell(name) === '' ? Number.NaN : Number(cell(name)));
    const optional = (name: string): number | undefined => (Number.isFinite(number(name)) ? number(name) : undefined);

    const catalogNumber = cell('NORAD_CAT_ID');
    if (!/^\d{1,9}$/.test(catalogNumber)) continue;
    const epochJd = isoUtcEpochToJulian(cell('EPOCH'));
    if (epochJd === null) continue;
    const [meanMotionRevDay, e, iDeg, raanDeg, argPerigeeDeg, meanAnomalyDeg] = OMM_NUMBER_COLUMNS.map(number);
    if (![meanMotionRevDay, e, iDeg, raanDeg, argPerigeeDeg, meanAnomalyDeg].every(Number.isFinite)) continue;
    if (meanMotionRevDay <= 0 || e < 0 || e >= 1) continue;

    const parsed = meanElementRecord({
      catalogId: String(Number(catalogNumber)),
      name: cell('OBJECT_NAME') || `Satellite ${satellites.length + 1}`,
      category, epochJd, iDeg, raanDeg, e, argPerigeeDeg, meanAnomalyDeg, meanMotionRevDay,
      bstar: optional('BSTAR'),
      meanMotionDotHalf: optional('MEAN_MOTION_DOT')
    }, primaryModel);
    if (parsed) satellites.push(parsed);
  }
  return satellites;
}

/** A download in either form: the CSV form starts with its header line, a two-line set does not. */
export function parseOrbitText(text: string, category: string, primaryModel: PrimaryModel): NormalizedSatellite[] {
  const firstLine = text.trimStart().split('\n', 1)[0];
  return /(^|,)\s*"?NORAD_CAT_ID"?\s*(,|$)/i.test(firstLine)
    ? parseOmmCsv(text, category, primaryModel)
    : parseTleBlock(text, category, primaryModel);
}

function fallbackByPrimary(primaryId: string): SatelliteCatalogEntry[] {
  if (primaryId === 'moon') {
    return [
      {
        name: 'LRO (fallback)',
        category: 'science',
        aKm: 1_837.4,
        e: 0.012,
        iDeg: 89.7,
        ascendingNodeDeg: 125,
        argPeriapsisDeg: 80,
        meanAnomalyDeg: 40,
        meanMotionRevDay: 12.7,
        frame: 'ecliptic'
      }
    ];
  }
  if (primaryId === 'mars') {
    return [
      {
        name: 'MRO (fallback)',
        category: 'science',
        aKm: 3_789.5,
        e: 0.01,
        iDeg: 93.0,
        ascendingNodeDeg: 250,
        argPeriapsisDeg: 90,
        meanAnomalyDeg: 35,
        meanMotionRevDay: 11.4,
        frame: 'equatorial'
      }
    ];
  }

  return [
    {
      name: 'ISS (fallback)',
      category: 'leo',
      aKm: 6_788,
      e: 0.00057,
      iDeg: 51.64,
      ascendingNodeDeg: 31.2,
      argPeriapsisDeg: 145.3,
      meanAnomalyDeg: 325.7,
      meanMotionRevDay: 15.49,
      frame: 'equatorial'
    },
    {
      name: 'GOES-16 (fallback)',
      category: 'geo',
      aKm: 42_164,
      e: 0.0002,
      iDeg: 0.02,
      ascendingNodeDeg: 75.3,
      argPeriapsisDeg: 90,
      meanAnomalyDeg: 10,
      meanMotionRevDay: 1.0027,
      frame: 'equatorial'
    },
    {
      name: 'GOES-18 (fallback)',
      category: 'geo',
      aKm: 42_164,
      e: 0.00025,
      iDeg: 0.03,
      ascendingNodeDeg: 95.1,
      argPeriapsisDeg: 85,
      meanAnomalyDeg: 186,
      meanMotionRevDay: 1.0027,
      frame: 'equatorial'
    }
  ];
}

/** The server's own answer, never the browser's copy: orbitDataCache decides when to ask. */
async function fetchTleText(url: string): Promise<string> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) {
    throw new OrbitDownloadError(`Failed TLE fetch (${response.status})`, response.status);
  }
  return response.text();
}

/** Low, medium, geostationary or high orbit, from revolutions a day and eccentricity. */
function orbitRegime(satellite: NormalizedSatellite): string {
  if (satellite.e > 0.25) return 'heo';
  if (satellite.meanMotionRevDay > 0.95 && satellite.meanMotionRevDay < 1.05) return 'geo';
  return satellite.meanMotionRevDay > 11.25 ? 'leo' : 'meo';
}

function pickEarthSatellites(
  stationSatellites: NormalizedSatellite[],
  geoSatellites: NormalizedSatellite[],
  maxGeoCount: number,
  preferred: ((name: string) => boolean) | null = null
): NormalizedSatellite[] {
  const iss = stationSatellites.find((sat: NormalizedSatellite) => sat.name.toLowerCase().includes('iss')) ?? stationSatellites[0] ?? null;
  // The stations feed lists every docked module and visiting craft; one record stands for each station.
  const tiangong = stationSatellites.find((sat) => sat !== iss && /TIANHE/i.test(sat.name)) ?? null;

  const geo = geoSatellites
    .filter((sat: NormalizedSatellite) => sat.meanMotionRevDay > 0.95 && sat.meanMotionRevDay < 1.05)
    .sort((a: NormalizedSatellite, b: NormalizedSatellite) => {
      const first = preferred ? Number(preferred(b.name)) - Number(preferred(a.name)) : 0;
      if (first !== 0) return first;
      const ecc = a.e - b.e;
      if (Math.abs(ecc) > 1e-9) return ecc;
      return a.iRad - b.iRad;
    })
    .slice(0, maxGeoCount);

  return [
    ...(iss ? [{ ...iss, category: 'leo' }] : []),
    ...(tiangong ? [{ ...tiangong, category: 'leo' }] : []),
    ...geo.map((sat: NormalizedSatellite) => ({ ...sat, category: 'geo' }))
  ];
}

function markerColor(category: string, colorOverrides: MarkerColorOverrides | null = null): string {
  if (colorOverrides && typeof colorOverrides === 'object') {
    if (typeof colorOverrides[category] === 'string') return colorOverrides[category];
    if (typeof colorOverrides.default === 'string') return colorOverrides.default;
  }
  if (category === 'leo') return '#9ce7ff';
  if (category === 'geo') return '#ffc488';
  if (category === 'meo') return '#b9f0a8';
  if (category === 'heo') return '#f2b6e6';
  if (category === 'nrho') return '#b9a2ff';
  if (category === 'relay') return '#ffde98';
  return '#d8dde6';
}

function markerScaleAu(realisticMode: boolean, primaryModel: PrimaryModel, markerBaseScaleAu: number | null = null): number {
  if (typeof markerBaseScaleAu === 'number' && Number.isFinite(markerBaseScaleAu) && markerBaseScaleAu > 0) {
    return markerBaseScaleAu;
  }
  if (!realisticMode) return 0.00062;
  const basedOnPrimary = (primaryModel.equatorialRadiusKm / AU_KM) * 0.03;
  return Math.max(2.2e-7, basedOnPrimary);
}

function normalizeMarkerPixelSize(markerPixelSize: Partial<MarkerPixelSize> | null): MarkerPixelSize | null {
  if (!markerPixelSize || typeof markerPixelSize !== 'object') return null;
  const preferred = Number(markerPixelSize.preferred);
  const min = Number(markerPixelSize.min);
  const max = Number(markerPixelSize.max);
  const resolvedPreferred = Number.isFinite(preferred) && preferred > 0 ? preferred : 2.0;
  const resolvedMin = Number.isFinite(min) && min > 0 ? min : Math.min(1.2, resolvedPreferred);
  const resolvedMax = Number.isFinite(max) && max > 0 ? max : Math.max(2.6, resolvedPreferred);
  if (!Number.isFinite(resolvedPreferred) || resolvedPreferred <= 0) return null;
  return {
    min: Math.min(resolvedMin, resolvedPreferred),
    preferred: resolvedPreferred,
    max: Math.max(resolvedMax, resolvedPreferred)
  };
}

function createSatelliteSpriteTexture(category: string, colorOverrides: MarkerColorOverrides | null = null): CanvasTexture | null {
  const paletteKey = markerColor(category, colorOverrides);
  const cacheKey = `${category}:${paletteKey}`;
  if (SATELLITE_ICON_TEXTURES.has(cacheKey)) {
    return SATELLITE_ICON_TEXTURES.get(cacheKey) ?? null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const tone = new Color(paletteKey);
  const cx = canvas.width * 0.5;
  const cy = canvas.height * 0.5;

  // Soft halo that keeps the sprite readable when it becomes 1-2 pixels.
  const halo = ctx.createRadialGradient(cx, cy, 5, cx, cy, 48);
  halo.addColorStop(0, `rgba(${Math.round(tone.r * 255)}, ${Math.round(tone.g * 255)}, ${Math.round(tone.b * 255)}, 0.88)`);
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, TWO_PI);
  ctx.fill();

  const busColor = `rgba(${Math.round((0.6 + tone.r * 0.4) * 255)}, ${Math.round((0.6 + tone.g * 0.4) * 255)}, ${Math.round((0.6 + tone.b * 0.4) * 255)}, 0.98)`;
  const panelColor = `rgba(${Math.round((0.35 + tone.r * 0.35) * 255)}, ${Math.round((0.35 + tone.g * 0.35) * 255)}, ${Math.round((0.35 + tone.b * 0.35) * 255)}, 0.9)`;

  // Simple spacecraft icon silhouette (bus + two side panels).
  ctx.fillStyle = panelColor;
  ctx.fillRect(cx - 34, cy - 6, 22, 12);
  ctx.fillRect(cx + 12, cy - 6, 22, 12);
  ctx.fillStyle = busColor;
  ctx.fillRect(cx - 11, cy - 9, 22, 18);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 16);
  ctx.lineTo(cx + 6, cy - 16);
  ctx.stroke();

  const texture = new CanvasTexture(canvas);
  texture.needsUpdate = true;
  SATELLITE_ICON_TEXTURES.set(cacheKey, texture);
  return texture;
}

export class OrbitalSatelliteSystem {
  primaryId: string;
  primaryModel: PrimaryModel;
  maxGeoCount: number;
  preferred: ((name: string) => boolean) | null;
  showOrbits: boolean;
  useJ2: boolean;
  tleSources: Readonly<Record<string, string>> | null;
  orbitDataStore: OrbitDataStore | null;
  catalogSatellites: SatelliteCatalogEntry[];
  historicSatellites: SatelliteCatalogEntry[];
  group: Group;
  markerGeometry: SphereGeometry;
  markerStyle: string;
  markerPixelSize: MarkerPixelSize | null;
  markerBaseScaleAu: number | null;
  markerColorOverrides: MarkerColorOverrides | null;
  currentMarkerScaleAu: number;
  satellites: NormalizedSatellite[];
  meshById: Map<string, Mesh | Sprite>;
  meshByIndex: Array<Mesh | Sprite>;
  orbitLineById: Map<string, Line>;
  useInstancing: boolean;
  markerInstancedMesh: InstancedMesh | null;
  markerIndexById: Map<string, number>;
  currentPositionsAu: Float32Array;
  matrixScratch: Matrix4;
  markerColorScratch: Color;
  positionScratch: Vector3;
  markerWorldPositionScratch: Vector3;
  useWorkerPropagation: boolean;
  workerLeadSeconds: number;
  workerCadenceMs: number;
  maxOrbitLines: number;
  worker: Worker | null;
  workerReady: boolean;
  workerBusy: boolean;
  workerSnapshot: SatelliteWorkerSnapshot | null;
  workerLastRequestAtMs: number;
  lastJdSample: number | null;
  lastPerfSampleMs: number | null;
  estimatedJdRate: number;
  initialized: boolean;
  lastError: string | null;
  /** Set when the drawn orbits are not the complete current download: the page shows it. */
  dataNote: string | null = null;
  orbitLinesClamped: boolean;
  radialOffsetAu = 0;
  /** At least one compressed marker needed a display-only lift above the cloud shell. */
  altitudeExaggerated = false;
  /** Positive view depth in AU for the closest marker inside the camera frustum. */
  nearestForegroundAu = Infinity;
  private earthScale: EarthScale | null = null;
  /** Markers not drawn: a close-up model stands in for them, or the satellite has re-entered. */
  /** Markers something else is standing in for, by index. Their orbit lines stay. */
  private readonly hiddenMarkers = new Set<number>();
  /** Records no longer in orbit, by index: neither marker nor orbit line is drawn. */
  private readonly retired = new Set<number>();
  private readonly hiddenScale = new Vector3(0, 0, 0);
  /** The record whose orbit line was added by `highlightOrbit`, if any. */
  private extraOrbitLineId: string | null = null;
  private readonly trails = new Map<Line, TrailSamples>();
  private readonly disc = new CircleGeometry(1, 16);
  private readonly facing = new Quaternion();
  private readonly markerScale = new Vector3();
  private readonly viewFromLayer = new Matrix4();

  constructor({
    primaryId = 'earth',
    maxGeoCount = 28,
    preferred = null,
    showOrbits = true,
    useJ2 = true,
    tleSources = null,
    orbitDataStore = null,
    catalogSatellites = [],
    historicSatellites = [],
    useInstancing = primaryId === 'earth',
    useWorkerPropagation = false,
    workerLeadSeconds = 0.4,
    workerCadenceMs = 120,
    maxOrbitLines = 1_200,
    markerStyle = 'sphere',
    markerPixelSize = null,
    markerBaseScaleAu = null,
    markerColorOverrides = null
  }: OrbitalSatelliteSystemOptions = {}) {
    this.primaryId = primaryId;
    this.primaryModel = (Object.prototype.hasOwnProperty.call(PRIMARY_MODELS, primaryId)
      ? PRIMARY_MODELS[primaryId] : undefined) ?? PRIMARY_MODELS.earth;
    this.maxGeoCount = maxGeoCount;
    this.preferred = preferred;
    this.showOrbits = showOrbits;
    this.useJ2 = useJ2;
    this.tleSources = tleSources ?? (primaryId === 'earth' ? EARTH_ORBIT_SOURCES : null);
    this.orbitDataStore = orbitDataStore;
    this.catalogSatellites = Array.isArray(catalogSatellites) ? catalogSatellites : [];
    this.historicSatellites = Array.isArray(historicSatellites) ? historicSatellites : [];

    this.group = new Group();
    this.group.name = `satellite-layer-${primaryId}`;

    this.markerGeometry = new SphereGeometry(1, 10, 8);
    this.markerStyle = `${markerStyle ?? 'sphere'}`.toLowerCase();
    this.markerPixelSize = normalizeMarkerPixelSize(markerPixelSize);
    this.markerBaseScaleAu = Number.isFinite(markerBaseScaleAu) ? markerBaseScaleAu : null;
    this.markerColorOverrides = markerColorOverrides && typeof markerColorOverrides === 'object'
      ? markerColorOverrides
      : null;
    this.currentMarkerScaleAu = markerScaleAu(false, this.primaryModel, this.markerBaseScaleAu);
    this.satellites = [];
    this.meshById = new Map();
    this.meshByIndex = [];
    this.orbitLineById = new Map();

    this.useInstancing = Boolean(useInstancing);
    this.markerInstancedMesh = null;
    this.markerIndexById = new Map();
    this.currentPositionsAu = new Float32Array(0);
    this.matrixScratch = new Matrix4();
    this.markerColorScratch = new Color();
    this.positionScratch = new Vector3();
    this.markerWorldPositionScratch = new Vector3();

    this.useWorkerPropagation = Boolean(useWorkerPropagation);
    this.workerLeadSeconds = Math.max(0.15, Number(workerLeadSeconds) || 0.4);
    this.workerCadenceMs = Math.max(33, Number(workerCadenceMs) || 120);
    this.maxOrbitLines = Math.max(0, Number(maxOrbitLines) || 1_200);

    this.worker = null;
    this.workerReady = false;
    this.workerBusy = false;
    this.workerSnapshot = null;
    this.workerLastRequestAtMs = 0;
    this.lastJdSample = null;
    this.lastPerfSampleMs = null;
    this.estimatedJdRate = 0;

    this.initialized = false;
    this.lastError = null;
    this.dataNote = null;
    this.orbitLinesClamped = false;
  }

  attachTo(parentNode: Object3D | null | undefined): void {
    if (!parentNode) return;
    parentNode.add(this.group);
  }

  status(): Record<string, unknown> {
    return {
      initialized: this.initialized,
      primaryId: this.primaryId,
      satelliteCount: this.satellites.length,
      lastError: this.lastError,
      dataNote: this.dataNote,
      useJ2: this.useJ2,
      showOrbits: this.showOrbits,
      useInstancing: this.useInstancing,
      useWorkerPropagation: this.useWorkerPropagation,
      workerReady: this.workerReady,
      orbitLinesClamped: this.orbitLinesClamped,
      markerStyle: this.markerStyle,
      markerPixelSize: this.markerPixelSize
    };
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    let loaded: NormalizedSatellite[] = [];
    let staleNote: string | null = null;
    try {
      if (this.tleSources && Object.keys(this.tleSources).length > 0) {
        const entries = Object.entries(this.tleSources);
        const wallClockMs = Date.now();
        // One group that fails must not cost the others: each download stands alone.
        const replies = await Promise.allSettled(entries.map(([group, url]) => loadOrbitRecords(url, {
          download: fetchTleText,
          parse: (text) => parseOrbitText(text, group, this.primaryModel),
          store: this.orbitDataStore,
          nowMs: wallClockMs
        })));
        const failures = replies.flatMap((reply) => reply.status === 'rejected'
          ? [reply.reason instanceof Error ? reply.reason.message : String(reply.reason)] : []);
        if (failures.length === entries.length) throw new Error(failures[0]);
        const parsedByGroup = replies.map((reply) => (reply.status === 'fulfilled' ? reply.value.records : []));
        const staleSinceMs = Math.min(...replies.flatMap((reply) => (
          reply.status === 'fulfilled' && reply.value.origin === 'kept-stale' ? [reply.value.fetchedAtMs] : [])));
        if (Number.isFinite(staleSinceMs)) {
          const hours = Math.max(1, Math.round((wallClockMs - staleSinceMs) / 3_600_000));
          staleNote = `orbits downloaded ${hours} h ago, newer ones could not be had`;
        }
        // CelesTrak answers rate limits and bad queries with HTTP 200 and a text body.
        const emptyGroups = entries.filter((_, i) => parsedByGroup[i].length === 0).map(([group]) => group);
        if (emptyGroups.length > 0) {
          this.lastError = `No orbit records in the ${emptyGroups.join(' and ')} download`;
        }

        if (this.primaryId === 'earth') {
          const stations = parsedByGroup.find((_, i) => entries[i][0] === 'stations') ?? [];
          const geo = parsedByGroup.find((_, i) => entries[i][0] === 'geo') ?? [];
          // Every other group is drawn whole, coloured by the kind of orbit.
          const others = parsedByGroup.filter((_, i) => entries[i][0] !== 'stations' && entries[i][0] !== 'geo')
            .flat().map((sat) => ({ ...sat, category: orbitRegime(sat) }));
          loaded = [...pickEarthSatellites(stations, geo, this.maxGeoCount, this.preferred), ...others];
        } else {
          loaded = parsedByGroup.flat();
        }
      }
    } catch (error: unknown) {
      this.lastError = error instanceof Error ? error.message : String(error);
      loaded = [];
    }

    const catalog = this.catalogSatellites
      .map((entry) => normalizeCatalogSatellite(entry, this.primaryModel))
      .filter((satellite): satellite is NormalizedSatellite => Boolean(satellite));

    // One record per id: the newer epoch wins and keeps the first record's place; a tie keeps the first.
    const deduped: NormalizedSatellite[] = [];
    const slotById = new Map<string, number>();
    for (const sat of [...loaded, ...catalog]) {
      const slot = slotById.get(sat.id);
      if (slot === undefined) {
        slotById.set(sat.id, deduped.length);
        deduped.push(sat);
      } else if (sat.epochJd > deduped[slot].epochJd) {
        deduped[slot] = sat;
      }
    }

    this.satellites = deduped;

    if (this.satellites.length === 0) {
      this.satellites = fallbackByPrimary(this.primaryId)
        .map((entry) => normalizeCatalogSatellite(entry, this.primaryModel))
        .filter((satellite): satellite is NormalizedSatellite => Boolean(satellite));
      this.dataNote = `sample orbits, not current data (${this.lastError ?? 'no orbit source'})`;
    } else if (this.lastError) {
      this.dataNote = `incomplete (${this.lastError})`;
    } else if (staleNote) {
      this.dataNote = staleNote;
    }

    // Historic records come last, so the loaded ones keep their places and their orbit lines.
    const present = new Set(this.satellites.map((satellite) => satellite.id));
    const historic = this.historicSatellites
      .map((entry) => normalizeCatalogSatellite(entry, this.primaryModel))
      .filter((satellite): satellite is NormalizedSatellite => satellite !== null && !present.has(satellite.id));
    this.satellites = [...this.satellites, ...historic];

    this.buildSceneObjects();
    for (let index = this.satellites.length - historic.length; index < this.satellites.length; index += 1) {
      this.setRetired(index, true);
    }
    if (this.useWorkerPropagation) {
      this.initializeWorker();
    }
    this.initialized = true;
  }

  initializeWorker(): void {
    if (!this.useWorkerPropagation || typeof Worker === 'undefined' || this.worker) {
      return;
    }

    try {
      this.worker = new Worker(new URL('./satellitePropagationWorker.ts', import.meta.url), { type: 'module' });
    } catch (error: unknown) {
      this.lastError = `Satellite worker unavailable: ${error instanceof Error ? error.message : String(error)}`;
      this.useWorkerPropagation = false;
      this.worker = null;
      return;
    }

    this.worker.onmessage = (event: MessageEvent<SatelliteWorkerMessage>) => {
      const message = event?.data;
      if (!message || typeof message !== 'object') return;

      if (message.type === 'ready') {
        this.workerReady = true;
        this.workerBusy = false;
        return;
      }

      if (message.type === 'snapshot') {
        const count = Number.isFinite(message.count) ? message.count : this.satellites.length;
        const positions0 = message.positions0 instanceof Float32Array
          ? message.positions0
          : new Float32Array(message.positions0 ?? 0);
        const positions1 = message.positions1 instanceof Float32Array
          ? message.positions1
          : new Float32Array(message.positions1 ?? 0);

        if (positions0.length !== count * 3 || positions1.length !== count * 3) {
          this.workerBusy = false;
          return;
        }

        this.workerSnapshot = {
          applyJ2: message.applyJ2,
          jd0: Number(message.jd0),
          jd1: Number(message.jd1),
          positions0,
          positions1,
          count
        };
        this.workerBusy = false;
      }
    };

    this.worker.onerror = () => {
      this.lastError = 'Satellite propagation worker failed; reverted to main-thread propagation.';
      this.disableWorker();
    };

    this.worker.postMessage({
      type: 'init',
      primaryId: this.primaryModel.id,
      satellites: this.satellites
    });
  }

  disableWorker(): void {
    if (this.worker) {
      this.worker.terminate();
    }
    this.worker = null;
    this.workerReady = false;
    this.workerBusy = false;
    this.workerSnapshot = null;
    this.useWorkerPropagation = false;
  }

  buildSceneObjects(): void {
    this.group.clear();
    this.trails.clear();
    this.hiddenMarkers.clear();
    this.retired.clear();
    this.extraOrbitLineId = null;
    this.meshById.clear();
    this.meshByIndex.length = 0;
    this.orbitLineById.clear();
    this.markerIndexById.clear();
    this.markerInstancedMesh = null;
    this.currentPositionsAu = new Float32Array(this.satellites.length * 3);

    if (this.useInstancing && this.satellites.length > 0) {
      this.buildInstancedMarkers();
    } else {
      this.buildIndividualMarkers();
    }

    const lineCandidates = this.satellites.length > this.maxOrbitLines
      ? this.satellites.slice(0, this.maxOrbitLines)
      : this.satellites;

    this.orbitLinesClamped = lineCandidates.length < this.satellites.length;

    for (const sat of lineCandidates) {
      const orbitLine = this.createOrbitLine(sat);
      orbitLine.visible = this.showOrbits;
      this.group.add(orbitLine);
      this.orbitLineById.set(sat.id, orbitLine);
    }
  }

  buildInstancedMarkers(): void {
    const material = new MeshBasicMaterial({
      color: new Color('#ffffff'),
      // setColorAt supplies the instance colour. Neither geometry has vertex colours.
      transparent: true // fully opaque, but drawn after Earth's clouds (see CLOUD_RENDER_ORDER)
    });
    const instancedMesh = new InstancedMesh(this.markerGeometry, material, this.satellites.length);
    instancedMesh.instanceMatrix.setUsage(DynamicDrawUsage);
    instancedMesh.frustumCulled = false;

    for (let i = 0; i < this.satellites.length; i += 1) {
      const satellite = this.satellites[i];
      this.markerIndexById.set(satellite.id, i);
      this.currentPositionsAu[i * 3] = 0;
      this.currentPositionsAu[i * 3 + 1] = 0;
      this.currentPositionsAu[i * 3 + 2] = 0;
      this.matrixScratch.makeScale(this.currentMarkerScaleAu, this.currentMarkerScaleAu, this.currentMarkerScaleAu);
      this.matrixScratch.setPosition(0, 0, 0);
      instancedMesh.setMatrixAt(i, this.matrixScratch);
      this.markerColorScratch.set(markerColor(satellite.category, this.markerColorOverrides));
      instancedMesh.setColorAt(i, this.markerColorScratch);
    }

    instancedMesh.instanceMatrix.needsUpdate = true;
    if (instancedMesh.instanceColor) {
      instancedMesh.instanceColor.needsUpdate = true;
    }

    this.group.add(instancedMesh);
    this.markerInstancedMesh = instancedMesh;
  }

  buildIndividualMarkers(): void {
    for (let i = 0; i < this.satellites.length; i += 1) {
      const sat = this.satellites[i];
      let marker;
      if (this.markerStyle === 'sprite') {
        const spriteTexture = createSatelliteSpriteTexture(sat.category, this.markerColorOverrides);
        marker = new Sprite(
          new SpriteMaterial({
            map: spriteTexture ?? null,
            color: new Color('#ffffff'),
            transparent: true,
            depthWrite: false
          })
        );
      } else {
        marker = new Mesh(
          this.markerGeometry,
          // Fully opaque, but drawn after Earth's clouds (see CLOUD_RENDER_ORDER).
          new MeshBasicMaterial({ color: new Color(markerColor(sat.category, this.markerColorOverrides)), transparent: true })
        );
      }

      marker.scale.setScalar(this.currentMarkerScaleAu);
      marker.userData.satelliteId = sat.id;
      this.group.add(marker);
      this.meshById.set(sat.id, marker);
      this.meshByIndex[i] = marker;
      this.markerIndexById.set(sat.id, i);
    }
  }

  /** One revolution from the record's epoch, without J2: the sketch drawn away from the Earth view. */
  private epochLoop(satellite: NormalizedSatellite, vertexCount: number, positions = new Float32Array(vertexCount * 3)): Float32Array {
    const segments = vertexCount - 1;
    const point = this.positionScratch;
    const periodDays = satellite.meanMotionRevDay > 0 ? 1 / satellite.meanMotionRevDay : 1;
    for (let i = 0; i <= segments; i += 1) {
      const tJd = satellite.epochJd + (periodDays * i) / segments;
      propagateAroundPrimary(satellite, tJd, false, this.primaryModel, point);
      positions[i * 3] = point.x;
      positions[i * 3 + 1] = point.y;
      positions[i * 3 + 2] = point.z;
    }
    return positions;
  }

  /** Redraw an existing orbit line for its record's current elements, keeping any radial offset. */
  private writeEpochLoop(line: Line, satellite: NormalizedSatellite): void {
    const attribute = line.geometry.getAttribute('position');
    const loop = this.epochLoop(satellite, attribute.count);
    line.userData.trueLoop = loop;
    for (let i = 0; i < attribute.count; i += 1) {
      const x = loop[i * 3], y = loop[i * 3 + 1], z = loop[i * 3 + 2];
      const scale = 1 + this.radialOffsetAu / (Math.hypot(x, y, z) || 1);
      attribute.setXYZ(i, x * scale, y * scale, z * scale);
    }
    attribute.needsUpdate = true;
    line.geometry.computeBoundingSphere();
  }

  createOrbitLine(satellite: NormalizedSatellite): Line {
    // A 256-segment circle sags 0.48 km between vertices at cloud height. Allow
    // for faster sweep at perigee, with a bounded budget for eccentric catalogues.
    const segments = this.primaryId === 'earth'
      ? Math.min(4096, 2 * Math.ceil(128 * Math.sqrt(1 + satellite.e) / (1 - satellite.e) ** 1.5))
      : satellite.category === 'geo' ? 220 : satellite.category === 'nrho' ? 280 : 180;
    const positions = this.epochLoop(satellite, segments + 1);

    const geometry = new BufferGeometry();
    const attribute = new Float32BufferAttribute(positions, 3);
    if (this.primaryId === 'earth') attribute.setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', attribute);

    return new Line(
      geometry,
      new LineBasicMaterial({
        color: new Color(markerColor(satellite.category, this.markerColorOverrides)),
        transparent: true,
        opacity: satellite.category === 'geo' ? 0.34 : 0.42
      })
    );
  }

  setVisible(visible: boolean): void {
    this.group.visible = Boolean(visible);
  }

  /** The Earth display conversion of the last update: null away from Earth or for another primary. */
  get displayScale(): EarthScale | null {
    return this.earthScale;
  }

  /** Mean elements of a record carried to a time by the same model that places its marker. */
  meanElementsAt(index: number, jd: number): SatelliteMeanElements {
    const satellite = this.satellites[index];
    const angles = secularAnglesAt(satellite, jd, this.useJ2, this.primaryModel,
      { raanRad: 0, argPeriapsisRad: 0, meanAnomalyRad: 0 });
    return {
      epochJd: jd, aKm: satellite.aKm, e: satellite.e, iRad: satellite.iRad,
      raanRad: angles.raanRad % TWO_PI, argPeriapsisRad: angles.argPeriapsisRad % TWO_PI,
      meanAnomalyRad: angles.meanAnomalyRad % TWO_PI
    };
  }

  /**
   * Put a record on a new orbit: mean elements at their own epoch, with a
   * semi-major axis that J2's drift is added to (Brouwer's). The marker, the
   * orbit line and the propagation worker follow from the next update.
   */
  replaceElements(index: number, elements: SatelliteMeanElements): void {
    const satellite = this.satellites[index];
    if (!satellite) throw new RangeError(`No satellite at index ${index}`);
    const values = [elements.epochJd, elements.aKm, elements.e, elements.iRad, elements.raanRad,
      elements.argPeriapsisRad, elements.meanAnomalyRad];
    if (!values.every(Number.isFinite) || !(elements.aKm > 0) || !(elements.e >= 0 && elements.e < 1)) {
      throw new RangeError('Replacement elements must be finite, with a positive axis and an eccentricity below one');
    }
    const meanMotionRadSec = Math.sqrt(this.primaryModel.muKm3S2 / elements.aKm ** 3);
    const { meanMotionIncludesJ2: _dropped, ...rest } = satellite;
    this.putRecord(index, {
      ...rest,
      epochJd: elements.epochJd, aKm: elements.aKm, e: elements.e, iRad: elements.iRad,
      raanRad: elements.raanRad, argPeriapsisRad: elements.argPeriapsisRad, meanAnomalyRad: elements.meanAnomalyRad,
      meanMotionRadSec, meanMotionRevDay: (meanMotionRadSec * DAY_SECONDS) / TWO_PI
    });
  }

  /**
   * Put back a record taken from `satellites` earlier, undoing `replaceElements`.
   * It must be the same object the slot held: the marker, colour and orbit line stay as they are.
   */
  restoreRecord(index: number, record: NormalizedSatellite): void {
    const satellite = this.satellites[index];
    if (!satellite) throw new RangeError(`No satellite at index ${index}`);
    if (record.id !== satellite.id) throw new RangeError(`Record ${record.id} does not belong at index ${index}`);
    if (record !== satellite) this.putRecord(index, record);
  }

  private putRecord(index: number, record: NormalizedSatellite): void {
    this.satellites[index] = record;
    const line = this.orbitLineById.get(record.id);
    if (line) {
      this.trails.delete(line);
      // Near the Earth the drawn line is a projected trail that the next update rebuilds from
      // the record. Writing the raw loop over it would flash the orbit at its unprojected size.
      if (this.earthScale) line.userData.trueLoop = this.epochLoop(record, line.geometry.getAttribute('position').count);
      else this.writeEpochLoop(line, record);
    }
    if (this.worker) {
      this.workerReady = false;
      this.workerSnapshot = null;
      this.worker.postMessage({ type: 'init', primaryId: this.primaryModel.id, satellites: this.satellites });
    }
  }

  /**
   * Stop or resume drawing one marker because something else stands in for it.
   * Its position is still computed, and its orbit line stays.
   */
  setMarkerHidden(index: number, hidden: boolean): void {
    if (!this.satellites[index]) return;
    if (hidden) this.hiddenMarkers.add(index);
    else this.hiddenMarkers.delete(index);
    this.showMarker(index);
  }

  isMarkerHidden(index: number): boolean {
    return this.hiddenMarkers.has(index);
  }

  /**
   * Take a record out of the picture, marker and orbit line both, or bring it
   * back: for a satellite that has re-entered. Independent of `setMarkerHidden`.
   */
  setRetired(index: number, retired: boolean): void {
    const satellite = this.satellites[index];
    if (!satellite) return;
    if (retired) this.retired.add(index);
    else this.retired.delete(index);
    this.showMarker(index);
    const line = this.orbitLineById.get(satellite.id);
    if (line) line.visible = this.orbitLineShown(satellite.id);
  }

  isRetired(index: number): boolean {
    return this.retired.has(index);
  }

  private markerDrawn(index: number): boolean {
    return !this.hiddenMarkers.has(index) && !this.retired.has(index);
  }

  /** Individual markers take the flag at once; instanced ones at the next update. */
  private showMarker(index: number): void {
    const marker = this.meshByIndex[index];
    if (marker) marker.visible = this.markerDrawn(index);
  }

  private orbitLineShown(id: string): boolean {
    const index = this.markerIndexById.get(id);
    return this.showOrbits && !(index !== undefined && this.retired.has(index));
  }

  /**
   * Draw the orbit of one record beyond the line budget: the one a reader has
   * picked. Another call moves the extra line; an index with no record removes it.
   */
  highlightOrbit(index: number): void {
    const satellite = this.satellites[index];
    const id = satellite?.id ?? null;
    if (id === this.extraOrbitLineId) return;
    if (this.extraOrbitLineId !== null) {
      const line = this.orbitLineById.get(this.extraOrbitLineId);
      if (line) {
        this.trails.delete(line);
        this.group.remove(line);
        line.geometry.dispose();
        (line.material as LineBasicMaterial).dispose();
        this.orbitLineById.delete(this.extraOrbitLineId);
      }
      this.extraOrbitLineId = null;
    }
    if (!satellite || id === null || this.orbitLineById.has(id)) return;
    const line = this.createOrbitLine(satellite);
    this.writeEpochLoop(line, satellite);
    line.visible = this.orbitLineShown(id);
    this.group.add(line);
    this.orbitLineById.set(id, line);
    this.extraOrbitLineId = id;
  }

  setOrbitVisibility(visible: boolean): void {
    this.showOrbits = Boolean(visible);
    for (const [id, orbitLine] of this.orbitLineById) {
      orbitLine.visible = this.orbitLineShown(id);
    }
  }

  /** Move markers and orbit lines outward by a fixed distance so they clear an enlarged primary. */
  setRadialOffsetAu(offsetAu: number): void {
    this.trails.clear();
    this.radialOffsetAu = Math.max(0, offsetAu);
    for (const line of this.orbitLineById.values()) {
      const attribute = line.geometry.getAttribute('position');
      const trueLoop: Float32Array = line.userData.trueLoop ??= Float32Array.from(attribute.array as ArrayLike<number>);
      for (let i = 0; i < attribute.count; i += 1) {
        const x = trueLoop[i * 3], y = trueLoop[i * 3 + 1], z = trueLoop[i * 3 + 2];
        const scale = 1 + this.radialOffsetAu / (Math.hypot(x, y, z) || 1);
        attribute.setXYZ(i, x * scale, y * scale, z * scale);
      }
      attribute.needsUpdate = true;
      line.geometry.computeBoundingSphere();
    }
  }

  dispose(): void {
    this.disableWorker();
    this.trails.clear();
    this.group.parent?.remove(this.group);
    this.group.traverse((object) => {
      const { geometry, material } = object as Mesh;
      if (object instanceof InstancedMesh) object.dispose();
      if (geometry !== this.markerGeometry && geometry !== this.disc) geometry?.dispose();
      for (const entry of Array.isArray(material) ? material : material ? [material] : []) {
        (entry as SpriteMaterial).map?.dispose();
        entry.dispose();
      }
    });
    this.markerGeometry.dispose();
    this.disc.dispose();
    this.group.clear();
  }

  setJ2Enabled(enabled: boolean): void {
    this.useJ2 = Boolean(enabled);
  }

  applyScaleMode(realisticMode: boolean): void {
    this.currentMarkerScaleAu = markerScaleAu(Boolean(realisticMode), this.primaryModel, this.markerBaseScaleAu);
    if (this.markerInstancedMesh) {
      this.rebuildInstancedMatricesFromPositions();
      return;
    }
    for (const mesh of this.meshById.values()) {
      mesh.scale.setScalar(this.currentMarkerScaleAu);
    }
  }

  rebuildInstancedMatricesFromPositions(): void {
    if (!this.markerInstancedMesh) return;

    for (let i = 0; i < this.satellites.length; i += 1) {
      const base = i * 3;
      const scale = this.markerDrawn(i) ? this.currentMarkerScaleAu : 0;
      this.matrixScratch.makeScale(scale, scale, scale);
      this.matrixScratch.setPosition(
        this.currentPositionsAu[base],
        this.currentPositionsAu[base + 1],
        this.currentPositionsAu[base + 2]
      );
      this.markerInstancedMesh.setMatrixAt(i, this.matrixScratch);
    }

    this.markerInstancedMesh.instanceMatrix.needsUpdate = true;
  }

  updateJdRateEstimate(jd: number): void {
    const now = nowMs();
    const lastJdSample = this.lastJdSample;
    const lastPerfSampleMs = this.lastPerfSampleMs;
    if (
      typeof lastJdSample === 'number'
      && Number.isFinite(lastJdSample)
      && typeof lastPerfSampleMs === 'number'
      && Number.isFinite(lastPerfSampleMs)
    ) {
      const dtSeconds = Math.max(1e-6, (now - lastPerfSampleMs) / 1_000);
      const rawRate = (jd - lastJdSample) / dtSeconds;
      this.estimatedJdRate = this.estimatedJdRate * 0.75 + rawRate * 0.25;
    }
    this.lastJdSample = jd;
    this.lastPerfSampleMs = now;
  }

  applyWorkerSnapshot(jd: number): boolean {
    if (!this.workerSnapshot) return false;
    const snapshot = this.workerSnapshot;
    if (!Number.isFinite(jd)) return false;
    // A snapshot rejected for its own content can never become usable, and a
    // non-finite jd0/jd1 also switches off the refresh test in
    // shouldRequestWorkerSnapshot. Drop it so the next update asks for a fresh
    // one. A display JD outside the window only means it is stale, so it stays.
    const reject = () => {
      this.workerSnapshot = null;
      return false;
    };
    if (!Number.isFinite(snapshot.jd0) || !Number.isFinite(snapshot.jd1)) return reject();
    if (snapshot.count !== this.satellites.length) return reject();
    if (typeof snapshot.applyJ2 !== 'boolean' || snapshot.applyJ2 !== this.useJ2) return reject();
    // Validate the entire snapshot before touching any marker. A bad later
    // coordinate must not leave earlier markers at a partially applied epoch.
    if (!(snapshot.positions0 instanceof Float32Array) || !(snapshot.positions1 instanceof Float32Array)
      || snapshot.positions0.length !== snapshot.count * 3 || snapshot.positions1.length !== snapshot.count * 3
      || !snapshot.positions0.every(Number.isFinite) || !snapshot.positions1.every(Number.isFinite)) return reject();

    const span = snapshot.jd1 - snapshot.jd0;
    if (Math.abs(span) > this.workerInterpolationLimitDays() + 1e-9) return reject();
    if (jd < Math.min(snapshot.jd0, snapshot.jd1) || jd > Math.max(snapshot.jd0, snapshot.jd1)) return false;
    const alpha = Math.abs(span) < 1e-12 ? 0 : clamp01((jd - snapshot.jd0) / span);

    for (let i = 0; i < this.satellites.length; i += 1) {
      const base = i * 3;
      const x = snapshot.positions0[base] + (snapshot.positions1[base] - snapshot.positions0[base]) * alpha;
      const y = snapshot.positions0[base + 1] + (snapshot.positions1[base + 1] - snapshot.positions0[base + 1]) * alpha;
      const z = snapshot.positions0[base + 2] + (snapshot.positions1[base + 2] - snapshot.positions0[base + 2]) * alpha;
      this.applyMarkerPositionByIndex(i, x, y, z);
    }

    this.flushMarkerPositionUpdates();
    return true;
  }

  shouldRequestWorkerSnapshot(jd: number): boolean {
    if (!this.workerSnapshot) return true;

    const minJd = Math.min(this.workerSnapshot.jd0, this.workerSnapshot.jd1);
    const maxJd = Math.max(this.workerSnapshot.jd0, this.workerSnapshot.jd1);

    if (jd < minJd || jd > maxJd) return true;

    const span = Math.max(1e-10, maxJd - minJd);
    const margin = span * 0.35;
    return jd <= minJd + margin || jd >= maxJd - margin;
  }

  private workerInterpolationLimitDays(): number {
    // A circular orbit's midpoint chord error is r*(1-cos(pi/256)),
    // about 0.527 km at r=7000 km. An eccentric orbit sweeps fastest at
    // periapsis, n*(1+e)^2/(1-e^2)^1.5 (just n when e=0), and that peak rate
    // sets the interval. Use the fastest satellite in the batch; outside this
    // short interval update() propagates at the display epoch.
    const rates = this.satellites.map(({ meanMotionRevDay, e }) => meanMotionRevDay * (1 + e) ** 2 / (1 - e * e) ** 1.5)
      .filter(rate => Number.isFinite(rate) && rate > 0);
    return rates.length ? 1 / (256 * Math.max(...rates)) : 0;
  }

  requestWorkerSnapshot(jd: number): void {
    if (!this.worker || !this.workerReady || this.workerBusy) return;

    const now = nowMs();
    if (now - this.workerLastRequestAtMs < this.workerCadenceMs) return;
    if (!this.shouldRequestWorkerSnapshot(jd)) return;

    const speed = Math.abs(this.estimatedJdRate);
    const leadDays = Math.min(this.workerInterpolationLimitDays(), Math.max(2 / DAY_SECONDS, speed * this.workerLeadSeconds));
    const direction = this.estimatedJdRate < -1e-9 ? -1 : 1;

    this.worker.postMessage({
      type: 'snapshot',
      jd0: jd,
      jd1: jd + direction * leadDays,
      applyJ2: this.useJ2
    });

    this.workerBusy = true;
    this.workerLastRequestAtMs = now;
  }

  applyMarkerPositionByIndex(index: number, x: number, y: number, z: number): void {
    if (this.earthScale) {
      const range = Math.hypot(x, y, z);
      const drawn = earthOrbitRadiusAu(this.earthScale, range);
      const nominal = this.earthScale.radiusAu + Math.max(0, range - EARTH_RADIUS_KM / AU_KM);
      if (drawn > nominal + Number.EPSILON) this.altitudeExaggerated = true;
      const ratio = drawn / (range || 1);
      x *= ratio;
      y *= ratio;
      z *= ratio;
    } else if (this.radialOffsetAu > 0) {
      const scale = 1 + this.radialOffsetAu / (Math.hypot(x, y, z) || 1);
      x *= scale;
      y *= scale;
      z *= scale;
    }
    const base = index * 3;
    this.currentPositionsAu[base] = x;
    this.currentPositionsAu[base + 1] = y;
    this.currentPositionsAu[base + 2] = z;

    if (this.markerInstancedMesh) {
      const scale = this.markerDrawn(index) ? this.currentMarkerScaleAu : 0;
      this.matrixScratch.makeScale(scale, scale, scale);
      this.matrixScratch.setPosition(x, y, z);
      this.markerInstancedMesh.setMatrixAt(index, this.matrixScratch);
      return;
    }

    const mesh = this.meshByIndex[index];
    if (!mesh) return;
    mesh.position.set(x, y, z);
  }

  flushMarkerPositionUpdates(): void {
    if (!this.markerInstancedMesh) return;
    this.markerInstancedMesh.instanceMatrix.needsUpdate = true;
  }

  /** One period centred on the displayed JD. J2 precession leaves an open trail
   * at the opposite side of the orbit, so never connect its two ends. */
  private updateEarthTrails(jd: number, scale: EarthScale): void {
    for (const [id, line] of this.orbitLineById) {
      const index = this.markerIndexById.get(id)!;
      const base = index * 3;
      const satellite = this.satellites[index];
      const attribute = line.geometry.getAttribute('position');
      const count = attribute.count - 1; // Reserve one vertex for the marker at the exact frame time.
      const middle = count / 2;
      const rate = (count - 1) * satellite.meanMotionRevDay;
      const first = Math.floor((jd - satellite.epochJd) * rate) + 1 - middle;
      let samples = this.trails.get(line);
      if (!samples) {
        // Keep the original epoch sketch for callers that leave the Earth view.
        line.userData.trueLoop ??= Float32Array.from(attribute.array);
        samples = { first: NaN, useJ2: this.useJ2, kmPerAu: NaN, raw: new Float64Array(count * 3) };
        this.trails.set(line, samples);
      }

      // Slide the raw time window in either direction. Most frames only move
      // the marker. A scale change needs a new projection but no Kepler solves.
      const raw = samples.raw;
      const shift = this.useJ2 === samples.useJ2 ? first - samples.first : NaN;
      const reuse = Math.abs(shift) < count ? count - Math.abs(shift) : 0;
      if (shift !== 0 || scale.kmPerAu !== samples.kmPerAu) {
        if (reuse && shift > 0) raw.copyWithin(0, shift * 3);
        if (reuse && shift < 0) raw.copyWithin(-shift * 3, 0, reuse * 3);
        const point = this.positionScratch;
        const start = shift > 0 ? reuse : 0;
        for (let i = start; i < start + count - reuse; i++) {
          const t = satellite.epochJd + (first + i) / rate;
          propagateAroundPrimary(satellite, t, this.useJ2, this.primaryModel, point);
          point.toArray(raw, i * 3);
        }
        for (let i = 0; i < count; i++) {
          point.fromArray(raw, i * 3);
          point.setLength(earthOrbitRadiusAu(scale, point.length()));
          attribute.setXYZ(i < middle ? i : i + 1, point.x, point.y, point.z);
        }
        samples.first = first;
        samples.useJ2 = this.useJ2;
        samples.kmPerAu = scale.kmPerAu;
        const bound = line.geometry.boundingSphere ??= new Sphere();
        bound.center.set(0, 0, 0);
        bound.radius = earthOrbitRadiusAu(scale, satellite.aKm * (1 + satellite.e) / AU_KM) * 1.000001;
      } else if (attribute.getX(middle) === this.currentPositionsAu[base] &&
          attribute.getY(middle) === this.currentPositionsAu[base + 1] &&
          attribute.getZ(middle) === this.currentPositionsAu[base + 2]) {
        continue;
      }
      attribute.setXYZ(middle, this.currentPositionsAu[base], this.currentPositionsAu[base + 1], this.currentPositionsAu[base + 2]);
      attribute.needsUpdate = true;
    }
  }

  /** A readable marker can span hundreds of local km in the enlarged view.
   * Keep every pixel at the centre's view depth, so a giant sphere cannot poke
   * through a ridge. The Earth node is a rigid transform in the host AU scene. */
  private projectEarthMarkers(view: SatelliteViewState): void {
    const camera = view.camera;
    const height = view.viewportHeight ?? 0;
    if (!camera?.quaternion || !(height > 0)) return;
    const slope = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom ?? 1);
    const pixelRadius = this.markerPixelSize?.preferred ?? 3;
    this.group.getWorldQuaternion(this.facing).invert().multiply(camera.quaternion);
    const viewFromLayer = this.viewFromLayer.makeRotationFromQuaternion(camera.quaternion)
      .setPosition(camera.position).invert().multiply(this.group.matrixWorld);
    const instances = this.markerInstancedMesh;
    if (instances) instances.geometry = this.disc;
    for (let index = 0; index < this.satellites.length; index++) {
      const marker = this.meshByIndex[index];
      const position = marker?.position ?? this.positionScratch.fromArray(this.currentPositionsAu, index * 3);
      const point = this.markerWorldPositionScratch.copy(position).applyMatrix4(viewFromLayer);
      const depth = -point.z;
      const radius = 2 * slope * Math.abs(depth) * pixelRadius / height;
      if (depth > 0 && Math.abs(point.x) <= depth * slope * (camera.aspect ?? 1) + radius &&
          Math.abs(point.y) <= depth * slope + radius) {
        this.nearestForegroundAu = Math.min(this.nearestForegroundAu, depth);
      }
      if (instances) {
        this.markerScale.setScalar(radius);
        instances.setMatrixAt(index, this.matrixScratch.compose(position, this.facing,
          this.markerDrawn(index) ? this.markerScale : this.hiddenScale));
      } else if (marker) {
        if (marker instanceof Mesh) {
          marker.geometry = this.disc;
          marker.quaternion.copy(this.facing);
        }
        marker.scale.setScalar(radius);
      }
    }
    this.flushMarkerPositionUpdates();
  }

  applyScreenSpaceMarkerScaling(viewState: SatelliteViewState | null): void {
    if (this.markerInstancedMesh || !this.markerPixelSize) return;
    const camera = viewState?.camera ?? null;
    const viewportHeight = Number(viewState?.viewportHeight ?? 0);
    if (!camera || !Number.isFinite(camera.fov) || viewportHeight <= 0) return;

    const tanHalfFov = Math.tan((camera.fov * Math.PI) / 360);
    for (const marker of this.meshByIndex) {
      if (!marker) continue;
      marker.getWorldPosition(this.markerWorldPositionScratch);
      const distance = Math.max(1e-9, camera.position.distanceTo(this.markerWorldPositionScratch));
      const worldUnitsPerPixel = (2 * distance * tanHalfFov) / viewportHeight;
      const minScale = worldUnitsPerPixel * this.markerPixelSize.min;
      const maxScale = worldUnitsPerPixel * this.markerPixelSize.max;
      const preferredScale = worldUnitsPerPixel * this.markerPixelSize.preferred;
      marker.scale.setScalar(Math.max(minScale, Math.min(maxScale, preferredScale)));
    }
  }

  update(jd: number, viewState: SatelliteViewState | null = null): void {
    if (!this.initialized) return;

    const earthScale = this.primaryId === 'earth' ? viewState?.earthScale ?? null : null;
    if (this.earthScale && !earthScale) {
      this.setRadialOffsetAu(this.radialOffsetAu);
      if (this.markerInstancedMesh) this.markerInstancedMesh.geometry = this.markerGeometry;
      for (const marker of this.meshByIndex) {
        if (marker instanceof Mesh) marker.geometry = this.markerGeometry;
        marker.scale.setScalar(this.currentMarkerScaleAu);
      }
    }
    this.earthScale = earthScale;
    this.nearestForegroundAu = Infinity;
    this.altitudeExaggerated = false;
    this.updateJdRateEstimate(jd);

    let usedWorkerSnapshot = false;
    // The small Earth foreground batch uses the exact displayed epoch, avoiding
    // the worker's finite interpolation chord error at low altitude.
    if (!earthScale && this.useWorkerPropagation && this.workerReady) {
      usedWorkerSnapshot = this.applyWorkerSnapshot(jd);
      this.requestWorkerSnapshot(jd);
    }

    if (!usedWorkerSnapshot) {
      for (let i = 0; i < this.satellites.length; i += 1) {
        const satellite = this.satellites[i];
        propagateAroundPrimary(satellite, jd, this.useJ2, this.primaryModel, this.positionScratch);
        this.applyMarkerPositionByIndex(i, this.positionScratch.x, this.positionScratch.y, this.positionScratch.z);
      }
      this.flushMarkerPositionUpdates();
    }

    if (earthScale && this.showOrbits) this.updateEarthTrails(jd, earthScale);
    if (earthScale && viewState?.camera?.quaternion) this.projectEarthMarkers(viewState);
    else this.applyScreenSpaceMarkerScaling(viewState);
  }
}
