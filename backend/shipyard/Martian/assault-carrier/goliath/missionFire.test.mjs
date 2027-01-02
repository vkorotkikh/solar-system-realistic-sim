import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createDroneFire } from './droneFire.mjs';
import { createField } from './houseView.mjs';

const hz = 120;
function setup(panels=[],positions=[16]) {
  // Outside the practice house. Even misses must stop on this deck's walls.
  const bounds = {minX:-20,maxX:20,minY:-20,maxY:14,ceiling:5.6};
  const field = createField({kind:'ship',bounds,panels});
  const fire = createDroneFire(field);
  const eye = new Vector3(16,5,2.048);
  const team = positions.map((x,id) => ({
    id,position:new Vector3(x,-5,1.38),yaw:Math.atan2(10,eye.x-x),
    health:100,visible:true,speed:0,flash:0,aim:0,pitch:0,
  }));
  function advance(seconds,dt=1/hz) {
    const events = [];
    for (let i=0; i<Math.round(seconds*hz); i++) {
      for (const actor of team) fire(dt,actor,eye,team,events);
    }
    return events;
  }
  return {field,eye,team,actor:team[0],advance};
}

test('opening a gate gives a warning and ducking behind a screen cancels the burst', () => {
  const gate = {x:16,y:-1,hx:2,hy:.1,height:5.6,open:false};
  const screen = {x:16,y:3,hx:2,hy:.1,height:1.64};
  const {eye,actor,advance} = setup([gate,screen]);
  assert.deepEqual(advance(3),[]);
  assert.equal(actor.aim,0);
  gate.open = true;
  assert.deepEqual(advance(.7),[]);
  assert.ok(actor.aim>0);
  assert.equal(advance(.3).length,1);
  eye.z = 1.368;
  assert.deepEqual(advance(1),[]);
  eye.z = 2.048;
  assert.deepEqual(advance(.7),[]);
  assert.ok(advance(.7).length>=2);
});

test('switching between marines resets aim and a nearer reserve intercepts the shot', () => {
  const {field,actor,team,eye} = setup();
  const fire = createDroneFire(field);
  const far = eye.clone(), near = eye.clone().setY(0);
  eye.x = 10;
  const wings = [null,near,far];
  const events = [];
  const run = ticks => {
    for (let i=0;i<ticks;i++) fire(1/hz,actor,eye,team,events,wings);
  };
  actor.wing = true;
  actor.wingIndex = 1;
  run(80);
  assert.ok(actor.aim>.5);
  actor.wingIndex = 2;
  run(80);
  assert.deepEqual(events,[]);
  run(hz*3);
  const hits = events.filter(e => e.damage);
  assert.ok(hits.length>0 && hits.every(e => e.wing && e.wingIndex===1 && e.end.y<.3));
  assert.ok(events.filter(e => !e.damage).every(e => e.wing && e.wingIndex===2));
});

test('elevated and depressed barrels originate at the rifle tip and stop on the field', () => {
  for (const height of [1.368,3.5]) {
    const {eye,actor,field,advance} = setup();
    eye.z = height;
    const shots = advance(1.5);
    assert.ok(shots.length>=2);
    assert.ok(height>2 ? actor.pitch>0 : actor.pitch<0);
    const muzzle = new Vector3(16+.12,-5+.06+.5*Math.cos(actor.pitch),1.715+.5*Math.sin(actor.pitch));
    assert.ok(shots[0].position.distanceTo(muzzle)<1e-7);
    assert.ok(shots.some(e => e.damage===0 && Math.abs(e.end.y-field.hall.max.y)<1e-7));
  }
});

test('an exposed helmet does not let low rounds through chest-high cover', () => {
  const screen = {x:16,y:3,hx:2,hy:.1,height:1.78};
  const exposed = setup().advance(6);
  const guarded = setup([screen]).advance(6);
  assert.equal(guarded.length,exposed.length);
  assert.ok(guarded.some(({damage,end},i) => exposed[i].damage>0 && damage===0
    && Math.abs(end.y-(screen.y-screen.hy))<1e-7 && end.z<screen.height));
});

test('sentries alternate controlled bursts and never fire through a friendly', () => {
  const makeTeam = () => setup([],[13,15,17,19]);
  const {advance} = makeTeam();
  const shots = [];
  let previous = -Infinity;
  for (let i=0; i<5*hz; i++) {
    for (const event of advance(1/hz)) {
      const same = shots.at(-1)?.targetId===event.targetId;
      assert.ok((i-previous)/hz >= (same ? .1 : .35));
      previous = i;
      shots.push(event);
    }
  }
  assert.equal(new Set(shots.map(e=>e.targetId)).size,4);
  assert.ok(shots.some(e=>e.damage>0));
  assert.deepEqual(shots,makeTeam().advance(5));

  const group = setup([],[16,16]);
  const ally = group.team[1];
  ally.position.y = 0;
  ally.visible = false;
  assert.deepEqual(group.advance(2),[]);
  ally.health = 0;
  assert.ok(group.advance(2).length>0);
});

test('sprinting and fresh impacts interrupt aim, invalid ticks and motion cannot poison a retry', () => {
  const {advance,actor,eye} = setup();
  for (const dt of [NaN,Infinity,-1,0]) assert.deepEqual(advance(.1,dt),[]);
  actor.speed = 2.5;
  assert.deepEqual(advance(3),[]);
  actor.speed = 0;
  eye.y = NaN;
  assert.deepEqual(advance(1),[]);
  eye.y = 5;
  assert.deepEqual(advance(1),setup().advance(1));
  assert.ok(actor.flash>0);
  actor.impact = {id:1};
  assert.deepEqual(advance(.7),[]);
  assert.ok(advance(1).length>0);
});
