import { Group, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, expect, it, vi } from 'vitest';
import { AU_M, J2000_JD } from '../../../constants';
import { loadFlightView } from './flightView';
import { MarsFlight } from './marsFlight';
import { createPilotLook } from './pilotLook';

afterEach(() => vi.restoreAllMocks());

function changingCourse() {
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3_389_500 },
  ]);
  flight.nudge(0, 0, Math.PI / 2);
  flight.advance(180);
  flight.steer('normal');
  flight.startCourseMatch();
  return flight;
}

it('holds an aft or overhead gaze at the bow while the rolled ship flies a guided turn', async () => {
  const flight = changingCourse();
  const reference = changingCourse();
  const mars = new Group();
  mars.position.set(1.42, -.52, .03);
  const hull = new Group();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: hull } as GLTF);
  const camera = new PerspectiveCamera();
  const canvas = Object.assign(new EventTarget(), { ownerDocument: new EventTarget(), closest: () => null });
  const controller = new AbortController();
  const look = createPilotLook(canvas as unknown as HTMLCanvasElement, controller.signal);
  look.setActive(true);
  const view = await loadFlightView(camera, new OrbitControls(camera), flight.vehicle, look);
  view.update(flight, mars);
  view.select('pilot', flight);

  function frame(seconds: number, sightInHull: Vector3) {
    reference.advance(seconds);
    flight.advance(seconds);
    view.update(flight, mars);

    // The exported hull stands on its stern with the bow along local +Y.
    const eye = hull.localToWorld(new Vector3(0, flight.vehicle.lengthM, 0));
    expect(camera.position.distanceTo(eye) * AU_M).toBeLessThan(.001);
    const sight = sightInHull.clone().applyQuaternion(reference.attitude.orientation);
    expect(camera.getWorldDirection(new Vector3()).distanceTo(sight)).toBeLessThan(1e-9);

    expect(flight.pilot?.active).toBe(true);
    expect(flight.pilot?.goal).toEqual(reference.pilot?.goal);
    expect(flight.aim).toEqual(reference.aim);
    expect(flight.demand).toBe(reference.demand);
    expect(flight.attitude.orientation).toEqual(reference.attitude.orientation);
    expect(flight.position).toEqual(reference.position);
    expect(flight.velocity).toEqual(reference.velocity);
  }

  const aft = new Vector3(0, 0, -1);
  const initialBow = flight.bow.clone();
  const initialPosition = flight.position.clone();
  look.setView(Math.PI, 0);
  frame(1, aft);
  frame(15, aft);
  expect(flight.position.distanceTo(initialPosition)).toBeGreaterThan(1000);
  expect(flight.bow.angleTo(initialBow)).toBeGreaterThan(.01);
  frame(170, aft);
  expect(flight.spentDv).toBeGreaterThan(0);

  look.setView(Math.PI, Math.PI / 2);
  frame(5, new Vector3(0, 1, 0));
  // At the pole the top of the screen faces the bow when pitching up from aft.
  const screenUp = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  expect(screenUp.distanceTo(reference.bow)).toBeLessThan(1e-9);

  look.center();
  frame(1, new Vector3(0, 0, 1));

  controller.abort();
  view.dispose();
});
