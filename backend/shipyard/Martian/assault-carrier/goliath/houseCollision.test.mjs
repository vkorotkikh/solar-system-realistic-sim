import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { PerspectiveCamera, Vector3 } from 'three';
import { bodyCamera } from './bodyCamera.mjs';
import { createDroneFire } from './droneFire.mjs';
import { houseBounds, houseObstacles } from './houseFloor.mjs';
import { panels, spawn, starts } from './houseLayout.mjs';
import { blocked, traceCover } from './houseTrace.mjs';
import { confined } from './houseView.mjs';
import { createObstacleLean } from './lean.mjs';
import { followCamera, rangeMotion } from './rangeMotion.mjs';
import { crouchDrop } from './rig.mjs';
import { supportRoute } from './vessel.mjs';
import { missionState, missionObstacles } from './missionState.mjs';
import { flightAccess, ladderStart } from './flightAccess.mjs';
import { skiffFloor, sternY } from './earthPlan.mjs';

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

test('sprinting into a slide reaches the first screen on one knee in both camera modes', () => {
  for (const hz of [30,60,120]) for (const visor of [true,false]) {
    const crew = operator(), dt = 1/hz;
    const camera = new PerspectiveCamera(55,16/9,.035,85);
    camera.up.set(0,0,1);
    const motion = {camera,cameraMotion:bodyCamera(),house:true,walkSpeed:GOLIATH.walkSpeed,
      forward:new Vector3(),right:new Vector3(),travel:new Vector3(),eye:new Vector3(),
      point:new Vector3(),direction:new Vector3(),projection:new Vector3()};
    const state = {crew,suit:crew.suit,leanController:createObstacleLean(houseObstacles),
      yaw:-Math.PI/2,pitch:0,crouch:0,landing:0,focus:0,visor,grounded:true};
    const advance = duck => {
      const input = {forward:1,jog:true};
      Object.assign(state,rangeMotion(motion,dt,input,{...state,duck}));
      crew.step(dt,motion.travel,field);
      Object.assign(state,followCamera(motion,dt,input,state));
    };
    for (let frame=0;frame<.8*hz;frame++) advance(false);
    assert.ok(crew.velocity.length()>3 && crew.suit.sprint>0);
    assert.equal(state.inside,visor);
    const start = crew.position.y;
    let low = false;
    for (let frame=0;frame<hz;frame++) {
      const previous = motion.eye.z;
      advance(true);
      assert.ok(motion.eye.z<=previous);
      // A stale pose can lag the physics by 15 cm at 30 Hz.
      assert.ok(motion.eye.z<=2.048-crouchDrop*crew.suit.slide+.03);
      if (crew.suit.slide===1) {
        assert.ok(Math.abs(motion.eye.z-(2.048-crouchDrop))<1e-9);
        low = true;
      }
    }
    assert.ok(low && start-crew.position.y>.8);
    assert.equal(crew.suit.slide,0);
    assert.equal(state.crouch,1);
    assert.ok(Math.abs(crew.position.y-panels[0].y-panels[0].hy-GOLIATH.radius)<1e-8);
  }
});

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

function boarder(deck=1,y) {
  const mission = missionState('ship',deck);
  const {plan,open} = mission;
  const crew = new Crew(missionObstacles(plan),0,{ceiling:4.65,radius:60});
  open(crew.obstacles);
  crew.position.set(plan.spawn.x,y ?? plan.spawn.y,crew.eyeHeight);
  crew.wear(new SuitPhysics(),field);
  return {...mission,crew};
}

