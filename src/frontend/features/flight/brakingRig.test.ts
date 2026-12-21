/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { MathUtils, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { brakes } from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { rigBrakes } from './brakingRig';

it('opens the exported shoulder shutters before lighting four balanced, outward-canted plumes', async () => {
  const file = new URL('../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb', import.meta.url);
  const loader = new GLTFLoader().register(() => ({ name: 'skip-images', loadMaterial: async () => new MeshStandardMaterial() }));
  const { scene } = await loader.parseAsync(Uint8Array.from(readFileSync(file)).buffer, '');
  const update = rigBrakes(scene, brakes);
  const jets = scene.getObjectsByProperty('name', 'Brake plume');
  const leaves = scene.getObjectsByProperty('type', 'Mesh').filter(m => m.userData.key?.startsWith('brake-door-'));
  const rest = leaves.map(leaf => leaf.position.clone());
  const lit = () => jets.filter(jet => jet.visible);
  expect(jets).toHaveLength(4);
  expect(leaves.length).toBeGreaterThanOrEqual(8);
  update(.5, brakes.maxG);
  expect(lit()).toHaveLength(0);
  for (const [i, leaf] of leaves.entries()) {
    const delta = leaf.position.clone().sub(rest[i]).applyQuaternion(leaf.quaternion.clone().invert());
    const sign = leaf.userData.key.startsWith('brake-door-left') ? -1 : 1;
    expect(delta.y).toBeCloseTo(sign * brakes.shutterTravelM / 2);
  }

  update(1, brakes.maxG);
  expect(lit()).toHaveLength(4);
  const net = new Vector3();
  for (const jet of jets) {
    const mouth = jet.parent as Mesh;
    expect(mouth.userData.key).toBe('brake-exit');
    const plume = jet.children[0];
    const axis = new Vector3(0, -1, 0).applyQuaternion(plume.quaternion)
      .applyQuaternion(jet.quaternion).applyQuaternion(mouth.quaternion);
    for (const k of ['x', 'y'] as const) {
      expect(axis[k] * mouth.position[k]).toBeGreaterThan(0);
      expect(MathUtils.radToDeg(Math.atan2(Math.abs(axis[k]), axis.z))).toBeCloseTo(brakes.projectedCantDeg);
    }
    net.add(axis);
  }
  expect(net.distanceTo(new Vector3(0, 0, 4 * brakes.axialFraction))).toBeLessThan(1e-6);
  update(1, 0);
  expect(lit()).toHaveLength(0);
  update(0, 0);
  expect(leaves.map(leaf => leaf.position)).toEqual(rest);
});
