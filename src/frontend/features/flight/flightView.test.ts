/// <reference types="node" />
import { readFileSync } from 'node:fs';
import {
  Box3, Euler, Frustum, Group, Line, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Sphere, Vector3,
  type BufferGeometry, type ShaderMaterial, type WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, expect, it, vi } from 'vitest';
import { AU_KM, AU_M, DAY_SECONDS, J2000_JD } from '../../../constants';
import { applyCameraAction } from '../../app/viewportCameraController';
import { createEarthDepth } from '../earth/earthDepth';
import { EARTH_RADIUS_KM, earthScaleAtAu } from '../earth/earthScale';
import { KITE } from './bayDynamics';
import { predictCourse } from './flightCourse';
import { loadFlightView } from './flightView';
import { MarsFlight } from './marsFlight';
import { massProperties } from './massProperties';
import { pilotHoloDrive } from './pilotHoloDrive';
import { pilotHoloModel } from './pilotHoloModel';
import { projectPilotHolo } from './pilotHoloProjection';
import { arsia, ascraeus, kite, pavonis, scirocco } from './vehicles';

afterEach(() => vi.restoreAllMocks());

const pavonisFile = 'battlecruiser-precursor/pavonis.glb';
const hyperionFile = 'battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb';

function exportedModel(file: string) {
  const bytes = readFileSync(new URL('../../../../backend/shipyard/Martian/' + file, import.meta.url));
  const loader = new GLTFLoader();
  if (file === hyperionFile) loader.register(parser => ({
    name: 'skip-images',
    loadMaterial: async i => new MeshStandardMaterial({ name: parser.json.materials[i].name }),
  }));
  return loader.parseAsync(Uint8Array.from(bytes).buffer, '');
}

it('aligns the centered pilot hologram with Hyperion’s numbered Aft view engines through a roll', async () => {
  const model = await exportedModel(hyperionFile);
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
  const camera = new PerspectiveCamera();
  camera.up.set(0, 0, 1);
  const view = await loadFlightView(camera, new OrbitControls(camera));
  const mars = { name: 'Mars', centre: new Vector3(), velocity: new Vector3(), mu: 4.28284e13, radius: 3389500 };
  const flight = new MarsFlight(J2000_JD, () => [mars]);
  const { points, faces } = pilotHoloModel(flight.vehicle);
  const mouths = faces.filter(face => face.tone === 'drive').map(({ indices }) =>
    indices.reduce((sum, i) => sum.add(points[i]), new Vector3()).divideScalar(indices.length));
  expect(mouths).toHaveLength(4);

  for (const roll of [0, 19, 26, -75]) {
    flight.nudge(0, 0, roll * Math.PI / 180);
    flight.advance(180);
    view.update(flight, new Group());
    view.select('pilot', flight);
    const { attitude } = projectPilotHolo(flight, camera, mars);
    // Compare in camera metres at the same tick, before perspective or HUD scaling.
    view.select('aft', flight);
    const centre = model.scene.parent!.getWorldPosition(new Vector3());
    const toAft = camera.quaternion.clone().invert();
    mouths.forEach((mouth, i) => {
      const bell = model.scene.getObjectByName('bell-' + (i + 1))!.getWorldPosition(new Vector3());
      const actual = bell.sub(centre).multiplyScalar(AU_M).applyQuaternion(toAft);
      expect(mouth.clone().applyQuaternion(attitude).distanceTo(actual)).toBeLessThan(.001);
    });
  }
  view.dispose();
});

function platedDrive(scene: Group) {
  const drive = scene.getObjectByName('Drive_1')!;
  const finish = (name: string) => (drive.children.find(part => part instanceof Mesh && part.material.name === name) as Mesh).material as MeshStandardMaterial;
  const plate = finish('plate');
  expect(plate.normalMap).toBeTruthy();
  return { ion: finish('ion'), release: vi.spyOn(plate.normalMap!, 'dispose') };
}

const kiteFile = 'battlecruiser-heavy-v3/models/kite-corvette.glb';
const otherHulls = [
  { vehicle: pavonis, file: pavonisFile, glareScale: 1 },
  { vehicle: ascraeus, file: 'battlecruiser-precursor/ascraeus.glb', glareScale: 1 },
  { vehicle: scirocco, file: 'assault-carrier/scirocco.glb', glareScale: 9.275 / 18 },
  { vehicle: kite, file: kiteFile, glareScale: 4.45 / 18 },
];

async function assistedView(file: string, vehicle = arsia, burn = { demand: .5, yaw: .6, pitch: .23 }) {
  const model = await exportedModel(file);
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
  const camera = new PerspectiveCamera();
  const view = await loadFlightView(camera, new OrbitControls(camera), vehicle);
  const mars = new Group();
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), mu: 0, radius: 3389500 },
  ], vehicle);
  flight.driveAssist = true;
  flight.demand = burn.demand;
  flight.nudge(burn.yaw, burn.pitch);
  flight.advance(.5);
  view.update(flight, mars);
  return { model, view, flight, mars };
}

