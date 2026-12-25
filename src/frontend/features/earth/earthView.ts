import { Frustum, Matrix4, Quaternion, Sphere, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AU_KM } from '../../../constants';
import type { SimulationState } from '../../app/stateStore';
import type { EarthNavigation, EarthNavigationPose } from './earthNavigation';
import { EARTH_RADIUS_KM, earthScaleAtAu } from './earthScale';
import { createEarthWorkspace } from './earthWorkspace';

type CameraMode = 'focus' | 'follow' | 'free';

export interface EarthViewOptions {
  camera: PerspectiveCamera;
  controls: OrbitControls;
  canvas: HTMLCanvasElement;
  tree: { group: Object3D };
  navigation: Pick<EarthNavigation, 'release' | 'capturePose' | 'restorePose'>;
  simState: Pick<SimulationState, 'followBodyId' | 'focusedBodyId'>;
  /** Solar display radius, before the distance-dependent approach transform. */
  baseRadiusAu(): number;
  bodyPosition(id: string): Vector3 | undefined;
  updateCameraMode(mode: CameraMode, id: string): void;
  /** Before the outside view's pose is saved: lets a temporary camera owner, such as a satellite close-up, let go first. */
  releaseCamera?(): void;
}

interface CameraPose {
  eye: Vector3;
  target: Vector3;
  up: Vector3;
  rotation: Quaternion;
  zoom: number;
  fov: number;
  navigation?: EarthNavigationPose;
}

interface SolarPose extends CameraPose {
  minDistance: number;
  maxDistance: number;
  focused: string;
  following: string | null;
  followCentre?: Vector3;
  mode: CameraMode;
  selection?: string;
  layers: number;
}

const EARTH_LAYER = 1;
const PHYSICAL_RADIUS_AU = EARTH_RADIUS_KM / AU_KM;
const MAX_ORBIT_RADII = 30;

