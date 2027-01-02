import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createDrill } from './drill.mjs';
import { createField } from './houseView.mjs';

const eye = new Vector3(0,18,2.048), forward = new Vector3(0,-1,0);
const gate = () => ({x:0,y:7,hx:2,hy:.2,height:5.6,open:false,kind:'gate'});
const lift = {x:0,y:-41};

// Stationary squad for precise shot placement and deterministic incoming bursts.
function mission({door=null,exit=null,positions=[[0,-16]],step=()=>{}}={}) {
  const plan = {
    kind:'ship',gate:door,entered:!door,exit,panels:door ? [door] : [],
    bounds:{minX:-17,maxX:17,minY:-44,maxY:20,ceiling:5.6},
  };
  const targets = positions.map(([x,y],id) => ({id,yaw:Math.PI/2,position:new Vector3(x,y,1.38)}));
  const reset = () => { for (const target of targets) target.health = 100; };
  const drill = createDrill({targets,step,reset},createField(plan));
  drill.select('rifle');
  return {drill,plan};
}

function shoot(drill,x,z) {
  const aim = drill.targets[0].position.clone().setX(x).setZ(z).sub(eye).normalize();
  return drill.step(.1,true,eye,aim,eye,true).find(e => e.type==='impact');
}

test('the mission hall, closed gate, muzzle and lock all use the same cover', () => {
  const door = gate();
  const {drill} = mission({door,positions:[[0,5],[1.5,8]]});
  const hidden = drill.targets[0], exposed = drill.targets[1];
  const aim = hidden.position.clone().sub(eye).normalize();
  const [shot,miss] = drill.step(.1,true,eye,aim,hidden.position,true);
  assert.deepEqual(shot.position,eye);
  assert.ok(Math.abs(miss.position.y-7.2)<1e-8);
  assert.equal(miss.damage,0);
  drill.select('missile');
  drill.step(.5,false,eye,aim,eye);
  assert.equal(drill.seeker.progress,0);
  const events = drill.step(2,true,eye,aim,eye,true);
  assert.ok(events.some(e => e.type==='blast' && e.damage>0));
  assert.equal(hidden.health,100);
  assert.equal(hidden.impact,null);
  assert.ok(exposed.health<100);
  assert.equal(exposed.impact.weapon,'missile');
  assert.ok(exposed.impact.direction.x>0);
  assert.ok(Math.abs(exposed.impact.direction.length()-1)<1e-9);
  door.open = true;
  drill.step(.5,false,eye,aim,eye);
  assert.equal(drill.seeker.progress,1);
  drill.select('rifle');
  const [,wall] = drill.step(.1,true,eye,forward,eye,true);
  assert.deepEqual(wall.position,new Vector3(0,-44,eye.z));
  assert.ok(shoot(drill,0,1.38).damage>0);
});

test('a direct missile strike retains its surface point and momentum after changing weapons', () => {
  const {drill} = mission();
  const target = drill.targets[0];
  const aim = target.position.clone().sub(eye).normalize();
  drill.select('missile');
  drill.step(.5,false,eye,aim,eye);
  drill.step(.1,true,eye,aim,eye,true);
  drill.select('wrist');
  const events = drill.step(2,false,eye,forward,eye);
  const blast = events.find(e => e.type==='blast');
  const trail = events.filter(e => e.type==='trail').at(-1);
  assert.equal(drill.kills,1);
  assert.equal(target.impact.weapon,'missile');
  assert.deepEqual(target.impact.point,blast.position);
  assert.ok(target.impact.direction.distanceTo(trail.end.clone().sub(trail.position).normalize())<1e-8);
});

test('mission hits use the body location, independent plates and a separate impact snapshot', () => {
  const {drill} = mission({positions:[[0,-16],[4,-16]]});
  const [target,other] = drill.targets;
  const plate = target.armor;
  assert.ok(plate>0);
  drill.select('wrist');
  const first = shoot(drill,0,1.38);
  assert.ok(first.damage>0);
  assert.ok(target.armor<plate && target.health===100);
  assert.equal(other.armor,plate);
  const hit = target.impact;
  assert.equal(hit.weapon,'wrist');
  assert.deepEqual(hit.point,first.position);
  assert.ok(hit.direction.distanceTo(first.position.clone().sub(eye).normalize())<1e-8);
  first.position.set(0,0,0);
  drill.select('rifle');
  shoot(drill,0,1.38);
  assert.ok(hit.point.y<0 && hit.id<target.impact.id);
  assert.equal(target.armor,0);
  const before = target.health;
  shoot(drill,0,1.38);
  const torso = before-target.health;
  assert.ok(torso>0);
  for (const [x,z] of [[.145,.55],[.32,1.4]]) {
    drill.reset();
    drill.select('rifle');
    const limb = shoot(drill,x,z);
    assert.ok(limb.damage>0 && limb.damage<torso);
    assert.equal(target.armor,plate);
  }
  const critical = shoot(drill,0,1.82);
  assert.ok(critical.damage>torso);
  assert.equal(target.health,0);
  assert.equal(drill.kills,1);
  assert.equal(shoot(drill,0,1.82).damage,0);
  drill.reset();
  assert.deepEqual([target.impact,target.health,target.armor,drill.kills],[null,100,plate,0]);
});