it.each([{ vehicle: arsia, file: hyperionFile }, ...otherHulls])(
  'matches individual $vehicle.name exit lights, glare and plume lengths to pilot thrust', async ({ vehicle, file }) => {
    const { model, view, flight, mars } = await assistedView(file, vehicle);
    const fractions = flight.driveFractions ?? [1];
    expect(fractions).toHaveLength(vehicle.nozzles.length);
    if (fractions.length > 1) expect(Math.max(...fractions) - Math.min(...fractions)).toBeGreaterThan(.05);
    const pilot = pilotHoloDrive(flight);
    const jets = view.root.getObjectByName('Main drive plumes')!;
    const glare = view.root.getObjectByName('Main drive glare')!;
    for (const [i, fraction] of fractions.entries()) {
      const g = flight.gravity * fractions.length * fraction;
      const power = Math.sqrt(g / (1 + g));
      expect(pilot.jetPowers?.[i] ?? pilot.power).toBeCloseTo(power);
      const outer = jets.children[2 * i], inner = jets.children[2 * i + 1];
      for (const part of [outer, inner, glare.children[i]]) {
        expect(part.visible).toBe(power > 0);
        expect((part as Mesh<BufferGeometry, ShaderMaterial>).material.uniforms.power.value).toBeCloseTo(power);
      }
      expect(outer.scale.y).toBeCloseTo(7 * power);
      expect(inner.scale.y).toBeCloseTo(7 * power * .65);
      if (vehicle === kite) continue;
      const mouth = vehicle === arsia ? model.scene.getObjectByName('exit-' + (i + 1))
        : model.scene.getObjectByName('Drive_' + (i + 1))!.children.find(p => p instanceof Mesh && p.material.name === 'ion');
      expect((mouth as Mesh<BufferGeometry, MeshStandardMaterial>).material.emissiveIntensity).toBeCloseTo(4 * power);
    }
    flight.driveAssist = false;
    view.update(flight, mars);
    expect(pilotHoloDrive(flight).jetPowers).toBeUndefined();
    for (const light of glare.children) {
      expect((light as Mesh<BufferGeometry, ShaderMaterial>).material.uniforms.power.value).toBeCloseTo(pilot.power);
    }
    flight.demand = 0;
    view.update(flight, mars);
    expect(jets.visible || glare.visible).toBe(false);
    view.dispose();
  },
);

it('lights the extra main thrust and the assisting shoulder jets together on Hyperion', async () => {
  // A reduced reactor rating leaves room for only a partial, asymmetric brake burn.
  const hull = { ...arsia, reactorPowerW: 400e15 };
  const { view, flight, mars } = await assistedView(hyperionFile, hull, { demand: 5, yaw: 2.7, pitch: 0 });
  const brakes = view.root.getObjectsByProperty('name', 'Brake plume');
  const main = view.root.getObjectByName('Main drive plumes')!;
  expect(flight.brakeDoors).toBeGreaterThan(0);
  expect(flight.brakeDoors).toBeLessThan(1);
  expect(main.visible).toBe(true);
  expect(brakes.some(jet => jet.visible)).toBe(false);
  expect(pilotHoloDrive(flight).assist).toBeUndefined();

  flight.advance(arsia.brakes!.travelSeconds - flight.elapsed + .1);
  flight.thermal.limited = true;
  view.update(flight, mars);
  expect(flight.thermal.limited).toBe(true);
  const pilot = pilotHoloDrive(flight);
  expect(flight.thermal.limited).toBe(true);
  expect(flight.assistBrakeG).toBeGreaterThan(0);
  expect(pilot.assist?.mode).toBe('reverse');
  expect(main.visible).toBe(true);
  for (const [i, share] of flight.driveFractions!.entries()) {
    const g = (flight.axialG + flight.assistBrakeG) * arsia.nozzles.length * share;
    const power = Math.sqrt(g / (1 + g));
    expect(pilot.jetPowers![i]).toBeCloseTo(power, 8);
    expect(main.children[2 * i].scale.y).toBeCloseTo(7 * power, 8);
  }
  expect(brakes).toHaveLength(arsia.brakes!.mountsM.length);
  const shares = flight.assistBrakeFractions!;
  expect(Math.max(...shares) - Math.min(...shares)).toBeGreaterThan(.05);
  for (const [i, jet] of brakes.entries()) {
    const g = flight.assistBrakeG * brakes.length * shares[i];
    const power = Math.sqrt(Math.min(1, g / flight.brakeCapacityG));
    expect(pilot.assist!.jetPowers![i]).toBeCloseTo(power, 8);
    expect(jet.visible).toBe(power > 0);
    const mouth = jet.parent as Mesh<BufferGeometry, MeshStandardMaterial>;
    expect(mouth.material.emissiveIntensity).toBeCloseTo(4 * power, 8);
  }
  flight.driveAssist = false;
  view.update(flight, mars);
  expect(main.visible).toBe(true);
  expect(brakes.some(jet => jet.visible)).toBe(false);
  expect(pilotHoloDrive(flight).assist).toBeUndefined();
  view.dispose();
});

it('matches shoulder brightness to the fraction of rated force before and after a refill', async () => {
  const { view, flight, mars } = await assistedView(hyperionFile, arsia, { demand: 0, yaw: 0, pitch: 0 });
  const fullMass = flight.mass;
  flight.propellant /= 2;
  flight.properties = massProperties(flight.propellant, KITE.massKg, 0, true);
  flight.setBrakes(true);
  flight.advance(arsia.brakes!.travelSeconds);
  const jets = view.root.getObjectsByProperty('name', 'Brake plume');
  expect(jets).toHaveLength(4);
  function expectPower(power: number) {
    view.update(flight, mars);
    expect(pilotHoloDrive(flight).power).toBeCloseTo(power, 10);
    for (const jet of jets) {
      const mouth = jet.parent as Mesh<BufferGeometry, MeshStandardMaterial>;
      expect(mouth.material.emissiveIntensity).toBeCloseTo(4 * power, 10);
    }
  }
  // The same 1 g command needs proportionally less force with half-empty tanks.
  expectPower(Math.sqrt(flight.mass / fullMass));
  flight.refillPropellant();
  expectPower(1);
  view.dispose();
});

