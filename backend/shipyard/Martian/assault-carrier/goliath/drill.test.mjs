import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createDrill } from './drill.mjs';

const eye = new Vector3(0,8,2.048), forward = new Vector3(0,-1,0);
const muzzle = new Vector3(-.36,7.6,1.8), up = new Vector3(0,0,1);

function advance(drill,frames,trigger=false,direction=forward,hz=60) {
  const events = [];
  for (let i=0; i<frames; i++) events.push(...drill.step(1/hz,trigger,eye,direction,muzzle));
  return events;
}

function one(events,type) {
  const matches = events.filter(event => event.type === type);
  assert.equal(matches.length,1,type);
  return matches[0];
}

test('rotor indexes per shot and the pod shows the next round only after feeding', () => {
  const drill = createDrill();
  advance(drill,1,true,forward,30);
  assert.ok(Math.abs(drill.rotorAngle+Math.PI/6)<1e-6);
  advance(drill,1,false,forward,30);
  assert.ok(Math.abs(drill.rotorAngle)<1e-6);
  drill.select('missile');
  for (let shot=1;shot<=4;shot++) {
    advance(drill,1,true);
    assert.equal(drill.chambered,false);
    drill.select('wrist');
    advance(drill,59);
    assert.equal(drill.chambered,shot<4);
    drill.select('missile');
  }
  advance(drill,90);
  assert.equal(drill.chambered,true);
  assert.equal(drill.ammo,drill.capacity);
});

function near(point,expected) {
  assert.ok(point.distanceTo(expected)<1e-6,point.toArray()+' ≠ '+expected.toArray());
}

for (const [weapon,damage] of [['wrist',18],['rifle',42]]) {
  test(weapon+' draws from the muzzle to the nearest surface under the reticle', () => {
    const drill = createDrill();
    drill.select(weapon);
    const [center,front] = drill.targets;
    front.position.set(0,-5,eye.z);
    const events = advance(drill,1,true);
    const shot = one(events,'shot'), impact = one(events,'impact');
    assert.equal(shot.weapon,weapon);
    near(shot.position,muzzle);
    near(shot.end,impact.position);
    near(impact.position,new Vector3(0,-4.1,eye.z));
    assert.equal(front.health,100-damage);
    assert.equal(impact.damage,damage);
    assert.equal(center.health,100);
    assert.equal(drill.ammo,drill.capacity-1);
  });

  test(weapon+' awards one kill and caps damage until the drone respawns', () => {
    const drill = createDrill();
    drill.select(weapon);
    const events = advance(drill,60,true);
    assert.equal(one(events,'kill').weapon,weapon);
    const hits = events.filter(event => event.type==='impact' && event.damage>0);
    assert.equal(hits.reduce((sum,hit) => sum+hit.damage,0),100);
    assert.equal(drill.targets[0].health,0);
    advance(drill,120);
    assert.equal(drill.targets[0].health,0);
    advance(drill,60);
    assert.equal(drill.targets[0].health,100);
    assert.equal(drill.kills,1);
  });
}

test('the camera ray clips the drone within its radius even with an offset muzzle', () => {
  for (const x of [.899,.901]) {
    const drill = createDrill();
    const origin = new Vector3(x,eye.y,eye.z);
    const events = drill.step(1/60,true,origin,forward,muzzle);
    assert.equal(one(events,'impact').damage>0,x<.9);
    assert.equal(drill.targets[0].health<100,x<.9);
  }
});

test('missed shots terminate on all six hall surfaces without damaging drones', () => {
  for (const coords of [[-12,8,eye.z],[12,8,eye.z],[0,12,eye.z],[0,-38,9],[0,8,0],[0,8,10]]) {
    const drill = createDrill();
    const end = new Vector3(...coords);
    const events = advance(drill,1,true,end.clone().sub(eye).normalize());
    const impact = one(events,'impact');
    near(impact.position,end);
    near(one(events,'shot').end,end);
    assert.equal(impact.damage,0);
    assert.ok(drill.targets.every(target => target.health===100));
  }
});