test('kills leave the lift usable and victory requires a breached and entered gate', () => {
  const door = gate();
  for (const exit of [null,lift]) {
    door.open = false;
    const {drill,plan} = mission({door,exit,positions:[[0,12]]});
    shoot(drill,0,1.82);
    assert.equal(drill.kills,1);
    assert.equal(drill.over,false);
    door.open = true;
    assert.equal(drill.over,false);
    plan.entered = true;
    assert.equal(drill.over,!exit);
    assert.equal(drill.playing,!!exit);
  }
});

test('suit plates absorb incoming fire before health and a fresh deck preserves injuries and ammo', () => {
  const {drill} = mission({step(dt,eye,events) {
    events.push({type:'hostile',damage:6});
  }});
  const hits = drill.step(1/120,true,eye,forward,eye);
  assert.equal(hits.find(e => e.type==='hostile').damage,6);
  assert.deepEqual([drill.armor,drill.health],[94,100]);
  drill.select('wrist');
  drill.step(16/120,true,eye,forward,eye,true);
  assert.deepEqual([drill.armor,drill.health],[0,98]);
  drill.select('missile');
  drill.step(1/120,true,eye,forward,eye);
  const fresh = mission().drill;
  fresh.restore(JSON.parse(JSON.stringify(drill.supplies())));
  assert.deepEqual([fresh.armor,fresh.health,fresh.ammo],[100,92,49]);
  fresh.select('wrist');
  assert.equal(fresh.ammo,89);
  fresh.select('missile');
  assert.equal(fresh.ammo,3);
  assert.deepEqual([fresh.elapsed,fresh.playing,fresh.missiles.length],[0,false,0]);
  drill.step(1,false,eye,forward,eye);
  assert.deepEqual([drill.armor,drill.health,drill.over],[0,0,true]);
  drill.reset();
  assert.deepEqual([drill.armor,drill.health,drill.over],[100,100,false]);
});

test('lifting during an exchange never spends a rifle spare twice or loses a drawn magazine', () => {
  for (const ticks of [0,52,53,101,119,120,172,173,192,240]) {
    const {drill} = mission();
    drill.step(.1,true,eye,forward,eye,true);
    drill.reload();
    drill.step(ticks/120,false,eye,forward,eye);
    drill.select('wrist');
    const fresh = mission().drill;
    fresh.restore(drill.supplies());
    fresh.step(2,false,eye,forward,eye);
    assert.deepEqual([fresh.ammo,fresh.rifleSpares],ticks<53 ? [49,6] : [50,5],'tick '+ticks);
    const next = mission().drill;
    next.restore(fresh.supplies());
    assert.deepEqual(next.supplies(),fresh.supplies());
  }
});

test('empty mounted feeds resume on the next deck, but an exhausted rifle stays empty', () => {
  const {drill} = mission();
  drill.step(48,true,eye,forward,eye);
  assert.deepEqual([drill.ammo,drill.rifleSpares],[0,0]);
  drill.select('wrist');
  drill.step(6,true,eye,forward,eye);
  assert.equal(drill.ammo,0);
  const fresh = mission().drill;
  fresh.restore(drill.supplies());
  fresh.step(3,true,eye,forward,eye);
  assert.deepEqual([fresh.ammo,fresh.rifleSpares],[0,0]);
  fresh.select('wrist');
  assert.equal(fresh.ammo,fresh.capacity);
});

test('malformed frames do not fire shots, poison the clock or consume a magazine', () => {
  const {drill} = mission();
  const bad = new Vector3(NaN,1,1);
  for (const [dt,origin,aim] of [[NaN,eye,forward],[-1,eye,forward],[Infinity,eye,forward],
    [Number.MAX_VALUE,eye,forward],[.1,bad,forward],[.1,eye,bad],[.1,eye,new Vector3()]]) {
    assert.deepEqual(drill.step(dt,true,origin,aim,eye),[]);
  }
  assert.deepEqual([drill.elapsed,drill.ammo],[0,50]);
  const [shot] = drill.step(.1,true,eye,forward,bad);
  assert.deepEqual(shot.position,eye);
  assert.equal(drill.ammo,49);
});

test('reject a malformed supply transfer without changing the current load', () => {
  const {drill} = mission();
  const before = drill.supplies();
  for (const invalid of [null,{}, {health:-1}, {...before,health:10,rifle:51},
    {...before,health:NaN}, {...before,health:10,wrist:5.5}, {...before,health:10,rifleSpares:7}]) {
    drill.restore(invalid);
    assert.deepEqual(drill.supplies(),before);
  }
});
