/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Mesh, MeshStandardMaterial, ShaderMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { rigHullEffects } from './hullEffects';
import { MarsFlight } from './marsFlight';

it('heats only exported emitter surfaces and selects opposing steering banks with the actual torque', async () => {
  const file = new URL('../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb', import.meta.url);
  const common = new MeshStandardMaterial();
  const loader = new GLTFLoader().register(() => ({ name: 'skip-images', loadMaterial: async () => common }));
  const { scene } = await loader.parseAsync(Uint8Array.from(readFileSync(file)).buffer, '');
  const rig = rigHullEffects(scene, new ShaderMaterial({ uniforms: { power: { value: 0 } } }));
  const flight = new MarsFlight(2451545, () => [{ name: 'Mars', centre: new Vector3(), mu: 0, radius: 3389500 }]);
  flight.steer('manual');
  const find = (key: string) => scene.getObjectsByProperty('type', 'Mesh')
    .filter(o => o.userData.key === key) as Mesh[];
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