test('the drones move with elapsed time and can be hit at their new positions', () => {
  const a = createDrill(), b = createDrill();
  const start = a.targets.map(target => target.position.clone());
  advance(a,120);
  advance(b,40,false,forward,20);
  a.targets.forEach((target,i) => near(target.position,b.targets[i].position));
  const moving = a.targets.find((target,i) => target.position.distanceTo(start[i])>.9);
  assert.ok(moving);
  const aim = moving.position.clone().sub(eye).normalize();
  advance(a,1,true,aim);
  assert.ok(moving.health<100);
});

test('a launched missile continues after switching, with one direct hit and local splash', () => {
  const drill = createDrill();
  drill.select('missile');
  const [center,close,far] = drill.targets;
  close.position.set(3,-10,eye.z);
  far.position.set(-7,-10,eye.z);
  const pod = new Vector3(.25,8,2.2);
  const launch = drill.step(.01,true,eye,forward,pod);
  const shot = one(launch,'shot');
  near(shot.position,pod);
  assert.equal(shot.end,undefined);
  assert.equal(center.health,100);
  drill.select('rifle');
  // Coarse frames exercise swept collision even when a drone fits between samples.
  const events = launch.concat(advance(drill,15,false,up,10));
  const trail = events.filter(event => event.type==='trail');
  const blast = one(events,'blast');
  assert.ok(trail.length>1);
  near(trail[0].position,pod);
  assert.ok(trail[0].end.z>pod.z && trail[0].end.x>pod.x);
  for (let i=1; i<trail.length; i++) near(trail[i].position,trail[i-1].end);
  near(trail.at(-1).end,blast.position);
  assert.equal(blast.weapon,'missile');
  assert.ok(Math.abs(blast.position.distanceTo(center.position)-.9)<1e-6);
  assert.equal(center.health,0);
  assert.ok(close.health>0 && close.health<100);
  assert.equal(far.health,100);
  assert.ok(Math.abs(blast.damage-(200-close.health))<1e-6);
  assert.equal(one(events,'kill').weapon,'missile');
  assert.equal(drill.kills,1);
});

test('a stray missile bursts at the hall boundary without scoring or hurting the operator in lanes', () => {
  for (const z of [2.2,9.999]) {
    const drill = createDrill();
    drill.select('missile');
    const pod = new Vector3(0,8,z), origin = new Vector3(0,8,z-.15);
    const launch = drill.step(1/60,true,origin,up,pod);
    const blast = one(launch.concat(advance(drill,60)),'blast');
    near(blast.position,new Vector3(0,8,10));
    assert.equal(blast.damage,0);
    assert.equal(drill.kills,0);
    assert.equal(drill.health,100);
  }
});

test('a tap shorter than one simulation tick keeps its weapon and aim', () => {
  const drill = createDrill();
  const events = advance(drill,1,true,forward,240);
  drill.select('missile');
  events.push(...advance(drill,10,false,up,240));
  assert.equal(one(events,'shot').weapon,'wrist');
  assert.ok(one(events,'impact').damage>0);
  assert.equal(drill.ammo,drill.capacity);
});

test('a tap fires once even when a slow frame spans several firing intervals', () => {
  for (const [weapon,dt] of [['wrist',.1],['rifle',.5],['missile',1.5]]) {
    const drill = createDrill();
    drill.select(weapon);
    const events = drill.step(dt,true,eye,forward,muzzle,true);
    assert.equal(one(events,'shot').weapon,weapon);
    assert.equal(drill.ammo,drill.capacity-1);
    assert.equal(one(advance(drill,1,true),'shot').weapon,weapon);
  }
});

test('holding fire consumes the same ammunition across frame rates', () => {
  const seconds = 1.25;
  for (const [weapon,capacity,rate] of [['wrist',90,15],['rifle',50,10],['missile',4,1]]) {
    const count = Math.ceil(seconds*rate);
    for (const hz of [20,60,120,144,240]) {
      const drill = createDrill();
      drill.select(weapon);
      assert.equal(drill.capacity,capacity);
      const events = advance(drill,hz*seconds,true,up,hz);
      assert.equal(events.filter(event => event.type==='shot').length,count,weapon+' at '+hz+' Hz');
      assert.equal(drill.ammo,drill.capacity-count);
    }
  }
});

