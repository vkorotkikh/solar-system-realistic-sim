import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, Color, Group, Raycaster, Vector3 } from 'three';
import { wearer } from './wearer.mjs';

const head = new Group();
wearer(head);
const [face] = head.children;

test('the wearer and goggles fit the helmet as one opaque vertex-coloured mesh', () => {
  assert.equal(head.children.length,1);
  assert.equal(face.material.name,'Goliath wearer');
  assert.ok(face.material.vertexColors && !face.material.transparent);
  const bounds = new Box3().setFromObject(head);
  assert.ok(bounds.min.x>=-.0731 && bounds.max.x<=.0731);
  assert.ok(bounds.min.y>-.18 && bounds.min.z>=1.939 && bounds.max.z<=2.117);
});

// Trace through the front of the face in millimetres relative to eye level.
function front(x,z) {
  const eye = new Vector3(x/1000,-.4,2.048+z/1000);
  const hits = new Raycaster(eye,new Vector3(0,1,0)).intersectObject(face);
  const [hit] = hits;
  assert.ok(hit,'missing surface at '+[x,z]);
  const {a,b,c} = hit.face;
  const tint = new Color(0,0,0);
  for (const [i,vertex] of [a,b,c].entries()) {
    const color = new Color().fromBufferAttribute(face.geometry.attributes.color,vertex);
    tint.add(color.multiplyScalar(hit.barycoord.getComponent(i)));
  }
  return {depth:-hit.point.y*1000,tint,spread:(hits.at(-1).distance-hit.distance)*1000};
}

test('one uninterrupted copper mirror spans both eyes and wraps down onto the cheeks', () => {
  const bridge = front(0,0);
  assert.ok(bridge.tint.r>3*bridge.tint.g && bridge.tint.g>bridge.tint.b);
  assert.ok(front(0,14).depth>bridge.depth+3,'missing brow clip');
  assert.ok(front(-40,0).tint.r>front(40,0).tint.r*2,'missing copper highlight');
  for (let x=-50;x<=50;x+=2) {
    const center = front(x,0), upper = front(x,5);
    assert.ok(Math.abs(upper.depth-center.depth)<.5,'break across eye line at '+x);
    assert.ok(Math.abs(upper.tint.r-center.tint.r)<.16,'unexpected eye detail at '+x);
  }
  for (const x of [-39,39]) {
    const guard = front(x,-36);
    assert.ok(guard.tint.b>guard.tint.r && guard.depth>front(x,-42).depth+7);
  }
});

test('the nose flares beneath the mirror and the broad chin rises below the lower lip', () => {
  const tip = front(0,-37);
  for (const side of [-1,1]) {
    assert.ok(tip.depth-front(side*5,-37).depth<4,'pointed nose tip');
    const wing = front(side*15,-41), cheek = front(side*22,-41);
    assert.ok(wing.depth>cheek.depth+8 && wing.depth>front(side*11,-44).depth+3);
    const cleft = front(side*11,-78);
    assert.ok(front(side*11,-69).depth>cleft.depth+4);
    assert.ok(front(side*11,-90).depth>cleft.depth+2);
  }
});

test('both lips meet in a recessed seam on one continuous surface', () => {
  for (const x of [-11,0,11]) {
    const upper = front(x,-61), seam = front(x,-64), lower = front(x,-67);
    // A ray can touch two triangles at a shared edge, both at the same depth.
    for (const sample of [upper,seam,lower]) assert.ok(sample.spread<.01,'lip overlay at '+x);
    assert.ok(Math.min(upper.depth,lower.depth)>seam.depth+.5,'flat lips at '+x);
    assert.ok(seam.tint.r<Math.min(upper.tint.r,lower.tint.r),'missing lip shadow at '+x);
  }
});
