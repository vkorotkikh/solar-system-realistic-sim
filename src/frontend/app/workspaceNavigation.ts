export type WorkspaceView = 'solar' | 'starship' | 'earth';

/**
 * How a view takes and returns the one camera. Solar System owns the camera at rest.
 * Starship and Earth borrow it, and its pose is restored as soon as either one leaves.
 */
export interface WorkspaceAdapter {
  /** Snapshots stay in memory. The view rebases them against the current simulation time. */
  capture?(): unknown;
  /** fromSolar: the visitor walked over from the Solar scene, which is still in the camera. */
  enter(resume: unknown, fromSolar: boolean): void;
  leave?(): void;
}

export type WorkspaceAdapters = { solar: WorkspaceAdapter } & Partial<Record<WorkspaceView, WorkspaceAdapter>>;

export function workspaceUrl(href: string, view: WorkspaceView): URL {
  const url = new URL(href);
  if (view === 'solar') url.searchParams.delete('tab');
  else url.searchParams.set('tab', view);
  return url;
}

// A numeric key, never a Three object or a terrain resource, goes into history.
// Untagged entries (including a direct ?tab= load) use key zero.
export function createWorkspaceNavigation(
  views: WorkspaceAdapters,
  browser: { location: Pick<Location, 'href'>; history: Pick<History, 'state' | 'pushState'> },
  change?: (view: WorkspaceView) => void,
) {
  const { history, location } = browser;
  const entryKey = () => Number.isSafeInteger(history.state?.workspaceEntry)
    ? Number(history.state.workspaceEntry) : 0;
  const poses = { solar: new Map<number, unknown>(), starship: new Map<number, unknown>(), earth: new Map<number, unknown>() };
  const latest: Partial<Record<WorkspaceView, unknown>> = {};
  let current = entryKey();
  let serial = current;
  let active: WorkspaceView = 'solar';

  function select(next: WorkspaceView, explicit = true) {
    const entry = explicit ? serial + 1 : entryKey();
    if (next === active) {
      if (!explicit) current = entry;
      return;
    }

    const previous = active;
    const pose = views[previous]!.capture?.();
    if (pose !== undefined) {
      poses[previous].set(current, pose);
      latest[previous] = pose;
    }
    const resume = explicit ? latest[next] : poses[next].get(entry) ?? latest[next];
    active = next;
    views[previous]!.leave?.();
    if (previous !== 'solar') views.solar.enter(next === 'solar' ? resume : latest.solar, false);
    if (next !== 'solar') {
      try {
        views[next]!.enter(resume, explicit && previous === 'solar');
      } catch (error) {
        active = previous;
        views[next]!.leave?.();
        views.solar.enter(latest.solar, false);
        if (previous !== 'solar') views[previous]!.enter(latest[previous], false);
        throw error;
      }
    }

    try {
      if (explicit) {
        history.pushState({ ...history.state, workspaceEntry: entry }, '', workspaceUrl(location.href, next));
        // The browser drops forward entries on a new navigation after Back.
        for (const map of Object.values(poses)) for (const key of map.keys()) if (key > current) map.delete(key);
      }
      current = entry;
      serial = Math.max(serial, entry);
    } finally {
      change?.(next);
    }
  }
  return {
    get active() { return active; },
    select,
    /** Follow the address bar, on startup and after Back or Forward. */
    restore() {
      const tab = new URL(location.href).searchParams.get('tab');
      select((tab === 'starship' || tab === 'earth') && views[tab] ? tab : 'solar', false);
    },
  };
}