test('switching preserves cooldown, partial magazines and reload progress', () => {
  const drill = createDrill();
  drill.reload();
  assert.equal(drill.reloading,0);
  advance(drill,1,true);
  drill.select('rifle');
  one(advance(drill,1,true),'shot');
  drill.select('wrist');
  assert.deepEqual(advance(drill,1,true),[]);
  assert.equal(drill.ammo,drill.capacity-1);
  drill.reload();
  const duration = drill.reloading;
  assert.ok(duration>0);
  assert.deepEqual(advance(drill,Math.floor(duration*30),true),[]);
  drill.reload();
  assert.ok(drill.reloading>0 && drill.reloading<duration);
  drill.select('rifle');
  assert.equal(drill.ammo,drill.capacity-1);
  assert.equal(drill.reloading,0);
  advance(drill,Math.ceil(duration*60));
  drill.select('wrist');
  assert.equal(drill.reloading,0);
  assert.equal(drill.ammo,drill.capacity);
});

test('empty magazines reload automatically and block firing until refilled', () => {
  const drill = createDrill();
  for (const weapon of ['wrist','rifle','missile']) {
    drill.select(weapon);
    for (let i=0; i<600 && drill.ammo; i++) advance(drill,1,true,up);
    assert.equal(drill.ammo,0);
    assert.ok(drill.reloading>0);
    const events = advance(drill,Math.floor(drill.reloading*60)-1,true,up);
    assert.ok(!events.some(event => event.type==='shot'));
    // The rifle already has a fresh magazine, but is still coming back on target.
    assert.equal(drill.ammo,weapon==='rifle' ? drill.capacity : 0);
    advance(drill,3);
    assert.equal(drill.ammo,drill.capacity);
  }
});

test('rifle reload follows the magazine, chamber and return to aim on the range clock', () => {
  const drill = createDrill();
  drill.select('rifle');
  drill.reload();
  assert.equal(drill.reloadProgress,0);
  assert.equal(drill.reloadStage,'');
  advance(drill,1,true,up,120);
  assert.equal(drill.rifleChambered,false);
  advance(drill,5,false,up,120);
  assert.equal(drill.rifleChambered,true);
  drill.reload();
  assert.equal(drill.reloading,2);
  let tick = 0;
  for (const [until,stage,ammo,chambered] of [
    [52,'reach',49,true], [53,'remove',0,false], [101,'swap',0,false],
    [120,'insert',0,false], [173,'seat',50,false], [192,'aim',50,true], [240,'',50,true],
  ]) {
    const events = advance(drill,until-tick,true,up,120);
    assert.equal(drill.reloadStage,stage);
    assert.equal(drill.ammo,ammo);
    assert.equal(drill.rifleSpares,until<120 ? 6 : 5);
    assert.equal(drill.rifleChambered,chambered);
    assert.equal(drill.chambered,true,'the pack has a separate feed');
    assert.equal(drill.reloadProgress,until===240 ? 0 : until/240);
    assert.equal(drill.reloading,(240-until)/120);
    assert.ok(events.every(event => event.type==='reload' && event.weapon==='rifle'));
    assert.deepEqual(events.map(event => event.stage),stage && stage!=='reach' ? [stage] : []);
    tick = until;
  }
  assert.equal(one(advance(drill,1,true),'shot').weapon,'rifle');
});

test('manual reload draws from each vest slot once and keeps that slot through the exchange', () => {
  const drill = createDrill();
  function suspend(slot,spares) {
    drill.select('wrist');
    advance(drill,180);
    assert.equal(drill.rifleSpares,spares);
    assert.equal(drill.rifleSlot,slot);
    drill.select('rifle');
    drill.reload();
  }
  drill.select('rifle');
  for (let slot=0; slot<6; slot++) {
    one(advance(drill,1,true,up),'shot');
    drill.reload();
    assert.equal(drill.rifleSlot,slot);
    advance(drill,119,false,up,120);
    suspend(slot,6-slot);
    assert.equal(one(advance(drill,1,false,up,120),'reload').stage,'insert');
    suspend(slot,5-slot);
    advance(drill,120,false,up,120);
    assert.equal(drill.reloading,0);
    assert.equal(drill.rifleSlot,slot);
    assert.equal(drill.rifleSpares,5-slot);
    assert.equal(drill.ammo,drill.capacity);
  }
  one(advance(drill,1,true,up),'shot');
  drill.reload();
  assert.equal(drill.reloading,0);
  assert.equal(drill.ammo,drill.capacity-1);
});

