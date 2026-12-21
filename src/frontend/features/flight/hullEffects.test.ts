/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Mesh, MeshStandardMaterial, ShaderMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { rigHullEffects } from './hullEffects';
import { MarsFlight } from './marsFlight';

async function setup() {
  const file = new URL('../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb', import.meta.url);
  const common = new MeshStandardMaterial();
  const loader = new GLTFLoader().register(() => ({ name: 'skip-images', loadMaterial: async () => common }));
  const { scene } = await loader.parseAsync(Uint8Array.from(readFileSync(file)).buffer, '');
  const rig = rigHullEffects(scene, new ShaderMaterial({ uniforms: { power: { value: 0 } } }));
  const flight = new MarsFlight(2451545, () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3389500 }]);
  flight.steer('manual');
  const find = (key: string) => scene.getObjectsByProperty('type', 'Mesh')
    .filter(o => o.userData.key === key) as Mesh[];
  return { common, find, flight, rig };
}

it('heats only exported emitter surfaces and selects opposing steering banks with the actual torque', async () => {
  const { common, find, flight, rig } = await setup();
  const panels = [...find('radiators'), ...find('pod-radiators')];
  const banks = find('jets-throats');
  expect(panels).toHaveLength(8);
  expect(banks).toHaveLength(4);
  const lit = () => banks.map(bank => bank.children.filter(o => o.visible).map(o => Math.sign(o.position.y)));
  const heat = () => (panels[0].material as MeshStandardMaterial).emissive.r;
  rig(flight);
  expect(lit()).toEqual([[], [], [], []]);
  expect(heat()).toBe(0);
  flight.demand = 15;
  flight.advance(3600);
  flight.attitude.torque.set(4e9, 0, 0);
  rig(flight);
  expect(lit()).toEqual([[-1], [1], [1], [-1]]);
  expect(panels.every(o => o.material === panels[0].material)).toBe(true);
  expect(common.emissive.r).toBe(0);
  const peak = heat();
  expect(peak).toBeGreaterThan(0);
  flight.demand = 0;
  flight.advance(10);
  flight.attitude.torque.set(0, 0, -1.35e9);
  rig(flight);
  expect(lit()).toEqual([[1], [1], [1], [1]]);
  expect(heat()).toBeGreaterThan(0);
  expect(heat()).toBeLessThan(peak);
  flight.advance(3600);
  rig(flight);
  expect(lit()).toEqual([[], [], [], []]);
  expect(heat()).toBe(0);
});

it('balances both radial rings against the aft exhaust for pitch and yaw, leaving roll to the stern', async () => {
  const { find, flight, rig } = await setup();
  const waist = find('waist-jets-throats');
  const fins = find('fork-jets-throats');
  const fore = [...waist, ...fins];
  const aft = find('jets-throats');
  expect(waist).toHaveLength(4);
  expect(fins).toHaveLength(4);
  for (const bank of fore) {
    expect(bank.children).toHaveLength(1);
    const jet = bank.children[0];
    expect(jet.position.x).toBeCloseTo(bank.geometry.boundingBox!.max.x);
    const centre = bank.geometry.boundingBox!.getCenter(new Vector3());
    expect(jet.position.y).toBeCloseTo(centre.y);
    expect(jet.position.z).toBeCloseTo(centre.z);
    const row = new Vector3(1, 0, 0).applyQuaternion(jet.quaternion);
    expect(row[fins.includes(bank) ? 'z' : 'y']).toBeCloseTo(1);
    expect(new Vector3(0, -1, 0).applyQuaternion(jet.quaternion).x).toBeCloseTo(1);
  }
  const exhaust = (banks: Mesh[]) => {
    const net = new Vector3();
    for (const bank of banks) for (const jet of bank.children) {
      if (!jet.visible) continue;
      const direction = new Vector3(0, -1, 0).applyQuaternion(jet.quaternion).applyQuaternion(bank.quaternion);
      net.addScaledVector(direction, jet.scale.y ** 2);
    }
    return net;
  };
  for (const [x, y] of [[1, 0], [0, -1], [-1, 1]]) {
    flight.attitude.torque.set(x, y, 0).multiplyScalar(1e9);
    rig(flight);
    const expected = new Vector3(-y, x, 0).normalize();
    expect(exhaust(waist).normalize().distanceTo(expected)).toBeLessThan(1e-6);
    expect(exhaust(waist).distanceTo(exhaust(fins))).toBeLessThan(1e-6);
    expect(exhaust(fore).add(exhaust(aft)).length()).toBeLessThan(1e-6);
  }
  flight.attitude.torque.set(0, 0, 1e9);
  rig(flight);
  expect(fore.every(bank => !bank.children[0].visible)).toBe(true);
  flight.attitude.torque.set(1e9, 0, 0);
  const allOff = () => [...fore, ...aft].every(bank => bank.children.every(jet => !jet.visible));
  flight.impact = 'Mars';
  rig(flight);
  expect(allOff()).toBe(true);
  flight.impact = null;
  flight.propellant = 0;
  rig(flight);
  expect(allOff()).toBe(true);
});
