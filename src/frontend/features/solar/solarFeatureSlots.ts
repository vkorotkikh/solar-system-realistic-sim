import type { SolarFeatureBlendEntry, SolarFeatureBlendView } from './solarFeatureBlending';

export const CORONAL_LINE_COUNT = 144;
export const ERUPTION_MARKER_COUNT = 2400;

interface SavedSlot { id: string; gain: number }
export interface SolarDisplaySlots {
  lines: SavedSlot[];
  markers: (SavedSlot & { opacity: number })[];
}

const handoverEdge = 0.2;
const handoverSpan = 1 - 2 * handoverEdge;

/** Signed opacity for reusing a bounded slot. Stagger handovers so an entire
 * layer never goes dark just because all of its IDs changed at once. */
export function slotTransition(alpha: number, index: number): number {
  const midpoint = handoverEdge + handoverSpan * ((0.5 + index * 0.61803399) % 1);
  return Math.max(-1, Math.min(1, (alpha - midpoint) / handoverEdge));
}

/** Preserve the displayed rank on both sides of a snapshot transition.
 * The blend's union lists new IDs first, which by itself evicts old paths
 * from the limited line and particle pools before their fade has started. */
function rankedPaths(view: SolarFeatureBlendView | null | undefined, limit: number, saved?: SavedSlot[]) {
  const entries = view?.entries ?? [];
  const target = saved && !view?.nextTargetFeatureSet ? [] : entries.filter(e => e.toWeight > 0).slice(0, limit);
  const current = view?.nextCurrentFeatureSet;
  if (!current || (!view?.nextTargetFeatureSet && !saved)) {
    return { source: target, target };
  }
  const byId = new Map(entries.map(e => [e.id, e]));
  // A target-first union can run out of room for the outgoing paths.
  // Preserve their original ranks and let them finish fading out.
  const paths = saved ?? current.features;
  const source = (paths.length > limit ? paths.slice(0, limit) : paths).map(({ id }) => {
    const entry = byId.get(id);
    if (entry) return entry;
    const feature = current.featureById.get(id)!;
    const outgoing = {
      id, kind: feature.kind, fromFeature: feature, toFeature: feature,
      fromWeight: 1, toWeight: view?.nextTargetFeatureSet ? 0 : 1
    };
    byId.set(id, outgoing);
    return outgoing;
  });
  return { source, target };
}

export function loopSlots(view: SolarFeatureBlendView | null | undefined, limit: number, alpha: number) {
  const saved = view?.nextCurrentFeatureSet?.displaySlots?.lines;
  const { source, target } = rankedPaths(view, limit, saved);
  if (source === target) return source.map(entry => ({ entry, gain: 1 }));
  const old = new Set(source), next = new Set(target);
  const arrivals = target.filter(entry => !old.has(entry));
  const spare = limit - source.length;
  const slots = source.map((entry, i) => {
    const gain = saved?.[i].gain ?? 1;
    if (next.has(entry)) return { entry, gain: gain + (1 - gain) * alpha };
    // With a spare slot both lines can cross-fade for the whole duration.
    if (arrivals.length <= spare) {
      const leavesRank = view?.nextTargetFeatureSet && entry.toWeight;
      return { entry, gain: leavesRank ? gain * (1 - alpha) : gain };
    }
    const replacement = arrivals.pop()!;
    const weight = slotTransition(alpha, i);
    return weight < 0 ? { entry, gain: -weight * gain } : { entry: replacement, gain: weight };
  });
  for (const entry of arrivals) slots.push({ entry, gain: entry.fromWeight ? alpha : 1 });
  return slots;
}

