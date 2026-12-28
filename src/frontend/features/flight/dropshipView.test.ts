/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Box3, Group, Line, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, expect, it, vi } from 'vitest';
import { AU_M, J2000_JD } from '../../../constants';
import { loadFlightView } from './flightView';
import { MarsFlight } from './marsFlight';
import { arsia, DROPSHIP_COM_Z_M, DROPSHIP_SIZE_M, DROPSHIP_STATIONS, scirocco } from './vehicles';

const [width, length, height] = DROPSHIP_SIZE_M;
const corners = [-width / 2, width / 2].flatMap(x =>
  [-height / 2, height / 2].flatMap(y => [0, length].map(z => new Vector3(x, y, z))));

afterEach(() => vi.restoreAllMocks());

const field = () => [
  { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3389500 },
  { name: 'Earth', centre: new Vector3(-2 * AU_M, 0, 0), velocity: new Vector3(), mu: 3.986e14, radius: 6371000 },
];

async function loadCarrier() {
  const file = new URL('../../../../backend/shipyard/Martian/assault-carrier/scirocco.glb', import.meta.url);
  return new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(file)).buffer, '');
}

it('scales the launch guides and docking seals with the hull while keeping the boats 20 m long', async () => {
  const { scene } = await loadCarrier();
  scene.updateMatrixWorld();
  // The GLB stands bow up. Its +Z axis points out of the belly.
  const bounds = (name: string) => new Box3().setFromObject(scene.getObjectByName(name)!, true);
  expect(bounds('Ventral_launch_bay').max.z).toBeCloseTo(52.735, 4);
  for (const i of [1, 2, 3]) {
    const { min, max } = bounds('Dropship_' + i);
    expect(min.z).toBeCloseTo(29.415, 4);
    expect(max.z - min.z).toBeCloseTo(20, 4);
    expect(max.x - min.x).toBeCloseTo(width, 2);
    expect(max.y - min.y).toBeCloseTo(height, 1);
  }
});

async function carrier() {
  const model = await loadCarrier();
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
  const mars = new Group();
  mars.position.set(1.42, -.52, .03);
  const camera = new PerspectiveCamera(58, 1.42, .08e-9, 20000);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  const view = await loadFlightView(camera, controls, scirocco);
  const flight = new MarsFlight(J2000_JD, field, scirocco);
  const hull = view.root.getObjectByName('Scirocco')!;
  const boats = DROPSHIP_STATIONS.map((_, i) => hull.getObjectByName('Dropship_' + (i + 1))!);
  function frame(state = flight) {
    view.update(state, mars);
    controls.update();
    camera.near = Math.max(1e-9, controls.getDistance()) * .08;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    view.root.updateMatrixWorld();
  }
  frame();
  view.select('ship', flight);
  return { flight, camera, controls, view, mars, hull, boats, frame };
}

it('keeps every numbered berth and dropship in frame through portrait and FOV changes', async () => {
  const { flight, view, camera, hull, boats, frame } = await carrier();
  view.select('drop', flight);
  expect(view.mode).toBe('ship');
  view.select('dropships', flight);
  expect(view.mode).toBe('dropships');
  for (const [aspect, fov] of [[1.42, 58], [390 / 844, 40], [1.9, 72]]) {
    camera.aspect = aspect;
    camera.fov = fov;
    frame();
    const check = (p: Vector3) => {
      p.project(camera);
      expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(.9);
      expect(Math.abs(p.z)).toBeLessThan(1);
    };
    for (const [i, z] of DROPSHIP_STATIONS.entries()) {
      check(hull.localToWorld(new Vector3(-11.82, -27, z / hull.scale.z - 3.5)));
      for (const corner of corners) check(boats[i].localToWorld(corner.clone()));
    }
  }
  view.dispose();
});

