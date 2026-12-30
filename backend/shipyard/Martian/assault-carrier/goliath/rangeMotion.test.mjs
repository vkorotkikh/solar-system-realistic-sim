import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { bodyCamera } from './bodyCamera.mjs';
import { houseObstacles } from './houseFloor.mjs';
import { createField } from './houseView.mjs';
import { createLean, createObstacleLean } from './lean.mjs';
import { createOperator, operatorBindings } from './operator.mjs';
import { followCamera, rangeMotion } from './rangeMotion.mjs';
import { createGoliath } from './rig.mjs';
import { createSight } from './sight.mjs';
import { crouchDrop } from './step.mjs';

function fixture(mode,panels=[]) {
  const mission = mode==='earth' || mode==='ship', house = mode!=='lanes';
  const field = mission ? createField({kind:mode,panels,bounds:{minX:-12,maxX:12,minY:-38,maxY:12,ceiling:5}}) : undefined;
  const camera = new PerspectiveCamera(55,16/9,.035,185);
  camera.up.set(0,0,1);
  const motion = {camera,cameraMotion:bodyCamera(),house,mission,walkSpeed:2.6,
    forward:new Vector3(),right:new Vector3(),travel:new Vector3(),eye:new Vector3(),
    point:new Vector3(),direction:new Vector3(),projection:new Vector3()};
  const crew = {position:new Vector3(0,8,2.08),grounded:true,ceiling:mission ? 4.65 : 9.6};
  const leanController = field ? createLean(field) : createObstacleLean(house ? houseObstacles : []);
  const state = {crew,field,leanController,yaw:-Math.PI/2,pitch:0,crouch:0,duck:false,
    landing:0,kick:0,visor:false,constrained:false,focus:0};
  function frame(input={},dt=1/60) {
    const pose = rangeMotion(motion,dt,input,{...state,grounded:crew.grounded});
    Object.assign(state,pose);
    Object.assign(state,followCamera(motion,dt,input,state));
  }
  return {motion,state,frame};
}

const close = (a,b) => assert.ok(Math.abs(a-b)<1e-9,a+' differs from '+b);
test('kneeling and standing keep an even pace across frame rates and reversals',()=>{
  for (const hz of [30,60,120]) {
    const {state,frame} = fixture('ship');
    state.duck = true;
    for (let i=0;i<hz/5;i++) frame({},1/hz);
    close(state.crouch,.48);
    state.duck = false;
    frame({},1/hz);
    close(state.crouch,.48-2.4/hz);
    state.duck = true;
    for (let i=0;i<hz/2;i++) frame({},1/hz);
    close(state.crouch,1);
    state.crew.grounded = false;
    for (let i=0;i<hz/2;i++) frame({},1/hz);
    close(state.crouch,0);
  }
});

const modes = ['lanes','house','earth','ship'];

test('only grounded, standing forward runs request the powered stride',()=>{
  for (const mode of modes) {
    const {state,frame} = fixture(mode);
    let request;
    state.suit = {stride:(run,duck)=>{ request = [run,duck]; }};
    const inputs = createOperator();
    inputs.stick(.5,.8);
    inputs.press('ShiftRight',true);
    const run = inputs.read(1/60,true);
    frame(run);
    assert.deepEqual(request,[true,false]);
    for (const override of [{jog:false},{forward:-1},{forward:0},{aiming:true},
      {trigger:true},{single:true},{lift:1},{lift:-1},{jump:true}]) {
      frame({...run,...override});
      assert.deepEqual(request,[false,false]);
    }
    state.crew.grounded = false;
    frame(run);
    assert.deepEqual(request,[false,false]);
    state.crew.grounded = true;
    state.duck = true;
    frame(run);
    assert.deepEqual(request,[false,true]);
  }
});

test('a slide lowers the visor promptly and leaves the operator crouched until X toggles back',()=>{
  const {state,motion,frame} = fixture('ship');
  state.suit = {stride(){},slide:0};
  state.duck = state.visor = true;
  const run = {forward:1,jog:true};
  for (let i=0;i<=10;i++) {
    state.suit.slide = i/10;
    frame(run);
  }
  close(state.crouch,1);
  close(motion.eye.z,2.048-crouchDrop);
  state.suit.slide = 0;
  for (let i=0;i<60;i++) frame(run);
  close(state.crouch,1);
  close(motion.travel.length()*motion.walkSpeed,.86);
  state.duck = false;
  for (let i=0;i<30;i++) frame(run);
  close(state.crouch,0);
});

