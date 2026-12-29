import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Vector3 } from 'three';
import { createDroneFire } from './droneFire.mjs';
import { houseBounds, houseObstacles } from './houseFloor.mjs';
import { panels, spawn, starts } from './houseLayout.mjs';
import { blocked, traceCover } from './houseTrace.mjs';
import { confined } from './houseView.mjs';
import { crouchDrop } from './rig.mjs';
import { missionState, missionObstacles } from './missionState.mjs';

// Resolve the simulator's TypeScript imports in memory. Exercise the actual
// suit, including its acceleration, contact radius and backup deck boundary.
const {outputFiles} = await build({
  stdin:{
    contents:"export {Crew} from './crew.ts'; export {GOLIATH,SuitPhysics} from './suitPhysics.ts';",
    resolveDir:fileURLToPath(new URL('../../../../../src/frontend/features/flight/interior/',import.meta.url)),
  },
  bundle:true, platform:'node', format:'esm', write:false,
});
const {Crew,GOLIATH,SuitPhysics} = await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'));
const gravity = new Vector3(0,0,-.38*9.80665);
const field = () => gravity;

function operator({x,y}=spawn) {
  const crew = new Crew(houseObstacles,0,houseBounds);
  crew.position.set(x,y,crew.eyeHeight);
  crew.wear(new SuitPhysics(),field);
  assert.deepEqual(crew.position.toArray(),[x,y,GOLIATH.eyeHeight]);
  return crew;
}

test('the operator can walk from the gate to all five starts and both rear corners', () => {
  const crew = operator();
  const input = new Vector3();
  function walk(x,y) {
    for (let frame=0;frame<480;frame++) {
      const p = crew.position;
      input.set(x-p.x,y-p.y,0);
      if (input.length()<.02) return;
      crew.step(1/30,input.clampLength(0,.65),field);
      assert.ok(crew.grounded);
    }
    assert.fail('Blocked en route to '+[x,y]+' at '+crew.position.toArray());
  }
  const [gate,court,west,relay,depot] = starts.map(({x,y}) => [x,y]);
  const route = [
    [1.6,6], [1.6,2], gate, [0,-6.5], court,
    [-5,-8], [-5,-12.5], west, [-5,-12.5], [-5,-16], [3,-16], relay,
    [.7,-19], [.7,-26], depot, [.7,-26], [.7,-28.5], [-2.5,-28.5], [-2.5,-35.5],
  ];
  for (const [x,y] of route) walk(x,y);
  for (const side of [-1,1]) {
    walk(10*side,-35.5);
    crew.step(1,new Vector3(side,-1,0),field);
    assert.ok(Math.abs(crew.position.x-side*(11-GOLIATH.radius))<1e-8);
    assert.ok(Math.abs(crew.position.y+37-GOLIATH.radius)<1e-8);
  }
});

test('suit contact, low camera obstruction and shot impact agree on both faces of every panel', () => {
  const low = GOLIATH.eyeHeight-.032-crouchDrop;
  for (const {x,y,hx,hy} of panels) {
    // Approach the first quarter of each panel to avoid centre T-junctions.
    const point = hx>hy ? new Vector3(x-hx/2,y,low) : new Vector3(x,y-hy/2,low);
    for (const side of [-1,1]) {
      const input = hx>hy ? new Vector3(0,side,0) : new Vector3(side,0,0);
      const from = point.clone().sub(input);
      const crew = operator(from);
      const end = point.clone();
      assert.ok(traceCover(from,input,end));
      crew.step(1,input,field);
      const eye = crew.position.clone().setZ(point.z);
      assert.ok(end.clone().addScaledVector(input,-GOLIATH.radius).distanceTo(eye)<1e-8);
      assert.ok(confined(eye,point));
      assert.ok(!confined(eye,from));
    }
  }
});

test('boosting against a low screen allows lift and a clean landing on the same side', () => {
  const crew = operator();
  crew.step(2,new Vector3(0,-1,0),field);
  const contact = crew.position.clone();
  crew.step(2,new Vector3(0,-1,1),field);
  assert.ok(crew.footroom>1.66);
  assert.equal(crew.position.y,contact.y);
  crew.step(5,new Vector3(),field);
  assert.ok(crew.grounded && crew.position.distanceTo(contact)<1e-8);
});

test('the first drone sees the standing visor at reset and crouching breaks all five sight lines', () => {
  const crew = operator();
  for (const drop of [0,crouchDrop]) {
    const eye = crew.position.clone();
    eye.z -= .032+drop;
    for (const z of [1.38,1.8,1.96]) {
      const seen = starts.filter(start => !blocked(eye,{...start,z}));
      assert.deepEqual(seen,drop ? [] : [starts[0]]);
    }
  }
});

test('hostile impacts stay within the standing, crouched or airborne suit', () => {
  for (const [drop,boost] of [[0,false],[crouchDrop,false],[0,true]]) {
    const crew = operator({x:0,y:3});
    if (boost) crew.step(1,new Vector3(0,0,1),field);
    const eye = crew.position.clone();
    eye.z -= .032+drop;
    const drone = {id:0,position:new Vector3(starts[0].x,starts[0].y,1.38),
      yaw:Math.PI/2,speed:0,visible:true,health:100,aim:0,flash:0};
    const fire = createDroneFire(), events = [];
    for (let i=0;i<600;i++) fire(1/120,drone,eye,[drone],events);
    const hits = events.filter(event => event.damage>0);
    assert.ok(hits.length);
    for (const {position,end} of hits) {
      assert.equal(blocked(position,end),false);
      assert.ok(Math.hypot(end.x-eye.x,end.y-eye.y)<=GOLIATH.radius);
      assert.ok(end.z>=crew.footroom && end.z<=crew.position.z+GOLIATH.headClearance-drop);
    }
  }
});

test('the armored operator can jump through the cleared pod and land under the low deckhead',()=>{
  for (const hz of [20,60,120]) for (const delay of [0,1,1.45]) {
    const {plan,open,visit} = missionState('ship');
    const crew = new Crew(missionObstacles(plan),0,{ceiling:4.65,radius:60});
    crew.position.set(plan.spawn.x,plan.spawn.y,crew.eyeHeight);
    crew.wear(new SuitPhysics(),field);
    open(crew.obstacles);
    const overhead = plan.tracePanels.filter(p=>p.kind==='deckhead');
    const forward = new Vector3(0,-1,0);
    let peak = 0;
    for (let tick=0;tick<4*hz;tick++) {
      if (tick===Math.round(hz*delay)) crew.suit.requestJump();
      if (tick===Math.round(hz*3.3)) forward.y = 0; // From the aft seats through the collar.
      crew.step(1/hz,forward,field);
      visit(crew.position);
      peak = Math.max(peak,crew.footroom);
      for (const roof of overhead) {
        if (Math.abs(crew.position.y-roof.y)<roof.hy+GOLIATH.radius-1e-6) {
          assert.ok(crew.position.z+GOLIATH.headClearance<=roof.minZ+1e-6);
        }
      }
    }
    assert.ok(peak>.5 && plan.entered && crew.grounded,JSON.stringify({hz,delay,peak,y:crew.position.y}));
  }
});
