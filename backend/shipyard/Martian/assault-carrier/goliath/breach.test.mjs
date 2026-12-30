import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { breach } from './breach.mjs';
import { earthPlan } from './earthPlan.mjs';
import { shipPlan } from './shipPlan.mjs';
import { pod } from './pod.mjs';

test('Earth gate slides clear, vents once and reseals on reset',()=>{
  const plan = earthPlan();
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

test('missing gates start clear without a discharge',()=>{
  for (const deck of [shipPlan(2),shipPlan(3)]) {
    const root = new Group();
    breach(root,deck).update(.12);
    root.traverseVisible(node=>assert.ok(!node.isMesh && !node.isSprite));
  }
});

function boarding(open=false) {
  const root = new Group(), plan = shipPlan(1), {gate} = plan;
  gate.open = open;
  gate.opening = !open;
  pod(root,plan);
  const clamps = root.getObjectByName('Boarding clamps');
  const signal = root.getObjectByName('Collar signal').material;
  const rest = clamps.position.y;
  const model = breach(root,plan);
  const fx = root.getObjectByName('Breach discharge');
  const rim = root.getObjectByName('Torn hull');
  function sealed(x=0,z=2) {
    const solids = [];
    root.updateMatrixWorld(true);
    root.getObjectByName('Receiving hull').traverseVisible(node=>{
      if (node.isMesh && !node.material.transparent) solids.push(node);
    });
    const ray = new Raycaster(new Vector3(x,gate.y+2,z),new Vector3(0,-1,0));
    return ray.intersectObjects(solids,false).length>0;
  }
  return {model,root,gate,clamps,rest,signal,fx,rim,sealed};
}

test('the boarding collar makes contact before a single hull blast and resets cleanly',()=>{
  const {model,root,gate,clamps,rest,signal,fx,rim,sealed} = boarding();
  for (let run=0;run<2;run++) {
    assert.ok(sealed() && sealed(-1.5) && sealed(1.5));
    assert.equal(clamps.position.y,rest);
    assert.ok(signal.emissive.r>signal.emissive.g);
    assert.ok(!fx.visible && !rim.visible);
    assert.equal(model.update(.85),false);
    assert.ok(model.contact && !model.bang && model.shake);
    assert.equal(model.update(.8),false);
    assert.ok(!model.contact && !model.bang && !fx.visible);
    assert.ok(sealed() && sealed(-1.5) && sealed(1.5));
    assert.ok(Math.abs(clamps.position.y-rest+.12)<1e-6);
    assert.equal(model.update(.7),false);
    assert.ok(model.bang && fx.visible && rim.visible && gate.ruptured);
    assert.ok(!model.unseal && !gate.open && sealed(0,1) && sealed(-1,1) && sealed(1,1));
    assert.ok(model.flash>0 && model.flash<=1 && model.shake);
    for (const dt of [-1,NaN,Infinity,undefined]) {
      assert.equal(model.update(dt),false);
      assert.ok(!model.bang && !model.contact);
    }
    root.traverse(node=>{
      if (node.isInstancedMesh) assert.ok(node.instanceMatrix.array.every(Number.isFinite));
    });
    assert.equal(model.update(.5),false);
    assert.equal(model.phase,'Seal check');
    assert.ok(!model.unseal && sealed(0,1) && !model.bang);
    assert.equal(model.update(.25),false);
    assert.ok(model.unseal && model.boarding.travel===0 && sealed(0,1));
    assert.equal(model.update(.5),false);
    assert.equal(model.phase,'Opening inner doors');
    assert.ok(!model.unseal && !sealed(0,1) && sealed(1.25,1));
    assert.ok(model.boarding.clear<0 && model.boarding.travel>0 && model.boarding.travel<1);
    assert.equal(model.update(.5),true);
    assert.ok(!model.phase && !model.bang && !fx.visible && model.boarding.clear>0);
    assert.ok(signal.emissive.g>signal.emissive.r);
    gate.opening = false;
    gate.open = true;
    assert.equal(model.update(3),false);
    assert.ok(!fx.visible && rim.visible && !model.shake && !model.flash);
    for (const x of [-1.3,0,1.3]) for (const z of [.05,1.2,2.3,gate.collar.clearance-.02]) assert.ok(!sealed(x,z),`blocked at ${x} ${z}`);
    assert.ok(sealed(0,gate.collar.clearance+.02));
    assert.ok(sealed(1.59));
    gate.open = false;
    model.update(0);
    gate.opening = true;
  }
});

test('an already breached ship keeps the torn edge without replaying the entry',()=>{
  const {model,fx,rim,sealed} = boarding(true);
  assert.equal(model.update(.5),false);
  assert.ok(!sealed() && rim.visible && !fx.visible);
  assert.ok(!model.bang && !model.contact && !model.phase && !model.flash && !model.shake);
});

test('a mid-blast reset cancels sound and motion and a slow frame cannot miss the next blast',()=>{
  const {model,gate,fx,rim,sealed} = boarding();
  assert.equal(model.update(2.35),false);
  assert.ok(model.contact && model.bang && fx.visible);
  gate.opening = false;
  model.update(0);
  assert.ok(sealed() && !fx.visible && !rim.visible);
  assert.ok(!model.bang && !model.contact && !model.phase && !model.flash && !model.shake);
  gate.opening = true;
  assert.equal(model.update(4.2),true);
  assert.ok(model.contact && model.bang && rim.visible);
  model.update(.01);
  assert.ok(!model.contact && !model.bang && !fx.visible && !model.shake);
});

test('the sealed airlock obstructs both oblique views of the hull on approach',()=>{
  const {root} = boarding();
  const surfaces = [];
  root.updateMatrixWorld(true);
  root.getObjectByName('Receiving hull').traverseVisible(node=>{
    if (node.isMesh) surfaces.push(node);
  });
  const eye = new Vector3(0,11,2.04);
  for (const x of [-2,2]) {
    const throughCorner = new Vector3(x,5.97,0).sub(eye);
    const ray = new Raycaster(eye,throughCorner.clone().normalize(),0,throughCorner.length());
    assert.ok(ray.intersectObjects(surfaces,false).length);
  }
});

test('reduced motion preserves the locked interval without a flash or camera kick',()=>{
  const {model,gate,rim,sealed,root} = boarding();
  for (const dt of [.85,1.5,.74]) {
    assert.equal(model.update(dt,true),false);
    assert.equal(model.flash,0);
    assert.equal(model.shake,0);
    assert.ok(sealed(0,1));
  }
  assert.ok(model.unseal && gate.ruptured && rim.visible);
  assert.ok(root.getObjectByName('Sheared conduits').rotation.x===0);
  assert.equal(model.update(1,true),true);
  assert.ok(!sealed());
});