it('switches Hyperion from assisted main engines to the canted brakes only after the shutters open', async () => {
  const { view, flight, mars } = await assistedView(hyperionFile);
  const brakes = view.root.getObjectsByProperty('name', 'Brake plume');
  const main = view.root.getObjectByName('Main drive plumes')!;
  expect(main.visible).toBe(true);
  flight.demand = -.5;
  const travel = arsia.brakes!.travelSeconds;
  flight.advance(travel / 2);
  view.update(flight, mars);
  expect(main.visible || brakes.some(jet => jet.visible)).toBe(false);
  expect(pilotHoloDrive(flight).mode).toBe('idle');
  flight.advance(travel / 2 + .5);
  view.update(flight, mars);
  const reverse = pilotHoloDrive(flight);
  expect(reverse.mode).toBe('reverse');
  expect(reverse.jetPowers).toHaveLength(brakes.length);
  expect(main.visible).toBe(false);
  for (const [i, jet] of brakes.entries()) {
    const mouth = jet.parent as Mesh<BufferGeometry, MeshStandardMaterial>;
    expect(mouth.material.emissiveIntensity).toBeCloseTo(4 * reverse.jetPowers![i]);
  }
  flight.demand = 0;
  view.update(flight, mars);
  expect(brakes.some(jet => jet.visible)).toBe(false);
  view.dispose();
});

it('keeps both Kite PDC banks stowed when leaving the pilot view', async () => {
  const { model, view, flight, mars } = await assistedView(kiteFile, kite);
  const shutters = () => {
    const values: number[] = [];
    model.scene.traverseVisible(part => {
      if (part instanceof Mesh && part.morphTargetDictionary?.pdcShutters !== undefined) {
        values.push(part.morphTargetInfluences![part.morphTargetDictionary.pdcShutters]);
      }
    });
    return values;
  };
  expect(model.scene.getObjectByName('Ten_pressure_decks')!.visible).toBe(false);
  expect(shutters()).toEqual([0, 0]);
  view.select('pilot', flight);
  view.setDefence(0);
  view.select('ship', flight);
  view.update(flight, mars);
  expect(shutters()).toEqual([1, 1]);
  view.setDefence(1);
  expect(shutters()).toEqual([0, 0]);
  view.dispose();
});

it.each(otherHulls)('frames $vehicle.name and aligns active plumes with the exported nozzles', async ({ vehicle, file, glareScale }) => {
  const model = await exportedModel(file);
  // Record Kite's landing plane in glTF coordinates before rotating and scaling for flight.
  const feet = vehicle === kite ? new Box3().setFromObject(model.scene, true).min.y : 0;
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
  const mars = new Group();
  mars.position.set(1.42, -.52, .03);
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 },
  ], vehicle);
  const camera = new PerspectiveCamera(58, 1.42, .08e-9, 20000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  const view = await loadFlightView(camera, controls, vehicle);
  expect(loader).toHaveBeenCalledWith(expect.stringContaining(file.split('/').at(-1)!));
  function expectHullInFrame(aspect: number) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    view.update(flight, mars);
    controls.update();
    camera.updateMatrixWorld();
    view.root.updateMatrixWorld();
    // Include the wings, carried craft and turrets in the projected silhouette.
    const projection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const { min, max } = new Box3().setFromObject(model.scene).applyMatrix4(projection);
    expect(Math.max(-min.x, -min.y, max.x, max.y)).toBeLessThan(.9);
  }
  const jets = view.root.getObjectByName('Main drive plumes')!;
  const glare = view.root.getObjectByName('Main drive glare')!;
  const drive = vehicle === kite ? undefined : platedDrive(model.scene);
  view.update(flight, mars);
  view.select('ship', flight);
  expect(jets.visible).toBe(false);
  expect(glare.visible).toBe(false);
  if (drive) expect(drive.ion.emissiveIntensity).toBe(0);
  expect(camera.position.distanceTo(controls.target) * AU_M).toBeCloseTo(vehicle.lengthM * 1.5);
  const trails = view.root.children.filter(o => o instanceof Line && o.name.endsWith(' trail'));
  expect(trails.map(o => o.name)).toEqual([vehicle.name + ' trail']);
  view.select('bay', flight);
  view.select('kite', flight);
  expect(view.mode).toBe('ship');
  expectHullInFrame(1.42);
  expectHullInFrame(390 / 844);

  flight.demand = .38;
  flight.advance(10);
  view.update(flight, mars);
  view.select('aft', flight);
  expect(jets.visible).toBe(true);
  expect(glare.visible).toBe(true);
  if (drive) expect(drive.ion.emissiveIntensity).toBeGreaterThan(0);
  const engines = vehicle === kite ? 1 : 4;
  expect(jets.children).toHaveLength(2 * engines);
  expect(glare.children).toHaveLength(engines);
  expectHullInFrame(1.42);
  expectHullInFrame(390 / 844);
  for (let i = 0; i < engines; i++) {
    // Kite is exported about its midpoint. Its bell ends 1.11 m above the feet.
    const mouth = vehicle === kite
      ? model.scene.getObjectByName('Kite')!.localToWorld(new Vector3(0, 0, feet + 1.11))
      : model.scene.getObjectByName('Drive_' + (i + 1))!.getWorldPosition(new Vector3());
    const plume = jets.children[2 * i] as Mesh;
    const beam = plume.getWorldPosition(new Vector3());
    // The first ring stays on the lip as the exhaust stretches with thrust.
    const lip = plume.localToWorld(new Vector3().fromBufferAttribute(plume.geometry.getAttribute('position'), 0));
    const flare = glare.children[i].getWorldPosition(new Vector3());
    expect(mouth.distanceTo(beam) * AU_M).toBeLessThan(.001);
    expect(lip.distanceTo(mouth) * AU_M).toBeCloseTo(vehicle.nozzleRadiusM, 2);
    expect(glare.children[i].scale.x).toBeCloseTo(glareScale);
    expect(mouth.addScaledVector(flight.bow, -6 * glareScale / AU_M).distanceTo(flare) * AU_M).toBeLessThan(.001);
    const screen = beam.project(camera);
    expect(Math.max(Math.abs(screen.x), Math.abs(screen.y))).toBeLessThan(.8);
  }
  view.select('map', flight);
  view.update(flight, mars);
  expect(view.root.getObjectByName(vehicle.name + ' velocity')?.visible).toBe(true);
  expect(view.root.getObjectByName(vehicle.name + ' position')?.visible).toBe(true);
  view.dispose();
  if (drive) expect(drive.release).toHaveBeenCalledOnce();
});

