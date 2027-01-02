import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Mesh, Quaternion, Vector3 } from 'three';
import { launchFragment } from './breakupMotion.mjs';

const hit = {
  kind:'rail', direction:[0,-1,0], entry:[0,10,0], entryNormal:[0,1,0],
  end:[0,-10,0], exit:[0,-10,0], exitNormal:[0,-1,0], energy:1, remainingEnergy:.7,
};

function fragment({size=[2,2,2], event=hit, point=event.entry, center=point, random=()=>.5} = {}) {
  const mesh = new Mesh(new BoxGeometry(...size));
  mesh.position.fromArray(center);
  const origin = mesh.position.clone();
  const move = launchFragment(mesh,event,point,random);
  return { mesh, move, drift:() => mesh.position.clone().sub(origin) };
}

test('fragment drift and spin use absolute time and draw no randomness after release', () => {
  let draws = 0;
  const a = fragment({random:() => (++draws % 7)/7});
  const count = draws;
  a.move(.5);
  const half = a.drift(), q = a.mesh.quaternion.clone();
  a.move(1);
  assert.ok(half.multiplyScalar(2).distanceTo(a.drift()) < 1e-12);
  assert.ok(q.clone().multiply(q).angleTo(a.mesh.quaternion) < 1e-7);
  assert.ok(q.angleTo(new Quaternion()) > .1);
  const pose = a.mesh.position.clone(), rotation = a.mesh.quaternion.clone();
  a.move(0);
  assert.deepEqual(a.mesh.position.toArray(),hit.entry);
  assert.ok(a.mesh.quaternion.equals(new Quaternion()));
  for (let frame=1; frame<=120; frame++) a.move(frame/120);
  assert.ok(a.mesh.position.equals(pose) && a.mesh.quaternion.equals(rotation));
  assert.equal(draws,count);
});

test('entry and exit fragments scatter across the exposed side of their own surface', () => {
  for (const point of [hit.entry,hit.exit]) {
    const velocities = Array.from({length:12}, (_,i) => {
      const a = fragment({point,random:() => i/12});
      a.move(1);
      return a.drift();
    });
    assert.ok(velocities.every(v => v.y * point[1] > 0));
    for (const axis of ['x','z']) {
      assert.ok(velocities.some(v => v[axis] > 1) && velocities.some(v => v[axis] < -1));
    }
  }
});

test('large, distant and weakly struck pieces drift more slowly', () => {
  function speed(options) {
    const a = fragment(options);
    a.move(1);
    return a.drift().length();
  }
  const short = speed({size:[1,1,1]}), broad = speed({size:[10,.2,10]});
  assert.ok(broad > 3 && broad < 9 && short > broad && short < 20);
  assert.ok(speed({center:[12,10,0]}) < speed());
  assert.ok(speed({event:{...hit,energy:.25}}) < speed());
  assert.ok(speed({point:hit.exit}) < speed());
});

test('off-centre impulses turn opposite edges in opposite senses, resisted by box inertia', () => {
  function spinZ(offset,size) {
    const a = fragment({point:[offset,10,0],center:hit.entry,size});
    a.move(.1);
    return a.mesh.quaternion.z;
  }
  assert.equal(spinZ(0),0);
  assert.ok(spinZ(1) > 0 && spinZ(-1) < 0);
  // Equal masses with different dimensions perpendicular to Z.
  assert.ok(spinZ(1,[2,1,8]) > spinZ(1,[2,8,1]));
});

test('blast separates pieces radially from the internal blast centre', () => {
  const event = {...hit,kind:'blast',exit:null,exitNormal:null,end:[5,8,0],radius:29};
  for (const side of [-1,1]) {
    const a = fragment({event,center:[5+side*4,10,0]});
    a.move(1);
    assert.ok(a.drift().x * side > 0 && a.drift().y > 0);
  }
});

test('flat, sliver and point bounds give finite, bounded poses', () => {
  for (const size of [[2,0,3],[1e-12,7,0],[0,0,0]]) {
    const a = fragment({size,random:() => .99});
    a.move(.1);
    assert.ok(a.drift().length() > 0 && a.drift().length() < 2);
    assert.ok(Math.abs(a.mesh.quaternion.length()-1) < 1e-12);
    assert.ok(a.mesh.quaternion.angleTo(new Quaternion()) < .51);
  }
});

test('a through hit on one component sends its far-side fragments out of the exit', () => {
  // One contact per component, even when both holes belong to that part.
  const a = fragment({point:hit.entry,center:[0,-9,0]});
  a.move(.5);
  assert.ok(a.drift().y < 0);
});
