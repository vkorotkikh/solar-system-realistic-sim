import { Frustum, Matrix4, Quaternion, Sphere, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AU_KM } from '../../../constants';
import type { CameraPose, SolarCamera } from '../../app/solarCamera';
import type { SimulationState } from '../../app/stateStore';
import { EARTH_RADIUS_KM, earthScaleAtAu } from './earthScale';
import { createEarthPanel } from './earthWorkspace';

export interface EarthViewOptions {
  camera: PerspectiveCamera;
  controls: OrbitControls;
  tree: { group: Object3D };
  solar: Pick<SolarCamera, 'snapshot' | 'place' | 'relinquish'>;
  simState: Pick<SimulationState, 'followBodyId' | 'focusedBodyId'>;
  /** Solar display radius, before the distance-dependent approach transform. */
  baseRadiusAu(): number;
  bodyPosition(id: string): Vector3 | undefined;
}

const EARTH_LAYER = 1;
const PHYSICAL_RADIUS_AU = EARTH_RADIUS_KM / AU_KM;
const MAX_ORBIT_RADII = 30;

/** Camera changes happen at tab boundaries. Solar layers, the clock and the terrain session stay owned by the host. */
export function createEarthViewAdapter(options: EarthViewOptions) {
  const { camera, controls, solar, simState, tree } = options;
  const lastCentre = new Vector3();
  const centre = new Vector3();
  const movement = new Vector3();
  let active = false;
  let solarLayers = 0;
  const addedLayers = new WeakSet<Object3D>();

  function isolate(node: Object3D) {
    if (node.layers.isEnabled(EARTH_LAYER)) return;
    node.layers.enable(EARTH_LAYER);
    addedLayers.add(node);
  }

  function restoreLayers(node: Object3D) {
    if (addedLayers.delete(node)) node.layers.disable(EARTH_LAYER);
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

  function capture() {
    tree.group.getWorldPosition(centre);
    return toBody(solar.snapshot(), AU_KM);
  }

  /** The Solar scene's camera, if it already frames Earth closely enough to carry over. */
  function inView() {
    const pose = solar.snapshot();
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

  function placeEarth(pose?: CameraPose) {
    tree.group.getWorldPosition(lastCentre);
    controls.minDistance = 1e-12;
    controls.maxDistance = MAX_ORBIT_RADII * PHYSICAL_RADIUS_AU;
    if (pose) {
      const turn = tree.group.getWorldQuaternion(new Quaternion());
      const world = (p: Vector3) => p.clone().applyQuaternion(turn).divideScalar(AU_KM).add(lastCentre);
      solar.place({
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

  function enter(resume: CameraPose | undefined, fromSolar: boolean) {
    if (!options.bodyPosition('earth')) throw new Error('Earth is unavailable');
    tree.group.getWorldPosition(centre);
    const local = fromSolar ? inView() ?? resume : resume ?? inView();
    solar.relinquish();
    active = true;
    simState.focusedBodyId = simState.followBodyId = 'earth';
    solarLayers = camera.layers.mask;
    camera.layers.set(EARTH_LAYER);
    placeEarth(local);
    tree.group.traverse(isolate);
  }

  /** The Solar camera restores its own pose next. */
  function leave() {
    if (!active) return;
    active = false;
    tree.group.traverse(restoreLayers);
    camera.layers.mask = solarLayers;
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
    get active() { return active; },
    capture, enter, leave, follow,
    reset() { solar.relinquish(); placeEarth(); },
    update() { tree.group.traverse(isolate); },
  };
}

export function createEarthView(options: EarthViewOptions & { canvas: HTMLCanvasElement }) {
  const adapter = createEarthViewAdapter(options);
  const { dispose, ...panel } = createEarthPanel(options.canvas, adapter.reset);
  return {
    ...panel,
    get active() { return adapter.active; },
    capture: adapter.capture,
    enter: adapter.enter,
    leave: adapter.leave,
    follow() { if (adapter.active) adapter.follow(); },
    update() { if (adapter.active) adapter.update(); },
    dispose() {
      dispose();
      adapter.leave();
    },
  };
}