it.each([arsia, pavonis, ascraeus, scirocco, kite])('locks the pilot eye to the bow and dorsal of $name', async vehicle => {
  const model = new Group();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: model } as GLTF);
  const mars = new Group();
  mars.position.set(1.42, -.52, .03);
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 },
  ], vehicle);
  const camera = new PerspectiveCamera(64, 390 / 844, .08e-9, 20_000);
  camera.up.set(0, 0, 1);
  camera.zoom = 1.2;
  camera.updateProjectionMatrix();
  const controls = new OrbitControls(camera);
  const view = await loadFlightView(camera, controls, vehicle);
  const q = flight.attitude.orientation;
  function checkEye() {
    const eye = new Vector3(0, 0, vehicle.lengthM).sub(flight.properties.com)
      .applyQuaternion(q).add(flight.position).divideScalar(AU_M).add(mars.position);
    expect(camera.position.distanceTo(eye) * AU_M).toBeLessThan(.001);
    const screen = (x: number, y: number) => new Vector3(x, y, 1000).applyQuaternion(q)
      .divideScalar(AU_M).add(eye).project(camera);
    const bow = screen(0, 0);
    expect(Math.hypot(bow.x, bow.y)).toBeLessThan(1e-5);
    expect(Math.abs(bow.z)).toBeLessThan(1);
    expect(screen(100, 0).x).toBeLessThan(-.1);
    const dorsal = screen(0, 100);
    expect(dorsal.x).toBeCloseTo(0, 5);
    expect(dorsal.y).toBeGreaterThan(.1);
    expect(model.parent!.visible).toBe(false);
    expect(controls.enabled).toBe(false);
    expect(camera.fov).toBe(78);
    expect(camera.zoom).toBe(1.2);
    expect(Math.max(1e-9, controls.getDistance()) * .08 * AU_M).toBeCloseTo(12, 0);
  }
  view.update(flight, mars);
  view.select('pilot', flight);
  checkEye();
  expect(applyCameraAction(camera, controls, 'zoom-in')).toBe(false);
  flight.demand = .38;
  flight.advance(10);
  view.update(flight, mars);
  checkEye();
  for (const pose of [new Euler(0, 0, Math.PI / 2), new Euler(Math.PI, 0, Math.PI), new Euler(.7, -.4, 1.2)]) {
    q.setFromEuler(pose);
    flight.bow.set(0, 0, 1).applyQuaternion(q);
    mars.position.x += .001;
    view.update(flight, mars);
    checkEye();
  }
  view.select('ship', flight);
  view.update(flight, mars);
  expect(model.parent!.visible).toBe(true);
  expect(controls.enabled).toBe(true);
  expect(camera.up.toArray()).toEqual([0, 0, 1]);
  expect(camera.fov).toBe(64);
  expect(camera.zoom).toBe(1.2);
  view.dispose();
});

it('looks around a rolled hull from the same eye without changing flight or helm', async () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: new Group() } as GLTF);
  const mars = new Group();
  mars.position.set(1.42, -.52, .03);
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 },
  ]);
  const attitude = flight.attitude.orientation.setFromEuler(new Euler(.7, -.4, 1.2)).clone();
  flight.bow.set(0, 0, 1).applyQuaternion(attitude);
  flight.nudge(.2, -.1);
  flight.demand = .38;
  const state = () => ({
    elapsed: flight.elapsed, demand: flight.demand, heading: flight.heading, aim: flight.aim.toArray(),
    bow: flight.bow.toArray(), attitude: flight.attitude.orientation.toArray(),
    position: flight.position.toArray(), velocity: flight.velocity.toArray(),
  });
  const before = state();
  const camera = new PerspectiveCamera(58, 1.42, .08e-9, 20_000);
  const controls = new OrbitControls(camera);
  const look = { yaw: 0, pitch: 0 };
  const view = await loadFlightView(camera, controls, arsia, look);
  view.update(flight, mars);
  view.select('pilot', flight);
  const eye = camera.position.clone();
  const range = controls.getDistance();

  function checkLook(yaw: number, pitch: number, forward: Vector3, right: Vector3) {
    look.yaw = yaw;
    look.pitch = pitch;
    view.update(flight, mars);
    expect(camera.position.distanceTo(eye) * AU_M).toBeLessThan(.001);
    const sight = forward.applyQuaternion(attitude);
    const screenRight = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    expect(screenRight.distanceTo(right.applyQuaternion(attitude))).toBeLessThan(1e-10);
    expect(camera.getWorldDirection(new Vector3()).distanceTo(sight)).toBeLessThan(1e-10);
    expect(controls.target.clone().sub(eye).normalize().distanceTo(sight)).toBeLessThan(1e-6);
    expect(controls.getDistance()).toBeCloseTo(range, 14);
    expect(state()).toEqual(before);
  }
  // With +Z forward and +Y dorsal, screen right is hull -X when centered.
  const s = Math.SQRT1_2;
  checkLook(Math.PI / 2, Math.PI / 4, new Vector3(-s, s, 0), new Vector3(0, 0, -1));
  checkLook(-Math.PI / 2, -Math.PI / 4, new Vector3(s, -s, 0), new Vector3(0, 0, 1));
  checkLook(0, 0, new Vector3(0, 0, 1), new Vector3(-1, 0, 0));
  checkLook(Math.PI, 0, new Vector3(0, 0, -1), new Vector3(1, 0, 0));
  view.select('aft', flight);
  view.update(flight, mars);
  expect(camera.getWorldDirection(new Vector3()).distanceTo(flight.bow)).toBeLessThan(1e-6);
  expect(controls.enabled).toBe(true);
  view.dispose();
});