test('switching away suspends the rifle at every reload phase and reset clears it', () => {
  for (const ticks of [20,64,109,132,179,215]) {
    const drill = createDrill();
    drill.select('rifle');
    advance(drill,1,true);
    drill.reload();
    advance(drill,ticks,false,up,120);
    const before = () => [drill.reloadProgress,drill.reloadStage,drill.reloading,drill.ammo,drill.rifleChambered];
    const paused = before();
    drill.select('wrist');
    assert.equal(drill.rifleReloadProgress,paused[0]);
    assert.equal(drill.reloadProgress,0);
    assert.equal(drill.reloadStage,'');
    one(advance(drill,1,true),'shot');
    drill.reload();
    assert.deepEqual(advance(drill,180),[]);
    assert.equal(drill.rifleReloadProgress,paused[0]);
    assert.equal(drill.ammo,drill.capacity);
    drill.select('rifle');
    drill.reload();
    assert.deepEqual(before(),paused);
    drill.reset();
    drill.select('rifle');
    assert.deepEqual(before(),[0,'',0,50,true]);
    assert.equal(drill.rifleSpares,6);
    assert.equal(drill.rifleSlot,0);
    assert.equal(drill.rifleReloadProgress,0);
    one(advance(drill,1,true),'shot');
  }
});

test('rifle autoreload resumes once with the same cues and held shots at any frame rate', () => {
  for (const fps of [1,20,60,120,144,240]) {
    const drill = createDrill();
    drill.select('rifle');
    // The 50th round leaves at 4.9 s. Pause before the hand removes the empty.
    const events = advance(drill,5*fps,true,up,fps);
    assert.equal(drill.ammo,0);
    assert.equal(drill.rifleChambered,false);
    assert.equal(drill.reloadStage,'reach');
    drill.select('missile');
    assert.deepEqual(advance(drill,3*fps,false,up,fps),[]);
    drill.select('rifle');
    events.push(...advance(drill,3*fps,true,up,fps));
    const cues = events.filter(e => e.type==='reload');
    assert.deepEqual(cues.map(e => e.stage),['remove','swap','insert','seat','aim']);
    assert.equal(events.filter(e => e.type==='shot').length,61);
    assert.equal(drill.ammo,39);
  }
});

test('holding fire exhausts the loaded rifle and six spares until reset at any frame rate', () => {
  for (const fps of [1,20,60,120,144,240]) {
    const drill = createDrill();
    drill.select('rifle');
    const events = advance(drill,48*fps,true,up,fps);
    assert.equal(events.filter(e => e.type==='shot').length,350);
    assert.equal(events.filter(e => e.type==='reload' && e.stage==='insert').length,6);
    assert.equal(drill.rifleSpares,0);
    assert.equal(drill.rifleSlot,5);
    assert.equal(drill.ammo,0);
    assert.equal(drill.reloading,0);
    drill.reload();
    drill.reload();
    assert.deepEqual(advance(drill,3*fps,true,up,fps),[]);
    drill.reset();
    assert.equal(drill.rifleSpares,6);
    assert.equal(drill.rifleSlot,0);
    drill.select('rifle');
    assert.equal(drill.ammo,drill.capacity);
  }
});

test('reset clears score, timers, in-flight missiles and drone motion', () => {
  const drill = createDrill();
  advance(drill,60,true);
  assert.equal(drill.kills,1);
  drill.reload();
  drill.select('missile');
  one(advance(drill,1,true),'shot');
  drill.reset();
  assert.equal(drill.weapon,'wrist');
  assert.equal(drill.kills,0);
  for (const weapon of ['wrist','rifle','missile']) {
    drill.select(weapon);
    assert.equal(drill.ammo,drill.capacity);
    assert.equal(drill.reloading,0);
  }
  const fresh = createDrill();
  assert.deepEqual(drill.targets,fresh.targets);
  fresh.select('missile');
  assert.deepEqual(advance(drill,1,true,up),advance(fresh,1,true,up));
  assert.deepEqual(advance(drill,120),advance(fresh,120));
  assert.deepEqual(drill.targets,fresh.targets);
});
