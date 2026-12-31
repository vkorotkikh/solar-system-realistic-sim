import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { support } from './support.mjs';

const stores = new Group();
support(stores);
stores.updateMatrixWorld(true);
const bounds = new Map();
for (const part of stores.children.slice()) {
  const box = new Box3().setFromObject(part, true);
  if (box.max.z < 90) stores.remove(part); // D20 pump skids
  else bounds.set(part, box);
}

function clear(label, min, max) {
  const aisle = new Box3(new Vector3(...min), new Vector3(...max));
  for (const [part,box] of bounds) {
    if (aisle.intersectsBox(box)) assert.fail(label + ' blocked at ' + part.position.toArray());
  }
}

test('all three tiers fit the same freight car and present their cargo to the crane aisle', () => {
  const loads = {};
  for (const side of [-1,1]) for (const face of [-1,1]) {
    const y = -8+face*3.71;
    for (const u of [4.61,7.96,11.31,14.66]) for (const z of [90.56,91.54,92.52]) {
      const x = side*u;
      // Group by centre, then measure the transport envelope at the outer
      // surfaces, including the latches, straps and exposed end braces.
      const size = new Vector3(3.1,2.75,.981);
      const envelope = new Box3().setFromCenterAndSize(new Vector3(x,y,z), size);
      for (const [part,box] of bounds) {
        const p = part.position;
        if (box.max.z <= 90.145 || Math.abs(p.x-x) > 1.67 || Math.abs(p.z-z) > .489) continue;
        const depth = (p.y-y)*face;
        if (depth < -1.5 || depth > 1.3) continue; // Guides and hand shelves
        assert.ok(envelope.containsBox(box), 'oversize load at ' + p.toArray());
      }
      // One common sightline hits the seal, valve, reel dog or case strap.
      const view = new Raycaster(new Vector3(x+.325,-8+face*2,z), new Vector3(0,face,0), 0, 1);
      const [hit] = view.intersectObject(stores);
      const finish = hit.object.material.name;
      loads[finish] = (loads[finish] ?? 0)+1;
    }
  }
  assert.deepEqual(loads, { black:30, oxide:6, 'Valve identification':6, 'Cargo webbing':6 });
});

test('a double load can travel sideways from the freight lift and pass under both spreaders', () => {
  // Sweep a little wider than a 3.10 × 2.75 × 1.96 m load riding on
  // the 14 cm roller crowns, with no rotation at either transfer table.
  clear('lift feed', [16.30,-9.41,90.145], [19.46,1.41,92.25]);
  clear('roller lane', [-18,-9.41,90.145], [19.46,-6.59,92.25]);
  for (const crane of [-6,12]) for (const dx of [-1.41,1.41]) for (const dy of [-1.07,1.07]) {
    const up = new Raycaster(new Vector3(crane+dx,-8+dy,91), new Vector3(0,0,1));
    const [dog] = up.intersectObject(stores);
    assert.ok(dog.point.z > 92.25 && dog.point.z < 92.3);
  }
});

test('hand stores, the shop and the cold bank retain independent service aisles', () => {
  const size = new Vector3(.356,.043,.052);
  const handles = stores.children.filter(p => p.scale.equals(size));
  assert.equal(handles.length, 108);
  clear('both side lifts', [-19.5,-1.65,90.15], [19.5,1.65,92.25]);
  clear('main lift approaches', [-1.65,-14.4,90.15], [1.65,14.4,92.25]);
  clear('cold aisle', [-16.2,7.78,90.15], [-2.4,10.25,92.25]);
  clear('workbench aisle', [2.4,8,90.15], [16.2,11.9,92.25]);
  for (const s of [-1,1]) {
    clear('outboard shelves', [s*17.3-.9,1.5,90.15], [s*17.3+.9,9.1,92.25]);
    for (const [x,z] of [[4.6,93.11],[6.2,90.55]]) {
      clear('vent grille', [s*x-.56,14.08,z-.24], [s*x+.56,14.5,z+.24]);
    }
  }
});

test('the stocked deck still batches by the same fourteen finishes', () => {
  const copy = stores.clone();
  batch(copy);
  const triangles = copy.children.reduce((n,p) => n+p.geometry.attributes.position.count/3, 0);
  assert.ok(copy.children.length <= 14);
  assert.ok(triangles <= 72000, triangles + ' triangles');
});
