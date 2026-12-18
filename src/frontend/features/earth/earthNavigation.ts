import { Object3D, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FreeCamera, CLEARANCE_KM, freePose, type FreeView } from './freeCamera';
import {
  GroundCamera, NO_DATA_FLOOR_KM, TAKE_BACK_KM, TAKE_OVER_KM, floorKm, flushOrbitDamping, localFrame, placeOf,
  poseOf, surfaceHeightKm, vertical, type GroundView, type Mode, type V3,
} from './groundCamera';
import type { HeightSource } from './terrain/heightSource';
import {
  EARTH_RADIUS_KM, dollyAboutEarthHit, dollyDistanceKm, earthLocalKm, earthScaleAtAu,
  earthScaleAtKm, earthWorldAu, sweepEarthZoom, type EarthBlocker, type EarthScale,
} from './earthScale';
import { mountGroundControls, type ZoomAnchor } from './groundControls';
import { directionToFace, faceDirection } from './sim/cubeFaces';
import { WGS84, surfacePoint } from './terrain/shape';
export type { EarthBlocker } from './earthScale';

export type EarthNavigationPose = { mode: 'ground'; view: GroundView } | { mode: 'free'; view: FreeView };
export type EarthCameraMode = Mode | 'free';
export interface EarthTelemetry {
  latitudeDeg: number;
  longitudeDeg: number;
  altitudeKm: number;
  clearanceKm: number;
  spacingKm: number;
  floorKm: number;
}

export interface EarthNavigationOptions {
  camera: PerspectiveCamera;
  controls: OrbitControls;
  canvas: HTMLCanvasElement;
  earth: Object3D;
  heightSource(): HeightSource;
  focused(): boolean;
  following(): boolean;
  available(): boolean;
  depthSafe(): boolean;
  baseRadiusAu(): number;
  pick?(ndcX: number, ndcY: number): Vector3 | null;
  blockers?(scale: EarthScale): readonly EarthBlocker[];
}

export interface EarthNavigation {
  readonly mode: EarthCameraMode;
  readonly telemetry: EarthTelemetry | undefined;
  update(seconds: number): void;
  capturePose(): EarthNavigationPose | undefined;
  restorePose(pose: EarthNavigationPose): void;
  cancelPending(): void;
  release(): void;
  dispose(): void;
}

const EPSILON_AU = 1e-12;
const MEASURE_DISTANCE = 30 * EARTH_RADIUS_KM;
const MAX_TERRAIN_KM = 9; // Upper endpoint of the packed height contract.
const SWEEP_RADIUS = WGS84.equatorialKm + NO_DATA_FLOOR_KM + MAX_TERRAIN_KM + 1;

/** Require full support around the camera, including the other side of each face or layer seam. */
export function localSpacing(source: HeightSource, lat: number, lon: number) {
  if (!source.surfaceSupportReady) return Infinity;
  let worst = source.spacing(lat, lon);
  const { face, s, t } = directionToFace(localFrame(lat, lon).up);
  const nodes = 512;
  const column = Math.floor((s + 0.5) * nodes), row = Math.floor((t + 0.5) * nodes);
  for (let y = row - 1; y <= row + 1; ++y) for (let x = column - 1; x <= column + 1; ++x) {
    const place = placeOf(faceDirection(face, (x + 0.5) / nodes - 0.5, (y + 0.5) / nodes - 0.5));
    worst = Math.max(worst, source.spacing(place.lat, place.lon));
  }
  return worst > 0 ? worst : Infinity;
}

export function flightFloor(spacingKm: number, depthSafe: boolean) {
  return depthSafe && spacingKm > 0 && spacingKm <= 0.92 ? CLEARANCE_KM : NO_DATA_FLOOR_KM;
}

/** Split a large gesture at the same slant distance where a series of small ones would leave ground. */
function ascentRange(view: GroundView, surface: (n: V3) => number) {
  const at = (distanceKm: number) => vertical(poseOf({ ...view, distanceKm }, surface).position).heightKm;
  let low = view.distanceKm, high = 2 * EARTH_RADIUS_KM;
  for (let i = 0; i < 40; ++i) {
    const mid = (low + high) / 2;
    if (at(mid) < TAKE_BACK_KM) low = mid;
    else high = mid;
  }
  return high;
}

