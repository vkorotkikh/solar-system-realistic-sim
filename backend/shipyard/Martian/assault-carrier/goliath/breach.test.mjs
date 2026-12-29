import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { breach } from './breach.mjs';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';

for (const plan of [earthPlan(),shipPlan(1)]) {
  test(plan.kind+' gate clears its opening, vents once and reseals on reset',()=>{
    const {gate} = plan, root = new Group();
    const model = breach(root,plan);
    const cloud = root.getObjectByName('Breach discharge');
    const ray = new Raycaster();
    function closedAt(dx) {
      const solids = [];
      root.updateMatrixWorld(true);
      root.traverseVisible(node=>{
        if (node.name==='Gate plating') solids.push(node);
      });
      ray.set(new Vector3(gate.x+dx,gate.y+2,2.048),new Vector3(0,-1,0));
      return ray.intersectObjects(solids,false).length>0;
    }
    const offsets = [0,gate.hx/2,-gate.hx/2,gate.hx-.01,.01-gate.hx];
    assert.ok(offsets.every(closedAt));
    assert.equal(cloud.visible,false);

    gate.open = true;
    model.update(.17);
    assert.ok(!closedAt(0) && closedAt(gate.hx-.01));
    assert.equal(cloud.visible,true);
    for (const dt of [-1,NaN,Infinity,undefined]) model.update(dt);
    assert.ok(!closedAt(0) && closedAt(gate.hx-.01));
    cloud.traverse(node=>{
      if (node.isInstancedMesh) assert.ok(node.instanceMatrix.array.every(Number.isFinite));
    });
    model.update(.3);
    assert.ok(!offsets.some(closedAt));
    assert.equal(cloud.visible,true);
    model.update(3);
    assert.equal(cloud.visible,false);
    gate.open = false;
    model.update(0);
    assert.ok(offsets.every(closedAt));
    gate.open = true;
    model.update(.03);
    assert.equal(cloud.visible,true);
    gate.open = false;
    model.update(.01);
    assert.equal(cloud.visible,false);
    assert.ok(offsets.every(closedAt));
  });
}

test('open or missing gates start clear without a discharge',()=>{
  const plan = shipPlan(1);
  plan.gate.open = true;
  for (const deck of [plan,shipPlan(2),shipPlan(3)]) {
    const root = new Group();
    breach(root,deck).update(.12);
    root.traverseVisible(node=>assert.ok(!node.isMesh && !node.isSprite));
  }
});