test('cancelling a slide during the drop rises from the current knee position',()=>{
  const {state,motion,frame} = fixture('house');
  state.suit = state.crew.suit = {slide:0,stride(run,duck){ this.slide = duck ? .6 : 0; }};
  state.visor = state.duck = true;
  frame();
  const dropped = motion.eye.z;
  state.duck = false;
  frame();
  close(state.crouch,.6-2.4/60);
  assert.ok(motion.eye.z>dropped && motion.eye.z<dropped+.04);
});

test('weight settles smoothly with actual speed and leaves aimed and reduced-motion views steady',()=>{
  for (const visor of [false,true]) for (const hz of [30,60,120]) {
    const {state,motion,frame} = fixture('lanes');
    state.visor = visor;
    state.crew.velocity = new Vector3(0,-2.6,0);
    frame({},1/hz);
    assert.ok(motion.eye.z<2.048 && motion.eye.z>2.035);
    for (let i=1;i<hz;i++) frame({},1/hz);
    const loaded = motion.eye.z;
    assert.ok(loaded>2.01 && loaded<2.03);
    state.crew.velocity.set(2.6,0,0);
    for (let i=0;i<hz;i++) {
      frame({},1/hz);
      close(motion.eye.z,loaded);
    }
    for (let i=0;i<hz;i++) frame({aiming:true},1/hz);
    close(motion.eye.z,2.048);
    state.steady = true;
    frame({},1/hz);
    close(motion.eye.z,2.048);
    state.steady = false;
    frame({},1/hz);
    motion.cameraMotion.reset();
    frame({},0);
    close(motion.eye.z,2.048);
  }
});

test('the same mouse sample turns the walk, lean basis and visor before the next physics step',()=>{
  for (const mode of modes) {
    const {motion,state,frame} = fixture(mode);
    const controls = createOperator();
    const {travel,forward,right,direction,walkSpeed} = motion;
    state.visor = true;
    controls.press('KeyW',true);
    controls.turn(230,-70);
    frame(controls.read(1/60));
    assert.ok(forward.x<0 && direction.z>0);
    close(direction.clone().setZ(0).normalize().distanceTo(forward),0);
    close(forward.dot(right),0);
    close(travel.dot(forward)*walkSpeed,motion.mission ? 1.85 : 1.22);
    controls.press('KeyD',true);
    controls.press('ShiftLeft',true);
    frame(controls.read(1/60));
    close(travel.length(),1);
    close(travel.dot(right),Math.SQRT1_2);
    controls.press(operatorBindings.aim,true);
    frame(controls.read(1/60));
    close(travel.length()*walkSpeed,1.1);
    controls.press('Space',true);
    frame(controls.read(1/60));
    close(travel.z,1);
    close(travel.dot(forward),1);
    state.crew.grounded = false;
    controls.press('Space',false);
    frame(controls.read(1/60));
    close(travel.dot(right),1);
  }
});

test('Q/E move the visor from a planted stance and aiming returns to the previous camera on release',()=>{
  for (const mode of modes) for (const key of ['KeyQ','KeyE']) {
    const {motion,state,frame} = fixture(mode);
    const {camera,eye} = motion;
    const controls = createOperator(), start = state.crew.position.clone();
    frame();
    assert.equal(state.inside,false);
    const chase = camera.position.clone();
    controls.press(key,true);
    controls.press(operatorBindings.aim,true);
    for (let i=0;i<30;i++) frame(controls.read(1/60));
    assert.equal(state.inside,true);
    assert.equal(camera.fov,49);
    assert.equal(state.focus,1);
    assert.ok(camera.position.equals(eye) && state.crew.position.equals(start));
    assert.ok(key==='KeyQ' ? eye.x>.3 : eye.x<-.3);
    controls.clear();
    for (let i=0;i<30;i++) frame(controls.read(1/60));
    assert.equal(state.focus,0);
    assert.equal(state.inside,false);
    assert.ok(camera.position.equals(chase));
  }
});