it('releases pilot controls on free or disposal without overwriting a new camera focus', async () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: new Group() } as GLTF);
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 },
  ]);
  const camera = new PerspectiveCamera(58, 1088 / 900, .08e-9, 20_000);
  const projection = camera.projectionMatrix.clone();
  const controls = new OrbitControls(camera);
  controls.enableDamping = true;
  const view = await loadFlightView(camera, controls);
  view.update(flight, new Group());
  view.select('map', flight);
  view.select('pilot', flight);
  view.select('pilot', flight);
  const pilotProjection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const frustum = new Frustum().setFromProjectionMatrix(pilotProjection);
  expect(frustum.intersectsSphere(new Sphere(view.root.position, flight.marsRadius / AU_M))).toBe(true);
  controls.target.set(1, 2, 3);
  controls.minDistance = .01;
  camera.position.set(4, 5, 6);
  view.select('free', flight);
  expect(controls.enabled).toBe(true);
  expect(camera.fov).toBe(58);
  expect(camera.projectionMatrix.equals(projection)).toBe(true);
  expect(controls.target.toArray()).toEqual([1, 2, 3]);
  expect(controls.minDistance).toBe(.01);
  expect(camera.position.toArray()).toEqual([4, 5, 6]);
  controls.enabled = false;
  view.select('pilot', flight);
  view.select('aft', flight);
  expect(controls.enabled).toBe(false);
  controls.enabled = true;
  const aftMinimum = controls.minDistance;
  view.select('pilot', flight);
  view.select('pilot', flight);
  view.dispose();
  expect(controls.enabled).toBe(true);
  expect(controls.minDistance).toBe(aftMinimum);
  expect(camera.fov).toBe(58);
  expect(camera.projectionMatrix.equals(projection)).toBe(true);
});