// Stable order keeps changes in rank alone from shuffling the particle pool.
function byId(a: SolarFeatureBlendEntry, b: SolarFeatureBlendEntry) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Visit the fixed pool without allocating thousands of objects per frame. */
export function forEachMarkerSlot(
  view: SolarFeatureBlendView | null | undefined, limit: number, alpha: number,
  visit: (index: number, entry: SolarFeatureBlendEntry, gain: number, opacity: number) => void
): boolean {
  const saved = view?.nextCurrentFeatureSet?.displaySlots?.markers;
  const { source, target } = rankedPaths(view, limit, saved);
  if (!source.length && !target.length) return false;
  if (!saved) source.sort(byId);
  if (target !== source) target.sort(byId);

  // Fewer paths put more additive points on each. A changing slot keeps the
  // allocation of the side it occupies until the instant it goes dark. Shared
  // slots follow the fraction of staggered midpoints already crossed.
  const fromOpacity = Math.min(1, (source.length || target.length) / 48);
  const toOpacity = Math.min(1, (target.length || source.length) / 48);
  const progress = Math.max(0, Math.min(1, (alpha - handoverEdge) / handoverSpan));
  function assign(emit: typeof visit) {
    for (let i = 0; i < limit; i++) {
      const previous = source.length ? source[i % source.length] : null;
      const next = target.length ? target[i % target.length] : null;
      const gain = saved?.[i].gain ?? 1;
      const opacity = saved?.[i].opacity ?? fromOpacity;
      if (previous && next && previous !== next) {
        const weight = slotTransition(alpha, i);
        if (weight < 0) emit(i, previous, -weight * gain, opacity);
        else emit(i, next, weight, toOpacity);
      } else if (next) {
        emit(i, next, gain + (1 - gain) * alpha, opacity + (toOpacity - opacity) * progress);
      } else if (previous) {
        emit(i, previous, gain, opacity);
      }
    }
  }

  // A restarted sparse blend can keep many low-opacity slots for a path
  // while that same path gains new slots at the target opacity. Bound its
  // total additive weight by the larger endpoint allocation. Count the
  // actual staggered assignments, including any fades saved at restart.
  if (!saved || !target.length || alpha <= 0 || alpha >= 1 ||
      (toOpacity === 1 && saved.every(slot => slot.opacity === 1))) {
    assign(visit);
    return true;
  }

  const weights = new Map<SolarFeatureBlendEntry, { start: number; end: number; now: number; scale: number }>();
  for (const entry of target) {
    if (entry.fromWeight) weights.set(entry, { start: 0, end: 0, now: 0, scale: 1 });
  }
  if (!weights.size) {
    assign(visit);
    return true;
  }
  assign((i, entry, gain, opacity) => {
    const from = weights.get(source[i]);
    const to = weights.get(target[i % target.length]);
    const current = weights.get(entry);
    if (from) from.start += saved[i].gain * saved[i].opacity;
    if (to) to.end += toOpacity;
    if (current) current.now += gain * opacity;
  });
  for (const weight of weights.values()) {
    const cap = Math.max(weight.start, weight.end);
    if (weight.now > cap) weight.scale = cap / weight.now;
  }
  assign((i, entry, gain, opacity) => {
    visit(i, entry, gain, opacity * (weights.get(entry)?.scale ?? 1));
  });
  return true;
}

/** Capture the same assignments used for drawing. Keep only paths that
 * occupy a slot, so repeated retargets never chain old snapshots together. */
export function captureSolarSlots(view: SolarFeatureBlendView, alpha: number) {
  const entries = new Map<string, SolarFeatureBlendEntry>();
  const lines = loopSlots(view, CORONAL_LINE_COUNT, alpha).map(({ entry, gain }) => {
    entries.set(entry.id, entry);
    return { id: entry.id, gain };
  });
  const markers: SolarDisplaySlots['markers'] = [];
  forEachMarkerSlot(view, ERUPTION_MARKER_COUNT, alpha, (_, entry, gain, opacity) => {
    entries.set(entry.id, entry);
    markers.push({ id: entry.id, gain, opacity });
  });
  return { entries, displaySlots: { lines, markers } };
}
