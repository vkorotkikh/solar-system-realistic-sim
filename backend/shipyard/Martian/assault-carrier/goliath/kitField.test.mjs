import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createGoliath } from './rig.mjs';

function muzzle(root,name) {
  const nodes = root.getObjectsByProperty('name',name+' muzzle');
  assert.equal(nodes.length,1,name+' muzzle');
  return nodes[0];
}

// Check the baked shells themselves. A named anchor can survive a missing barrel.
function nearShell(joint,tip) {
  const point = new Vector3();
  for (const part of joint.children) {
    if (!part.isMesh || !part.visible) continue;
    const vertices = part.geometry.attributes.position;
    for (let i=0; i<vertices.count; i++) {
      point.fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld);
      if (point.distanceToSquared(tip) < .025**2) return true;
    }
  }
  return false;
}

test('standard hero and rack carry a right wrist gun and backpack launcher', t => {
  const hero = createGoliath(), rack = createGoliath({detail:'rack',field:true});
  t.after(hero.dispose);
  t.after(rack.dispose);
  const wrist = muzzle(hero.root,'Wrist'), missile = muzzle(hero.root,'Missile');
  assert.equal(wrist.parent.name,'Right elbow');
  assert.equal(missile.parent.name,'Torso');
  const gun = wrist.getWorldPosition(new Vector3()), pod = missile.getWorldPosition(new Vector3());
  const hand = hero.root.getObjectByName('Right wrist'), shoulder = hero.root.getObjectByName('Left shoulder');
  assert.ok(gun.x < 0 && gun.z < hand.getWorldPosition(new Vector3()).z);
  assert.ok(pod.y > 0 && pod.z > shoulder.getWorldPosition(new Vector3()).z);
  const barrel = new Vector3(0,-1,0).transformDirection(wrist.matrixWorld);
  assert.ok(barrel.dot(hand.position.clone().normalize()) > .99);
  assert.ok(new Vector3(0,-1,0).transformDirection(missile.matrixWorld).z > .99);
  for (const {root} of [hero,rack]) {
    root.updateMatrixWorld(true);
    assert.ok(!root.getObjectByName('Rifle muzzle'));
    assert.ok(nearShell(root.getObjectByName('Right elbow'),gun),'missing wrist gun');
    assert.ok(!nearShell(root.getObjectByName('Left elbow'),new Vector3(-gun.x,gun.y,gun.z)),'mirrored gun');
    assert.ok(nearShell(root.getObjectByName('Torso'),pod),'missing missile pack');
  }
  rack.root.traverse(part => {
    if (part.isMesh) return;
    assert.ok(part.children.length,'empty rack anchor '+part.name);
    const meshes = part.children.filter(child => child.isMesh);
    assert.equal(new Set(meshes.map(mesh => mesh.material.name)).size,meshes.length,part.name);
  });
});

test('field weapons aim, recoil and stow cleanly across walking and boost poses', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  t.after(dispose);
  const wrist = muzzle(root,'Wrist'), rifle = muzzle(root,'Rifle'), missile = muzzle(root,'Missile');
  const right = root.getObjectByName('Right wrist'), left = root.getObjectByName('Left wrist');
  assert.ok(!rifle.parent.visible);
  function checkPose(options={}) {
    pose(options);
    root.updateMatrixWorld(true);
    root.traverse(part => assert.ok(part.matrixWorld.elements.every(Number.isFinite),part.name));
    assert.equal(rifle.parent.visible,options.weapon==='rifle');
    if (rifle.parent.visible) {
      // The rifle origin is the trigger grip, 34 cm aft of the support grip.
      assert.ok(nearShell(right,rifle.parent.getWorldPosition(new Vector3())),'trigger grip');
      assert.ok(nearShell(left,rifle.parent.localToWorld(new Vector3(0,-.34,0))),'support grip');
    }
  }
  checkPose();
  const rest = [right.matrixWorld.clone(),left.matrixWorld.clone()];
  for (const [weapon,tip] of [['wrist',wrist],['rifle',rifle]]) {
    for (const headPitch of [-.25,.25]) {
      const options = {weapon,headPitch,time:1,stride:.8,gaitPhase:2,travelAngle:Math.PI/2};
      checkPose(options);
      const aim = new Vector3(0,-Math.cos(headPitch),Math.sin(headPitch));
      assert.ok(new Vector3(0,-1,0).transformDirection(tip.matrixWorld).dot(aim) > .99,weapon);
      const start = tip.getWorldPosition(new Vector3());
      assert.ok(start.y < -.4 && nearShell(tip.parent,start),weapon);
      checkPose({...options,kick:1});
      assert.ok(tip.getWorldPosition(new Vector3()).distanceTo(start) > 1e-4,weapon);
      checkPose(options);
      assert.ok(tip.getWorldPosition(new Vector3()).distanceTo(start) < 1e-6,weapon);
      checkPose({weapon,airborne:true,boost:true,headPitch:headPitch < 0 ? -.8 : .65,kick:.5});
    }
  }
  checkPose({weapon:'missile',stride:1,gaitPhase:4});
  assert.ok(nearShell(missile.parent,missile.getWorldPosition(new Vector3())));
  checkPose();
  assert.ok(right.matrixWorld.equals(rest[0]) && left.matrixWorld.equals(rest[1]));
});
