import { type Object3D, type PerspectiveCamera, Vector3 } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createBeltLayer } from './belts';
import { magnetopause } from './boundary';
import { createMagneticFrame } from './frame';
import { createFieldLayer } from './fieldLayer';
import { createProtonLayer } from './protonLayer';
import { resolveWind, type WindMode } from './windDriver';
import { createWindLayer } from './windLayer';
import './magnetosphere.css';

interface Options {
  app: HTMLElement;
  earth: Object3D;
  globe: Object3D;
  sun: Object3D;
  radiusAu: number;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  getSpeed: () => number | null;
  followEarth: () => () => void;
  closeMobilePanel: () => void;
  signal: AbortSignal;
}

function createLayers({ earth, globe, sun, radiusAu }: Options) {
  const frame = createMagneticFrame(earth, globe, sun, radiusAu);
  const field = createFieldLayer();
  const belts = createBeltLayer();
  const flow = createWindLayer();
  const protons = createProtonLayer();
  const layers = [field, belts, flow, protons];
  for (const layer of layers) frame.group.add(layer.group);
  earth.add(frame.group);
  return {
    frame, field, belts, flow, protons,
    dispose() {
      frame.group.removeFromParent();
      for (const layer of layers) layer.dispose();
    }
  };
}

export function createMagnetosphere(options: Options) {
  const { app, camera, controls, signal, radiusAu } = options;
  // The two views share a sidebar. Only mount the inspector while in Earth
  // mode, keeping its controls and selections together between visits.
  const sidebar = app.querySelector<HTMLTemplateElement>('#mag-sidebar')!.content;
  const byId = (id: string) => sidebar.getElementById('mag-' + id) ?? app.querySelector<HTMLElement>('#mag-' + id)!;
  const input = (id: string) => byId(id) as HTMLInputElement;
  const launch = byId('open') as HTMLButtonElement;
  const exit = byId('exit');
  const toggle = byId('field');
  const panel = byId('panel');
  const hud = byId('hud');
  const lines = input('lines'), clouds = input('belts'), wind = input('flow'), traces = input('traces');
  const measurements = {
    pressure: byId('pressure'), nose: byId('nose'), hits: byId('hits'), limit: byId('limit'),
    speed: byId('speed'), density: byId('density'), bz: byId('bz'), source: byId('source')
  };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let layers: ReturnType<typeof createLayers> | undefined;
  let restore: (() => void) | undefined;
  let fieldOn = true;
  let motionSec = 0;
  let mode: WindMode = 'model';
  let energy = 100;

  function show(element: HTMLElement, text: string) {
    if (element.textContent !== text) element.textContent = text;
  }

  function update(deltaSeconds: number) {
    if (!layers) return;
    const { frame, field, belts, flow, protons } = layers;
    frame.group.visible = frame.align();
    if (!frame.group.visible) return;
    if (!reduceMotion.matches) motionSec += deltaSeconds;
    const upstream = resolveWind(mode, mode === 'model' ? options.getSpeed() : null);
    const boundary = magnetopause(upstream);
    field.group.visible = fieldOn && lines.checked;
    belts.group.visible = fieldOn && clouds.checked;
    flow.group.visible = wind.checked;
    protons.group.visible = traces.checked;
    if (field.group.visible) field.update(frame.north, boundary);
    if (belts.group.visible) belts.update(frame.north, boundary, motionSec);
    if (flow.group.visible) flow.update(upstream, boundary, motionSec, fieldOn);
    // Hiding the tracks only changes the display. Keep the crossing count current.
    protons.update(frame.north, boundary, motionSec, fieldOn, energy);
    const { atmosphere, total, limit } = protons.counts;
    show(measurements.pressure, boundary.pressureNPa.toFixed(2) + ' nPa');
    show(measurements.nose, fieldOn ? boundary.noseRe.toFixed(2) + ' Rₑ' : 'No field');
    show(measurements.hits, atmosphere + ' / ' + total);
    show(measurements.limit, limit ? limit + ' unresolved at integration limit' : '');
    show(measurements.source, upstream.source);
    show(measurements.speed, Math.round(upstream.speedKmS) + ' km/s');
    show(measurements.density, upstream.densityCm3 + ' cm⁻³');
    show(measurements.bz, upstream.bzNt + ' nT');
  }

  function aim(close: boolean) {
    if (!layers) return;
    // Look across the solar wind with the dayside slightly in view. The
    // camera is free to orbit after the snap, including around the poles.
    const { group } = layers.frame;
    group.getWorldPosition(controls.target);
    const direction = close ? new Vector3(0.46, 1, 0.3) : new Vector3(0.15, 1, 0.09);
    direction.transformDirection(group.matrixWorld);
    const height = close ? Math.max(12, 16 / camera.aspect) : Math.max(35, 48 / camera.aspect);
    const distance = height * radiusAu / (2 * Math.tan(camera.fov * Math.PI / 360));
    camera.position.copy(controls.target).addScaledVector(direction, distance);
    controls.update();
  }

  function setActive(active: boolean) {
    app.classList.toggle('magnetosphere-active', active);
    if (active) launch.after(panel);
    else sidebar.append(panel);
    hud.hidden = !active;
    launch.parentElement!.scrollTop = 0;
    const url = new URL(location.href);
    if (active && !url.searchParams.has('view')) url.searchParams.set('view', 'magnetosphere');
    if (!active && url.searchParams.get('view') === 'magnetosphere') url.searchParams.delete('view');
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }

  function enter() {
    if (layers) return;
    layers = createLayers(options);
    const from = { position: camera.position.clone(), target: controls.target.clone(), fov: camera.fov,
      minDistance: controls.minDistance, maxDistance: controls.maxDistance };
    const restoreSettings = options.followEarth();
    restore = () => {
      restoreSettings();
      controls.minDistance = from.minDistance;
      controls.maxDistance = from.maxDistance;
      controls.target.copy(from.target);
      camera.position.copy(from.position);
      camera.fov = from.fov;
      camera.updateProjectionMatrix();
      controls.update();
    };
    controls.minDistance = 1.1 * radiusAu;
    controls.maxDistance = 500 * radiusAu;
    camera.fov = 35;
    camera.updateProjectionMatrix();
    setActive(true);
    if (document.activeElement === launch) exit.focus({ preventScroll: true });
    options.closeMobilePanel();
    update(0);
    aim(false);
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
  launch.addEventListener('click', enter, { signal });
  exit.addEventListener('click', leave, { signal });
  byId('overview').addEventListener('click', () => aim(false), { signal });
  byId('closeup').addEventListener('click', () => aim(true), { signal });
  toggle.addEventListener('click', () => {
    fieldOn = !fieldOn;
    toggle.setAttribute('aria-pressed', String(fieldOn));
    toggle.textContent = fieldOn ? 'Field on' : 'Field off';
    lines.disabled = clouds.disabled = !fieldOn;
    update(0);
  }, { signal });
  panel.addEventListener('change', () => {
    mode = panel.querySelector<HTMLInputElement>('input[name=mag-wind]:checked')!.value as WindMode;
    energy = Number(panel.querySelector<HTMLInputElement>('input[name=mag-energy]:checked')!.value);
    update(0);
  }, { signal });
  return {
    get active() { return Boolean(layers); },
    enter,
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
