import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { ragdoll } from './ragdoll.mjs';

const v = (x,y,z) => new Vector3(x,y,z);
function dummy() {
  const root = new Group();
  function node(x,y,z,parent=root) {
    const g = new Group();
    parent.add(g);
    g.position.set(x,y,z);
    return g;
  }
  const trunk = node(0,0,.962);
  const head = node(0,0,.856,trunk);
  const marker = node(.06,-.12,1.715);
  const limbs = [-1,1].map(side => {
    const thigh = node(0,side*.112,.962);
    thigh.rotation.y = -.179;
    const shin = node(.078,side*.112,.531);
    shin.rotation.y = .179;
    const foot = node(0,side*.112,.10);
    const upper = node(.015,side*.245,1.554);
    upper.rotation.y = -.676;
    const forearm = node(.218,side*.245,1.3);
    forearm.rotation.y = -2.531;
    return {thigh,shin,foot,upper,forearm,side};
  });
  return {root,trunk,head,marker,limbs};
}

const point = (node,z=0) => node.localToWorld(v(0,0,z));
const hit = {impact:{direction:v(-1,0,0),point:v(0,0,1.38),weapon:'rifle'}};

function pose(rig) {
  rig.root.updateMatrixWorld();
  return [...rig.root.children,rig.head].flatMap(node => node.matrixWorld.toArray());
}

test('the fall starts from the current stance, preserving limb lengths and the elbow hinge', () => {
  const rig = dummy(), fall = ragdoll(rig);
  const start = pose(rig);
  fall.start(hit);
  assert.deepEqual(pose(rig),start);
  for (let i=0;i<150;i++) {
    fall.update(1/60);
    for (const {thigh,shin,foot,upper,forearm} of rig.limbs) {
      assert.ok(point(thigh,-.438).distanceTo(point(shin))<.02);
      assert.ok(point(shin,-.438).distanceTo(point(foot))<.02);
      assert.ok(point(upper,-.325).distanceTo(point(forearm))<.02);
      const upperAxis = point(upper,-1).sub(point(upper));
      const forearmAxis = point(forearm,-1).sub(point(forearm));
      assert.ok(upperAxis.angleTo(forearmAxis)<2.71);
    }
  }
  const head = point(rig.head);
  assert.ok(head.x<-.8 && head.z<.4);
  fall.reset();
  assert.deepEqual(pose(rig),start);
});

test('a closed gate arrests the body, which falls further when the gate opens', () => {
  const rig = dummy();
  const gate = {x:-.79,y:0,hx:.1,hy:4,height:5,open:false};
  const bounds = {minX:-3,maxX:3,minY:-.60,maxY:3};
  const fall = ragdoll(rig,{plan:{panels:[gate],bounds,gate}});
  fall.start(hit);
  for (let i=0;i<300;i++) {
    fall.update(1/60);
    assert.ok(point(rig.head).x>-.56);
    assert.ok(point(rig.marker).y>=bounds.minY);
  }
  const supported = point(rig.head);
  assert.ok(supported.z>.55);
  gate.open = true;
  for (let i=0;i<180;i++) fall.update(1/60);
  assert.ok(point(rig.head).x<gate.x && point(rig.head).z<.4);
});

test('world-space impact and torque survive a rotated parent and different frame rates', () => {
  const rig = dummy();
  rig.root.position.set(5,-7,0);
  rig.root.rotation.z = Math.PI/2;
  const fall = ragdoll(rig);
  function strike(height,rate) {
    fall.reset();
    fall.start({impact:{direction:v(0,-1,0),point:v(5,-7,height)}});
    for (let i=0;i<rate/5;i++) fall.update(1/rate);
    return point(rig.head);
  }
  const high = strike(1.82,30);
  assert.ok(high.y<-7.10);
  assert.ok(high.distanceTo(strike(1.82,120))<1e-9);
  assert.ok(strike(.3,60).y>high.y+.04);
});

test('missing and nonfinite impacts cannot spoil a retry', () => {
  const rig = dummy(), fall = ragdoll(rig);
  const start = pose(rig);
  fall.start({velocity:v(Infinity,NaN),impact:{direction:v(0,NaN),point:v(NaN,2,3)}});
  for (const dt of [-1,0,NaN,Infinity]) fall.update(dt);
  assert.deepEqual(pose(rig),start);
  fall.update(1e6);
  assert.ok(pose(rig).every(Number.isFinite));
  fall.reset();
  fall.start();
  fall.update(.2);
  assert.ok(pose(rig).every(Number.isFinite));
  fall.reset();
  assert.deepEqual(pose(rig),start);
});