// A level-9 node is at least 8 km across. Sampling every 4 km with the neighbouring
// nodes included covers touched spacing boundaries, even for an oblique approach.
export function sweepTerrain(
  start: Vector3, end: Vector3, margin: (p: Vector3) => number,
) {
  const delta = end.clone().sub(start);
  const length = delta.length();
  if (!length) return 1;
  delta.divideScalar(length);
  const closest = -start.dot(delta);
  const halfSq = SWEEP_RADIUS ** 2 - start.lengthSq() + closest ** 2;
  if (halfSq < 0) return 1;
  const first = Math.max(0, closest - Math.sqrt(halfSq));
  const last = Math.min(length, closest + Math.sqrt(halfSq));
  if (last < first) return 1;
  const sample = new Vector3();
  const safe = (at: number) => margin(sample.copy(start).addScaledVector(delta, at)) >= -1e-7;
  const count = Math.max(1, Math.ceil((last - first) / 4));
  let low = first;
  for (let i = 1; i <= count; ++i) {
    let high = first + (last - first) * i / count;
    if (!safe(high)) {
      for (let j = 0; j < 32; ++j) {
        const mid = (low + high) / 2;
        if (safe(mid)) low = mid;
        else high = mid;
      }
      return low / length;
    }
    low = high;
  }
  return 1;
}