it('keeps Pavonis in the frustum across Earth approach, a zoom and a fast-forward at GEO', async () => {
  const model = await exportedModel(pavonisFile);
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
  const mars = new Group();
  mars.position.set(1.42, -.52, .03);
  const velocity = new Vector3(34_000, 0, 0);
  const flight = new MarsFlight(J2000_JD, jd => [
    { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 },
    { name: 'Earth', centre: new Vector3(-2 * AU_M, .53 * AU_M, 0).addScaledVector(velocity, (jd - J2000_JD) * DAY_SECONDS),
      velocity, radius: EARTH_RADIUS_KM * 1000, mu: 3.986e14 },
  ], pavonis);
  flight.startNavigation('Earth');
  const pilot = flight.pilot!;
  const camera = new PerspectiveCamera(58, 1.42, .0001, 20_000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  const view = await loadFlightView(camera, controls, pavonis);
  const hull = model.scene.parent!;
  const renderer = { domElement: { dataset: {} } } as WebGLRenderer;
  const depth = createEarthDepth(renderer, new Scene().add(view.root), camera, new Group());
  view.update(flight, mars);
  view.select('ship', flight);
  function frame() {
    view.update(flight, mars);
    controls.update();
    camera.updateMatrixWorld();
    view.root.updateMatrixWorld();
    const earth = mars.position.clone().addScaledVector(pilot.target.centre, 1 / AU_M);
    const scale = earthScaleAtAu(camera.position.distanceTo(earth), EARTH_RADIUS_KM / AU_KM);
    // Earth depth runs after the host sets the flight camera clip planes.
    camera.near = controls.getDistance() * .08;
    camera.updateProjectionMatrix();
    depth.update(scale, undefined, Infinity, camera.near);
    const projection = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const frustum = new Frustum().setFromProjectionMatrix(projection);
    const bounds = new Box3().setFromObject(model.scene);
    expect(hull.visible).toBe(true);
    expect(frustum.intersectsBox(bounds), `near ${camera.near * AU_M} m at ${scale.distanceKm} km`).toBe(true);
    expect(controls.target.distanceTo(hull.getWorldPosition(new Vector3())) * AU_M).toBeLessThan(.001);
  }
  const radial = new Vector3(1, 0, 0).projectOnPlane(pilot.orbit.normal).normalize();
  for (const r of [25 * pilot.target.radius, 23 * pilot.target.radius, pilot.orbit.radius]) {
    flight.position.copy(pilot.target.centre).addScaledVector(radial, r);
    frame();
  }
  for (let i = 0; i < 20; i++) applyCameraAction(camera, controls, 'zoom-in');
  frame();
  expect(controls.getDistance() * AU_M).toBeCloseTo(pavonis.lengthM * .71);
  flight.stopNavigation();
  const tangent = pilot.orbit.normal.clone().cross(radial);
  flight.velocity.copy(velocity).addScaledVector(tangent, Math.sqrt(pilot.target.mu / pilot.orbit.radius));
  flight.advance(3600);
  mars.position.y += .0005;
  frame();
  view.select('aft', flight);
  frame();
  depth.dispose();
  view.dispose();
});

it('opens the local map above the near side of the dive and preserves a chosen view as Mars moves', async () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: new Group() } as GLTF);
  const field = () => [{ name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 }];
  const mars = new Group();
  mars.position.set(1.42, -.52, .03);
  const flight = new MarsFlight(J2000_JD, field);
  flight.steer('inward');
  flight.advance(180);
  flight.demand = 5;
  flight.advance(45);
  flight.demand = 0;
  const report = predictCourse(flight, field)!;
  expect(report.hazard?.kind).toBe('impact');
  const camera = new PerspectiveCamera(58, 1.42, 1e-9, 20000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  const view = await loadFlightView(camera, controls);
  view.update(flight, mars);
  view.select('pilot', flight);
  view.select('map', flight);
  view.update(flight, mars, report);
  const offset = () => camera.position.clone().sub(controls.target).multiplyScalar(AU_M);
  const normal = flight.position.clone().cross(flight.velocity);
  expect(offset().angleTo(normal)).toBeCloseTo(Math.PI / 8, 6);
  // A visible contact has its outward normal facing the eye.
  const contact = report.path.at(-1)!.position;
  expect(offset().sub(contact).dot(contact)).toBeGreaterThan(0);

  expect(applyCameraAction(camera, controls, 'orbit-right')).toBe(true);
  expect(applyCameraAction(camera, controls, 'zoom-in')).toBe(true);
  const chosen = offset(), rotation = camera.quaternion.clone();
  flight.advance(5);
  mars.position.y += .001;
  view.update(flight, mars);
  controls.update();
  expect(offset().distanceTo(chosen)).toBeLessThan(.001);
  expect(camera.quaternion.angleTo(rotation)).toBeLessThan(1e-6);
  view.dispose();
});

it('keeps a polar radial approach and stationary ship visible without an orbit normal', async () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: new Group() } as GLTF);
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 },
  ]);
  const camera = new PerspectiveCamera(58, 360 / 740, 1e-9, 20000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  const view = await loadFlightView(camera, controls);
  const mars = new Group();
  flight.position.set(0, 0, flight.marsRadius + 100);
  for (const speed of [-100, 0]) {
    flight.velocity.set(0, 0, speed);
    view.update(flight, mars);
    view.select('map', flight);
    camera.updateMatrixWorld();
    const screen = flight.position.clone().divideScalar(AU_M).project(camera);
    expect(Math.max(Math.abs(screen.x), Math.abs(screen.y))).toBeLessThan(.9);
    expect(camera.position.clone().sub(flight.position.clone().divideScalar(AU_M)).z).toBeGreaterThan(0);
  }
  view.dispose();
});

it('discards a damped map pan when switching back to the ship', async () => {
  const model = new Group();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: model } as GLTF);
  const mars = new Group();
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 },
  ]);
  const camera = new PerspectiveCamera(58, 1.42, .08e-9, 20_000);
  const controls = new OrbitControls(camera);
  controls.enableDamping = true;
  const view = await loadFlightView(camera, controls);
  view.update(flight, mars);
  view.select('map', flight);
  const canvas = Object.assign(new EventTarget(), { clientHeight: 800 }) as HTMLElement;
  controls.domElement = canvas;
  controls.listenToKeyEvents(canvas);
  canvas.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowLeft' }));
  controls.stopListenToKeyEvents();
  expect(controls.target.distanceTo(mars.position) * AU_M).toBeGreaterThan(1000);
  view.select('ship', flight);
  view.update(flight, mars);
  controls.update();
  expect(controls.enableDamping).toBe(true);
  expect(controls.target.distanceTo(model.parent!.getWorldPosition(new Vector3())) * AU_M).toBeLessThan(.001);
  view.dispose();
});

