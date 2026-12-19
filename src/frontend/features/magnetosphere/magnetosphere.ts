import { type Object3D, type PerspectiveCamera, Vector3 } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { earthOccludes } from '../earth/earthScale';
import { createBeltLayer } from './belts';
import { magnetopause } from './boundary';
import { createMagneticFrame } from './frame';
import { createFieldLayer } from './fieldLayer';
import { createParticleClock, type ParticleTiming } from './particleTiming';
import { createProtonLayer } from './protonLayer';
import { createLunarGuide } from './lunarGuide';
import { lunarTransect } from './lunarTransect';
import type { ProtonEnergy } from './protonSpectrum';
import { resolveWind, windProtonEnergyKeV, type WindMode } from './windDriver';
import { createWindLayer } from './windLayer';
import './magnetosphere.css';

const timingLabels: Record<ParticleTiming, string> = {
  physical: 'Realistic',
  cinematic: 'Cinematic',
  illustrative: 'Illustrative',
  reduced: 'Motion off',
};

interface Options {
  app: HTMLElement;
  earth: Object3D;
  globe: Object3D;
  sun: Object3D;
  radiusAu: number;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  getSpeed: () => number | null;
  moon?: Object3D;
  fittedMoon: () => boolean;
  getSimulationSeconds: () => number;
  getPlaybackRate: () => number;
  solarWorkspace: () => boolean;
  prepareOverlay: (lunar: boolean) => () => void;
  followEarth: () => void;
  closeMobilePanel: () => void;
  signal: AbortSignal;
}

function createLayers({ earth, globe, sun, radiusAu }: Options) {
  const frame = createMagneticFrame(earth, globe, sun, radiusAu);
  const field = createFieldLayer();
  const belts = createBeltLayer();
  const flow = createWindLayer();
  const protons = createProtonLayer();
  const guide = createLunarGuide();
  const layers = [field, belts, flow, protons, guide];
  for (const layer of layers) frame.group.add(layer.group);
  earth.add(frame.group);
  return {
    frame, field, belts, flow, protons, guide,
    dispose() {
      frame.group.removeFromParent();
      for (const layer of layers) layer.dispose();
    }
  };
}

