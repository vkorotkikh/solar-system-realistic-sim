/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Box3, Mesh, Raycaster, Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { KITE } from '../bayDynamics';
import { createCutter } from './cutter';
import { rigKiteDefence } from './kiteDefence';
import { depthOffset, halfWidth } from './kiteSection';

function battery(root: Object3D) {
  root.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  root.traverseVisible(part => {
    if (part instanceof Mesh && part.morphTargetInfluences) meshes.push(part);
  });
  return meshes;
}

it('retracts all six PDCs into the coamings before covering them and restores their deployed profile', () => {
  const { root, setDefence, setCutaway } = createCutter();
  const moving = battery(root);
  const aftFloor = 7.06; // 16 cm above the 6.90 m cargo half-depth.
  expect(moving).toHaveLength(2);
  for (const side of [-1, 1]) {
    for (const [x, y, z, floor, reach] of [
      [side, 0, 17.55, 5.9, 8.53],
      [side, 0, 2.16, halfWidth(2.16)+.16, KITE.radiusM],
      [0, side, -13.17, aftFloor, 10.18],
    ]) {
      const outward = new Vector3(x, y, 0);
      function profile(offset = 0) {
        const from = new Vector3(15*x-y*offset, 15*y+x*offset, z);
        const [hit] = new Raycaster(from, outward.clone().negate()).intersectObjects(moving, false);
        return hit.point.dot(outward);
      }
      expect(profile()).toBeCloseTo(reach, 5);
      setDefence(.55);
      const partial = profile();
      expect(partial).toBeLessThan(reach - .5);
      setDefence(.24);
      const folded = profile();
      expect(folded).toBeLessThan(partial);
      expect(folded).toBeLessThan(floor + 1.55);
      setDefence(0);
      // Both outer leaves and the centre seam sit above the folded gun.
      for (const across of [-1.08, 0, 1.08]) {
        const shield = profile(across);
        expect(shield).toBeGreaterThan(floor + 1.59);
        expect(shield).toBeLessThan(floor + 1.8);
      }
      setDefence(1);
      expect(profile()).toBeCloseTo(reach, 5);
    }
  }
  setCutaway(true);
  expect(battery(root)).toHaveLength(1);
  setDefence(0);
  setCutaway(false);
  const stowed = new Box3().setFromObject(root, true);
  // Include the closed shutters over the aft coamings in the quoted depth.
  const size = stowed.getSize(new Vector3());
  expect(size.x).toBeCloseTo(21.28, 2);
  expect(size.y).toBeCloseTo(17.70, 2);
  expect(size.z).toBeCloseTo(KITE.lengthM, 5);
  expect(stowed.max.x).toBeLessThan(10.7);
  expect(stowed.min.x).toBeGreaterThan(-10.7);
  expect(stowed.max.y).toBeLessThan(aftFloor + 1.8);
  expect(stowed.min.y).toBeGreaterThan(-aftFloor - 1.8);
});

it('keeps the exported PDCs aligned with the live ship through roll, translation and shutter travel', async () => {
  const file = '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/kite-corvette.glb';
  const bytes = readFileSync(new URL(file, import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  scene.rotation.x = Math.PI/2; // Return the upright export to its Z-forward berth.
  const pose = rigKiteDefence(scene);
  const source = createCutter();
  const live = battery(source.root), exported = battery(scene);
  expect(exported).toHaveLength(2);
  const a = new Vector3(), b = new Vector3();
  for (const progress of [1, .8, .49, .12, 0, .65]) {
    source.setDefence(progress);
    pose(progress);
    let worst = 0, clearance = Infinity;
    for (const [index, mesh] of exported.entries()) {
      const count = mesh.geometry.attributes.position.count;
      expect(count).toBe(live[index].geometry.attributes.position.count);
      for (let i = 0; i < count; i++) {
        mesh.getVertexPosition(i, a).applyMatrix4(mesh.matrixWorld);
        live[index].getVertexPosition(i, b).applyMatrix4(live[index].matrixWorld);
        worst = Math.max(worst, a.distanceTo(b));
        // Even a hidden, stowed shield must remain outside the pressure hull.
        const shell = halfWidth(a.z);
        const gap = a.z < -5 ? Math.abs(a.y) - shell*KITE.halfSection[2][1] - depthOffset(a.z)
          : Math.abs(a.x) - shell;
        clearance = Math.min(clearance, gap);
      }
    }
    expect(worst).toBeLessThan(1e-5);
    expect(clearance).toBeGreaterThan(.2);
  }
});