it('shows radial displacement on a stable map scale while Mars moves around the Sun', async () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: new Group() } as GLTF);
  const mars = new Group();
  mars.position.set(1.42, -.52, .03);
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 },
  ]);
  flight.position.set(159830700, 0, 0);
  flight.velocity.set(2196, 0, 0);
  const camera = new PerspectiveCamera(58, 1.42, 1e-9, 20000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  const view = await loadFlightView(camera, controls);
  function frame() {
    view.update(flight, mars);
    controls.update();
    camera.updateMatrixWorld();
    if (view.mode === 'map') expect(controls.target.equals(mars.position)).toBe(true);
    const p = flight.position.clone().divideScalar(AU_M).add(mars.position).project(camera);
    return Math.hypot(p.x, p.y);
  }
  frame();
  view.select('map', flight);
  const initial = frame();
  const eye = camera.position.distanceTo(controls.target);
  flight.position.multiplyScalar(1.08);
  mars.position.y += .001;
  expect(frame()).toBeCloseTo(initial * 1.08, 6);
  expect(camera.position.distanceTo(controls.target)).toBeCloseTo(eye, 12);
  flight.position.multiplyScalar(2);
  expect(frame()).toBeLessThan(.9);
  expect(camera.position.distanceTo(controls.target)).toBeGreaterThan(eye);
  flight.velocity.negate();
  const atTurn = frame();
  flight.position.multiplyScalar(.9);
  expect(frame()).toBeCloseTo(atTurn * .9, 6);
  const symbol = view.root.getObjectByName('Hyperion position')!;
  expect(symbol.position.distanceTo(flight.position.clone().divideScalar(AU_M)) * AU_M).toBeLessThan(.001);
  const arrow = view.root.getObjectByName('Hyperion velocity')!;
  expect(arrow.visible).toBe(true);
  expect(new Vector3(0, 1, 0).applyQuaternion(arrow.quaternion).x).toBeCloseTo(-1);
  view.select('ship', flight);
  frame();
  expect(arrow.visible).toBe(false);

  flight.position.set(3.671816 * AU_M, -.33 * AU_M, 1.12345 * AU_M);
  frame();
  camera.position.sub(controls.target).setLength(32_000 / AU_M).add(controls.target);
  frame();
  const line = view.root.children.find(c => c instanceof Line) as Line;
  expect(line.visible).toBe(true);
  const end = new Vector3().fromBufferAttribute(line.geometry.attributes.position, line.geometry.drawRange.count - 1);
  expect(line.localToWorld(end).distanceTo(symbol.getWorldPosition(new Vector3())) * AU_M).toBeLessThan(.001);
  view.select('map', flight);
  expect(controls.minDistance).toBeGreaterThan(1);
  view.select('free', flight);
  expect(controls.minDistance * AU_M).toBeCloseTo(1.1 * flight.marsRadius);
  view.dispose();
});

it('keeps the same true-scale Kite and camera through separation, closure and camera changes', async () => {
  // The exported carrier geometry is covered by doorClearance.test.ts.
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: new Group() } as GLTF);
  const mars = new Group();
  mars.position.set(-1.42, .52, .03);
  const flight = new MarsFlight(J2000_JD, () => [
    { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 },
    { name: 'Earth', centre: new Vector3(AU_M, 0, 0), velocity: new Vector3(), mu: 3.986e14, radius: 6371000 },
  ]);
  const camera = new PerspectiveCamera(58, 1.42, .08e-9, 20000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  const view = await loadFlightView(camera, controls);
  function frame() {
    view.update(flight, mars);
    controls.update();
    camera.updateMatrixWorld();
  }
  frame();
  view.select('bay', flight);
  for (const action of ['vent', 'open'] as const) {
    expect(flight.operateBay(action)).toBeNull();
    flight.advance(400);
    frame();
  }
  const kite = view.root.getObjectByName('Kite')!;
  expect(kite.scale.x * AU_M).toBeCloseTo(1);
  expect(kite.visible).toBe(true);
  expect(view.root.getObjectByName('Retrieval cables')).toBeUndefined();
  const bow = () => new Vector3(0, 0, 1).applyQuaternion(kite.quaternion)
    .applyQuaternion(flight.attitude.orientation.clone().invert());
  const dockedShot = camera.quaternion.clone();
  expect(bow().z).toBeCloseTo(1);
  expect(flight.operateBay('deploy')).toBeNull();
  flight.advance(flight.bay.secondsToEvent + 20);
  frame();
  expect(bow().y).toBeCloseTo(-Math.SQRT1_2);
  expect(camera.quaternion.angleTo(dockedShot)).toBeLessThan(.001);
  expect(kite.getObjectByName('Kite pitch jets')!.visible).toBe(true);
  flight.advance(20);
  frame();
  expect(bow().y).toBeCloseTo(-1);
  const aligned = kite.position.clone();
  const attitude = kite.quaternion.clone();
  const eye = camera.position.clone();
  expect(flight.operateBay('launch')).toBeNull();
  frame();
  expect(kite.getObjectByName('Kite pitch jets')!.visible).toBe(false);
  expect(kite.getObjectByName('Kite departure jets')!.visible).toBe(true);
  expect(kite.position.distanceTo(aligned) * AU_M).toBeLessThan(.001);
  expect(kite.quaternion.angleTo(attitude)).toBeLessThan(1e-7);
  expect(camera.position.distanceTo(eye) * AU_M).toBeLessThan(.001);
  function inFrame(seconds: number) {
    flight.advance(seconds);
    frame();
    expect(kite.visible).toBe(true);
    for (const z of [-KITE.lengthM / 2, KITE.lengthM / 2]) {
      const tip = kite.localToWorld(new Vector3(0, 0, z)).project(camera);
      expect(Math.max(Math.abs(tip.x), Math.abs(tip.y), Math.abs(tip.z))).toBeLessThan(1);
    }
  }
  for (let i = 0; i < 45; i++) {
    if (i === 15) {
      camera.aspect = 390 / 844;
      camera.updateProjectionMatrix();
    }
    inFrame(1);
  }
  expect(kite.getObjectByName('Kite departure jets')!.visible).toBe(false);
  expect(flight.operateBay('close')).toBeNull();
  for (const seconds of [6, 6, 50]) inFrame(seconds);
  expect(flight.bay.doors).toBe(0);
  camera.aspect = 1.42;
  camera.updateProjectionMatrix();
  view.select('kite', flight);
  flight.advance(30);
  frame();
  expect(controls.target.distanceTo(kite.getWorldPosition(new Vector3())) * AU_M).toBeLessThan(.001);
  view.select('bay', flight);
  frame();
  expect(controls.target.distanceTo(kite.getWorldPosition(new Vector3())) * AU_M).toBeGreaterThan(200);
  view.select('pilot', flight);
  view.update(flight, mars);
  expect(kite.visible).toBe(true);
  view.select('map', flight);
  frame();
  expect(kite.visible).toBe(false);
  expect(view.root.children.filter(object => object instanceof Line && object.visible)).toHaveLength(2);
  // Kite still orbits Mars when Hyperion arrives at Earth. Fit the destination
  // and use only the Kite samples recorded in its new frame of reference.
  flight.startNavigation('Earth');
  const { orbit, target, kiteTrail } = flight.pilot!;
  flight.position.copy(target.centre).add(new Vector3(orbit.radius, 0, 0));
  kiteTrail.push(flight.kite!.position.clone().sub(target.centre).add(new Vector3(1000, 0, 0)));
  frame();
  expect(camera.position.distanceTo(controls.target) * AU_M).toBeLessThan(6 * orbit.radius);
  const path = view.root.getObjectByName('Kite trail') as Line;
  expect(path.geometry.drawRange.count).toBe(2);
  expect(path.geometry.attributes.position.getX(0) * AU_M).toBeCloseTo(1000, 3);
  view.dispose();
});