export function createEarthNavigation(options: EarthNavigationOptions): EarthNavigation {
  const { camera, canvas, controls, earth } = options;
  const surface = (n: V3) => surfaceHeightKm(options.heightSource(), n, 1, 1, 0);
  const spacing = (lat: number, lon: number) => localSpacing(options.heightSource(), lat, lon);
  const freeFloor = (step: number) => flightFloor(step, options.depthSafe());
  const ground = new GroundCamera(surface, spacing);
  const free = new FreeCamera(surface, spacing, freeFloor);
  let mode: EarthCameraMode = 'orbit';
  let telemetry: EarthTelemetry | undefined;
  let preserveView = false;
  let blockedBy: string | undefined;
  const pending: { steps: number; anchor: ZoomAnchor }[] = [];

  // The tree's visual scale is committed by the host after all input. Build the same
  // transform for each intermediate pose without touching that render snapshot.
  const frame = new Object3D();
  const centre = frame.position;
  const inverse = new Quaternion();
  function readFrame() {
    earth.getWorldPosition(centre);
    earth.getWorldQuaternion(frame.quaternion);
    inverse.copy(frame.quaternion).invert();
    const scale = earthScaleAtAu(camera.position.distanceTo(centre), options.baseRadiusAu());
    setScale(scale);
    return scale;
  }

  function setScale(scale: EarthScale) {
    frame.scale.setScalar(1 / scale.kmPerAu);
    frame.updateMatrixWorld();
  }
  function scaleNow() {
    return earthScaleAtAu(camera.position.distanceTo(centre), options.baseRadiusAu());
  }
  function centred() {
    if (!options.following() || controls.target.distanceTo(centre) > EPSILON_AU) return false;
    const toCentre = centre.clone().sub(camera.position).normalize();
    return camera.getWorldDirection(new Vector3()).dot(toCentre) > 1 - 1e-12;
  }

  function anchor(x: number, y: number): ZoomAnchor | null {
    if (!options.available() || !Number.isFinite(x + y)) return null;
    if (mode !== 'orbit') return 'centre';
    if (!controls.enabled) return null;
    const scale = readFrame();
    if (centred()) return 'centre';
    // The current camera still matches the last packed frame here. Never defer a
    // depth read until after damping, time, scale or another zoom has moved it.
    const point = options.pick?.(x, y);
    return point ? earthLocalKm(point, centre, scale) : null;
  }

  function measure(eye: Vector3, flying: boolean): EarthTelemetry {
    const { n, heightKm } = vertical(eye.toArray());
    const { lat, lon } = placeOf(n);
    const spacingKm = spacing(lat, lon);
    return {
      latitudeDeg: lat, longitudeDeg: lon, altitudeKm: heightKm,
      clearanceKm: heightKm - surface(n), spacingKm,
      floorKm: flying ? freeFloor(spacingKm) : floorKm(spacingKm),
    };
  }

  function place() {
    if (mode === 'orbit') return;
    if (mode === 'ground') {
      setScale(earthScaleAtKm(Math.hypot(...poseOf(ground.view, surface).position), options.baseRadiusAu()));
      ground.place(camera, frame);
    } else {
      // Flight can climb back through the scale transition.
      free.open(free.view);
      const radius = Math.hypot(...freePose(free.view).position);
      setScale(earthScaleAtKm(radius, options.baseRadiusAu()));
      free.place(camera, frame);
    }
    controls.target.copy(centre);
    camera.updateMatrixWorld();
  }

  function takeGround() {
    if (!ground.takeOver(camera, frame, mode === 'orbit' ? controls : undefined)) return false;
    controls.enabled = false;
    mode = 'ground';
    place();
    return true;
  }

  function enterIfCentred() {
    if (mode !== 'orbit' || preserveView || !centred()) return;
    const scale = scaleNow();
    if (scale.distanceKm > WGS84.equatorialKm + TAKE_OVER_KM) return;
    setScale(scale);
    const eye = earthLocalKm(camera.position, centre, scale).applyQuaternion(inverse);
    if (vertical(eye.toArray()).heightKm < TAKE_OVER_KM) takeGround();
  }

  function handBack(hold: boolean) {
    if (mode !== 'orbit') controls.enabled = true;
    mode = 'orbit';
    preserveView = hold;
    ground.held = undefined;
  }

  // An inertial flyby, seek or terrain change can leave even a stationary eye
  // too close. Check the final geodetic normal after all motions, independently
  // of the preceding slant-range solve. A corrected off-axis view keeps its roll.
  function guard(minimumHeight = 0): EarthTelemetry | undefined {
    let scale = scaleNow();
    if (scale.distanceKm > MEASURE_DISTANCE && mode === 'orbit') return undefined;
    const eye = earthLocalKm(camera.position, centre, scale).applyQuaternion(inverse);
    if (eye.lengthSq() < 1) eye.set(0, 0, 1);
    const interior = eye.length() < WGS84.polarKm;
    if (interior) eye.setLength(WGS84.equatorialKm);
    let data = measure(eye, mode === 'free');
    const minimum = Math.max(minimumHeight, data.altitudeKm - data.clearanceKm + data.floorKm);
    if (interior || data.altitudeKm < minimum - 1e-7) {
      const n = localFrame(data.latitudeDeg, data.longitudeDeg).up;
      eye.fromArray(surfacePoint(n, minimum + 1e-6));
      const old = camera.position.clone();
      const wasCentred = centred();
      scale = earthScaleAtKm(eye.length(), options.baseRadiusAu());
      setScale(scale);
      camera.position.copy(eye).applyMatrix4(frame.matrixWorld);
      if (mode === 'free') free.take(camera, frame);
      else if (mode === 'ground') {
        const previous = ground.view;
        // A near-horizon view from the raised eye may no longer intersect the ground.
        if (!ground.takeOver(camera, frame)) {
          ground.open({ ...previous, distanceKm: previous.distanceKm + minimum - data.altitudeKm });
          place();
          return guard();
        }
      } else if (wasCentred) camera.lookAt(centre);
      else controls.target.add(camera.position.clone().sub(old));
      data = measure(eye, mode === 'free');
    }
    return data;
  }

  // Between rendered frames a ground drag or free flight follows the rotating
  // ellipsoid. Sweep the normal along that arc. An AU chord between two spinning
  // Earth poses would run through the planet even for a stationary ground camera.
  function pathFloor(from: EarthTelemetry, to: EarthTelemetry) {
    if (Math.min(from.altitudeKm, to.altitudeKm) > NO_DATA_FLOOR_KM + MAX_TERRAIN_KM + 1) return 0;
    const a = new Vector3(...localFrame(from.latitudeDeg, from.longitudeDeg).up);
    const b = new Vector3(...localFrame(to.latitudeDeg, to.longitudeDeg).up);
    const angle = a.angleTo(b);
    const steps = Math.ceil(angle * WGS84.equatorialKm / 4);
    if (steps <= 1) return 0;
    // Bound worst-case work on enormous drags with the pack's global upper bound.
    // Refocus and history restoration clear telemetry before reaching here.
    if (steps > 512) return NO_DATA_FLOOR_KM + MAX_TERRAIN_KM + 1;
    const axis = new Vector3().crossVectors(a, b).normalize();
    const n = new Vector3();
    let highest = 0;
    for (let i = 1; i < steps; i++) {
      n.copy(a).applyAxisAngle(axis, angle * i / steps);
      const { lat, lon } = placeOf(n.toArray());
      const step = spacing(lat, lon);
      const floor = mode === 'free' ? freeFloor(step) : floorKm(step);
      const top = surface(n.toArray()) + floor;
      if (top > from.altitudeKm + (to.altitudeKm - from.altitudeKm) * i / steps) highest = Math.max(highest, top);
    }
    return highest;
  }

  function orbitDolly(factor: number, at: ZoomAnchor) {
    const base = options.baseRadiusAu();
    const scale = scaleNow();
    const eye = earthLocalKm(camera.position, centre, scale);
    const target = earthLocalKm(controls.target, centre, scale);
    let nextEye: Vector3, nextTarget: Vector3;
    let remainder = 1;
    if (at === 'centre') {
      let radius = dollyDistanceKm(scale.distanceKm, factor);
      if (factor < 1 && radius < WGS84.equatorialKm + TAKE_OVER_KM && centred()) {
        const normal = eye.clone().normalize().applyQuaternion(inverse);
        const test = normal.clone().multiplyScalar(EARTH_RADIUS_KM + TAKE_OVER_KM);
        const crossing = test.length() + TAKE_OVER_KM - vertical(test.toArray()).heightKm - 0.001;
        if (radius < crossing && scale.distanceKm >= crossing) {
          const start = scale.distanceKm >= 2 * EARTH_RADIUS_KM ? scale.distanceKm
            : 2 * Math.sqrt(EARTH_RADIUS_KM * (scale.distanceKm - EARTH_RADIUS_KM));
          remainder = factor * start / (2 * Math.sqrt(EARTH_RADIUS_KM * (crossing - EARTH_RADIUS_KM)));
          radius = crossing;
        }
      }
      nextEye = eye.clone().setLength(radius);
      nextTarget = target;
    } else {
      ({ eyeKm: nextEye, targetKm: nextTarget } = dollyAboutEarthHit(eye, target, at, factor, WGS84.polarKm));
    }

    const stop = options.blockers ? sweepEarthZoom(eye, nextEye, centre, base, options.blockers) : { fraction: 1 };
    const fraction = stop.fraction;
    blockedBy = stop.name;
    if (fraction < 1) {
      nextEye.lerpVectors(eye, nextEye, fraction);
      nextTarget.lerpVectors(target, nextTarget, fraction);
    }
    const safe = sweepTerrain(eye.clone().applyQuaternion(inverse), nextEye.clone().applyQuaternion(inverse), p => {
      const sample = measure(p, false);
      return sample.clearanceKm - sample.floorKm;
    });
    nextEye.lerpVectors(eye, nextEye, safe);
    nextTarget.lerpVectors(target, nextTarget, safe);
    const after = earthScaleAtKm(nextEye.length(), base);
    setScale(after);
    earthWorldAu(nextEye, centre, after, camera.position);
    earthWorldAu(nextTarget, centre, after, controls.target);
    if (camera.position.distanceTo(controls.target) > controls.maxDistance) {
      camera.position.sub(controls.target).setLength(controls.maxDistance).add(controls.target);
    }
    enterIfCentred();
    if (mode === 'ground' && fraction === 1 && safe === 1 && remainder < 1) {
      ground.open({ ...ground.view, distanceKm: ground.view.distanceKm * remainder ** 2 });
      place();
    }
  }

  function zoom(factor: number, at: ZoomAnchor) {
    if (mode === 'orbit') {
      orbitDolly(factor, at);
    } else if (mode === 'ground') {
      const distance = ground.view.distanceKm * factor ** 2;
      const next = { ...ground.view, distanceKm: distance };
      if (factor > 1 && vertical(poseOf(next, surface).position).heightKm > TAKE_BACK_KM) {
        const crossing = ascentRange(ground.view, surface);
        ground.open({ ...next, distanceKm: crossing });
        place();
        handBack(false);
        orbitDolly(Math.sqrt(distance / crossing), 'centre');
      } else {
        ground.open(next);
        place();
      }
    } else {
      free.fly(-100 * Math.log(factor) / Math.log(0.95));
      place();
    }
  }

  function toggleFlight() {
    if (!options.available()) return;
    input.cancel();
    readFrame();
    if (mode === 'free') {
      // Exiting while looking at sky leaves the exact orientation in place
      // until an intentional orbit drag, button or key establishes a new up.
      if (free.view.heightKm >= TAKE_OVER_KM || !options.following() || !takeGround()) handBack(true);
    } else {
      if (mode === 'orbit') flushOrbitDamping(camera, controls);
      free.take(camera, frame);
      controls.enabled = false;
      mode = 'free';
      place();
    }
    canvas.focus({ preventScroll: true });
  }

  const input = mountGroundControls(options, ground, free, {
    mode: () => mode,
    anchor,
    grabPoint: options.pick && ((x, y) => {
      const point = options.pick!(x, y);
      if (!point) return undefined;
      const scale = readFrame();
      return earthLocalKm(point, centre, scale).applyQuaternion(inverse).toArray();
    }),
    zoom(steps, anchor) {
      const adjusted = steps * controls.zoomSpeed;
      if (adjusted !== 0 && Number.isFinite(adjusted)) pending.push({ steps: adjusted, anchor });
    },
    cancelZoom() { pending.length = 0; },
    toggleFlight,
    orbitAction() { preserveView = false; blockedBy = undefined; },
  });

  function display() {
    const t = telemetry;
    const data = canvas.dataset;
    if (data.earthCamera !== mode) data.earthCamera = mode;
    const fields = {
      earthHeightKm: t?.altitudeKm, earthSpacingKm: t?.spacingKm,
      earthClearanceKm: t?.clearanceKm, earthFloorKm: t?.floorKm,
      earthLatitudeDeg: t?.latitudeDeg, earthLongitudeDeg: t?.longitudeDeg,
    };
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) {
        if (key in data) delete data[key];
      } else if (data[key] !== String(value)) data[key] = String(value);
    }
    const available = !!t && (mode !== 'orbit' || options.focused() || options.following());
    let message = '';
    if (blockedBy) message = blockedBy + ' blocks this path. Orbit around it to continue.';
    else if (t && t.clearanceKm <= t.floorKm + 0.001) {
      if (t.floorKm === NO_DATA_FLOOR_KM) message = 'Close terrain unavailable. Minimum clearance is 400 km.';
      else message = t.floorKm === CLEARANCE_KM ? 'Minimum clearance is 100 m above nearby terrain.' :
        'Minimum clearance here is ' + Math.round(t.floorKm) + ' km.';
    }
    if (mode === 'free' && t && t.clearanceKm < floorKm(t.spacingKm)) {
      message += ' Closer than the terrain resolution. Height samples are ' + Math.round(t.spacingKm * 1000) + ' m apart.';
    }
    input.display(available, message.trim());
  }

  function release() {
    input.cancel();
    handBack(false);
    telemetry = undefined;
    blockedBy = undefined;
    display();
  }

  return {
    get mode() { return mode; },
    get telemetry() { return telemetry; },
    update(seconds) {
      if (!options.available()) {
        release();
        controls.update();
        return;
      }
      readFrame();
      const started = mode;
      input.move(seconds);
      if (mode === 'orbit' && !preserveView) {
        // Only lower the old target's minimum for this gesture. The host owns
        // the long-lived limits and the Moon's special minimum on either side.
        const minimum = controls.minDistance;
        try {
          if (pending.length) controls.minDistance = EPSILON_AU;
          controls.update();
        } finally {
          controls.minDistance = minimum;
        }
      } else place();
      guard();
      enterIfCentred();
      for (const intent of pending.splice(0)) {
        if (controls.enableZoom) zoom(0.95 ** Math.max(-500, Math.min(500, intent.steps)), intent.anchor);
      }
      if (mode === 'ground' && ground.heightKm > TAKE_BACK_KM) handBack(false);
      const after = guard();
      const swept = started === mode && mode !== 'orbit' && telemetry && after ? pathFloor(telemetry, after) : 0;
      telemetry = swept ? guard(swept) : after;
      camera.updateMatrixWorld();
      display();
    },
    capturePose() {
      if (mode === 'free') return { mode, view: { ...free.view } };
      if (mode === 'ground') return { mode, view: { ...ground.view } };
      return undefined;
    },
    restorePose(pose) {
      release();
      if (!options.available()) return;
      readFrame();
      mode = pose.mode;
      controls.enabled = false;
      if (pose.mode === 'ground') ground.open(pose.view);
      else free.open(pose.view);
      place();
      telemetry = guard();
      display();
    },
    cancelPending() {
      input.cancel();
      blockedBy = undefined;
      if (mode === 'orbit') flushOrbitDamping(camera, controls);
    },
    release,
    dispose() { release(); input.dispose(); },
  };
}
