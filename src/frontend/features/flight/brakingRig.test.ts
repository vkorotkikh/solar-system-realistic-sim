/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { MathUtils, Mesh, MeshStandardMaterial, Raycaster, Vector3, type BufferGeometry, type ShaderMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { brakes } from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { AU_M } from '../../../constants';
import { rigBrakes } from './brakingRig';
import { arsia } from './vehicles';

async function loadRig() {
  const file = new URL('../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb', import.meta.url);
  const loader = new GLTFLoader().register(() => ({ name: 'skip-images', loadMaterial: async () => new MeshStandardMaterial() }));
  const { scene } = await loader.parseAsync(Uint8Array.from(readFileSync(file)).buffer, '');
  const hull = scene.getObjectsByProperty('type', 'Mesh');
  const update = rigBrakes(scene, brakes);
  const jets = scene.getObjectsByProperty('name', 'Brake plume');
  expect(jets).toHaveLength(4);
  return { scene, hull, update, jets };
}

it('reveals each recessed throat through the exported shoulder only when the armour slides aside', async () => {
  const { scene, hull, update, jets } = await loadRig();
  const distanceToMouth = 10;
  for (const opening of [0, 1, 0]) {
    update(opening, 0);
    scene.updateMatrixWorld();
    for (const jet of jets) {
      // Look down the actual plume axis, sampling either side of the door seam.
      const inward = jet.getWorldDirection(new Vector3()).negate();
      const probe = (offset: number) => {
        const origin = jet.localToWorld(new Vector3(0, offset, distanceToMouth));
        return new Raycaster(origin, inward, 0, 2 * distanceToMouth).intersectObjects(hull, false)[0];
      };
      for (const side of [-1, 1]) {
        const hit = probe(side * .15 * brakes.exitRadiusM);
        if (opening) {
          expect(hit?.object.name).toBe(jet.parent!.name);
          expect(hit.distance).toBeGreaterThan(distanceToMouth);
          // The surrounding shoulder face stands forward of the nozzle mouth.
          const shoulder = probe(side * 5.5);
          expect(shoulder?.object.userData.key).toBe('arm-cap');
          expect(shoulder.distance).toBeLessThan(distanceToMouth);
        } else {
          expect(hit?.object.userData.key).toMatch(side < 0 ? /^brake-door-left/ : /^brake-door-right/);
          expect(hit.distance).toBeLessThan(distanceToMouth);
        }
      }
    }
  }
});

it('lights only the commanded brake mouths at their individual share of delivered thrust', async () => {
  const { update, jets } = await loadRig();
  const fractions = [0, .125, .375, .5];
  update(1, brakes.maxG / 2, fractions);
  for (const [i, jet] of jets.entries()) {
    const mouth = jet.parent as Mesh<BufferGeometry, MeshStandardMaterial>;
    const mount = new Vector3(...arsia.brakes!.mountsM[i]);
    expect(mouth.position.distanceTo(mount)).toBeLessThan(1e-6);
    const power = Math.sqrt(fractions[i] * 2);
    expect(jet.visible).toBe(power > 0);
    expect(mouth.material.emissiveIntensity).toBeCloseTo(4 * power);
    const glare = jet.getObjectByName('Brake glare')!;
    expect(glare.visible).toBe(power > 0);
    for (const part of [jet.children[0], jet.children[1], glare.children[0]]) {
      expect((part as Mesh<BufferGeometry, ShaderMaterial>).material.uniforms.power.value).toBeCloseTo(power);
    }
  }
  update(.99, brakes.maxG / 2, fractions);
  expect(jets.every(jet => !jet.visible)).toBe(true);
});

it('opens the exported shoulder shutters before lighting four balanced, outward-canted plumes', async () => {
  const { scene, hull, update, jets } = await loadRig();
  scene.scale.setScalar(1 / AU_M);
  const leaves = hull.filter(m => m.userData.key?.startsWith('brake-door-'));
  const rest = leaves.map(leaf => leaf.position.clone());
  expect(leaves.length).toBeGreaterThanOrEqual(8);
  function command(opening: number, g: number, lit: boolean) {
    update(opening, g);
    for (const jet of jets) {
      expect(jet.visible).toBe(lit);
      expect(jet.getObjectByName('Brake glare')?.visible).toBe(lit);
      const mouth = jet.parent as Mesh<BufferGeometry, MeshStandardMaterial>;
      expect(mouth.material.emissiveIntensity > 0).toBe(lit);
      if (!lit) continue;
      // At flight scale, the plume's first ring stays fixed at the lip even on restart.
      const plume = jet.children[0] as Mesh;
      const rim = new Vector3().fromBufferAttribute(plume.geometry.getAttribute('position'), 0);
      const centre = mouth.getWorldPosition(new Vector3());
      expect(plume.localToWorld(rim).distanceTo(centre) * AU_M).toBeCloseTo(brakes.exitRadiusM);
    }
  }
  command(.5, brakes.maxG, false);
  for (const [i, leaf] of leaves.entries()) {
    const delta = leaf.position.clone().sub(rest[i]).applyQuaternion(leaf.quaternion.clone().invert());
    const sign = leaf.userData.key.startsWith('brake-door-left') ? -1 : 1;
    expect(delta.y).toBeCloseTo(sign * brakes.shutterTravelM / 2);
  }

  command(0, 0, false); // Cancel before ignition.
  expect(leaves.map(leaf => leaf.position)).toEqual(rest);
  command(1, brakes.maxG, true);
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
  command(1, 0, false);
  command(1, brakes.maxG / 4, true);
  command(.99, brakes.maxG, false);
  command(0, 0, false);
  expect(leaves.map(leaf => leaf.position)).toEqual(rest);
});
