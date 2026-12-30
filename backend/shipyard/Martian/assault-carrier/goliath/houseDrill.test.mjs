import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createDrill } from './drill.mjs';
import { spawn } from './houseLayout.mjs';
import { blocked } from './houseTrace.mjs';
import { createRouter } from './route.mjs';
import { createSquad } from './squad.mjs';

const gate = new Vector3(spawn.x,spawn.y,2.048);
const facing = new Vector3(0,-1,0);

test('the squad waits for the operator, stops on defeat and resets with a full suit', () => {
  const drill = createDrill(createSquad());
  drill.select('rifle');
  const starts = drill.targets.map(t => t.position.clone());
  assert.deepEqual(drill.step(10,false,gate,facing,gate),[]);
  assert.deepEqual(drill.targets.map(t => t.position),starts);
  assert.equal(drill.elapsed,0);
  assert.deepEqual([drill.armor,drill.health],[100,100]);
  drill.begin();
  const opening = drill.step(5,false,gate,facing,gate);
  const damage = opening.reduce((sum,event) => sum+event.damage,0);
  assert.ok(damage>0 && damage<100);
  assert.deepEqual([drill.armor,drill.health],[100-damage,100]);
  const events = drill.step(30,false,gate,facing,gate);
  const hits = events.filter(e => e.type==='hostile' && e.damage);
  assert.ok(hits.length>1);
  assert.deepEqual([drill.armor,drill.health],[0,0]);
  assert.ok(drill.over && !drill.playing);
  const endTime = drill.elapsed;
  assert.deepEqual(drill.step(5,true,gate,facing,gate),[]);
  assert.equal(drill.elapsed,endTime);
  drill.reset();
  drill.select('rifle');
  assert.deepEqual(drill.targets.map(t => t.position),starts);
  assert.deepEqual([drill.over,drill.playing,drill.elapsed,drill.armor,drill.health,drill.ammo,drill.rifleSpares],
    [false,false,0,100,100,50,6]);
});

test('the gate screen breaks a missile lock and stops rifle shots in a crouch', () => {
  const drill = createDrill(createSquad());
  drill.select('missile');
  const sentry = drill.targets[0];
  drill.step(.4,false,gate,sentry.position.clone().sub(gate).normalize(),gate);
  assert.equal(drill.seeker.progress,1);
  const low = gate.clone().setZ(1.368);
  const line = sentry.position.clone().sub(low).normalize();
  drill.step(.1,false,low,line,low);
  assert.equal(drill.seeker.progress,0);
  drill.select('rifle');
  const [shot,impact] = drill.step(.1,true,low,line,low);
  assert.ok(drill.playing);
  assert.ok(shot.end.y>4);
  assert.equal(impact.damage,0);
  assert.equal(sentry.health,100);
});

test('the rear patrol stays out of the gate fight until the operator advances', () => {
  const drill = createDrill(createSquad());
  drill.select('rifle');
  const eye = gate.clone(), direction = facing.clone();
  const route = createRouter()(eye,new Vector3(-2,-34,eye.z));
  assert.ok(route.length);
  drill.begin();
  // Follow a walkable path and aim at the first exposed torso. The rest
  // of the squad must stay down even if this takes longer than a lane reset.
  for (let frame=0; frame<1800 && !drill.over; frame++) {
    if (frame===300) {
      const rear = drill.targets.at(-1);
      assert.equal(rear.health,100);
      assert.ok(rear.position.y < -20);
    }
    if (frame>300 && route.length) {
      const delta = route[0].clone().sub(eye);
      eye.add(delta.clampLength(0,1/30));
      if (eye.distanceTo(route[0])<.001) route.shift();
    }
    const contact = drill.targets.find(t => t.health && !blocked(eye,t.position));
    if (contact) direction.subVectors(contact.position,eye).normalize();
    drill.step(1/30,!!contact,eye,direction,eye);
  }
  assert.ok(eye.y<0 && drill.health>0);
  assert.ok(drill.over && !drill.playing);
  assert.equal(drill.kills,drill.targets.length);
  assert.deepEqual(drill.step(5,true,eye,direction,eye),[]);
});
