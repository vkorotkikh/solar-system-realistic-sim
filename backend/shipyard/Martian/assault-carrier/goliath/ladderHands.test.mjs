import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group, MathUtils, Vector3 } from 'three';
import { touchdownY } from '../dropshipHull.mjs';
import { sternY } from './earthPlan.mjs';
import { ladderHands } from './ladderHands.mjs';
import { createGoliath } from './rig.mjs';

function eye(p) {
  const height = 2.43*MathUtils.clamp((p-.14)/.64,0,1);
  return new Vector3(0,sternY-4.4-.15*MathUtils.smoothstep(p,.35,.52),height-.532-touchdownY);
}

// Measure the compressed glove pads against the actual tread, sill and
// grip profiles in skiff coordinates, including animated finger vertices.
function clearance(group,distance) {
  const point = new Vector3();
  let nearest = Infinity;
  for (const part of group.children) {
    for (let i=0;i<part.geometry.attributes.position.count;i++) {
      part.getVertexPosition(i,point).applyMatrix4(part.matrixWorld);
      nearest = Math.min(nearest,distance(Math.abs(point.x),point.z+touchdownY,sternY-point.y));
    }
  }
  return nearest;
}

test('gloves seat on successive rungs, the sill and both rails while elbows follow the climb', t => {
  const actor = createGoliath({field:true});
  t.after(actor.dispose);
  const {root,update,dispose} = ladderHands(actor.root);
  t.after(dispose);
  const rung = i => (x,y,z) => Math.max(x-.338,y-(-2.299+i*.268+(z>3.98 ? .033 : .03)),z-4.018,3.874-z);
  const sill = (x,y,z) => Math.max(y-.25,z-3.76);
  const rail = h => (x,y,z) => Math.max(Math.hypot(x-.675,y-h)-.028,z-4.2,3.862-z);
  for (const [p,side,distance] of [
    [.1,'Left',rung(6)], [.2,'Right',rung(7)], [.28,'Left',rung(8)], [.37,'Right',sill],
    [.48,'Left',rail(.72)], [.56,'Right',rail(.72)], [.65,'Left',rail(1.149)], [.69,'Right',rail(1.149)],
  ]) {
    const wrist = root.getObjectByName(side+' wrist');
    update(p,eye(p));
    root.updateMatrixWorld(true);
    const gap = clearance(wrist,distance);
    assert.ok(Math.abs(gap)<.004,side+' glove gap '+gap+' m at '+p);
    const planted = wrist.matrixWorld.clone();
    update(p+.01,eye(p+.01));
    root.updateMatrixWorld(true);
    assert.deepEqual(wrist.matrixWorld,planted);
  }
});

test('the wrist gun clears the post and opening fingers between the upper rails', t => {
  const actor = createGoliath({field:true});
  t.after(actor.dispose);
  const {root,update,dispose} = ladderHands(actor.root);
  t.after(dispose);
  const rotor = root.getObjectByName('Wrist rotor');
  const muzzle = root.getObjectByName('Wrist muzzle');
  const glove = root.getObjectByName('Right wrist');
  const point = new Vector3();
  // The camera in Walk is 32 mm higher than in the Earth mission.
  for (const lift of [0,.032]) for (let k=620;k<=690;k+=3) {
    const p = k/1000, view = eye(p);
    view.z += lift;
    update(p,view);
    root.updateMatrixWorld(true);
    const gap = clearance(rotor,(x,y,z) => Math.max(Math.hypot(x-.675,z-3.767)-.038,y-1.177,.25-y));
    assert.ok(gap>.003,'rotor at the rail post at '+p);
    // In muzzle space +Y runs down the barrel towards the elbow.
    const inverse = muzzle.matrixWorld.clone().invert();
    let nearest = Infinity;
    for (const part of glove.children) {
      const transform = inverse.clone().multiply(part.matrixWorld);
      for (let i=0;i<part.geometry.attributes.position.count;i++) {
        const {x,y,z} = part.getVertexPosition(i,point).applyMatrix4(transform);
        nearest = Math.min(nearest,Math.max(-y,y-.108,Math.hypot(x,z)-(y<.096 ? .0435 : .0465)));
      }
    }
    assert.ok(nearest>.003,'finger in the rotating cluster at '+p);
  }
});

test('reversing the climb preserves arm lengths, shared hardware and independent finger curl', t => {
  const actor = createGoliath({field:true});
  t.after(actor.dispose);
  const {root,update,dispose} = ladderHands(actor.root);
  new Group().add(root);
  const original = actor.root.getObjectByName('Left wrist').children[0];
  const glove = root.getObjectByName('Left wrist').children[0];
  assert.equal(glove.geometry,original.geometry);
  assert.equal(glove.material,original.material);
  assert.notEqual(glove.morphTargetInfluences,original.morphTargetInfluences);
  const rest = original.morphTargetInfluences.slice();
  for (const p of [0,1,NaN]) {
    update(p);
    assert.equal(root.visible,false);
  }
  const poses = [];
  const previous = new Map();
  for (let k=1;k<780;k++) {
    update(k/1000,eye(k/1000));
    assert.equal(root.visible,true);
    for (const side of ['Left','Right']) {
      const joint = name => root.getObjectByName(side+' '+name).position;
      const length = name => actor.root.getObjectByName(side+' '+name).position.length();
      const elbow = joint('elbow');
      if (k>1) assert.ok(previous.get(side).distanceTo(elbow)<.05,side+' elbow flipped at '+k);
      previous.set(side,elbow.clone());
      assert.ok(Math.abs(elbow.distanceTo(joint('shoulder'))-length('elbow'))<1e-8);
      assert.ok(Math.abs(joint('wrist').distanceTo(joint('elbow'))-length('wrist'))<1e-8);
    }
    poses[k] = glove.morphTargetInfluences.slice();
  }
  assert.notDeepEqual(poses[120],poses[220]);
  for (let k=779;k>=1;k--) {
    update(k/1000,eye(k/1000));
    assert.deepEqual(glove.morphTargetInfluences,poses[k]);
  }
  dispose();
  assert.equal(root.parent,null);
  assert.deepEqual(original.morphTargetInfluences,rest);
});