it('moves the actual GLB boats into independent Mars orbits, follows one and restores on reset', async () => {
  const { flight, view, camera, controls, mars, boats, frame, hull } = await carrier();
  view.select('dropships', flight);
  frame();
  const boat = boats[1];
  const start = boat.getWorldPosition(new Vector3());
  const nose = boat.localToWorld(new Vector3(0, 0, length));
  expect(flight.launchDrop(1)).toBeUndefined();
  frame();
  expect(boat.parent).toBe(view.root);
  expect(boat.getWorldPosition(new Vector3()).distanceTo(start) * AU_M).toBeLessThan(.001);
  expect(boat.localToWorld(new Vector3(0, 0, length)).distanceTo(nose) * AU_M).toBeLessThan(.001);
  expect(boat.scale.x * AU_M).toBeCloseTo(1);
  const jets = boat.getObjectByName('Departure jets')!;
  expect(jets.visible).toBe(true);
  expect(jets.children.map(o => o.position.toArray())).toEqual([[-5.97, 0, .44], [5.97, 0, .44]]);
  const releaseJets = vi.spyOn((jets.children[0] as Mesh).geometry, 'dispose');
  const world = (i: number) => mars.position.clone().addScaledVector(flight.dropships[i]!.position, 1 / AU_M);
  view.select('drop', flight);
  expect(view.mode).toBe('drop');
  for (let i = 0; i < 12; i++) {
    flight.advance(1);
    mars.position.y += .0001;
    if (i === 3) camera.aspect = .46;
    frame();
    expect(jets.visible).toBe(flight.elapsed < 6);
    expect(controls.target.distanceTo(world(1)) * AU_M).toBeLessThan(.001);
    const centre = boat.localToWorld(new Vector3(0, 0, DROPSHIP_COM_Z_M));
    expect(centre.distanceTo(world(1)) * AU_M).toBeLessThan(.001);
    for (const corner of corners) {
      const tip = boat.localToWorld(corner.clone()).project(camera);
      expect(Math.max(Math.abs(tip.x), Math.abs(tip.y), Math.abs(tip.z))).toBeLessThan(1);
    }
  }
  expect(flight.launchDrop(0)).toBeUndefined();
  view.select('drop', flight);
  expect(controls.target.distanceTo(world(0)) * AU_M).toBeLessThan(.001);
  flight.advance(20);
  frame();
  expect(boat.getWorldPosition(new Vector3()).distanceTo(controls.target) * AU_M).toBeGreaterThan(50);
  expect(boats[2].parent).toBe(hull);
  view.select('map', flight);
  frame();
  const trail = view.root.getObjectByName('Dropship 2 trail') as Line;
  expect(boat.visible).toBe(false);
  expect(trail.visible).toBe(true);
  expect(view.root.children.filter(o => o instanceof Line && o.visible)).toHaveLength(3);
  flight.startNavigation('Earth');
  const pilot = flight.pilot!;
  pilot.dropTrails[1].push(flight.dropships[1]!.position.clone().sub(pilot.target.centre).addScalar(1234));
  frame();
  expect(trail.geometry.attributes.position.getX(0) * AU_M).toBeCloseTo(1234, 2);
  // Return to a launch still at Mars even after the carrier arrives at Earth.
  flight.position.copy(pilot.target.centre).add(new Vector3(pilot.orbit.radius, 0, 0));
  frame();
  expect(controls.getDistance() * AU_M).toBeLessThan(10 * pilot.orbit.radius);
  flight.selectedDrop = 1;
  view.select('drop', flight);
  frame();
  expect(boat.visible).toBe(true);
  expect(hull.parent!.parent!.visible).toBe(false);
  expect(controls.target.distanceTo(world(1)) * AU_M).toBeLessThan(.001);
  expect(trail.visible).toBe(false);
  const reset = new MarsFlight(J2000_JD, field, scirocco);
  frame(reset);
  expect(view.mode).toBe('dropships');
  expect(boats.every(b => b.parent === hull && b.visible)).toBe(true);
  for (const b of boats) expect(b.scale.x * hull.scale.x).toBeCloseTo(1, 8);
  expect(boat.position.toArray()).toEqual([0, -22.2, 108]);
  expect(reset.launchDrop(1)).toBeUndefined();
  frame(reset);
  expect(view.root.getObjectsByProperty('name', boat.name)).toHaveLength(1);
  expect(boat.getObjectsByProperty('name', 'Departure jets')).toHaveLength(1);
  expect(view.root.getObjectsByProperty('name', trail.name)).toHaveLength(1);
  const releaseTrail = vi.spyOn(trail.geometry, 'dispose');
  view.dispose();
  expect(releaseJets).toHaveBeenCalled();
  expect(releaseTrail).toHaveBeenCalledOnce();
});

it.each([arsia, scirocco])('ignores unavailable camera modes on a partial $name model', async vehicle => {
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene: new Group() } as GLTF);
  const camera = new PerspectiveCamera();
  const view = await loadFlightView(camera, new OrbitControls(camera), vehicle);
  const flight = new MarsFlight(J2000_JD, field, vehicle);
  view.update(flight, new Group());
  view.select('ship', flight);
  view.select('dropships', flight);
  view.select('drop', flight);
  expect(view.mode).toBe('ship');
  view.dispose();
});
