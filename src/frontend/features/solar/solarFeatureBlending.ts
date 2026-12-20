import { captureSolarSlots, type SolarDisplaySlots } from './solarFeatureSlots';

export type SolarArcPoint = [number, number, number];

// Rates multiply the feature speed factor. Line phases are in radians and
// particle phase is in turns along the arc.
const phaseRates = { flow: 1.6, wobble: 0.9, flicker: 0.8, particle: 0.08 };
type Oscillator = keyof typeof phaseRates;

export interface SolarFeature {
  id: string;
  kind: string;
  brightness: number;
  /** Density-weighted display intensity. Separate from brightness-driven motion. */
  emission?: number;
  speedFactor: number;
  /** Presentation state carried only by an interrupted transition. */
  phaseOffsets?: Record<Oscillator, number>;
  peakExtent: number;
  arc: SolarArcPoint[];
}

export interface SolarFeatureSet {
  features: SolarFeature[];
  featureById: Map<string, SolarFeature>;
  /** Only the source of a restarted blend has partially faded slots. */
  displaySlots?: SolarDisplaySlots;
  activityIndex: number | null;
  epochJd: number;
}

export interface SolarFeatureBlendEntry {
  id: string;
  kind: string;
  fromFeature: SolarFeature;
  toFeature: SolarFeature;
  fromWeight: number;
  toWeight: number;
  /** Interpolated vertices shared by lines, markers and interruption capture. */
  blendedArc?: { alpha: number; points: SolarArcPoint[] };
}

export interface SolarFeatureBlendView {
  blendAlpha: number;
  activityIndex: number | null;
  entries: SolarFeatureBlendEntry[];
  nextCurrentFeatureSet: SolarFeatureSet | null;
  nextTargetFeatureSet: SolarFeatureSet | null;
  nextBlendStartMs: number;
  complete: boolean;
}

export interface SolarPhysicsFeatureLike {
  id?: unknown;
  kind?: unknown;
  brightness?: unknown;
  electron_density_m3?: unknown;
  expansion_speed_kms?: unknown;
  peak_extent_solar_radii?: unknown;
  arc?: unknown[] | null;
  base_dir?: unknown;
  paired_dir?: unknown;
  emergence?: unknown;
  active_region_id?: unknown;
  region_id?: unknown;
  region_birth_jd_tdb?: unknown;
}

export interface SolarPhysicsStateLike {
  corona?: {
    features?: SolarPhysicsFeatureLike[] | null;
  } | null;
  activity_index?: unknown;
  epoch_jd?: unknown;
  epoch_jd_tdb?: unknown;
  heliosphere?: {
    parker_spiral?: {
      lines?: unknown;
      omega_sun_rad_day?: unknown;
      source_surface_radii?: unknown;
      wind_grid?: unknown;
    } | null;
  } | null;
}

