import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { humanoid } from './humanoid.mjs';
import { createSquad } from './squad.mjs';

test('practice chassis matches the hit silhouette and raises the marker to the firing origin', () => {
  const {root,update,dispose} = humanoid(0);
  const target = createSquad().targets[0];
  update(0,target,0);
  const box = new Box3().setFromObject(root,true);
  assert.ok(Math.abs(box.min.z)<1e-6 && Math.abs(box.max.z-1.97)<.01);
  assert.ok(Math.abs(root.getObjectByName('head').getWorldPosition(new Vector3()).z-1.82)<.01);
  const marker = root.getObjectByName('marker');
  const muzzle = () => marker.localToWorld(new Vector3(.5,0,0));
  assert.ok(muzzle().z<1.4);
  target.aim = 1;
  update(.8,target,.8);
  const expected = new Vector3(.56,-.12,0).applyAxisAngle(new Vector3(0,0,1),target.yaw)
    .add(target.position).setZ(1.715);
  assert.ok(muzzle().distanceTo(expected)<1e-6);
  target.flash = .09;
  update(.81,target,.01);
  assert.ok(muzzle().z>expected.z);
  dispose();
});

test('boots contact the floor during travel and a reset restores the original pose after a hit', () => {
  const {root,update,dispose} = humanoid(2);
  const squad = createSquad(), target = squad.targets[2];
  const boots = root.children.filter(part => part.name==='foot');
  function pose() {
    root.updateMatrixWorld();
    return root.children.map(part => part.matrixWorld.toArray());
  }
  update(0,target,0);
  const start = pose();
  for (let i=1;i<=120;i++) {
    target.velocity.set(Math.cos(.1*i)*2,Math.sin(.1*i)*2,0);
    update(i/60,target,1/60);
    root.updateMatrixWorld();
    const soles = boots.map(boot => new Box3().setFromObject(boot,true).min.z);
    assert.ok(Math.abs(Math.min(...soles))<1e-6);
  }
  target.health -= 25;
  update(2.1,target,.1);
  assert.ok(root.getObjectByName('head').material.emissive.r>0);
  target.health = 0;
  update(2.2,target,.1);
  assert.equal(root.visible,false);
  squad.reset();
  update(0,target,0);
  assert.equal(root.visible,true);
  assert.deepEqual(pose(),start);
  dispose();
});

test('the squad shares geometry until its last chassis is removed', () => {
  const a = humanoid(0), b = humanoid(1);
  const geometry = a.root.getObjectByName('trunk').geometry;
  assert.equal(b.root.getObjectByName('trunk').geometry,geometry);
  let releases = 0;
  geometry.addEventListener('dispose',() => releases++);
  a.dispose();
  a.dispose();
  assert.equal(releases,0);
  b.dispose();
  assert.equal(releases,1);
});

test('a sidestep plants a boot while the helmet, hands and pitched bore stay on target', t => {
  const {root,update,dispose} = humanoid(3);
  t.after(dispose);
  const target = createSquad().targets[0];
  const marker = root.getObjectByName('marker'), head = root.getObjectByName('head');
  const boots = root.children.filter(node => node.name==='foot');
  const arms = root.children.filter(node => node.name==='forearm');
  const world = node => node.getWorldPosition(new Vector3());
  const dt = 1/60;
  target.aim = 1;
  target.visible = true;
  target.velocity.set(2.6,0,0);
  update(0,target,0);
  let planted = 0;
  for (let i=1;i<=180;i++) {
    const before = boots.map(world);
    target.position.addScaledVector(target.velocity,dt);
    target.pitch = .62*Math.sin(i*.05);
    update(i*dt,target,dt);
    if (boots.some((boot,j) => boot.position.z===.1 && world(boot).distanceTo(before[j])<.001)) planted++;
    assert.ok(world(head).distanceTo(target.position.clone().setZ(1.82))<.1);
    const muzzle = marker.localToWorld(new Vector3(.5,0,0));
    const expected = target.position.clone().setZ(1.715+.5*Math.sin(target.pitch));
    expected.x += .12;
    expected.y += .06+.5*Math.cos(target.pitch);
    assert.ok(expected.distanceTo(muzzle)<1e-6);
    for (const [j,arm] of arms.entries()) {
      const grip = marker.localToWorld(new Vector3(j ? .325 : .158,j ? .055 : -.055,-.105));
      assert.ok(arm.localToWorld(new Vector3(0,0,-.325)).distanceTo(grip)<.01);
    }
  }
  assert.ok(planted>150,'one boot should stay planted between footfalls');
});

test('between bursts the marker stays raised but the warning resets', t => {
  const {root,update,dispose} = humanoid(0);
  t.after(dispose);
  const target = createSquad().targets[0];
  const marker = root.getObjectByName('marker');
  const light = root.getObjectByName('sensor').material.color;
  target.visible = true;
  target.aim = 1;
  update(0,target,0);
  const alarm = light.g;
  target.aim = 0;
  for (let i=1;i<=60;i++) update(i/60,target,1/60);
  assert.ok(marker.localToWorld(new Vector3(.5,0,0)).z>1.55);
  assert.ok(light.g>alarm+.4);
  target.visible = false;
  for (let i=61;i<=120;i++) update(i/60,target,1/60);
  assert.ok(marker.localToWorld(new Vector3(.5,0,0)).z<1.4);
});
