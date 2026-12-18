import type { SolarFeatureBlendEntry, SolarFeatureBlendView } from './solarFeatureBlending';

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
function rankedPaths(view: SolarFeatureBlendView | null | undefined, limit: number) {
  const entries = view?.entries ?? [];
  const target = entries.filter(e => e.toWeight > 0).slice(0, limit);
  if (!view?.nextTargetFeatureSet || !view.nextCurrentFeatureSet) {
    return { source: target, target };
  }
  const byId = new Map(entries.map(e => [e.id, e]));
  // A target-first union can run out of room for the outgoing paths.
  // Preserve their original ranks and let them finish fading out.
  const source = view.nextCurrentFeatureSet.features.slice(0, limit)
    .map(f => byId.get(f.id) ?? {
      id: f.id, kind: f.kind, fromFeature: f, toFeature: f, fromWeight: 1, toWeight: 0
    });
  return { source, target };
}

export function loopSlots(view: SolarFeatureBlendView | null | undefined, limit: number, alpha: number) {
  const { source, target } = rankedPaths(view, limit);
  if (source === target) return source.map(entry => ({ entry, gain: 1 }));
  const old = new Set(source), next = new Set(target);
  const arrivals = target.filter(entry => !old.has(entry));
  const spare = limit - source.length;
  const slots = source.map((entry, i) => {
    if (next.has(entry)) return { entry, gain: 1 };
    // With a spare slot both lines can cross-fade for the whole duration.
    if (arrivals.length <= spare) return { entry, gain: entry.toWeight ? 1 - alpha : 1 };
    const replacement = arrivals.pop()!;
    const weight = slotTransition(alpha, i);
    return { entry: weight < 0 ? entry : replacement, gain: Math.abs(weight) };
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
  const { source, target } = rankedPaths(view, limit);
  if (!source.length && !target.length) return false;
  source.sort(byId);
  if (target !== source) target.sort(byId);

  // Fewer paths put more additive points on each. A changing slot keeps the
  // allocation of the side it occupies until the instant it goes dark. Shared
  // slots follow the fraction of staggered midpoints already crossed.
  const fromOpacity = Math.min(1, (source.length || target.length) / 48);
  const toOpacity = Math.min(1, (target.length || source.length) / 48);
  const progress = Math.max(0, Math.min(1, (alpha - handoverEdge) / handoverSpan));
  const sharedOpacity = fromOpacity + (toOpacity - fromOpacity) * progress;
  for (let i = 0; i < limit; i++) {
    const previous = source.length ? source[i % source.length] : null;
    const next = target.length ? target[i % target.length] : null;
    if (previous && next && previous !== next) {
      const weight = slotTransition(alpha, i);
      if (weight < 0) visit(i, previous, -weight, fromOpacity);
      else visit(i, next, weight, toOpacity);
    } else {
      visit(i, next ?? previous!, 1, sharedOpacity);
    }
  }
  return true;
}
