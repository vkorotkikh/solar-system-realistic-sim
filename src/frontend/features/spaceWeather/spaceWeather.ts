import type { Object3D } from 'three';
import type { TraceReply, TraceRequest } from '../geomagnetism/fieldLineWorker';
import { FieldLineLayer } from '../geomagnetism/fieldLineLayer';
import { mainField, type IgrfTable } from '../geomagnetism/igrf';
import { FieldShell } from '../geomagnetism/fieldShell';
import { solarFrame, sunDirection, type Vec3 } from '../geomagnetism/solarFrame';
import { loadStormWind, type StormWind } from './solarWind';
import { mountSpaceWeatherPanel } from './spaceWeatherPanel';
import { loadTimeline, tdbFromUnixMs, unixMsFromTdb, type SpaceWeatherTimeline } from './timeline';

/** Slow enough to read while the clock runs days a second. */
const REFRESH_MS = 250;
/** The field drifts by at most about 0.4% a year. */
const FIELD_REFRESH_YEARS = 0.1;
/** Between storms, trace the lines again after Earth has turned by this much time. */
const LINE_REFRESH_MS = 30 * 60_000;

export interface SpaceWeatherHost {
  disclosure: HTMLDetailsElement;
  content: HTMLElement;
  /** Earth's quadtree group, in body axes and km. Without it neither field picture is offered. */
  earth?: Object3D;
  goTo(jdTdb: number): void;
  createWorker?: () => Worker;
}

const createFieldLineWorker = () => new Worker(new URL('../geomagnetism/fieldLineWorker.ts', import.meta.url), { type: 'module' });

/** The storm record and two pictures of the field. Each downloads on first use, and none changes the simulation. */
export function createSpaceWeather({ disclosure, content, earth, goTo, createWorker = createFieldLineWorker }: SpaceWeatherHost) {
  const owner = new AbortController();
  const panel = mountSpaceWeatherPanel(content, {
    onStorm: unixMs => { goTo(tdbFromUnixMs(unixMs)); refreshedAt = -Infinity; },
    onShell: () => { void loadField(); },
    onLines: () => { startLines(); },
  }, Boolean(earth));
  let timeline: SpaceWeatherTimeline | undefined;
  let loading = false;
  let table: IgrfTable | undefined;
  let shell: FieldShell | undefined;
  let shellYear = NaN;
  let refreshedAt = -Infinity;
  let layer: FieldLineLayer | undefined;
  let worker: Worker | undefined;
  let wind: StormWind | undefined;
  let north: Vec3 | undefined;
  let traced = '', tracing = false;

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

  function stopLines() {
    worker?.terminate();
    worker = undefined;
    traced = '';
    tracing = false;
  }

  function startLines() {
    if (!panel.linesShown) return stopLines();
    if (worker) return;
    const fail = () => {
      stopLines();
      if (!owner.signal.aborted) panel.linesUnavailable();
    };
    try {
      worker = createWorker();
    } catch {
      return fail();
    }
    worker.onerror = event => { event.preventDefault(); fail(); };
    worker.onmessage = ({ data }: MessageEvent<TraceReply>) => {
      tracing = false;
      north = data.north;
      if (!layer) {
        layer = new FieldLineLayer();
        earth!.add(layer.mesh);
      }
      layer.setLines(data.lines);
    };
    // Without this file the lines still follow Kp.
    if (!wind) loadStormWind(owner.signal).then(loaded => { wind = loaded; traced = ''; }, () => {});
  }

  function updateLines(jdTdb: number) {
    const shown = panel.linesShown && Boolean(worker && timeline);
    if (layer) layer.mesh.visible = shown;
    if (!shown) return;
    const unixMs = unixMsFromTdb(jdTdb);
    if (layer && north) layer.orient(solarFrame(sunDirection(unixMs), north));
    if (tracing) return;
    const measured = wind?.at(unixMs), { kp } = timeline!.at(jdTdb);
    const key = measured ? `wind ${measured.step}` : `kp ${kp} ${Math.floor(unixMs / LINE_REFRESH_MS)}`;
    if (key === traced) return;
    traced = key;
    tracing = true;
    const request: TraceRequest = { jdTdb, unixMs, drivers: measured ? { wind: measured.drivers } : { kp } };
    worker!.postMessage(request);
    panel.showLines(measured?.drivers, kp);
  }

  disclosure.addEventListener('toggle', open, { signal: owner.signal });
  void open(); // Browsers may restore an open section on reload.

  return {
    /** Called every frame. Text changes at most four times a second. */
    update(jdTdb: number, timestampMs: number) {
      updateField(jdTdb);
      updateLines(jdTdb);
      if (!timeline || !disclosure.open || Math.abs(timestampMs - refreshedAt) < REFRESH_MS) return;
      refreshedAt = timestampMs;
      panel.show(timeline.at(jdTdb), timeline, unixMsFromTdb(jdTdb));
    },
    dispose() {
      owner.abort();
      stopLines();
      layer?.dispose();
      shell?.dispose();
      panel.dispose();
    },
  };
}
