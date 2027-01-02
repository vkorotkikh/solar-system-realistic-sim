import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Quaternion, Raycaster, Vector3 } from 'three';
import { createGoliath } from './rig.mjs';

const {root,pose,dispose} = createGoliath({field:true});
after(dispose);
const seat = root.getObjectByName('Pelvis');
const leaves = [1,2,3].map(i => root.getObjectByName('Lumbar '+i));
const loaded = {landing:1,brace:.37,rebound:.68};

function frame(options) {
  pose(options);
  root.updateMatrixWorld(true);
  // Measure between the pivots, independent of chest lean and hip travel.
  return leaves.slice(1).map((leaf,i) => leaf.position.distanceTo(leaves[i].position));
}

test('the back opens progressively on touchdown and returns to its rest arc', () => {
  const rest = frame();
  const initial = leaves.map(leaf => leaf.matrixWorld.clone());
  const rise = frame({airborne:true,verticalSpeed:4});
  const halfway = frame({landing:.5});
  const peak = frame(loaded);
  const upright = new Quaternion();
  assert.ok(seat.getWorldQuaternion(new Quaternion()).angleTo(upright) < .04);
  for (const [i,span] of peak.entries()) {
    assert.ok(rest[i] < rise[i] && rise[i] < halfway[i] && halfway[i] < span);
    assert.ok(span-rest[i] > .008 && span-rest[i] < .016,'slide travel '+(span-rest[i]));
    assert.ok(leaves[i].quaternion.angleTo(leaves[i+1].quaternion) > .05);
  }
  const settling = frame({landing:.3,rebound:.6});
  frame();
  for (const [i,span] of settling.entries()) assert.ok(rest[i] < span && span < peak[i]);
  for (const [i,leaf] of leaves.entries()) assert.ok(leaf.matrixWorld.equals(initial[i]));
});

// Cast towards the wearer from just behind each sleeve. Check the actual
// shells so a moving joint with its mesh still baked on the chest fails.
function surface(leaf,x,z,targets) {
  const origin = leaf.localToWorld(new Vector3(x,.08,z));
  const axis = new Vector3(0,-1,0).transformDirection(leaf.matrixWorld);
  const [hit] = new Raycaster(origin,axis,0,.11).intersectObjects(targets,false);
  assert.ok(hit,'open joint on '+leaf.name+' at '+[x,z]);
  return hit;
}

test('the back plates expose paired rails under load and keep the lining closed', () => {
  for (const [motion,finish] of [[loaded,'Goliath steel'],[{},'Goliath plate']]) {
    frame(motion);
    const visible = [];
    root.traverseVisible(part => { if (part.isMesh) visible.push(part); });
    for (const leaf of leaves.slice(0,2)) {
      for (const x of [-.009,.009]) {
        assert.equal(surface(leaf,x,.059,visible).object.material.name,finish);
      }
    }
  }
  const shells = leaves.flatMap(leaf => leaf.children);
  for (const motion of [loaded,{landing:.5},{airborne:true,verticalSpeed:4},
    {weapon:'rifle',stride:1,landing:1,kick:.7}]) {
    frame(motion);
    for (const [i,leaf] of leaves.slice(0,2).entries()) {
      for (let z=52; z<=74; z+=2) surface(leaf,0,z*.001,shells);
      // The 4 mm radius rail ends 104 mm behind the ray origin.
      for (const x of [-.009,.009]) {
        const socket = surface(leaf,x,.077,leaves[i+1].children);
        assert.ok(socket.distance < .1,'rail tip outside its socket on '+leaf.name);
      }
    }
  }
});