export function clampUnit(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/** `Number(null)` is 0, which would turn "no activity reported" into a completely quiet Sun. */
export function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Anchor the shortest turn at blend start. The interpolated speed accounts
// for elapsed time, but the fractional part of that turn survives a restart.
function phaseOffset(entry: SolarFeatureBlendEntry, key: Oscillator, alpha: number, startSec: number): number {
  const { fromFeature: from, toFeature: to } = entry;
  const origin = from.phaseOffsets?.[key] ?? 0;
  if (from === to || alpha <= 0) return origin;
  const target = to.phaseOffsets?.[key] ?? 0;
  if (alpha >= 1) return target;
  const period = key === 'particle' ? 1 : Math.PI * 2;
  const speedChange = (finiteOrNull(to.speedFactor) ?? 0.2) - (finiteOrNull(from.speedFactor) ?? 0.2);
  const delta = startSec * phaseRates[key] * speedChange + target - origin;
  const turns = Math.round(delta / period);
  return lerpNumber(origin, target - period * turns, alpha) % period;
}

export function solarFeaturePhase(
  entry: SolarFeatureBlendEntry, key: Oscillator, timeSec: number, alpha: number, startSec: number
): number {
  const from = finiteOrNull(entry.fromFeature.speedFactor) ?? 0.2;
  const to = finiteOrNull(entry.toFeature.speedFactor) ?? 0.2;
  const speed = lerpNumber(from, to, alpha);
  return timeSec * phaseRates[key] * speed + phaseOffset(entry, key, alpha, startSec);
}

/** Smoothstep progress of a blend started at `startMs`; 1 once `durationMs` has passed. */
export function solarBlendProgress(startMs: number, nowMs: number, durationMs: number): number {
  const t = clampUnit((nowMs - startMs) / durationMs);
  return t * t * (3 - 2 * t);
}

/**
 * A displayed value that, after each restart, eases (smoothstep) from what was shown to a
 * live target, then follows the target. Restart it when the snapshot or binding behind the
 * target changes, not when the target moves, so a target that drifts every frame is followed.
 */
export class SolarEase {
  private from = Number.NaN;
  private startMs = Number.NEGATIVE_INFINITY;
  shown = Number.NaN;

  restart(nowMs: number): void {
    this.from = this.shown;
    this.startMs = nowMs;
  }

  /** `instant` skips the current ease for good (paused or reduced motion). */
  step(target: number, nowMs: number, durationMs: number, instant = false): number {
    if (instant) this.startMs = Number.NEGATIVE_INFINITY;
    const t = Number.isFinite(this.from) ? solarBlendProgress(this.startMs, nowMs, durationMs) : 1;
    this.shown = t >= 1 ? target : lerpNumber(this.from, target, t);
    return this.shown;
  }
}

// Optically thin line emission has an n_e² term. Compress its dynamic range
// around a representative synthetic loop density for display. This is a visual
// weight, without a temperature response or line-of-sight integration.
function coronalEmission(brightness: number, electronDensity: unknown): number {
  const density = finiteOrNull(electronDensity);
  if (density === null || density <= 0) return brightness;
  const ratioSquared = (1.5e15 / density) ** 2;
  return brightness / (1 + ratioSquared);
}

/** The backend reuses tube and active-region IDs after a region dies. */
export function solarRegionInstance(id: string, feature: SolarPhysicsFeatureLike): string {
  const birth = finiteOrNull(feature.region_birth_jd_tdb);
  return birth === null ? id : `${id}@${birth}`;
}

export function normalizeSolarFeatureSetFromState(
  physicsState: SolarPhysicsStateLike | null | undefined,
  fallbackEpochJd: number,
  featureLimit = 220
): SolarFeatureSet | null {
  const sourceFeatures = physicsState?.corona?.features;
  if (!Array.isArray(sourceFeatures) || sourceFeatures.length === 0) return null;

  const safeLimit = Math.max(8, Math.min(2_048, Math.floor(Number(featureLimit) || 220)));
  const features: SolarFeature[] = [];
  const featureById = new Map<string, SolarFeature>();
  for (let i = 0; i < sourceFeatures.length && features.length < safeLimit; i += 1) {
    const feature = sourceFeatures[i];
    const arcRaw = Array.isArray(feature?.arc) ? feature.arc : null;
    if (!arcRaw || arcRaw.length < 2) continue;

    const arc: SolarArcPoint[] = [];
    for (const sample of arcRaw) {
      if (!Array.isArray(sample) || sample.length !== 3) continue;
      const x = Number(sample[0]);
      const y = Number(sample[1]);
      const z = Number(sample[2]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      arc.push([x, y, z]);
    }
    if (arc.length < 2) continue;

    const id = solarRegionInstance(String(feature.id ?? `feature-${i}`), feature);
    if (featureById.has(id)) continue;
    const kind = `${feature?.kind ?? 'loop'}`.toLowerCase();
    const brightness = clampUnit(finiteOrNull(feature?.brightness) ?? 0.35);
    const speedKms = Number(feature?.expansion_speed_kms);
    let speedFactor = 0.2;
    if (Number.isFinite(speedKms)) {
      // Map widened physical speed range (20..3500 km/s) into a perceptual animation factor.
      const normalized = clampUnit((speedKms - 20) / 3_480);
      speedFactor = Math.max(0.02, Math.min(0.95, normalized ** 0.55));
    }
    const peakExtentRaw = Number(feature?.peak_extent_solar_radii);
    const peakExtent = Number.isFinite(peakExtentRaw) ? Math.max(1, peakExtentRaw) : 1.0;

    const normalized: SolarFeature = {
      id,
      kind,
      brightness,
      emission: coronalEmission(brightness, feature.electron_density_m3),
      speedFactor,
      peakExtent,
      arc
    };
    features.push(normalized);
    featureById.set(id, normalized);
  }

  if (features.length === 0) return null;
  const activityRaw = finiteOrNull(physicsState?.activity_index);
  const epoch = finiteOrNull(physicsState?.epoch_jd_tdb) ?? finiteOrNull(physicsState?.epoch_jd);
  return {
    features,
    featureById,
    activityIndex: activityRaw === null ? null : clampUnit(activityRaw),
    epochJd: epoch ?? fallbackEpochJd
  };
}

export function sampleCoronalArcPoint(
  arc: SolarArcPoint[] | null | undefined,
  phase: number
): SolarArcPoint | null {
  if (!Array.isArray(arc) || arc.length === 0) return null;
  if (arc.length === 1) return arc[0];
  const t = Math.max(0, Math.min(0.999999, phase));
  const scaled = t * (arc.length - 1);
  const idx = Math.floor(scaled);
  const next = Math.min(arc.length - 1, idx + 1);
  const frac = scaled - idx;
  const p0 = arc[idx];
  const p1 = arc[next];
  if (!Array.isArray(p0) || !Array.isArray(p1) || p0.length !== 3 || p1.length !== 3) return null;
  const x = Number(p0[0]) + (Number(p1[0]) - Number(p0[0])) * frac;
  const y = Number(p0[1]) + (Number(p1[1]) - Number(p0[1])) * frac;
  const z = Number(p0[2]) + (Number(p1[2]) - Number(p0[2])) * frac;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  return [x, y, z];
}

function sphericalInterpolateArcPoint(
  fromPoint: SolarArcPoint,
  toPoint: SolarArcPoint,
  blendAlpha: number,
): SolarArcPoint {
  const alpha = clampUnit(Number.isFinite(blendAlpha) ? blendAlpha : 1);
  if (alpha <= 0) return [...fromPoint];
  if (alpha >= 1) return [...toPoint];

  const fromRadius = Math.hypot(fromPoint[0], fromPoint[1], fromPoint[2]);
  const toRadius = Math.hypot(toPoint[0], toPoint[1], toPoint[2]);
  const radius = lerpNumber(fromRadius, toRadius, alpha);
  const epsilon = 1e-12;

  if (fromRadius <= epsilon && toRadius <= epsilon) return [0, 0, 0];

  // A zero-length endpoint has no direction. Keep the defined endpoint's
  // direction while its separately interpolated radius grows or collapses.
  if (fromRadius <= epsilon) {
    return [
      toPoint[0] / toRadius * radius,
      toPoint[1] / toRadius * radius,
      toPoint[2] / toRadius * radius,
    ];
  }
  if (toRadius <= epsilon) {
    return [
      fromPoint[0] / fromRadius * radius,
      fromPoint[1] / fromRadius * radius,
      fromPoint[2] / fromRadius * radius,
    ];
  }

  const fromX = fromPoint[0] / fromRadius;
  const fromY = fromPoint[1] / fromRadius;
  const fromZ = fromPoint[2] / fromRadius;
  const toX = toPoint[0] / toRadius;
  const toY = toPoint[1] / toRadius;
  const toZ = toPoint[2] / toRadius;
  const dot = Math.max(-1, Math.min(1, fromX * toX + fromY * toY + fromZ * toZ));

  let directionX: number;
  let directionY: number;
  let directionZ: number;

  if (dot > 1 - epsilon) {
    // Normalized lerp avoids precision loss from acos/sin for coincident directions.
    directionX = lerpNumber(fromX, toX, alpha);
    directionY = lerpNumber(fromY, toY, alpha);
    directionZ = lerpNumber(fromZ, toZ, alpha);
    const directionLength = Math.hypot(directionX, directionY, directionZ) || 1;
    directionX /= directionLength;
    directionY /= directionLength;
    directionZ /= directionLength;
  } else {
    let tangentX = toX - dot * fromX;
    let tangentY = toY - dot * fromY;
    let tangentZ = toZ - dot * fromZ;
    let tangentLength = Math.hypot(tangentX, tangentY, tangentZ);

    if (tangentLength <= epsilon) {
      // Exact antipodes have infinitely many shortest arcs. Pick a stable
      // perpendicular so the midpoint cannot collapse to the origin.
      const referenceX = 0;
      const referenceY = Math.abs(fromZ) >= 0.85 ? 1 : 0;
      const referenceZ = Math.abs(fromZ) >= 0.85 ? 0 : 1;
      const projection = referenceX * fromX + referenceY * fromY + referenceZ * fromZ;
      tangentX = referenceX - projection * fromX;
      tangentY = referenceY - projection * fromY;
      tangentZ = referenceZ - projection * fromZ;
      tangentLength = Math.hypot(tangentX, tangentY, tangentZ);
    }

    tangentX /= tangentLength;
    tangentY /= tangentLength;
    tangentZ /= tangentLength;
    const angle = Math.acos(dot) * alpha;
    const fromWeight = Math.cos(angle);
    const tangentWeight = Math.sin(angle);
    directionX = fromX * fromWeight + tangentX * tangentWeight;
    directionY = fromY * fromWeight + tangentY * tangentWeight;
    directionZ = fromZ * fromWeight + tangentZ * tangentWeight;
  }

  return [directionX * radius, directionY * radius, directionZ * radius];
}

export function sampleSolarFeatureEntryPoint(
  entry: SolarFeatureBlendEntry | null | undefined,
  phase: number,
  blendAlpha: number
): SolarArcPoint | null {
  const fromWeight = Number(entry?.fromWeight);
  const toWeight = Number(entry?.toWeight);
  const hasFrom = Number.isFinite(fromWeight) ? fromWeight > 0.5 : true;
  const hasTo = Number.isFinite(toWeight) ? toWeight > 0.5 : true;
  const alpha = clampUnit(Number.isFinite(blendAlpha) ? blendAlpha : 1);

  // Outside a live cross-fade both sides normally reference the same feature.
  // Avoid sampling the same arc twice on every animation frame.
  if (hasFrom && hasTo && entry?.fromFeature === entry?.toFeature) {
    return sampleCoronalArcPoint(entry?.toFeature?.arc, phase);
  }
  if (hasFrom && hasTo && alpha <= 0) {
    return sampleCoronalArcPoint(entry?.fromFeature?.arc, phase);
  }
  if (hasFrom && hasTo && alpha >= 1) {
    return sampleCoronalArcPoint(entry?.toFeature?.arc, phase);
  }

  if (entry?.blendedArc?.alpha === alpha) {
    return sampleCoronalArcPoint(entry.blendedArc.points, phase);
  }

  const fromPoint = hasFrom ? sampleCoronalArcPoint(entry?.fromFeature?.arc, phase) : null;
  const toPoint = hasTo ? sampleCoronalArcPoint(entry?.toFeature?.arc, phase) : null;

  if (fromPoint && toPoint && hasFrom && hasTo) {
    return sphericalInterpolateArcPoint(fromPoint, toPoint, alpha);
  }
  return toPoint ?? fromPoint;
}

export function solarFeatureEntryBrightness(
  entry: SolarFeatureBlendEntry | null | undefined,
  blendAlpha: number,
  field: 'brightness' | 'emission' = 'brightness'
): number {
  const fromBrightnessRaw = Number(entry?.fromFeature?.[field] ?? entry?.fromFeature?.brightness);
  const toBrightnessRaw = Number(entry?.toFeature?.[field] ?? entry?.toFeature?.brightness);
  const fromBrightness = Number.isFinite(fromBrightnessRaw) ? Math.max(0, fromBrightnessRaw) : 0;
  const toBrightness = Number.isFinite(toBrightnessRaw) ? Math.max(0, toBrightnessRaw) : 0;
  const fromWeight = Number(entry?.fromWeight);
  const toWeight = Number(entry?.toWeight);
  const hasFrom = Number.isFinite(fromWeight) ? fromWeight > 0.5 : true;
  const hasTo = Number.isFinite(toWeight) ? toWeight > 0.5 : true;

  if (hasFrom && hasTo) {
    return lerpNumber(fromBrightness, toBrightness, blendAlpha);
  }
  if (hasTo) return toBrightness * blendAlpha;
  if (hasFrom) return fromBrightness * (1 - blendAlpha);
  return 0;
}

export function buildSolarFeatureBlendView({
  currentFeatureSet,
  targetFeatureSet,
  blendStartMs,
  blendDurationMs,
  nowMs = Date.now(),
  featureLimit = 220
}: {
  currentFeatureSet: SolarFeatureSet | null;
  targetFeatureSet: SolarFeatureSet | null;
  blendStartMs: number;
  blendDurationMs: number;
  nowMs?: number;
  featureLimit?: number;
}): SolarFeatureBlendView {
  if (!currentFeatureSet && !targetFeatureSet) {
    return {
      blendAlpha: 1,
      activityIndex: null,
      entries: [],
      nextCurrentFeatureSet: currentFeatureSet,
      nextTargetFeatureSet: targetFeatureSet,
      nextBlendStartMs: blendStartMs,
      complete: false
    };
  }

  let nextCurrentFeatureSet = currentFeatureSet;
  let nextTargetFeatureSet = targetFeatureSet;
  let nextBlendStartMs = blendStartMs;

  if (!nextCurrentFeatureSet && nextTargetFeatureSet) {
    nextCurrentFeatureSet = nextTargetFeatureSet;
    nextTargetFeatureSet = null;
  }
  if (!nextCurrentFeatureSet) {
    return {
      blendAlpha: 1,
      activityIndex: null,
      entries: [],
      nextCurrentFeatureSet,
      nextTargetFeatureSet,
      nextBlendStartMs,
      complete: false
    };
  }

  const safeLimit = Math.max(8, Math.min(2_048, Math.floor(Number(featureLimit) || 220)));
  if (!nextTargetFeatureSet) {
    const entries = nextCurrentFeatureSet.features
      .slice(0, safeLimit)
      .map((feature) => ({
        id: feature.id,
        kind: feature.kind,
        fromFeature: feature,
        toFeature: feature,
        fromWeight: 1,
        toWeight: 1
      }));
    return {
      blendAlpha: 1,
      activityIndex: nextCurrentFeatureSet.activityIndex,
      entries,
      nextCurrentFeatureSet,
      nextTargetFeatureSet,
      nextBlendStartMs,
      complete: false
    };
  }

  const durationMs = Math.max(240, Number(blendDurationMs) || 900);
  const linearAlpha = clampUnit((nowMs - nextBlendStartMs) / durationMs);
  const blendAlpha = linearAlpha * linearAlpha * (3 - 2 * linearAlpha);
  const entries: SolarFeatureBlendEntry[] = [];
  const seen = new Set();

  for (const targetFeature of nextTargetFeatureSet.features) {
    const fromFeature = nextCurrentFeatureSet.featureById.get(targetFeature.id) ?? targetFeature;
    const entry: SolarFeatureBlendEntry = {
      id: targetFeature.id,
      kind: targetFeature.kind,
      fromFeature,
      toFeature: targetFeature,
      fromWeight: nextCurrentFeatureSet.featureById.has(targetFeature.id) ? 1 : 0,
      toWeight: 1
    };
    // The high-fidelity feed supplies a common grid. Blend vertices first
    // so particles travel along the same segments that a restart captures.
    if (blendAlpha > 0 && blendAlpha < 1 && fromFeature !== targetFeature
        && fromFeature.arc.length === targetFeature.arc.length) {
      entry.blendedArc = { alpha: blendAlpha, points: materializeArc(entry, blendAlpha) };
    }
    entries.push(entry);
    seen.add(targetFeature.id);
    if (entries.length >= safeLimit) break;
  }

  if (entries.length < safeLimit) {
    for (const currentFeature of nextCurrentFeatureSet.features) {
      if (seen.has(currentFeature.id)) continue;
      entries.push({
        id: currentFeature.id,
        kind: currentFeature.kind,
        fromFeature: currentFeature,
        toFeature: currentFeature,
        fromWeight: 1,
        toWeight: 0
      });
      if (entries.length >= safeLimit) break;
    }
  }

  let activityIndex = nextCurrentFeatureSet.activityIndex;
  const currentActivity = finiteOrNull(nextCurrentFeatureSet.activityIndex);
  const targetActivity = finiteOrNull(nextTargetFeatureSet.activityIndex);
  if (currentActivity !== null && targetActivity !== null) {
    activityIndex = lerpNumber(currentActivity, targetActivity, blendAlpha);
  } else if (targetActivity !== null) {
    activityIndex = targetActivity;
  }

  const complete = linearAlpha >= 1;
  if (complete) {
    nextCurrentFeatureSet = nextTargetFeatureSet;
    nextTargetFeatureSet = null;
    nextBlendStartMs = nowMs;
  }

  return {
    blendAlpha: complete ? 1 : blendAlpha,
    activityIndex: complete ? nextCurrentFeatureSet.activityIndex : activityIndex,
    entries: complete
      ? nextCurrentFeatureSet.features.slice(0, safeLimit).map((feature) => ({
          id: feature.id,
          kind: feature.kind,
          fromFeature: feature,
          toFeature: feature,
          fromWeight: 1,
          toWeight: 1
        }))
      : entries,
    nextCurrentFeatureSet,
    nextTargetFeatureSet,
    nextBlendStartMs,
    complete
  };
}

function materializeArc(entry: SolarFeatureBlendEntry, alpha: number): SolarArcPoint[] {
  const from = entry.fromFeature.arc, to = entry.toFeature.arc;
  if (from === to) return from;
  if (entry.blendedArc?.alpha === alpha) return entry.blendedArc.points;
  // Capture the raw last vertex too. Sampling the end phase here and again
  // on the next draw would shorten the path on every interruption.
  if (from.length === to.length) {
    return from.map((point, i) => sphericalInterpolateArcPoint(point, to[i], alpha));
  }

  const count = Math.max(from.length, to.length);
  const arc: SolarArcPoint[] = [];
  for (let i = 0; i < count; i++) {
    const sampled = sampleSolarFeatureEntryPoint(entry, i / (count - 1), alpha);
    if (sampled) arc.push(sampled);
  }
  return arc;
}

export function materializeSolarFeatureSetFromBlendView(
  blendView: SolarFeatureBlendView | null | undefined,
  fallbackEpochJd: number
): SolarFeatureSet | null {
  if (!blendView || !Array.isArray(blendView.entries) || blendView.entries.length === 0) return null;
  const blendAlpha = clampUnit(Number(blendView.blendAlpha) || 0);
  const current = blendView.nextCurrentFeatureSet;
  if (current && (!blendView.nextTargetFeatureSet || blendAlpha === 0)) {
    return current.features.length ? current : null;
  }
  const { entries, displaySlots } = captureSolarSlots(blendView, blendAlpha);
  const startSec = blendView.nextBlendStartMs / 1000;
  const features: SolarFeature[] = [];
  const featureById = new Map<string, SolarFeature>();

  // Even a nearly dark path can own markers. Dropping it would redistribute
  // them and change the brightness of the remaining paths at the restart.
  for (const entry of entries.values()) {
    const arc = materializeArc(entry, blendAlpha);
    if (arc.length < 2) return null;

    const brightness = solarFeatureEntryBrightness(entry, blendAlpha);
    const speedFrom = Number(entry?.fromFeature?.speedFactor);
    const speedTo = Number(entry?.toFeature?.speedFactor);
    const speedFactor = Number.isFinite(speedFrom) && Number.isFinite(speedTo)
      ? lerpNumber(speedFrom, speedTo, blendAlpha)
      : (Number.isFinite(speedTo) ? speedTo : (Number.isFinite(speedFrom) ? speedFrom : 0.2));
    const peakFrom = Number(entry?.fromFeature?.peakExtent);
    const peakTo = Number(entry?.toFeature?.peakExtent);
    const peakExtent = Number.isFinite(peakFrom) && Number.isFinite(peakTo)
      ? lerpNumber(peakFrom, peakTo, blendAlpha)
      : (Number.isFinite(peakTo) ? peakTo : (Number.isFinite(peakFrom) ? peakFrom : 1.0));

    const normalized: SolarFeature = {
      id: `${entry?.id ?? `feature-${features.length}`}`,
      kind: `${entry?.kind ?? 'loop'}`.toLowerCase(),
      brightness,
      emission: solarFeatureEntryBrightness(entry, blendAlpha, 'emission'),
      speedFactor,
      phaseOffsets: {
        flow: phaseOffset(entry, 'flow', blendAlpha, startSec),
        wobble: phaseOffset(entry, 'wobble', blendAlpha, startSec),
        flicker: phaseOffset(entry, 'flicker', blendAlpha, startSec),
        particle: phaseOffset(entry, 'particle', blendAlpha, startSec)
      },
      peakExtent,
      arc
    };
    features.push(normalized);
    featureById.set(normalized.id, normalized);
  }

  if (features.length === 0) return null;
  return {
    features,
    featureById,
    displaySlots,
    activityIndex: finiteOrNull(blendView.activityIndex) === null ? null : clampUnit(blendView.activityIndex as number),
    epochJd: fallbackEpochJd
  };
}