it('follows the moving target and its equatorial orbit through approach, capture and reset', async () => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: new Group() } as GLTF);
  const mars = new Group();
  mars.position.set(1.42, -.52, .03);
  const target = {
    name: 'Earth', centre: new Vector3(-2 * AU_M, .53 * AU_M, 0), velocity: new Vector3(34_000, 0, 0),
    radius: 6371000, mu: 3.986e14,
  };
  const field = () => [{ name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 }, target];
  let flight = new MarsFlight(J2000_JD, field);
  const camera = new PerspectiveCamera(58, 1.42, 1e-9, 20000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  const view = await loadFlightView(camera, controls);
  function frame() {
    view.update(flight, mars);
    controls.update();
    camera.updateMatrixWorld();
    return camera.position.distanceTo(controls.target) * AU_M;
  }
  frame();
  view.select('map', flight);
  const initial = frame();

  flight.startNavigation('Earth');
  const pilot = flight.pilot!;
  const { orbit } = pilot;
  expect(frame()).toBeGreaterThan(2 * AU_M);
  const worldTarget = () => mars.position.clone().addScaledVector(target.centre, 1 / AU_M);
  expect(controls.target.distanceTo(worldTarget()) * AU_M).toBeLessThan(.001);
  expect(camera.position.clone().sub(controls.target).angleTo(orbit.normal)).toBeLessThan(1e-6);
  const ring = view.root.getObjectByName('Target orbit') as Line;
  const arrow = view.root.getObjectByName('Hyperion velocity')!;
  const trail = view.root.getObjectByName('Hyperion trail') as Line;
  expect(ring.visible).toBe(true);
  expect(ring.getWorldPosition(new Vector3()).distanceTo(worldTarget()) * AU_M).toBeLessThan(.001);
  expect(new Vector3(0, 0, 1).applyQuaternion(ring.quaternion).distanceTo(orbit.normal)).toBeLessThan(1e-8);
  expect(ring.scale.x * AU_M).toBeCloseTo(orbit.radius);

  const radial = new Vector3(orbit.radius, 0, 0).projectOnPlane(orbit.normal).setLength(orbit.radius);
  const tangent = orbit.normal.clone().cross(radial).setLength(3075);
  flight.position.copy(target.centre).add(radial);
  flight.velocity.copy(target.velocity).add(tangent);
  pilot.trail.push(radial.clone().addScaledVector(tangent, -15));
  const approach = frame();
  expect(approach).toBeLessThan(6 * orbit.radius);
  expect(new Vector3(0, 1, 0).applyQuaternion(arrow.quaternion).distanceTo(tangent.clone().normalize())).toBeLessThan(1e-8);
  expect(trail.geometry.drawRange.count).toBe(2);
  const prior = new Vector3().fromBufferAttribute(trail.geometry.attributes.position, 0).multiplyScalar(AU_M);
  expect(prior.distanceTo(tangent.clone().multiplyScalar(-15))).toBeLessThan(.01);

  pilot.stop('In orbit', true);
  target.centre.y -= 4e7;
  flight.position.copy(target.centre).add(radial);
  mars.position.x += .002;
  expect(frame()).toBeCloseTo(approach, 2);
  expect(controls.target.distanceTo(worldTarget()) * AU_M).toBeLessThan(.001);
  expect(ring.visible).toBe(true);
  expect(arrow.visible).toBe(true);
  expect(flight.velocity.equals(target.velocity.clone().add(tangent))).toBe(true);

  flight.velocity.copy(target.velocity);
  flight.startNavigation('Earth', 'brake');
  frame();
  expect(ring.visible).toBe(false);
  expect(arrow.visible).toBe(false);
  flight.startNavigation('Earth');
  flight.stopNavigation();
  frame();
  expect(ring.visible).toBe(true);
  flight.startNavigation('Earth');
  frame();
  expect(ring.visible).toBe(true);
  expect(trail.geometry.drawRange.count).toBe(2);
  flight = new MarsFlight(J2000_JD, field);
  expect(frame()).toBeCloseTo(initial, 2);
  expect(controls.target.distanceTo(mars.position) * AU_M).toBeLessThan(.001);
  expect(ring.visible).toBe(false);
  view.dispose();
});
