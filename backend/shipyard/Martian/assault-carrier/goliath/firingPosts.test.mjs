import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createField } from './houseView.mjs';
import { createRoutes } from './route.mjs';
import { createDroneFire } from './droneFire.mjs';
import { createSquad } from './squad.mjs';
import { missionState, missionObstacles } from './missionState.mjs';

const hz = 120;
function setup(deck) {
  const {field,plan,open} = missionState(deck ? 'ship' : 'earth',deck || 1);
  if (deck===1) open(missionObstacles(plan));
  const eye = new Vector3(plan.spawn.x,plan.spawn.y,2.048);
  return {field,eye,...createSquad(field)};
}

for (const deck of [0,1,2,3]) {
  const name = deck ? 'Ship '+deck : 'Earth';
  test(name+' handoff puts a firing partner behind actual chest cover', () => {
    const {field,targets,step,eye} = setup(deck);
    step(1/hz,eye,[]);
    const first = targets.find(t => t.role==='cover');
    const mover = targets[first.partner];
    const goal = mover.goal.clone();
    const side = new Vector3(eye.y-goal.y,goal.x-eye.x,0).normalize();
    for (const offset of [-.18,0,.18]) {
      const chest = goal.clone().addScaledVector(side,offset);
      const segment = eye.clone().sub(chest).setLength(3).add(chest);
      assert.ok(field.blocked(chest,segment),'panel must shelter both sides of the vest');
    }
    assert.ok(!field.blocked(goal.clone().setZ(1.8),eye));
    let watching = false, returned = false;
    for (let i=0;i<10*hz;i++) {
      const events = [];
      step(1/hz,eye,events);
      for (const shot of events) {
        if (shot.targetId===first.id && mover.speed>.55) watching = true;
        if (shot.targetId!==mover.id || mover.role!=='cover' ||
            mover.position.distanceTo(goal)>.3) continue;
        assert.ok(mover.visible && mover.sheltered);
        assert.ok(field.blocked(mover.position,eye));
        assert.ok(!field.blocked(shot.position,eye));
        if (targets[mover.partner]?.speed>.55) returned = true;
      }
    }
    assert.ok(watching && returned,'both partners must fire during a crossing');
  });
}

test('a hit sends an outboard guard behind a riser, a partner fires, then the guard steps back out', () => {
  const {field,targets,step,eye,reset} = setup(1);
  // The side passage opens a line between the guard and armored riser.
  eye.set(-4,5.8,2.048);
  assert.ok(field.walkable(eye));
  const guard = targets[2];
  const initial = structuredClone(targets);
  function run() {
    const shots = [];
    let hiding = 0, helped = false, resumed = false, refuge;
    for (let i=0;i<8*hz;i++) {
      if (i===hz) {
        assert.ok(guard.visible);
        guard.impact = {id:1};
      }
      const events = [];
      step(1/hz,eye,events);
      shots.push(...events);
      if (guard.breaking) {
        refuge ??= guard.refuge.clone();
        assert.deepEqual(guard.refuge,refuge);
      }
      if (i>=hz && guard.sheltered && !guard.visible) {
        assert.ok(field.blocked(guard.position.clone().setZ(1.8),eye));
        hiding++;
        if (events.some(e => e.targetId!==guard.id)) helped = true;
      }
      for (const shot of events) if (shot.targetId===guard.id && i>=hz) {
        assert.ok(guard.visible && !guard.breaking);
        if (!resumed) {
          assert.ok(guard.position.distanceTo(refuge)>1);
          assert.ok(field.walkable(refuge,guard.position));
          assert.ok(!field.blocked(shot.position,eye));
          resumed = true;
        }
      }
    }
    assert.ok(hiding>hz/2 && helped && resumed);
    return shots;
  }
  const replay = run();
  reset();
  assert.deepEqual(structuredClone(targets),initial);
  assert.deepEqual(run(),replay);
});

test('a visible wing reports its own location, with no update for either hidden suit', () => {
  const plan = {
    kind:'ship',bounds:{minX:-12,maxX:12,minY:-12,maxY:12,ceiling:5.6},
    starts:[{x:0,y:-5}],spawn:{x:0,y:6},
    panels:[{x:3,y:4,hx:2,hy:.1,height:5.6}],
  };
  const field = {...createField(plan),...createRoutes(plan)};
  const {targets:[guard],step} = createSquad(field);
  const player = new Vector3(4,6,2.048), wing = player.clone().setX(0);
  for (const invalid of [null,{},wing.clone().setX(Infinity),wing.clone().setX(-30)]) {
    step(1/hz,player,[],invalid);
    assert.equal(guard.contact,null);
  }
  step(1/hz,player,[],wing);
  const reported = wing.clone();
  assert.ok(guard.visible && guard.wing);
  assert.deepEqual(guard.contact,reported);
  wing.x = 3.5;
  player.x = 2.5;
  const shots = [];
  for (let i=0;i<hz;i++) step(1/hz,player,shots,wing);
  assert.equal(guard.visible,false);
  assert.deepEqual(guard.contact,reported);
  assert.deepEqual(shots,[]);
});

test('changing opponents resets the warning and the nearer suit can intercept a round', () => {
  const field = createField({
    kind:'ship',bounds:{minX:-12,maxX:12,minY:-12,maxY:12,ceiling:5.6},panels:[],
  });
  for (const wingFirst of [true,false]) {
    const fire = createDroneFire(field);
    const player = new Vector3(0,wingFirst ? 6 : 0,2.048);
    const wing = new Vector3(0,wingFirst ? 0 : 6,2.048);
    const guard = {id:0,health:100,position:new Vector3(0,-5,1.38),yaw:Math.PI/2,
      visible:true,wing:wingFirst,speed:0,aim:0,flash:0};
    const shots = [];
    function run(ticks) {
      for (let i=0;i<ticks;i++) fire(1/hz,guard,player,[guard],shots,wing);
    }
    run(80);
    assert.ok(guard.aim>.5);
    guard.wing = !wingFirst;
    run(80);
    assert.deepEqual(shots,[]);
    run(hz*3);
    const hits = shots.filter(e => e.damage);
    assert.ok(hits.length);
    assert.ok(hits.every(e => !!e.wing===wingFirst && e.end.y<.3));
  }
});

test('guards can watch an occupied ramp without routing into the landing craft', () => {
  const {field,targets,step,eye} = setup(0);
  const {plan} = field;
  eye.y = plan.defenseLimitY+1.2;
  const shots = [];
  for (let i=0;i<hz*12;i++) {
    if (i===hz) targets[0].impact = {id:1};
    step(1/hz,eye,shots);
    for (const t of targets) {
      assert.ok(t.position.y<=plan.defenseLimitY);
      assert.ok((t.refuge ?? t.goal).y<=plan.defenseLimitY);
    }
  }
  assert.ok(shots.length);
});
