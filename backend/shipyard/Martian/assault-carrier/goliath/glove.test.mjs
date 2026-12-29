import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Group, Vector3 } from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { glove, poseGlove } from './glove.mjs';
import { createGoliath } from './rig.mjs';

// The five woven finger liners each start at the pad. Opposite vertices
// in every third ring bracket the centre of the corresponding joint.
function joints(liner) {
  return [11,8,5,2].map(ring => liner.getVertexPosition(8*ring,new Vector3())
    .lerp(liner.getVertexPosition(8*ring+4,new Vector3()),.5));
}

test('fingers extend on arcs from fixed knuckles and tuck back under load', () => {
  const hand = new Group();
  glove(hand,1,true);
  const liners = hand.children.filter(mesh => mesh.material.name==='Goliath weave').slice(-5);
  const held = liners.map(joints);
  let last = 0;
  for (const amount of [-1,-.5,0,.25,.5,.75,1]) {
    poseGlove(hand,amount);
    const fingers = liners.map(joints);
    const tips = fingers.map(finger => finger.at(-1));
    for (const [i,finger] of fingers.entries()) {
      const rest = held[i];
      assert.ok(finger[0].distanceTo(rest[0])<1e-6);
      for (let j=1; j<finger.length; ++j) {
        const length = rest[j].distanceTo(rest[j-1]);
        assert.ok(Math.abs(finger[j].distanceTo(finger[j-1])-length)<.0006,'bone changed length');
      }
      const travel = tips[i].distanceTo(rest.at(-1));
      if (amount===-1) assert.ok(travel>.006 && travel<.015);
      if (amount===1) assert.ok(travel>.04);
    }
    const span = tips[3].y-tips[0].y;
    if (amount>0) assert.ok(span>last,'fingers did not fan out');
    last = span;
    assert.ok(tips[0].distanceTo(tips[4])>.025,'thumb crossed the index pad');
  }
});

// Sample in the mesh frame so wrist rotations cannot mask a frozen glove.
function bounds(hand) {
  const point = new Vector3(), box = new Box3();
  for (const part of hand.children) {
    for (let i=0; i<part.geometry.attributes.position.count; ++i) {
      box.expandByPoint(part.getVertexPosition(i,point));
    }
  }
  return box;
}

test('free hands brace and squeeze, then return exactly to the weapon grips', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  t.after(dispose);
  for (const side of ['Left','Right']) {
    const hand = root.getObjectByName(side+' wrist');
    assert.equal(hand.children.length,5);
    pose();
    const held = bounds(hand);
    pose({brace:1});
    const open = bounds(hand);
    assert.equal(open.max.z,held.max.z);
    assert.ok(open.min.z<held.min.z-.025 && open.min.y<held.min.y-.03);
    for (const part of hand.children) {
      const {attributes,morphAttributes} = part.geometry;
      for (const key of ['position','normal']) {
        assert.ok(morphAttributes[key].every(attr => attr.count===attributes[key].count));
      }
    }
    pose({landing:1});
    assert.ok(bounds(hand).min.z>held.min.z+.002);
    pose({brace:1,clearance:.475});
    const tucked = bounds(hand);
    assert.ok(open.min.y<tucked.min.y && tucked.min.y<held.min.y,'a close wall limits finger spread');
    pose({weapon:'wrist',brace:1});
    assert.deepEqual(bounds(hand),side==='Right' ? held : open);
    pose({weapon:'rifle',brace:1});
    assert.deepEqual(bounds(hand),held);
    assert.ok(hand.children.every(part => part.morphTargetInfluences.every(w => w===0)));
  }
});

test('rack gloves remain static with two batches and no morph buffers', () => {
  const hand = new Group();
  glove(hand,1,false);
  batch(hand);
  poseGlove(hand,1);
  assert.equal(hand.children.length,2);
  for (const part of hand.children) assert.deepEqual(part.geometry.morphAttributes,{});
});