/** Camera changes happen at tab boundaries. Solar layers, the clock and the terrain session stay owned by the host. */
export function createEarthViewAdapter(options: EarthViewOptions) {
  const { camera, controls, navigation, canvas, simState, tree } = options;
  const doc = canvas.ownerDocument;
  const selected = doc.getElementById('body-list') as HTMLSelectElement | null;
  const focusStatus = doc.getElementById('status-focus');
  const lastCentre = new Vector3();
  const centre = new Vector3();
  const movement = new Vector3();
  let saved: SolarPose | undefined;
  const addedLayers = new WeakSet<Object3D>();

  function isolate(node: Object3D) {
    if (node.layers.isEnabled(EARTH_LAYER)) return;
    node.layers.enable(EARTH_LAYER);
    addedLayers.add(node);
  }

  function restoreLayers(node: Object3D) {
    if (addedLayers.delete(node)) node.layers.disable(EARTH_LAYER);
  }

  function capture() {
    return {
      eye: camera.position.clone(),
      target: controls.target.clone(),
      up: camera.up.clone(),
      rotation: camera.quaternion.clone(),
      zoom: camera.zoom,
      fov: camera.fov,
      navigation: navigation.capturePose(),
    };
  }

  function captureSolar(): SolarPose {
    options.releaseCamera?.();
    const mode = focusStatus?.dataset.cameraMode;
    saved = {
      ...capture(),
      minDistance: controls.minDistance,
      maxDistance: controls.maxDistance,
      layers: camera.layers.mask,
      focused: simState.focusedBodyId,
      following: simState.followBodyId,
      followCentre: simState.followBodyId ? options.bodyPosition(simState.followBodyId)?.clone() : undefined,
      mode: simState.followBodyId ? 'follow' : mode === 'free' ? 'free' : 'focus',
      selection: selected?.value,
    };
    return saved;
  }

  function toBody(pose: CameraPose, kmPerAu: number): CameraPose {
    const inverse = tree.group.getWorldQuaternion(new Quaternion()).invert();
    const local = (p: Vector3) => p.clone().sub(centre).multiplyScalar(kmPerAu).applyQuaternion(inverse);
    return {
      ...pose,
      eye: local(pose.eye), target: local(pose.target),
      up: pose.up.clone().applyQuaternion(inverse),
      rotation: pose.rotation.clone().premultiply(inverse),
    };
  }

  function captureEarth() {
    tree.group.getWorldPosition(centre);
    return toBody(capture(), AU_KM);
  }

  function inView(pose: CameraPose) {
    const scale = earthScaleAtAu(centre.distanceTo(pose.eye), options.baseRadiusAu());
    if (!pose.navigation) {
      if (scale.distanceKm > MAX_ORBIT_RADII * EARTH_RADIUS_KM) return;
      camera.updateMatrixWorld();
      const projection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const visible = new Frustum().setFromProjectionMatrix(projection).intersectsSphere(new Sphere(centre, scale.radiusAu));
      if (!visible) return;
    }
    return toBody(pose, scale.kmPerAu);
  }

  function place(pose: CameraPose) {
    controls.target.copy(pose.target);
    camera.position.copy(pose.eye);
    camera.up.copy(pose.up);
    camera.quaternion.copy(pose.rotation);
    camera.zoom = pose.zoom;
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    if (pose.navigation) navigation.restorePose(pose.navigation);
    camera.updateMatrixWorld();
  }

  function placeEarth(pose?: CameraPose) {
    tree.group.getWorldPosition(lastCentre);
    controls.minDistance = 1e-12;
    controls.maxDistance = MAX_ORBIT_RADII * PHYSICAL_RADIUS_AU;
    if (pose) {
      const turn = tree.group.getWorldQuaternion(new Quaternion());
      const world = (p: Vector3) => p.clone().applyQuaternion(turn).divideScalar(AU_KM).add(lastCentre);
      place({
        ...pose,
        eye: world(pose.eye), target: world(pose.target),
        up: pose.up.clone().applyQuaternion(turn),
        rotation: pose.rotation.clone().premultiply(turn),
      });
      return;
    }
    // Keep the entire daylight hemisphere in frame, including on portrait screens.
    const sun = options.bodyPosition('sun') ?? new Vector3();
    const light = sun.clone().sub(lastCentre).normalize();
    if (!light.lengthSq()) light.set(1, 0, 0);
    const halfFov = camera.getEffectiveFOV() * Math.PI / 360;
    const halfAngle = Math.atan(Math.tan(halfFov) * Math.min(camera.aspect, 1));
    const distance = Math.min(controls.maxDistance, PHYSICAL_RADIUS_AU * 1.15 / Math.sin(halfAngle));
    controls.target.copy(lastCentre);
    camera.position.copy(lastCentre).addScaledVector(light, distance);
    camera.up.set(0, 0, 1);
    camera.lookAt(lastCentre);
    camera.updateMatrixWorld();
  }

  // A pointer reaching OrbitControls is tracked until pointerup on the document.
  // A tab change can also arrive through Back while the pointer is still down.
  const pointers = new Set<number>();
  const life = new AbortController();
  const { signal } = life;
  canvas.addEventListener('pointerdown', event => {
    if (controls.enabled) pointers.add(event.pointerId);
  }, { signal });
  for (const event of ['pointerup', 'pointercancel'] as const) {
    doc.addEventListener(event, e => pointers.delete(e.pointerId), { signal, capture: true });
  }

  function relinquish() {
    for (const pointerId of pointers) canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId, bubbles: true }));
    pointers.clear();
    navigation.release();
    // One undamped update spends OrbitControls' residual deltas before replacing the pose.
    const damping = controls.enableDamping;
    try {
      controls.enableDamping = false;
      controls.update();
    } finally {
      controls.enableDamping = damping;
    }
  }

  function enter(resume: CameraPose | undefined, fromHistory: boolean) {
    if (!saved || !options.bodyPosition('earth')) throw new Error('Earth is unavailable');
    tree.group.getWorldPosition(centre);
    const local = fromHistory && resume ? resume : inView(saved) ?? resume;
    relinquish();
    // release() returns a near-camera override to the host's actual minimum.
    saved.minDistance = controls.minDistance;
    simState.focusedBodyId = simState.followBodyId = 'earth';
    camera.layers.set(EARTH_LAYER);
    placeEarth(local);
    tree.group.traverse(isolate);
  }

  function leave(resume = saved) {
    if (!resume) return;
    relinquish();
    tree.group.traverse(restoreLayers);
    camera.layers.mask = resume.layers;
    controls.minDistance = resume.minDistance;
    controls.maxDistance = resume.maxDistance;
    simState.focusedBodyId = resume.focused;
    const current = options.bodyPosition(resume.following ?? resume.focused);
    simState.followBodyId = current ? resume.following : null;
    // The previous target may be panned away from the body centre.
    const offset = current && resume.followCentre ? current.clone().sub(resume.followCentre) : new Vector3();
    place({
      ...resume,
      eye: resume.eye.clone().add(offset),
      target: resume.target.clone().add(offset),
      navigation: current ? resume.navigation : undefined,
    });
    if (selected && resume.selection && selected.value !== resume.selection &&
        [...selected.options].some(option => option.value === resume.selection)) {
      selected.value = resume.selection;
      selected.dispatchEvent(new Event('change', { bubbles: true }));
    }
    options.updateCameraMode(current ? resume.mode : 'free', resume.focused);
    if (!current) {
      const message = doc.querySelector('.workspace-message');
      if (message) message.textContent = 'The previous body is unavailable at this date. Free camera is active.';
    }
    saved = undefined;
  }

  function follow() {
    // Retain off-axis targets as well as centred orbits while time advances.
    tree.group.getWorldPosition(centre);
    movement.subVectors(centre, lastCentre);
    camera.position.add(movement);
    controls.target.add(movement);
    lastCentre.copy(centre);
  }

  return {
    capture: captureEarth, captureSolar, enter, leave, follow,
    reset() { relinquish(); placeEarth(); },
    update() { tree.group.traverse(isolate); },
    dispose() {
      life.abort();
      if (saved) leave();
    },
  };
}

export function createEarthView(options: EarthViewOptions) {
  const adapter = createEarthViewAdapter(options);
  const workspace = createEarthWorkspace({ canvas: options.canvas, ...adapter });
  return {
    get active() { return workspace.active; },
    get generation() { return workspace.generation; },
    start: workspace.start,
    follow() { if (workspace.active) adapter.follow(); },
    update() { if (workspace.active) adapter.update(); },
    dispose() {
      workspace.dispose();
      adapter.dispose();
    },
  };
}