export function createMagnetosphere(options: Options) {
  const { app, camera, controls, signal, radiusAu } = options;
  // Keep selections between visits without adding hidden controls to the normal sidebar.
  const sidebar = app.querySelector<HTMLTemplateElement>('#mag-sidebar')!.content;
  const byId = (id: string) => sidebar.getElementById('mag-' + id) ?? app.querySelector<HTMLElement>('#mag-' + id)!;
  const input = (id: string) => byId(id) as HTMLInputElement;
  const launch = byId('open') as HTMLButtonElement;
  const exit = byId('exit');
  const toggle = byId('field');
  const panel = byId('panel');
  const hud = byId('hud');
  const marker = byId('marker'), route = byId('route');
  const moonRe = new Vector3(), projected = new Vector3(), earthWorld = new Vector3();
  const km = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const lines = input('lines'), clouds = input('belts'), wind = input('flow'), traces = input('traces');
  const measurements = {
    protonSpeed: byId('proton-speed'), timing: byId('timing-note'), playback: byId('playback'),
    location: byId('location'), distance: byId('distance'), inside: byId('inside'),
    crossings: byId('crossings'), kinetic: byId('kinetic'),
    pressure: byId('pressure'), nose: byId('nose'), hits: byId('hits'), limit: byId('limit'),
    speed: byId('speed'), density: byId('density'), bz: byId('bz'), source: byId('source')
  };
  const clock = createParticleClock();
  const timingInputs = panel.querySelectorAll<HTMLInputElement>('input[name=mag-timing]');
  const requested = new URL(location.href).searchParams.get('timing');
  const requestedInput = Array.from(timingInputs).find(input => input.value === requested);
  if (requestedInput) requestedInput.checked = true;
  function selectedTiming(): Exclude<ParticleTiming, 'reduced'> {
    const selected = panel.querySelector<HTMLInputElement>('input[name=mag-timing]:checked')!.value;
    return selected === 'cinematic' || selected === 'illustrative' ? selected : 'physical';
  }
  let playback = selectedTiming();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let layers: ReturnType<typeof createLayers> | undefined;
  let restore: (() => void) | undefined;
  let fieldOn = true;
  let lunar = false;
  let mode: WindMode = 'model';
  let energy: ProtonEnergy = 'mixed';

  function show(element: HTMLElement, text: string) {
    if (element.textContent !== text) element.textContent = text;
  }

  function update() {
    if (!layers) return;
    const { frame, field, belts, flow, protons, guide } = layers;
    const visible = options.solarWorkspace() && frame.align();
    frame.group.visible = visible;
    if (!visible) return;
    frame.group.getWorldPosition(earthWorld);
    const heightRe = 2 * camera.position.distanceTo(earthWorld)
      * Math.tan(camera.getEffectiveFOV() * Math.PI / 360) / radiusAu;
    // Each layer fades before culling at interplanetary distances.
    const spanRe = heightRe * Math.min(1, camera.aspect);
    frame.group.visible = spanRe < 500;
    const simulationSeconds = options.getSimulationSeconds();
    const timing = reduceMotion.matches ? 'reduced' : playback;
    const motion = clock.sample(simulationSeconds, timing);
    const upstream = resolveWind(mode, mode === 'model' ? options.getSpeed() : null);
    const boundary = magnetopause(upstream);
    field.group.visible = fieldOn && lines.checked;
    belts.group.visible = fieldOn && clouds.checked;
    flow.group.visible = frame.group.visible && wind.checked;
    protons.group.visible = traces.checked;
    if (frame.group.visible && field.group.visible) field.update(frame.north, boundary);
    if (frame.group.visible && belts.group.visible) belts.update(frame.north, boundary, motion);
    flow.update(upstream, boundary, motion.wind, fieldOn, simulationSeconds);
    // Hiding the tracks only changes the display. Keep the crossing count current.
    protons.update(frame.north, boundary, motion.proton, fieldOn, energy, motion.launch);
    const { min, max } = protons.speedKmS;
    const range = min === max ? km.format(min) : km.format(min) + '–' + km.format(max);
    show(measurements.protonSpeed, range + ' km/s');
    const rate = options.getPlaybackRate();
    const badge = timingLabels[timing];
    if (measurements.playback.textContent !== badge) {
      show(measurements.playback, badge);
      measurements.playback.dataset.adjusted = String(timing !== 'physical');
    }
    if (timing === 'reduced') {
      show(measurements.timing, 'Your reduced motion preference holds tracer animation still. Orbits follow the clock.');
    } else if (timing === 'cinematic') {
      show(measurements.timing, 'Wind 3× · Pink protons ½× · Amber belt ½× · Violet belt ¼×. Paths change 10× faster. Speed readings stay physical.');
    } else if (timing === 'illustrative') {
      show(measurements.timing, 'Wind runs 50× slower and protons 14,400× slower. Belt motion also slows. Speeds below show the physical values.');
    } else {
      show(measurements.timing, Math.abs(rate) > 1
        ? 'Fast particles can cross the view between frames. Use Real time to follow them, or Illustrative for slower motion.'
        : 'Particles follow the simulation clock. Fast protons can cross the view in seconds.');
    }
    const { atmosphere, total, limit } = protons.counts;
    show(measurements.pressure, boundary.pressureNPa.toFixed(2) + ' nPa');
    show(measurements.nose, fieldOn ? boundary.noseRe.toFixed(2) + ' Rₑ' : 'No field');
    show(measurements.hits, atmosphere + ' / ' + total);
    show(measurements.limit, limit ? limit + ' unresolved at integration limit' : '');
    show(measurements.kinetic, windProtonEnergyKeV(upstream.speedKmS).toFixed(2) + ' keV');
    show(measurements.source, upstream.source);
    show(measurements.speed, Math.round(upstream.speedKmS) + ' km/s');
    show(measurements.density, upstream.densityCm3 + ' cm⁻³');
    show(measurements.bz, upstream.bzNt + ' nT');

    const moon = options.moon;
    const profile = moon?.visible
      ? lunarTransect(frame.group.worldToLocal(moon.getWorldPosition(moonRe)), frame.north, boundary)
      : null;
    guide.group.visible = lunar && Boolean(profile) && heightRe > 20 && spanRe < 360;
    route.hidden = !lunar;
    marker.hidden = true;
    if (!profile || !moon) {
      const unavailable = 'Show moons or choose a date with a lunar position.';
      show(measurements.location, unavailable);
      show(route, unavailable);
      for (const node of [measurements.distance, measurements.inside, measurements.crossings]) show(node, '—');
      return;
    }
    const fitted = options.fittedMoon();
    const gap = (fitted ? '' : '≈ ') + km.format(profile.distanceKm) + ' km';
    const percent = Math.round(100 * profile.insideKm / profile.distanceKm) + '%';
    const location = fieldOn
      ? (profile.moonInside ? 'Moon center inside estimated tail' : 'Moon center outside magnetopause')
      : 'Magnetic field off';
    show(measurements.location, fitted ? location : location + ' · Approximate lunar orbit');
    show(measurements.distance, gap);
    show(measurements.inside, fieldOn ? km.format(profile.insideKm) + ' km · ' + percent : '—');
    show(measurements.crossings, fieldOn
      ? km.format(profile.innerKm) + ' · ' + km.format(profile.outerKm) + ' km' : '—');
    show(route, 'Moon · ' + gap + (fieldOn ? ' · ' + percent + ' inside boundary' : ' · Field off'));
    if (!guide.group.visible) return;
    guide.update(moonRe, profile, fieldOn);
    camera.updateMatrixWorld();
    moon.getWorldPosition(projected);
    if (earthOccludes(camera.position, projected, earthWorld, radiusAu)) return;
    projected.project(camera);
    if (Math.abs(projected.x) > 0.97 || Math.abs(projected.y) > 0.96 || Math.abs(projected.z) > 1) return;
    marker.style.left = (50 * (1 + projected.x)) + '%';
    marker.style.top = (50 * (1 - projected.y)) + '%';
    marker.hidden = false;
  }

  function aim(view: 'overview' | 'belts' | 'lunar') {
    if (!layers) return;
    options.followEarth();
    lunar = view === 'lunar';
    syncUrl(true, view);
    const { frame } = layers;
    frame.align();
    frame.group.getWorldPosition(controls.target);
    const close = view === 'belts';
    // The high ecliptic view keeps the lunar orbit almost face on. Other
    // presets look across the solar wind, with the dayside slightly in view.
    const direction = lunar ? new Vector3(0.01, -0.09, 1).normalize()
      : (close ? new Vector3(0.46, 1, 0.3) : new Vector3(0.15, 1, 0.09))
        .transformDirection(frame.group.matrixWorld);
    if (lunar && options.moon?.visible) {
      // Put the Moon to the right of Earth at selection so the HUD stays
      // clear. Leave the pose inertial as the Moon continues around Earth.
      const offset = options.moon.getWorldPosition(new Vector3()).sub(controls.target);
      if (offset.x || offset.y) {
        direction.set(offset.y, -offset.x, 0).setLength(0.15);
        direction.z = 1;
        direction.normalize();
      }
    }
    const height = lunar ? Math.max(172, 155 / camera.aspect)
      : close ? Math.max(12, 16 / camera.aspect) : Math.max(35, 48 / camera.aspect);
    const distance = height * radiusAu / (2 * Math.tan(camera.getEffectiveFOV() * Math.PI / 360));
    camera.position.copy(controls.target).addScaledVector(direction, distance);
    controls.update();
    update();
  }

  function setActive(active: boolean) {
    app.classList.toggle('magnetosphere-active', active);
    if (active) launch.after(panel);
    else sidebar.append(panel);
    launch.setAttribute('aria-pressed', String(active));
    launch.querySelector('span')!.textContent = active ? 'On' : 'Off';
    hud.hidden = !active;
    launch.parentElement!.scrollTop = 0;
    if (!active) syncUrl(false);
  }

  function syncUrl(active: boolean, view?: 'overview' | 'belts' | 'lunar') {
    const url = new URL(location.href);
    if (active && !url.searchParams.has('view')) url.searchParams.set('view', 'magnetosphere');
    if (url.searchParams.get('view') !== 'magnetosphere') return;
    if (!active) url.searchParams.delete('view');
    if (active && playback !== 'physical') url.searchParams.set('timing', playback);
    else url.searchParams.delete('timing');
    if (view === 'lunar' || view === 'belts') url.searchParams.set('camera', view);
    else if ((!active || view === 'overview') && ['lunar', 'belts'].includes(url.searchParams.get('camera') ?? '')) {
      url.searchParams.delete('camera');
    }
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }

  function enter() {
    if (layers) return;
    layers = createLayers(options);
    const preset = new URL(location.href).searchParams.get('camera');
    restore = options.prepareOverlay(preset === 'lunar');
    setActive(true);
    options.closeMobilePanel();
    aim(preset === 'lunar' || preset === 'belts' ? preset : 'overview');
  }

  function leave() {
    if (!layers) return;
    layers.dispose();
    layers = undefined;
    restore?.();
    restore = undefined;
    setActive(false);
    launch.focus({ preventScroll: true });
  }

  launch.disabled = false;
  launch.addEventListener('click', () => layers ? leave() : enter(), { signal });
  exit.addEventListener('click', leave, { signal });
  byId('overview').addEventListener('click', () => aim('overview'), { signal });
  byId('closeup').addEventListener('click', () => aim('belts'), { signal });
  byId('lunar').addEventListener('click', () => aim('lunar'), { signal });
  toggle.addEventListener('click', () => {
    fieldOn = !fieldOn;
    toggle.setAttribute('aria-pressed', String(fieldOn));
    toggle.textContent = fieldOn ? 'Field on' : 'Field off';
    lines.disabled = clouds.disabled = !fieldOn;
    update();
  }, { signal });
  panel.addEventListener('change', () => {
    const next = selectedTiming();
    if (playback !== next) {
      playback = next;
      syncUrl(true);
    }
    mode = panel.querySelector<HTMLInputElement>('input[name=mag-wind]:checked')!.value as WindMode;
    const choice = panel.querySelector<HTMLInputElement>('input[name=mag-energy]:checked')!.value;
    energy = choice === 'mixed' ? 'mixed' : Number(choice);
    update();
  }, { signal });
  return {
    get active() { return Boolean(layers); },
    hideLabel(node: Object3D) {
      return Boolean(layers?.frame.group.visible &&
        (node === options.earth || (node === options.moon && !marker.hidden)));
    },
    enter,
    leave,
    update,
    dispose() {
      layers?.dispose();
      layers = undefined;
      sidebar.append(panel);
      hud.hidden = true;
      app.classList.remove('magnetosphere-active');
    }
  };
}
