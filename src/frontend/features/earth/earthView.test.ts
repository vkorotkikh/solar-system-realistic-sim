import { Group, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { describe, expect, it, vi } from 'vitest';
import { AU_KM } from '../../../constants';
import { createSolarCamera } from '../../app/solarCamera';
import { EARTH_RADIUS_KM as R, earthScaleAtKm } from './earthScale';
import type { EarthNavigationPose } from './earthNavigation';
import { createEarthViewAdapter } from './earthView';

function setup(base = 0.03352) {
  const group = new Group();
  group.position.set(-0.56, 0.87, 0.09);
  group.rotation.set(0.3, 0.8, -1.2);
  const mars = new Vector3(1.2, 1.6, 0);
  const bodies = new Map([['sun', new Vector3()], ['earth', group.position], ['mars', mars]]);
  const camera = new PerspectiveCamera(58, 1, 1e-10, 200);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  controls.enableDamping = true;
  controls.minDistance = 0.002;
  controls.maxDistance = 200;
  controls.target.copy(mars);
  camera.position.copy(mars).add(new Vector3(1, 1, 0));
  controls.update();
  const mode = { dataset: { cameraMode: 'follow' } };
  const message = { textContent: '' };
  const ownerDocument = Object.assign(new EventTarget(), {
    getElementById: (id: string) => id === 'status-focus' ? mode : null,
    querySelector: () => message,
  });
  const canvas = Object.assign(new EventTarget(), { ownerDocument }) as unknown as HTMLCanvasElement;
  const navigation = {
    capturePose: vi.fn<() => EarthNavigationPose | undefined>(), release: vi.fn(), restorePose: vi.fn(),
  };
  const simState = { focusedBodyId: 'mars', followBodyId: 'mars' as string | null, julianDate: 2_451_545, paused: false };
  const updateCameraMode = vi.fn();
  const releaseCamera = vi.fn();
  const bodyPosition = (id: string) => bodies.get(id);
  const solar = createSolarCamera({ camera, controls, canvas, navigation, simState, updateCameraMode, releaseCamera, bodyPosition });
  const earth = createEarthViewAdapter({
    camera, controls, tree: { group }, solar, simState, baseRadiusAu: () => base, bodyPosition,
  });
  // The two steps that the shared navigation takes for each press on a tab.
  let pose: ReturnType<typeof solar.capture>;
  const adapter = {
    ...earth,
    open(resume?: ReturnType<typeof earth.capture>, fromSolar = true) {
      pose = solar.capture();
      earth.enter(resume, fromSolar);
    },
    close() {
      earth.leave();
      solar.enter(pose);
    },
  };
  return { camera, controls, group, bodies, mode, mars, simState, adapter, navigation, updateCameraMode, releaseCamera, message };
}

describe('Earth view handoff', () => {
  it('frames the day side, follows the moving Earth and restores Follow at the current time', () => {
    const { camera, controls, group, mars, simState, adapter, updateCameraMode } = setup();
    const before = camera.position.clone().sub(mars);
    adapter.open();
    expect(simState.followBodyId).toBe('earth');
    expect(controls.target).toEqual(group.position);
    const bearing = camera.position.clone().sub(group.position);
    expect(bearing.length() * AU_KM).toBeGreaterThan(2 * R);
    expect(bearing.clone().normalize().dot(group.position.clone().negate().normalize())).toBeCloseTo(1, 12);
    simState.julianDate += 120;
    simState.paused = true;
    group.position.addScalar(-0.75);
    mars.addScalar(0.6);
    adapter.follow();
    expect(camera.position.clone().sub(group.position).distanceTo(bearing)).toBeLessThan(1e-14);
    adapter.close();
    expect(simState).toMatchObject({ focusedBodyId: 'mars', followBodyId: 'mars', julianDate: 2_451_665, paused: true });
    expect(updateCameraMode).toHaveBeenLastCalledWith('follow', 'mars');
    expect(controls.target.distanceTo(mars)).toBeLessThan(1e-14);
    expect(camera.position.clone().sub(mars).distanceTo(before)).toBeLessThan(1e-14);
    expect([controls.minDistance, controls.maxDistance, controls.enableDamping]).toEqual([0.002, 200, true]);
  });

  it('lets a satellite close-up go before it saves the Solar camera', () => {
    const { controls, mode, simState, adapter, updateCameraMode, releaseCamera } = setup();
    controls.minDistance = 1e-10;
    simState.followBodyId = null;
    releaseCamera.mockImplementation(() => { mode.dataset.cameraMode = 'free'; controls.minDistance = 0.002; });
    adapter.open();
    adapter.close();
    expect(releaseCamera).toHaveBeenCalledOnce();
    expect(updateCameraMode).toHaveBeenLastCalledWith('free', 'mars');
    expect(controls.minDistance).toBe(0.002);
  });

  it('retains a panned Follow target when the body moves during Earth inspection', () => {
    const { camera, controls, mars, adapter } = setup();
    const pan = new Vector3(0.02, -0.01, 0.003);
    controls.target.add(pan);
    camera.position.add(pan);
    const eye = camera.position.clone().sub(mars);
    adapter.open();
    mars.addScalar(-0.4);
    adapter.close();
    expect(controls.target.clone().sub(mars).distanceTo(pan)).toBeLessThan(1e-14);
    expect(camera.position.clone().sub(mars).distanceTo(eye)).toBeLessThan(1e-14);
  });

  it.each([0.03352, R / AU_KM])('keeps local eye, off-axis target, rotation and FOV from a %d AU globe', base => {
    const { camera, controls, group, adapter } = setup(base);
    const offset = earthScaleAtKm(6 * R, base);
    camera.position.copy(group.position).add(new Vector3(1, -1, 2).setLength(offset.distanceAu));
    controls.target.copy(group.position).add(new Vector3(100, 150, 0).divideScalar(offset.kmPerAu));
    camera.fov = 50;
    camera.updateProjectionMatrix();
    camera.lookAt(controls.target);
    const eye = camera.position.clone().sub(group.position).multiplyScalar(offset.kmPerAu);
    const rotation = camera.quaternion.clone();
    adapter.open();
    expect(camera.position.clone().sub(group.position).multiplyScalar(AU_KM).distanceTo(eye)).toBeLessThan(1e-6);
    expect(controls.target.clone().sub(group.position).multiplyScalar(AU_KM).distanceTo(new Vector3(100, 150, 0))).toBeLessThan(1e-6);
    expect(Math.abs(rotation.dot(camera.quaternion))).toBeCloseTo(1, 14);
    expect(camera.fov).toBe(50);
    const pose = adapter.capture();
    adapter.close();
    group.rotateY(0.75);
    group.position.addScalar(0.1);
    adapter.open(pose, false);
    const local = camera.position.clone().sub(group.position).multiplyScalar(AU_KM)
      .applyQuaternion(group.getWorldQuaternion(new Quaternion()).invert());
    expect(local.distanceTo(pose.eye)).toBeLessThan(1e-6);
  });

  it('delegates ground and flight anchors to the navigation safety guard, including on return', () => {
    const { navigation, adapter } = setup();
    const pose: EarthNavigationPose = { mode: 'free', view: {
      lat: -38, lon: 14, heading: 42, pitch: 23, roll: 4, heightKm: 60,
    } };
    navigation.capturePose.mockReturnValue(pose);
    adapter.open();
    expect(navigation.restorePose).toHaveBeenCalledWith(pose);
    adapter.reset();
    adapter.close();
    expect(navigation.restorePose).toHaveBeenCalledTimes(2);
    expect(navigation.restorePose).toHaveBeenLastCalledWith(pose);
  });

  it('isolates late Earth draws without flipping satellite, label or route visibility', () => {
    const { group, camera, adapter } = setup();
    const surface = new Group(), satellite = new Group(), cloud = new Group();
    group.add(surface);
    camera.layers.enable(3);
    const initial = camera.layers.mask;
    adapter.open();
    expect(surface.layers.test(camera.layers)).toBe(true);
    expect(satellite.layers.test(camera.layers)).toBe(false);
    expect(satellite.visible).toBe(true);
    group.add(cloud);
    adapter.update();
    expect(cloud.layers.test(camera.layers)).toBe(true);
    adapter.leave();
    expect(camera.layers.mask).toBe(initial);
    expect(cloud.layers.mask).toBe(1);
    expect(surface.layers.mask).toBe(1);
  });

  it.each(['free', 'focus'])('preserves the absolute camera for %s and falls back if the body disappeared', mode => {
    const { adapter, camera, controls, mars, simState, bodies, updateCameraMode, mode: status, message } = setup();
    simState.followBodyId = null;
    status.dataset.cameraMode = mode;
    const eye = camera.position.clone(), target = controls.target.clone();
    adapter.open();
    mars.addScalar(0.42);
    adapter.close();
    expect(updateCameraMode).toHaveBeenLastCalledWith(mode, 'mars');
    expect(camera.position).toEqual(eye);
    expect(controls.target).toEqual(target);
    adapter.open();
    bodies.delete('mars');
    adapter.close();
    expect(updateCameraMode).toHaveBeenLastCalledWith('free', 'mars');
    expect(message.textContent).toMatch(/unavailable/);
  });
});
