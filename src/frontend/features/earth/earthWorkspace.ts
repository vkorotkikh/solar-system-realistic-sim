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

export interface EarthWorkspaceOptions<EarthPose, SolarPose> {
  canvas: HTMLCanvasElement;
  /** Snapshots stay in memory. The host rebases them against the current simulation time. */
  capture?(): EarthPose | undefined;
  captureSolar?(): SolarPose | undefined;
  enter(resume: EarthPose | undefined, fromHistory: boolean): void;
  leave(resume?: SolarPose): void;
  reset(): void;
}

export function workspaceUrl(href: string, earth: boolean): URL {
  const url = new URL(href);
  if (earth) url.searchParams.set('tab', 'earth');
  else url.searchParams.delete('tab');
  return url;
}

// A numeric key, never a Three object or a terrain resource, goes into history.
// Untagged entries (including a direct ?tab=earth load) use key zero.
export function createWorkspaceNavigation<E, S>(
  host: Omit<EarthWorkspaceOptions<E, S>, 'canvas'>,
  browser: { location: Pick<Location, 'href'>; history: Pick<History, 'state' | 'pushState'> },
) {
  const { history, location } = browser;
  const entryKey = () => Number.isSafeInteger(history.state?.earthWorkspaceEntry)
    ? Number(history.state.earthWorkspaceEntry) : 0;
  const earth = new Map<number, E>();
  const solar = new Map<number, S>();
  let lastEarth: E | undefined;
  let current = entryKey();
  let serial = current;
  let active = false;
  let generation = 0;

  function select(next: boolean, explicit = true) {
    const entry = explicit ? serial + 1 : entryKey();
    if (next === active) {
      if (!explicit) current = entry;
      return;
    }

    if (active) {
      const pose = host.capture?.();
      if (pose !== undefined) {
        earth.set(current, pose);
        lastEarth = pose;
      }
    } else {
      const pose = host.captureSolar?.();
      if (pose !== undefined) solar.set(current, pose);
    }
    generation++;
    active = next;
    if (next) {
      try {
        host.enter(explicit ? lastEarth : earth.get(entry), !explicit);
      } catch (error) {
        active = false;
        host.leave(solar.get(current));
        throw error;
      }
    } else {
      host.leave(explicit ? undefined : solar.get(entry));
    }

    if (explicit) {
      history.pushState({ ...history.state, earthWorkspaceEntry: entry }, '', workspaceUrl(location.href, active));
      // The browser drops forward entries on a new navigation after Back.
      if (current < serial) {
        for (const poses of [earth, solar]) for (const key of poses.keys()) if (key > current) poses.delete(key);
      }
    }
    current = entry;
    serial = Math.max(serial, entry);
  }
  return {
    get active() { return active; },
    get generation() { return generation; },
    select,
    restore() { select(new URL(location.href).searchParams.get('tab') === 'earth', false); },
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

export function createEarthWorkspace<EarthPose = unknown, SolarPose = unknown>(
  host: EarthWorkspaceOptions<EarthPose, SolarPose>,
) {
  const { canvas } = host;
  const doc = canvas.ownerDocument;
  const view = doc.defaultView!;
  const nav = createWorkspaceNavigation(host, view);
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const shell = doc.getElementById('viewport-shell');
  const toolbar = shell?.querySelector<HTMLElement>('.viewport-toolbar');
  const menu = toolbar?.querySelector('#panel-toggle');
  const hint = shell?.querySelector<HTMLElement>('.interaction-hint');
  const sections = doc.getElementById('control-sections');
  const controls = doc.getElementById('control-panel');
  const credits = doc.getElementById('data-credits');
  const display = doc.getElementById('display-controls');
  const date = doc.getElementById('time-date');
  const solarLabel = canvas.getAttribute('aria-label') ?? 'Solar system visualization';
  const solarHelp = canvas.getAttribute('aria-describedby') ?? 'camera-keyboard-help camera-follow-help';
  const solarTitle = shell?.getAttribute('aria-label') ?? 'Interactive solar system visualization';
  let teardown: (() => void) | undefined;

  function start() {
    if (teardown || signal.aborted || !shell || !toolbar || !menu || !sections || !controls || !credits || !display || !date) return;

    const tablist = doc.createElement('div');
    tablist.className = 'workspace-tabs';
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'View');
    function makeTab(id: string, label: string) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.id = id + '-tab';
      button.textContent = label;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-controls', id + '-panel');
      tablist.append(button);
      const panel = doc.createElement('div');
      panel.id = id + '-panel';
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', button.id);
      return { button, panel, scroll: 0, outerScroll: 0 };
    }
    const solar = makeTab('solar', 'Solar System');
    const earth = makeTab('earth', 'Earth');
    const tabs = [solar, earth];
    menu.after(tablist);

    // Retain the existing controls, event handlers and open disclosure states.
    // The Time disclosure and credits remain outside both panels.
    for (const tool of sections.querySelectorAll(':scope > details')) {
      if (!tool.contains(date)) solar.panel.append(tool);
    }
    sections.insertBefore(solar.panel, credits);
    sections.prepend(earth.panel);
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
    earth.panel.append(heading, metrics, reset, help, progress);

    const status = doc.createElement('div');
    status.className = 'earth-readout';
    const coordinates = doc.createElement('span');
    const height = doc.createElement('span');
    const when = doc.createElement('time');
    status.append(coordinates, height, when);
    const message = doc.createElement('div');
    message.className = 'workspace-message';
    message.setAttribute('role', 'status');
    shell.append(status, message);

    // The same terrain session may attach before startup or after a deep link.
    // Move its actual status and retry action so only one copy can announce.
    const anchor = doc.createComment('earth-terrain-controls');
    const attachTerrain = () => {
      const terrain = doc.getElementById('earth-terrain-controls');
      if (!terrain) return;
      if (nav.active && display.contains(terrain)) {
        terrain.before(anchor);
        earth.panel.append(terrain);
      } else if (!nav.active && anchor.isConnected) {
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
      write(when, date.textContent || '—');
      const { terrainLayers, colourFaces, terrain, colour } = canvas.dataset;
      const counts = [];
      if (terrainLayers && ['loading', 'usable', 'faces'].includes(terrain ?? '')) counts.push(terrainLayers + ' of 96 height layers');
      if (colourFaces && colour === 'loading') counts.push(colourFaces + ' of 6 colour faces');
      if (progress.hidden !== !counts.length) progress.hidden = !counts.length;
      write(progress, counts.join(' · '));
    };
    const telemetry = new MutationObserver(refresh);
    const terrainSession = new MutationObserver(attachTerrain);
    terrainSession.observe(display, { childList: true });

    function rove(target: HTMLButtonElement) {
      for (const { button } of tabs) button.tabIndex = target === button ? 0 : -1;
    }
    const render = () => {
      const selected = nav.active ? earth : solar;
      const outgoing = nav.active ? solar : earth;
      const focused = doc.activeElement;
      if (outgoing.panel.contains(focused) || tablist.contains(focused)) {
        const destination = shell.inert ? doc.getElementById('panel-close') : selected.button;
        destination?.focus({ preventScroll: true });
      }
      rove(selected.button);
      for (const { button, panel } of tabs) {
        const current = button === selected.button;
        button.setAttribute('aria-selected', String(current));
        panel.hidden = panel.inert = !current;
      }
      canvas.dataset.workspace = shell.dataset.workspace = controls.dataset.workspace = nav.active ? 'earth' : 'solar';
      shell.setAttribute('aria-label', nav.active ? 'Interactive Earth visualization' : solarTitle);
      canvas.setAttribute('aria-label', nav.active ? 'Earth visualization' : solarLabel);
      canvas.setAttribute('aria-describedby', nav.active ? 'camera-keyboard-help earth-view-help' : solarHelp);
      status.hidden = !nav.active;
      attachTerrain();
      telemetry.disconnect();
      if (nav.active) {
        refresh();
        telemetry.observe(canvas, { attributes: true, attributeFilter: [
          'data-earth-camera', 'data-earth-latitude-deg', 'data-earth-longitude-deg',
          'data-earth-height-km', 'data-earth-clearance-km', 'data-earth-spacing-km', 'data-earth-floor-km',
          'data-terrain-layers', 'data-terrain', 'data-colour-faces', 'data-colour',
        ] });
        telemetry.observe(date, { childList: true });
      }
      sections.scrollTop = selected.scroll;
      controls.scrollTop = selected.outerScroll;
      if (doc.activeElement && controls.contains(doc.activeElement)) {
        doc.activeElement.scrollIntoView({ block: 'nearest' });
      }
    };
    let deferred: (() => void) | undefined;
    const change = (explicit?: boolean) => {
      // A direct link or traversal may arrive while the canvas is collapsed.
      // Only the most recent intent may take ownership once the lens has an aspect.
      if (layout && (!canvas.clientWidth || !canvas.clientHeight)) {
        deferred = () => change(explicit);
        return;
      }
      deferred = undefined;
      const old = nav.active ? earth : solar;
      old.scroll = sections.scrollTop;
      old.outerScroll = controls.scrollTop;
      message.textContent = '';
      try {
        if (explicit === undefined) nav.restore();
        else nav.select(explicit);
      } catch (error) {
        console.warn('[Earth workspace] View change failed', error);
        message.textContent = nav.active ? 'Earth view is open. Browser history is unavailable.'
          : 'Earth view could not open. You can still zoom to Earth in Solar System.';
      }
      render();
    };
    const layout = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
      if (!canvas.clientWidth || !canvas.clientHeight || signal.aborted) return;
      deferred?.();
      // Wrapped tabs and enlarged text need room above the help and camera controls.
      const bottom = toolbar.offsetTop + toolbar.offsetHeight + 8;
      shell.toggleAttribute('data-wrapped-toolbar', toolbar.offsetHeight > 70);
      const tools = bottom + (view.innerWidth <= 1100 && hint?.offsetHeight ? hint.offsetHeight + 8 : 0);
      shell.style.setProperty('--workspace-toolbar-bottom', bottom + 'px');
      shell.style.setProperty('--workspace-tools-top', tools + 'px');
    });
    layout?.observe(canvas);
    layout?.observe(toolbar);
    if (hint) layout?.observe(hint);
    for (const { button } of tabs) {
      button.addEventListener('click', () => change(button === earth.button), { signal });
      button.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
        // Native buttons already activate on Enter and Space.
        let target: HTMLButtonElement;
        if (event.key === 'Home') target = solar.button;
        else if (event.key === 'End') target = earth.button;
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          target = button === earth.button ? solar.button : earth.button;
        } else return;
        event.preventDefault();
        rove(target);
        target.focus();
      }, { signal });
    }
    tablist.addEventListener('focusout', event => {
      if (!tablist.contains(event.relatedTarget as Node | null)) rove(nav.active ? earth.button : solar.button);
    }, { signal });
    reset.addEventListener('click', () => { if (nav.active) host.reset(); }, { signal });
    view.addEventListener('popstate', () => change(), { signal });
    teardown = () => {
      layout?.disconnect();
      shell.style.removeProperty('--workspace-toolbar-bottom');
      shell.style.removeProperty('--workspace-tools-top');
      shell.removeAttribute('data-wrapped-toolbar');
      telemetry.disconnect();
      terrainSession.disconnect();
      // Unwrapping the Solar controls also detaches the focused field. Move focus first.
      if (tabs.some(({ panel }) => panel.contains(doc.activeElement)) || tablist.contains(doc.activeElement)) {
        if (shell.inert) doc.getElementById('panel-close')?.focus();
        else canvas.focus({ preventScroll: true });
      }
      const terrain = doc.getElementById('earth-terrain-controls');
      if (terrain && anchor.isConnected) anchor.replaceWith(terrain);
      solar.panel.replaceWith(...solar.panel.childNodes);
      earth.panel.remove();
      tablist.remove();
      status.remove();
      message.remove();
      delete canvas.dataset.workspace;
      delete shell.dataset.workspace;
      delete controls.dataset.workspace;
      shell.setAttribute('aria-label', solarTitle);
      canvas.setAttribute('aria-label', solarLabel);
      canvas.setAttribute('aria-describedby', solarHelp);
    };
    change();
  }
  return {
    get active() { return !signal.aborted && nav.active; },
    get generation() { return nav.generation; },
    start,
    dispose() {
      lifetime.abort();
      teardown?.();
      teardown = undefined;
    },
  };
}
