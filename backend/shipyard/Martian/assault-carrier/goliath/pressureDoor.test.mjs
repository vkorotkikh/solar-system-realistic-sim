import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { breach } from './breach.mjs';
import { shipPlan } from './shipPlan.mjs';

function airlock() {
  const root = new Group(), plan = shipPlan();
  const {gate} = plan;
  gate.opening = true;
  const model = breach(root,plan);
  const tunnel = root.getObjectByName('Forward airlock');
  const signal = tunnel.children.find(n=>n.material?.name==='Airlock signal').material;
  const leaves = root.getObjectsByProperty('name','Pod pressure door');
  assert.equal(leaves.length,2);
  // Isolate the Mosquito's metalwork. Plating or effects on the other
  // side of the collar must never count as an obstruction in this test.
  const solids = [];
  function step(dt) {
    model.update(dt);
    root.updateMatrixWorld(true);
    solids.length = 0;
    for (const part of [tunnel,...leaves]) part.traverseVisible(node=>{
      if (node.name==='Gate plating' && node.material.depthWrite && !node.material.transparent) solids.push(node);
    });
  }
  function hit(from,to) {
    const direction = to.clone().sub(from);
    const ray = new Raycaster(from,direction.normalize(),0,from.distanceTo(to));
    return ray.intersectObjects(solids,false)[0];
  }
  return {gate,step,hit,signal};
}

test('the inner airlock alone seals the centreline, former viewports and frame through release',()=>{
  const {gate,step,hit} = airlock();
  const end = gate.collar.y+gate.collar.hy;
  for (const dt of [0,.9,1.5,.74]) {
    step(dt);
    for (const x of [-gate.hx,-1.13,-.8,-.32,0,.32,.8,1.13,gate.hx]) {
      for (const z of [.04,1.35,2.05,2.49,2.50,2.67,3.31]) {
        assert.ok(hit(new Vector3(x,9.2,z),new Vector3(x,end,z)),`gap at ${x}, ${z}`);
      }
    }
    for (const s of [-1,1]) {
      const eye = new Vector3(s*1.98,8.85,2.05);
      for (const x of [-1.59,0,1.59]) {
        for (const z of [.1,2.05,2.49,3.31]) assert.ok(hit(eye,new Vector3(x,end,z)));
      }
    }
  }
});

test('the compact overhead spans the collar and door track after opening',()=>{
  const {gate,step,hit} = airlock();
  step(4.05);
  assert.equal(gate.collar.clearance,2.50);
  for (const x of [-1.59,-.74,0,.74,1.59]) {
    for (const y of [6.81,7.24,7.6,8.05,8.28,8.48,8.53]) {
      const top = hit(new Vector3(x,y,2.05),new Vector3(x,y,4));
      assert.ok(top && top.point.z>=2.5 && top.point.z<=2.53,`roof over ${x}, ${y} at ${top?.point.z}`);
    }
    assert.ok(hit(new Vector3(x,9,2.51),new Vector3(x,7,2.51)));
    assert.ok(!hit(new Vector3(x,8.541,2.05),new Vector3(x,8.541,2.76)));
  }
});

test('opened doors clear the lined tunnel, then reseal on reset',()=>{
  const {gate,step,hit,signal} = airlock();
  const approach = signal.color.clone();
  step(.9);
  const clamped = signal.color.clone();
  assert.ok(clamped.r>clamped.g && !clamped.equals(approach));
  step(2.7);
  assert.ok(!clamped.equals(signal.color) && signal.color.r>=signal.color.g);
  assert.ok(!hit(new Vector3(0,9,2.05),new Vector3(0,7,2.05)));
  for (const x of [-1.3,1.3]) assert.ok(hit(new Vector3(x,9,2.05),new Vector3(x,7,2.05)));
  step(.45);
  assert.ok(signal.color.g>signal.color.r);
  for (const x of [-gate.hx+.01,0,gate.hx-.01]) {
    for (const z of [.04,1.36,2.05,2.49]) {
      assert.ok(!hit(new Vector3(x,9,z),new Vector3(x,gate.collar.y-gate.collar.hy,z)),`obstruction at ${x}, ${z}`);
    }
  }
  for (const y of [7.21,7.56,7.96,8.1]) {
    const eye = new Vector3(0,y,2.05);
    for (const x of [-2,2]) assert.ok(hit(eye,new Vector3(x,y,2.05)));
    for (const z of [0,4]) assert.ok(hit(eye,new Vector3(0,y,z)));
  }
  gate.opening = false;
  step(0);
  assert.ok(signal.color.equals(approach));
  assert.ok(hit(new Vector3(.8,9,2.05),new Vector3(.8,gate.y,2.05)));
});
