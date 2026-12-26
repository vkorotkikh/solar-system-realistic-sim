import type { Object3D } from 'three';
import { mainField, type IgrfTable } from '../geomagnetism/igrf';
import { FieldShell } from '../geomagnetism/fieldShell';
import { mountSpaceWeatherPanel } from './spaceWeatherPanel';
import { loadTimeline, tdbFromUnixMs, unixMsFromTdb, type SpaceWeatherTimeline } from './timeline';

/** Slow enough to read while the clock runs days a second. */
const REFRESH_MS = 250;
/** The field drifts by at most about 0.4% a year. */
const FIELD_REFRESH_YEARS = 0.1;

export interface SpaceWeatherHost {
  disclosure: HTMLDetailsElement;
  content: HTMLElement;
  /** Earth's quadtree group, in body axes and km. Without it the field shell is not offered. */
  earth?: Object3D;
  goTo(jdTdb: number): void;
}

/** The storm record and the field shell. Both download on first use, and neither changes the simulation. */
export function createSpaceWeather({ disclosure, content, earth, goTo }: SpaceWeatherHost) {
  const owner = new AbortController();
  const panel = mountSpaceWeatherPanel(content, {
    onStorm: unixMs => { goTo(tdbFromUnixMs(unixMs)); refreshedAt = -Infinity; },
    onShell: () => { void loadField(); },
  }, Boolean(earth));
  let timeline: SpaceWeatherTimeline | undefined;
  let loading = false;
  let table: IgrfTable | undefined;
  let shell: FieldShell | undefined;
  let shellYear = NaN;
  let refreshedAt = -Infinity;

  async function open() {
    if (!disclosure.open || timeline || loading) return;
    loading = true;
    try {
      const record = await loadTimeline(owner.signal);
      if (owner.signal.aborted) return;
      timeline = record;
      panel.ready(record);
    } catch {
      if (!owner.signal.aborted) panel.unavailable();
    } finally { loading = false; }
  }

  async function loadField() {
    if (table || !panel.shellShown) return;
    try {
      table = (await import('../geomagnetism/igrf14')).igrf14;
    } catch {
      if (!owner.signal.aborted) panel.fieldUnavailable();
    }
  }

  function updateField(jdTdb: number) {
    const shown = panel.shellShown && Boolean(table && earth);
    if (shell) shell.mesh.visible = shown;
    if (!shown) {
      if (!Number.isNaN(shellYear)) panel.showField(undefined, 0, true);
      shellYear = NaN;
      return;
    }
    const field = mainField(table!, jdTdb);
    if (Math.abs(field.year - shellYear) < FIELD_REFRESH_YEARS) return;
    if (!shell) {
      shell = new FieldShell();
      earth!.add(shell.mesh);
    }
    shellYear = field.year;
    panel.showField(shell.setField(field), field.year, field.covered);
  }

  disclosure.addEventListener('toggle', open, { signal: owner.signal });
  void open(); // Browsers may restore an open section on reload.

  return {
    /** Called every frame. Text changes at most four times a second. */
    update(jdTdb: number, timestampMs: number) {
      updateField(jdTdb);
      if (!timeline || !disclosure.open || Math.abs(timestampMs - refreshedAt) < REFRESH_MS) return;
      refreshedAt = timestampMs;
      panel.show(timeline.at(jdTdb), timeline, unixMsFromTdb(jdTdb));
    },
    dispose() {
      owner.abort();
      shell?.dispose();
      panel.dispose();
    },
  };
}