test('the armored operator can walk or jump through the open lock and land in the hull passage',()=>{
  for (const hz of [20,60,120,144]) for (const delay of [null,0,1,1.45,2]) {
    const {plan,crew,visit} = boarder();
    const overhead = plan.tracePanels.filter(p=>p.kind==='deckhead');
    const forward = new Vector3(0,-1,0);
    let peak = 0;
    for (let tick=0;tick<4*hz;tick++) {
      if (delay!==null && tick===Math.round(hz*delay)) crew.suit.requestJump();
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
    const lifted = delay===null ? peak===0 : peak>.18;
    assert.ok(lifted && plan.entered && crew.grounded,JSON.stringify({hz,delay,peak,y:crew.position.y}));
  }
});

test('both routes through command support carry the armored crew from the pod to the lift',()=>{
  for (const side of [-1,1]) {
    const {crew,plan,visit,action} = boarder();
    const input = new Vector3();
    // Follow the route markers down each side of the ship at walking speed.
    const lane = supportRoute(side);
    const route = [[0,5.8],[lane[0][0],5.8],...lane,[plan.exit.x,plan.exit.y]];
    for (const [x,y] of route) {
      for (let tick=0;tick<600;tick++) {
        input.set(x-crew.position.x,y-crew.position.y,0);
        if (input.length()<.02) break;
        crew.step(1/30,input.clampLength(0,1),field);
        visit(crew.position);
        assert.ok(crew.grounded);
      }
      assert.ok(input.length()<.02,'Blocked at '+crew.position.toArray());
    }
    assert.equal(action(crew.position,true),'lift');
  }
});

test('jumps and held lift respect each local deckhead without reducing lift on open decks',()=>{
  for (const [deck,y,roof] of [[1,12.64,2.76],[1,7.5,2.50],[1,5,3.45],[1,-12],[2,11],[3,11]]) {
    for (const held of [false,true]) {
      const {crew} = boarder(deck,y);
      const input = new Vector3(0,0,held ? 1 : 0);
      if (!held) crew.suit.requestJump();
      let peak = 0;
      for (let tick=0;tick<240;tick++) {
        if (tick===90) input.z = 0;
        crew.step(1/60,input,field);
        peak = Math.max(peak,crew.footroom);
      }
      // The pack leaves six centimetres over the crown at the top of a
      // governed climb. A single pulse runs out earlier in the open.
      const crown = GOLIATH.eyeHeight+GOLIATH.headClearance;
      const clearance = (roof ?? crew.ceiling)-crown-.06;
      const expected = held ? clearance : Math.min(clearance,1.59);
      assert.ok(Math.abs(peak-expected)<.01 && crew.grounded,JSON.stringify({deck,y,held,peak}));
    }
  }
});

test('the lintel stops a high approach and releases the suit as it descends',()=>{
  const {crew,plan} = boarder();
  const walk = new Vector3(0,-1.85/GOLIATH.walkSpeed,0);
  crew.step(1,walk,field);
  crew.step(2,new Vector3(0,-1,1),field);
  assert.ok(crew.position.z+GOLIATH.headClearance>plan.gate.collar.clearance);
  assert.ok(Math.abs(crew.position.y-GOLIATH.radius-8.54)<1e-6);
  crew.step(2,walk,field);
  assert.ok(crew.grounded && crew.position.y<plan.corridor.maxY);
});

test('camera, line of sight and fire agree on the pod roof and both faces of the open lock',()=>{
  const {field} = boarder();
  for (const [y,z] of [[12.64,2.76],[8.72,2.76],[8.35,2.50],[6.98,2.50],[6.62,3.45]]) {
    const eye = new Vector3(0,y,GOLIATH.eyeHeight);
    const end = eye.clone().setZ(field.hall.max.z);
    field.traceHouse(eye,new Vector3(0,0,1),[],end);
    assert.ok(Math.abs(end.z-z)<1e-6);
    assert.ok(field.confined(eye,end));
    assert.ok(!field.confined(eye,end.clone().setZ(z-.13)));
  }
  for (const [from,to,face] of [[12.64,5,8.54],[5,12.64,6.8]]) {
    for (const z of [1.368,2.048,2.49,2.51]) {
      const eye = new Vector3(0,from,z), end = new Vector3(0,to,z);
      assert.equal(field.blocked(eye,end),z>2.50);
      field.traceHouse(eye,new Vector3(0,Math.sign(to-from),0),[],end);
      assert.ok(Math.abs(end.y-(z>2.50 ? face : to))<1e-6);
    }
  }
});

test('the Chariot ladder connects both decks, protects the shaft and returns to the ramp',()=>{
  const {plan} = missionState('earth');
  const gravity = new Vector3(0,0,-9.80665);
  for (const fps of [10,30,60,120]) {
    const dt = 1/fps;
    const crew = new Crew(missionObstacles(plan),0,{ceiling:4.65,radius:60});
    crew.position.set(plan.insertion.x,plan.insertion.y,crew.eyeHeight);
    crew.wear(new SuitPhysics(),()=>gravity);
    const walls = crew.obstacles.map(wall=>({...wall}));
    let gap = 0;
    const ladder = flightAccess(value=>{gap=value;});
    const walk = (x,y,seconds)=>{
      const direction = new Vector3(x,y,0);
      for (let i=0;i<fps*seconds;i++) crew.step(dt,direction,()=>gravity);
    };
    assert.equal(ladder.action(crew.position),null);
    assert.equal(ladder.begin(crew,0,0),false);
    assert.equal(ladder.action(ladderStart),'climb');
    if (fps===30) crew.position.set(ladderStart.x,ladderStart.y,crew.eyeHeight);
    else walk(0,1,3);
    assert.equal(ladder.action(crew.position),'climb');
    let yaw = -Math.PI/2, pitch = 0;
    for (const up of [true,false]) {
      const floor = ladder.floor;
      assert.ok(ladder.begin(crew,yaw,pitch));
      assert.equal(crew.velocity.length(),0);
      assert.equal(ladder.action(crew.position),null);
      assert.equal(ladder.begin(crew,yaw,pitch),false);
      let previous = floor;
      for(let i=0; ladder.moving; i++) {
        assert.ok(i<fps*5);
        const frame = ladder.step(crew,dt,fps===30);
        ({yaw,pitch}=frame);
        assert.ok(Number.isFinite(yaw) && Number.isFinite(pitch));
        assert.ok(Math.abs(previous-frame.floor)<1.95*dt);
        if (frame.floor>2.7) assert.equal(gap,1);
        if (gap>.48 && gap<.62) {
          assert.ok(pitch>.9 && Math.sin(yaw)>.99);
          assert.ok(Math.abs(sternY-crew.position.y-4.4)<.09);
        }
        previous = frame.floor;
      }
      assert.equal(ladder.upper,up);
      assert.ok(Math.abs(ladder.floor-previous)<1e-8);
      assert.equal(gap,up ? 1 : 0);
      assert.ok(Math.sin(yaw)<-.999);
      if (up) {
        assert.equal(ladder.action(crew.position),'descend');
        walk(0,-1,1);
        assert.ok(sternY-crew.position.y<6.5);
        for (const side of [1,-1]) {
          walk(side,1,2);
          assert.ok(sternY-crew.position.y>5.2);
          assert.ok(Math.abs(side*crew.position.x+GOLIATH.radius-1.94)<1e-8);
        }
      }
    }
    assert.deepEqual(crew.obstacles,walls);
    assert.equal(ladder.floor,skiffFloor(crew.position.x,crew.position.y));
    walk(1,0,1);
    assert.ok(Math.abs(crew.position.x+GOLIATH.radius-1.81)<1e-8);
    walk(0,-1,8);
    assert.ok(crew.position.y<20);
    assert.equal(ladder.action(crew.position),null);
  }
});
