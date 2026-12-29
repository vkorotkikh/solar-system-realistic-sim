import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { bodyCamera } from './bodyCamera.mjs';
import { createGoliath } from './rig.mjs';
import { createSight } from './sight.mjs';

function fixture() {
  const camera = new PerspectiveCamera(67,16/9,.035,185);
  camera.up.set(0,0,1);
  camera.position.set(0,19,2.048);
  const crew = {grounded:true,velocity:new Vector3(0,-2.6,0)};
  const motion = bodyCamera();
  const point = new Vector3(0,7,2.048);
  function frame(dt,options={}) {
    camera.lookAt(point);
    motion.update(camera,crew,dt,{inside:true,...options});
    camera.updateMatrixWorld();
    return new Vector3(1,0,0).applyQuaternion(camera.quaternion).z;
  }
  return {camera,crew,point,motion,frame};
}

test('the projected dot, shot and eye stay aligned through turns, strides, recoil and zoom', t => {
  const {camera,point,frame} = fixture();
  const rig = createGoliath({field:true});
  const sight = createSight(camera,rig.root);
  t.after(rig.dispose);
  t.after(sight.dispose);
  const reticle = camera.getObjectByName('Rifle reticle');
  const eye = camera.position.clone();
  for (const aspect of [16/9,390/844]) for (const aiming of [false,true]) {
    camera.aspect = aspect;
    camera.fov = aiming ? 49 : 67;
    camera.updateProjectionMatrix();
    for (let i=0;i<24;i++) {
      const kick = Math.exp(-i/4);
      point.set(Math.sin(.11*i),Math.cos(.11*i),.6*Math.sin(.4*i)).multiplyScalar(12).add(eye);
      const direction = point.clone().sub(eye).normalize();
      frame(1/60,{aiming,kick});
      const aim = sight.aim(eye,point,0,0);
      rig.pose({weapon:'rifle',stride:1,gaitPhase:i*Math.PI/12,kick,headPitch:aim.pitch});
      sight.update('rifle',kick,i/60,aim.pitch);
      assert.ok(camera.position.equals(eye));
      assert.ok(aim.direction.distanceTo(direction)<1e-12);
      const dot = reticle.getWorldPosition(new Vector3()).project(camera);
      assert.ok(Math.hypot(dot.x,dot.y)<1e-10);
      assert.equal(camera.fov,aiming ? 49 : 67);
    }
  }
});

test('bank follows the stride at different frame rates, settles in flight and eases when braced', () => {
  function walk(fps,options) {
    const {frame,crew,camera} = fixture();
    let peak=0, end;
    for (let i=0;i<fps;i++) {
      end = frame(1/fps,options);
      peak = Math.max(peak,Math.abs(end));
    }
    const zoom = camera.zoom;
    crew.grounded = false;
    for (let i=0;i<fps;i++) assert.ok(Math.abs(frame(1/fps))<.02);
    assert.ok(Math.abs(camera.zoom-1)<1e-6);
    return {end,peak,zoom};
  }
  const jog = walk(60);
  assert.ok(jog.peak>.01 && jog.peak<.02);
  for (const fps of [30,120]) {
    const other = walk(fps);
    assert.ok(Math.abs(jog.end-other.end)<1e-10);
    assert.ok(Math.abs(jog.zoom-other.zoom)<1e-10);
  }
  assert.ok(walk(60,{aiming:true}).peak<jog.peak*.6);
  assert.ok(walk(60,{crouch:1}).peak<jog.peak*.8);
});

test('recoil recovers, chase and reset clear the effect, malformed samples cannot poison the camera', () => {
  const {frame,camera,motion,crew} = fixture();
  crew.velocity.set(0,0,0);
  camera.zoom = 1.1;
  assert.ok(frame(1/60,{kick:1})<-.01);
  assert.ok(camera.zoom<1.1);
  for (let i=0;i<60;i++) frame(1/60);
  assert.ok(Math.abs(camera.zoom-1.1)<1e-7);
  for (const value of [NaN,Infinity,-Infinity,-1,1e20]) {
    const bank = frame(value,{kick:value,crouch:value,velocity:{x:value,y:value}});
    assert.ok(Math.abs(bank)<.06 && Math.abs(camera.zoom-1.1)<.04);
  }
  assert.equal(frame(1/60,{inside:false,kick:1}),0);
  assert.equal(camera.zoom,1.1);
  const first = frame(.04,{kick:.7});
  motion.reset();
  assert.equal(camera.zoom,1.1);
  assert.equal(frame(.04,{kick:.7}),first);
});

test('reduced motion disables body movement even while running and firing', t => {
  const preference = {matches:false};
  globalThis.matchMedia = () => preference;
  t.after(() => { delete globalThis.matchMedia; });
  const {frame,camera} = fixture();
  assert.notEqual(frame(.05,{kick:1}),0);
  preference.matches = true;
  assert.equal(frame(.05,{kick:1}),0);
  assert.equal(camera.zoom,1);
});

test('the suit leans into a run and takes recoil on the firing side without shifting its feet', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  t.after(dispose);
  const torso = root.getObjectByName('Torso');
  const feet = ['Left ankle','Right ankle'].map(name => root.getObjectByName(name));
  const position = part => part.getWorldPosition(new Vector3());
  for (const weapon of ['rifle','wrist']) {
    const motion = {weapon,stride:1,gaitPhase:Math.PI/4};
    pose({...motion,stride:.8});
    const lean = torso.rotation.x;
    pose(motion);
    assert.ok(torso.rotation.x>lean+.04);
    const rest = position(torso), planted = feet.map(position);
    pose({...motion,kick:1});
    const shift = position(torso).sub(rest);
    assert.ok(shift.x<-.01 && shift.y>.02);
    for (const [i,foot] of feet.entries()) {
      assert.ok(position(foot).distanceTo(planted[i])<1e-6);
    }
  }
});
