import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Vector3 } from 'three';
import { createDrill } from './drill.mjs';
import { createField } from './houseView.mjs';
import { createRoutes } from './route.mjs';
import { soldier } from './soldier.mjs';
import { createSquad } from './squad.mjs';

const dt = 1/60;
const up = new Vector3(0,0,1);
const world = node => node.getWorldPosition(new Vector3());
const bounds = node => new Box3().setFromObject(node,true);

function setup(t,kind='ship') {
  const plan = {
    kind,bounds:{minX:-17,maxX:17,minY:-44,maxY:14,ceiling:5.6},
    panels:[],starts:[{x:2,y:-4}],spawn:{x:8,y:1},
  };
  const field = {...createField(plan),...createRoutes(plan)};
  const drill = createDrill(createSquad(field),field);
  const [target] = drill.targets;
  const actor = soldier(target.id,field);
  t.after(actor.dispose);
  const {root,update} = actor;
  update(0,target,0);
  const head = root.getObjectByName('head'), marker = root.getObjectByName('marker');
  return {actor,root,update,target,drill,head,marker};
}

function checkStride(t,heading) {
  const {root,update,target,marker} = setup(t);
  const boots = root.children.filter(n => n.name==='foot');
  const gloves = root.getObjectsByProperty('name','glove');
  assert.equal(boots.length,2);
  assert.equal(gloves.length,2);
  target.aim = 1;
  target.speed = 2.6;
  target.velocity.set(target.speed,0,0).applyAxisAngle(up,target.yaw+heading);
  const lift = [0,0];
  // Count frames with a stationary sole. Allow brief handovers at heel strike.
  let planted = 0;
  for (let i=1;i<=120;i++) {
    const before = boots.map(world);
    target.position.addScaledVector(target.velocity,dt);
    update(i*dt,target,dt);
    root.updateMatrixWorld();
    const soles = boots.map(boot => bounds(boot).min.z);
    assert.ok(Math.abs(Math.min(...soles))<.003);
    if (boots.some((boot,j) => soles[j]<.003 && world(boot).distanceTo(before[j])<.001)) planted++;
    for (const [j,glove] of gloves.entries()) {
      lift[j] = Math.max(lift[j],soles[j]);
      const grip = marker.localToWorld(new Vector3(j ? .325 : .182,j ? .055 : -.055,-.115));
      assert.ok(world(glove).distanceTo(grip)<.015);
    }
  }
  assert.ok(lift.every(z => z>.06));
  assert.ok(planted>100, 'the supporting boot slides between heel strikes');
}

test('running boots alternate support while the hands stay on both grips', t => checkStride(t,0));
test('strafing plants a boot in world space with the rifle still raised', t => checkStride(t,-Math.PI/2));

test('raising the carbine follows the shot origin and pitch before recoil', t => {
  const {marker,head,target,update} = setup(t);
  const muzzle = () => marker.localToWorld(new Vector3(.5,0,0));
  assert.ok(muzzle().z<1.45);
  assert.ok(world(head).distanceTo(target.position.clone().setZ(1.82))<.1);
  target.aim = 1;
  target.pitch = .18;
  for (let i=1;i<=30;i++) update(i*dt,target,dt);
  const expected = new Vector3(.06+.5*Math.cos(target.pitch),-.12,1.715+.5*Math.sin(target.pitch))
    .applyAxisAngle(up,target.yaw).add(target.position.clone().setZ(0));
  assert.ok(muzzle().distanceTo(expected)<.01);
  target.flash = .09;
  update(31*dt,target,dt);
  assert.ok(muzzle().z>expected.z+.01);
});

test('a round caught by armor transfers one impulse to the upper body', t => {
  const {drill,target,head,update} = setup(t);
  const origin = new Vector3(8,1,1.38);
  const direction = target.position.clone().sub(origin).normalize();
  const rest = world(head);
  // Fire on a sub-tick so the squad has not yet moved or changed stance.
  drill.step(1/240,true,origin,direction,origin);
  assert.equal(target.health,100);
  assert.ok(target.impact);
  update(dt,target,dt);
  assert.ok(world(head).sub(rest).dot(direction)>.03);
  for (let i=2;i<=60;i++) update(i*dt,target,dt);
  assert.ok(world(head).distanceTo(rest)<.01, 'a stale impact keeps retriggering flinch');
});

function pose(root) {
  root.updateMatrixWorld();
  const matrices = [];
  root.traverse(node => matrices.push(...node.matrixWorld.elements));
  return matrices;
}

function checkFall(t,kind) {
  const {root,head,marker,drill,target,update} = setup(t,kind);
  const initial = pose(root);
  let frame = 0;
  function advance(frames) {
    for (let i=0;i<frames;i++) update(++frame*dt,target,dt);
  }
  target.aim = 1;
  target.yaw = 0;
  advance(60);
  const upright = world(head);
  target.health = 0;
  target.impact = {id:1,weapon:'rifle',direction:new Vector3(1,0,0),point:target.position.clone()};
  advance(1);
  assert.ok(world(head).distanceTo(upright)<.2);
  advance(29);
  const heightAfterHalfSecond = world(head).z;
  advance(450);
  const settled = pose(root);
  assert.ok(root.visible && settled.every(Number.isFinite));
  assert.ok(world(head).x>upright.x+.25 && world(head).z<.55);
  assert.ok(Math.abs(bounds(root).min.z)<.04);
  assert.ok(bounds(marker).max.z<.4);
  assert.ok(world(marker).distanceTo(target.position.clone().setZ(0))<2, 'rifle launched on release');
  advance(60);
  assert.deepEqual(pose(root),settled);
  drill.reset();
  update(0,target,0);
  assert.deepEqual(pose(root),initial);
  return heightAfterHalfSecond;
}

test('body and carbine settle and reset under Earth and ship gravity', t => {
  const earth = checkFall(t,'earth'), ship = checkFall(t,'ship');
  assert.ok(ship>earth+.15, 'the same impact should fall more slowly under ship gravity');
});

test('malformed motion cannot spoil a retry', t => {
  const {root,target,update,drill} = setup(t);
  const initial = pose(root);
  target.velocity.set(Infinity,NaN,0);
  target.pitch = target.aim = target.flash = NaN;
  target.impact = {id:1,direction:new Vector3(NaN,0,0)};
  update(dt,target,NaN);
  update(2*dt,target,dt);
  assert.ok(pose(root).every(Number.isFinite));
  drill.reset();
  update(0,target,0);
  assert.deepEqual(pose(root),initial);
});

test('deck removal releases model resources exactly once', t => {
  const {actor,root} = setup(t);
  new Group().add(root);
  const resources = new Set();
  root.traverse(({geometry,material}) => {
    if (geometry) resources.add(geometry);
    if (material) resources.add(material);
    if (material?.map) resources.add(material.map);
  });
  assert.ok(resources.size>0);
  const released = new Set();
  for (const resource of resources) resource.addEventListener('dispose',() => {
    assert.ok(!released.has(resource));
    released.add(resource);
  });
  actor.dispose();
  actor.dispose();
  assert.equal(root.parent,null);
  assert.equal(released.size,resources.size);
});
