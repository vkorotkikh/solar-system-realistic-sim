import { Vector3, type PerspectiveCamera, type Quaternion } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { EarthNavigation, EarthNavigationPose } from '../features/earth/earthNavigation';
import type { SimulationState } from './stateStore';

type CameraMode = 'focus' | 'follow' | 'free';

export interface SolarCameraOptions {
  camera: PerspectiveCamera;
  controls: OrbitControls;
  canvas: HTMLCanvasElement;
  /** Absent with the legacy globe, which has no ground or free camera. */
  navigation?: Pick<EarthNavigation, 'release' | 'capturePose' | 'restorePose'>;
  simState: Pick<SimulationState, 'followBodyId' | 'focusedBodyId'>;
  bodyPosition(id: string): Vector3 | undefined;
  updateCameraMode(mode: CameraMode, id: string): void;
  /** Before the pose is saved: lets a temporary camera owner, such as a satellite close-up, let go first. */
  releaseCamera?(): void;
}

export interface CameraPose {
  eye: Vector3;
  target: Vector3;
  up: Vector3;
  rotation: Quaternion;
  zoom: number;
  fov: number;
  navigation?: EarthNavigationPose;
}

export interface SolarPose extends CameraPose {
  minDistance: number;
  maxDistance: number;
  focused: string;
  following: string | null;
  followCentre?: Vector3;
  mode: CameraMode;
  selection?: string;
}

/** The Solar System view's hold on the shared camera, lent to the other views and restored on return. */
export function createSolarCamera(options: SolarCameraOptions) {
  const { camera, controls, navigation, canvas, simState } = options;
  const doc = canvas.ownerDocument;
  const selected = doc.getElementById('body-list') as HTMLSelectElement | null;
  const focusStatus = doc.getElementById('status-focus');

  function snapshot(): CameraPose {
    return {
      eye: camera.position.clone(),
      target: controls.target.clone(),
      up: camera.up.clone(),
      rotation: camera.quaternion.clone(),
      zoom: camera.zoom,
      fov: camera.fov,
      navigation: navigation?.capturePose(),
    };
  }

  function capture(): SolarPose {
    options.releaseCamera?.();
    const mode = focusStatus?.dataset.cameraMode;
    return {
      ...snapshot(),
      minDistance: controls.minDistance,
      maxDistance: controls.maxDistance,
      focused: simState.focusedBodyId,
      following: simState.followBodyId,
      followCentre: simState.followBodyId ? options.bodyPosition(simState.followBodyId)?.clone() : undefined,
      mode: simState.followBodyId ? 'follow' : mode === 'free' ? 'free' : 'focus',
      selection: selected?.value,
    };
  }

  function place(pose: CameraPose) {
    controls.target.copy(pose.target);
    camera.position.copy(pose.eye);
    camera.up.copy(pose.up);
    camera.quaternion.copy(pose.rotation);
    camera.zoom = pose.zoom;
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    if (pose.navigation) navigation?.restorePose(pose.navigation);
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
    navigation?.release();
    // One undamped update spends OrbitControls' residual deltas before replacing the pose.
    const damping = controls.enableDamping;
    try {
      controls.enableDamping = false;
      controls.update();
    } finally {
      controls.enableDamping = damping;
    }
  }

  function enter(resume?: SolarPose) {
    if (!resume) return;
    relinquish();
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
  }

  return { snapshot, capture, place, relinquish, enter, dispose: () => life.abort() };
}

export type SolarCamera = ReturnType<typeof createSolarCamera>;
