import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { bay } from '../boardingBay.mjs';
import { exercise, missionObstacles, missionState } from './missionState.mjs';
import { missionWorld } from './missionWorld.mjs';
import { createSquad } from './squad.mjs';
import { createDrill } from './drill.mjs';
import { deployments } from './deployment.mjs';

const eye = p=>new Vector3(p.x,p.y,2.048);

test('the mounted pod waits for its occupant, seals the gangway, then releases the mock hull',()=>{
  assert.equal(exercise('#trainer'),'trainer');
  assert.equal(exercise('#ship'),'ship');
  assert.ok(missionState('ship').plan.gate.opening);
  const {plan,field,action,seal,open,visit} = missionState('trainer');
  const {gate,airlock,spawn,insertion,exit} = plan;
  const scene = new Scene(), world = missionWorld(scene,plan);
  const walls = missionObstacles(plan);
  const outside = eye(insertion), inside = eye(spawn), passage = eye({x:0,y:5.9});
  assert.equal(seal(walls,insertion),false);
  assert.ok(field.walkable(outside,inside));
  assert.ok(!field.walkable({x:1.5,y:22}));
  for (let i=0;i<100;i++) assert.equal(world.update(outside,.1),false);
  assert.equal(world.phase,'Board Mosquito 01');
  assert.equal(world.cabinTime,0);
  assert.ok(!world.ready && !gate.ruptured && airlock.open);
  assert.equal(action(inside,false),'seal');
  assert.ok(seal(walls,inside));
  assert.equal(seal(walls,inside),false);
  assert.equal(action(inside,false),null);
  assert.equal(field.route(inside,outside).length,0);
  assert.ok(field.blocked(inside,outside));
  assert.ok(walls.some(w=>w.y===airlock.y && w.c===1 && w.s===0));
  world.update(inside,.79);
  assert.equal(world.phase,'Sealing aft hatch');
  assert.ok(!gate.opening && !world.contact);
  const events=[];
  for (let i=0;i<58;i++) {
    const clear = world.update(inside,.09);
    if (world.contact) events.push('clamp');
    if (world.bang) events.push('breach');
    if (world.unseal) events.push('release');
    if (!world.ready) {
      assert.ok(field.blocked(inside,passage));
      assert.equal(field.route(inside,passage).length,0);
    }
    if (clear) {
      events.push('pass');
      open(walls);
    }
  }
  assert.deepEqual(events,['clamp','breach','release','pass']);
  assert.ok(world.ready && gate.open && !airlock.open);
  assert.ok(field.walkable(inside,passage));
  assert.ok(!field.blocked(inside,passage));
  assert.equal(action(exit,true),null);
  visit(passage);
  assert.equal(action(exit,true),'lift');
  assert.equal(action(exit,false),null);
  world.dispose();
  assert.equal(scene.children.length,0);
});

for (const deck of [1,2,3]) {
  test('trainer deck '+deck+' has reachable defenders, crew starts and a shared lift',()=>{
    const mission = missionState('trainer',deck);
    const {plan,field,seal,open} = mission;
    const {bounds,spawn,gate,starts,exit} = plan;
    const walls = missionObstacles(plan);
    assert.equal(bounds.maxX,bay.halfWidth);
    assert.ok(bounds.ceiling<bay.pitch);
    assert.equal(bounds.minY,bay.minY);
    assert.equal(bounds.maxY,deck===1 ? bay.maxY : bay.front);
    if (gate) {
      seal(walls,spawn);
      open(walls);
    }
    // These are the actual three wing offsets in wing.mjs on lift arrival.
    const allies = gate ? [plan.wing,...deployments] :
      [[.67,-2.45],[-1.45,-1.85],[1.85,-.4]].map(([x,dy])=>({x,y:spawn.y+dy}));
    for (const point of [...allies,...starts,...(exit?[exit]:[])]) {
      assert.ok(field.route(spawn,point).length,JSON.stringify(point));
    }
    if (deck>1) {
      const last = missionState('trainer',deck-1).plan.exit;
      assert.ok(field.walkable(last,spawn));
      assert.ok(Math.hypot(last.x-spawn.x,last.y-spawn.y)<1.2);
    }
    assert.equal(!!exit,deck<3);
    const squad=createSquad(field);
    const contact=eye(gate?{x:0,y:5.85}:spawn);
    for(let i=0;i<240;i++) squad.step(1/120,contact,[],allies.map(eye));
    for(const target of squad.targets) assert.ok(field.walkable(target.position));
  });
}

test('a rifle run can clear the course and reach each lift with the remaining supplies',()=>{
  let supplies;
  for (const deck of [1,2,3]) {
    const {plan,field,seal,open,visit,action} = missionState('trainer',deck);
    const drill = createDrill(createSquad(field),field);
    drill.select('rifle');
    if (supplies) {
      drill.restore(supplies);
      assert.deepEqual(drill.supplies(),supplies);
    }
    const marine = eye(plan.spawn);
    if (plan.airlock) {
      const walls = missionObstacles(plan);
      seal(walls,marine);
      open(walls);
    }
    if (deck===3) assert.ok(field.blocked(marine,eye({x:0,y:-.71})));
    drill.begin();
    // Walk the actual route graph. Stop to fire when a sight line opens.
    for (let tick=0;tick<1500 && !drill.over;tick++) {
      const opponents = drill.targets.filter(t=>t.health>0)
        .sort((a,b)=>marine.distanceTo(a.position)-marine.distanceTo(b.position));
      if (action(marine,!opponents.length)==='lift') break;
      const visible = opponents.find(t=>!field.blocked(marine,t.position));
      if (!visible) {
        const goal = opponents[0]?.position ?? plan.exit;
        const [next] = field.route(marine,goal);
        assert.ok(next,'blocked route on '+plan.title);
        marine.add(next.sub(marine).clampLength(0,.1));
        visit(marine);
      }
      const aim = visible ? visible.position.clone().sub(marine).normalize() : new Vector3(0,1,0);
      drill.step(1/30,!!visible,marine,aim,marine);
    }
    assert.equal(drill.kills,plan.starts.length);
    assert.ok(drill.health>0);
    assert.equal(drill.over,deck===3);
    if (plan.exit) assert.equal(action(marine,true),'lift');
    supplies = drill.supplies();
  }
});