test('centre shots converge in chase and stay on the optic through turns, recoil and lean',t=>{
  const rig = createGoliath({field:true});
  t.after(rig.dispose);
  for (const mode of modes) {
    const {motion,state,frame} = fixture(mode);
    const {camera,eye,point} = motion;
    const sight = createSight(camera,rig.root);
    t.after(sight.dispose);
    const reticle = camera.getObjectByName('Rifle reticle');
    for (const aspect of [16/9,390/844]) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      for (let i=0;i<21;i++) {
        const aiming = i>0;
        state.kick = i/20;
        frame({turn:.013,tilt:.008,lean:-1,aiming});
        const aim = sight.aim(eye,point,0,0);
        close(aim.yaw,state.yaw);
        close(aim.pitch,state.pitch);
        close(aim.direction.distanceTo(point.clone().sub(camera.position).normalize()),0);
        if (!aiming || state.focus<1) continue;
        rig.pose({weapon:'rifle',headPitch:aim.pitch,peek:state.leanController.amount,kick:state.kick});
        sight.update('rifle',state.kick,i/60,aim.pitch,0,state.focus);
        const dot = reticle.getWorldPosition(new Vector3()).project(camera);
        assert.ok(reticle.visible);
        close(Math.hypot(dot.x,dot.y),0);
      }
      assert.equal(state.focus,1);
    }
  }
});

test('the camera retracts at the lanes boundary, under the CQB screen and behind a closed gate',()=>{
  const lanes = fixture('lanes');
  for (const [y,inside] of [[10.4,true],[10.22,true],[9.98,false],[10.22,false]]) {
    lanes.state.crew.position.y = y;
    lanes.frame();
    assert.equal(lanes.state.inside,inside);
  }
  const house = fixture('house');
  house.state.crew.position.y = 2;
  house.frame();
  assert.equal(house.state.inside,false);
  house.state.duck = true;
  for (let i=0;i<20;i++) house.frame({forward:1},.1);
  close(house.motion.eye.z,2.048-crouchDrop);
  close(house.motion.travel.length()*house.motion.walkSpeed,.86);
  assert.equal(house.state.inside,true);
  const gate = {x:0,y:9.6,hx:3,hy:.1,height:3};
  const ship = fixture('ship',[gate]);
  ship.frame();
  assert.equal(ship.state.inside,true);
  gate.open = true;
  ship.frame();
  assert.equal(ship.state.inside,false);
});

test('the visor rides the Chariot to the foot of the ramp and reduced motion suppresses roll',()=>{
  const {motion,state,frame} = fixture('earth');
  const {camera,eye} = motion;
  const bank = () => new Vector3(1,0,0).applyQuaternion(camera.quaternion).z;
  state.shake = .025;
  for (const floor of [10.408,1.2,.01]) {
    state.floor = floor;
    frame();
    assert.ok(camera.position.equals(eye));
    close(eye.z,2.048+floor);
    close(state.crew.position.z,2.08);
    close(Math.abs(bank()),Math.sin(state.shake));
  }
  state.steady = true;
  state.kick = 1;
  frame({lean:1});
  close(bank(),0);
  assert.ok(eye.x<0);
  state.floor = 0;
  frame();
  assert.equal(state.inside,false);
});

test('bad samples cannot poison the next movement or the camera after reset',()=>{
  const {motion,state,frame} = fixture('lanes');
  state.visor = true;
  frame();
  const rest = motion.camera.matrixWorld.clone();
  for (const value of [NaN,Infinity,-Infinity]) {
    state.shake = value;
    frame({forward:value,right:value,lift:value,turn:value,tilt:value,lean:value},value);
    assert.ok(motion.camera.matrixWorld.equals(rest));
    close(motion.travel.length(),0);
  }
  frame({lean:-1,aiming:true,tilt:5});
  assert.equal(state.pitch,.65);
  state.leanController.reset();
  motion.cameraMotion.reset();
  state.focus = state.pitch = 0;
  frame({},0);
  assert.ok(motion.camera.matrixWorld.equals(rest));
  assert.equal(motion.camera.fov,62);
});
