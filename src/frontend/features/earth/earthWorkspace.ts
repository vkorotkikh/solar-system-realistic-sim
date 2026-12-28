import './earthWorkspace.css';

type BodyVector = readonly [number, number, number];

/** Immutable handoff for a terrain pick. Discard on a pack or coverage generation change. */
export interface EarthWorkspaceSelection {
  readonly version: 1;
  readonly datasetId: string;
  readonly generation: number;
  readonly frameId: number;
  readonly julianDateTdb: number;
  readonly bodyToWorldXyzw: readonly [number, number, number, number];
  readonly hitKm: BodyVector;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly ellipsoidHeightKm: number;
  readonly spacingKm: number;
  readonly coverage: 'base' | 'fine';
  readonly camera: {
    readonly mode: 'orbit' | 'ground' | 'free';
    readonly eyeKm: BodyVector;
    readonly targetKm: BodyVector;
    readonly up: BodyVector;
    readonly fovDeg: number;
  };
}

function coordinate(raw: string | undefined, positive: string, negative: string) {
  const degrees = Number(raw);
  if (!raw || !Number.isFinite(degrees)) return '—';
  return Math.abs(degrees).toFixed(4) + '° ' + (degrees < 0 ? negative : positive);
}

export function earthReadout(data: DOMStringMap) {
  function length(raw: string | undefined) {
    const km = Number(raw);
    if (!raw || !Number.isFinite(km)) return '—';
    if (Math.abs(km) < 1) return (km * 1000).toFixed(1) + ' m';
    return km.toFixed(Math.abs(km) < 100 ? 2 : 1) + ' km';
  }
  const latitude = coordinate(data.earthLatitudeDeg, 'N', 'S');
  const longitude = coordinate(data.earthLongitudeDeg, 'E', 'W');
  return {
    location: latitude === '—' || longitude === '—' ? '—' : latitude + ' · ' + longitude,
    altitude: length(data.earthHeightKm),
    clearance: length(data.earthClearanceKm),
    spacing: length(data.earthSpacingKm),
    floor: length(data.earthFloorKm),
    mode: data.earthCamera === 'free' ? 'Free flight' : data.earthCamera === 'ground' ? 'Ground' : 'Orbit',
  };
}

function write(element: HTMLElement, value: string) {
  if (element.textContent !== value) element.textContent = value;
}

/** The Earth tab's drawer panel and the coordinates over the canvas. */
export function createEarthPanel(canvas: HTMLCanvasElement, onReset: () => void) {
  const doc = canvas.ownerDocument;
  const date = doc.getElementById('time-date');
  const display = doc.getElementById('display-controls');
  let active = false;

  const heading = doc.createElement('h2');
  heading.className = 'section-heading';
  heading.textContent = 'Earth view';
  const mode = doc.createElement('span');
  heading.append(mode);
  const reset = doc.createElement('button');
  reset.className = 'button button--secondary';
  reset.type = 'button';
  reset.id = 'earth-reset-view';
  reset.textContent = 'Reset view';
  reset.addEventListener('click', onReset);
  const metrics = doc.createElement('dl');
  function field(label: string) {
    const term = doc.createElement('dt');
    term.textContent = label;
    const value = doc.createElement('dd');
    metrics.append(term, value);
    return value;
  }
  const position = field('Position');
  const altitude = field('Ellipsoid altitude');
  const clearance = field('Clearance bound');
  const spacing = field('Sample spacing');
  const floor = field('Minimum clearance');
  const help = doc.createElement('p');
  help.id = 'earth-view-help';
  help.className = 'control-help';
  help.textContent = 'Scroll or pinch to approach the ground. Open Camera controls for flight options.';
  const progress = doc.createElement('p');
  progress.className = 'control-help';

  const status = doc.createElement('div');
  status.className = 'workspace-note earth-readout';
  status.hidden = true;
  const coordinates = doc.createElement('span');
  const height = doc.createElement('span');
  const when = doc.createElement('time');
  status.append(coordinates, height, when);
  doc.getElementById('viewport-shell')?.append(status);

  // The same terrain session may attach before startup or after a deep link.
  // Move its actual status and retry action so only one copy can announce.
  const anchor = doc.createComment('earth-terrain-controls');
  const attachTerrain = () => {
    const terrain = doc.getElementById('earth-terrain-controls');
    if (!terrain) return;
    if (active && display?.contains(terrain)) {
      terrain.before(anchor);
      progress.after(terrain);
    } else if (!active && anchor.isConnected) {
      anchor.replaceWith(terrain);
    }
  };
  const refresh = () => {
    const readings = earthReadout(canvas.dataset);
    write(mode, readings.mode);
    write(position, readings.location);
    write(altitude, readings.altitude);
    write(clearance, readings.clearance);
    write(spacing, readings.spacing);
    write(floor, readings.floor);
    write(coordinates, readings.location);
    write(height, 'Altitude ' + readings.altitude);
    write(when, date?.textContent || '—');
    const { terrainLayers, colourFaces, terrain, colour } = canvas.dataset;
    const counts = [];
    if (terrainLayers && ['loading', 'usable', 'faces'].includes(terrain ?? '')) counts.push(terrainLayers + ' of 96 height layers');
    if (colourFaces && colour === 'loading') counts.push(colourFaces + ' of 6 colour faces');
    if (progress.hidden !== !counts.length) progress.hidden = !counts.length;
    write(progress, counts.join(' · '));
  };
  const telemetry = new MutationObserver(refresh);
  const terrainSession = new MutationObserver(attachTerrain);
  if (display) terrainSession.observe(display, { childList: true });

  return {
    content: [heading, metrics, reset, help, progress],
    help: help.id,
    show(on: boolean) {
      active = on;
      status.hidden = !on;
      attachTerrain();
      telemetry.disconnect();
      if (!on) return;
      refresh();
      telemetry.observe(canvas, { attributes: true, attributeFilter: [
        'data-earth-camera', 'data-earth-latitude-deg', 'data-earth-longitude-deg',
        'data-earth-height-km', 'data-earth-clearance-km', 'data-earth-spacing-km', 'data-earth-floor-km',
        'data-terrain-layers', 'data-terrain', 'data-colour-faces', 'data-colour',
      ] });
      if (date) telemetry.observe(date, { childList: true });
    },
    dispose() {
      telemetry.disconnect();
      terrainSession.disconnect();
      status.remove();
    },
  };
}
