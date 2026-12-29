import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { landingRamp, touchdownY } from '../dropshipHull.mjs';
import { descent } from './descent.mjs';
import { earthPlan, hingeY, skiffFloor, toeY } from './earthPlan.mjs';
import { missionState } from './missionState.mjs';

const deck = landingRamp.y-touchdownY;
const point = ({x,y},z) => new Vector3(x,y,z);
const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-8,actual+' vs '+expected);

test('both suits clear the pressure doors and tread continuously from the cabin to the plaza', () => {
  const {field,plan} = missionState('earth');
  assert.deepEqual(plan.spawn,{x:0,y:19});
  assert.ok(plan.spawn.y<plan.defenseLimitY && plan.defenseLimitY<toeY);
  assert.ok(point(plan.insertion,0).distanceTo(point(plan.wing,0))>1);
  for (const start of [plan.insertion,plan.wing]) {
    assert.ok(field.walkable(start,{x:start.x,y:plan.spawn.y}));
    assert.ok(field.route(start,plan.spawn).length);
    assert.ok(!field.walkable(start,{x:5,y:start.y}));
    assert.ok(!field.walkable(start,{x:0,y:plan.bounds.maxY-1}));
    assert.ok(field.blocked(point(start,4),new Vector3(5,start.y,4)));
    near(skiffFloor(start.x,start.y),deck);
    near(skiffFloor(start.x,hingeY),deck);
    near(skiffFloor(start.x,toeY),deck-landingRamp.drop);
    let previous = deck;
    for (let y=start.y;y>plan.spawn.y;y-=.05) {
      const z = skiffFloor(start.x,y);
      assert.ok(z<=previous && previous-z<.027);
      previous = z;
    }
    near(previous,0);
  }
  for (const [x,y] of [[NaN,hingeY],[0,Infinity],[0,NaN],[12,hingeY],[0,45]]) {
    assert.equal(skiffFloor(x,y),0);
  }
});

test('touchdown is a single impulse, the ramp releases sightlines only after extension', () => {
  const root = new Group();
  const {field,plan} = missionState('earth');
  const land = descent(root,plan);
  const ramp = root.getObjectByName('Boarding ramp');
  const dust = root.getObjectByName('Chariot · Lift wash');
  const sentry = point(plan.starts[0],1.38);
  const eye = () => point(plan.insertion,land.floor(plan.insertion.x,plan.insertion.y)+2.048);
  const closed = ramp.rotation.x;
  for (const dt of [0,-1,Infinity,NaN,undefined]) {
    land.update(dt);
    assert.equal(land.ready,false);
    assert.equal(land.contact,false);
    near(eye().z,deck+6+2.048);
    assert.equal(land.floor(0,plan.spawn.y),0);
  }
  assert.match(land.phase,/approach/i);
  assert.ok(field.hall.containsPoint(eye()));
  assert.ok(field.blocked(eye(),sentry));
  for (let i=0;i<60;i++) land.update(1/60);
  assert.ok(eye().z>deck+2.048 && eye().z<deck+6+2.048);
  for (let i=0;i<48;i++) land.update(1/60);
  assert.equal(land.phase,'Touchdown');
  assert.equal(land.contact,true);
  assert.ok(Math.abs(land.shake)>0 && Math.abs(land.shake)<.02);
  near(eye().z,deck+2.048);
  near(ramp.rotation.x,closed);
  assert.ok(dust.visible);
  for (let i=0;i<48;i++) land.update(1/60);
  assert.equal(land.contact,false);
  assert.equal(land.ready,false);
  assert.match(land.phase,/ramp/i);
  assert.ok(ramp.rotation.x>closed);
  assert.ok(field.blocked(eye(),sentry));
  for (let i=0;i<51;i++) land.update(1/60);
  assert.equal(land.ready,true);
  assert.equal(land.phase,'');
  assert.equal(land.shake,0);
  near(ramp.rotation.x,Math.atan2(landingRamp.drop,landingRamp.run));
  assert.equal(field.blocked(eye(),sentry),false);
  for (const [z,expected] of [[0,deck],[12,deck+2.42]]) {
    const origin = eye(), end = point(plan.insertion,z);
    assert.ok(field.traceCover(origin,end.clone().sub(origin).normalize(),end));
    near(end.z,expected);
  }
  assert.ok(field.blocked(new Vector3(0,hingeY-2,2),new Vector3(0,hingeY-2,1)));
  land.update(100);
  assert.equal(land.contact,false);
  assert.equal(dust.visible,false);
  assert.equal(land.ready,true);

  const restart = descent(new Group(),earthPlan());
  assert.equal(restart.ready,false);
  assert.equal(land.ready,true);
  restart.update(10);
  assert.equal(restart.contact,true);
  assert.equal(restart.ready,true);
  restart.update(.1);
  assert.equal(restart.contact,false);
});
