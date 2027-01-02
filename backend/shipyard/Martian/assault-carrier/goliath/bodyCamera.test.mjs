import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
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

test('the projected dot, shot and eye stay aligned through turns, strides, leaning, recoil and zoom', t => {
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
      const kick = Math.exp(-i/4), peek = Math.sin(i*Math.PI/12);
      point.set(Math.sin(.11*i),Math.cos(.11*i),.6*Math.sin(.4*i)).multiplyScalar(12).add(eye);
      const direction = point.clone().sub(eye).normalize();
      frame(1/60,{aiming,kick});
      camera.rotateZ(-.067*peek);
      camera.updateMatrixWorld();
      const aim = sight.aim(eye,point,0,0);
      rig.pose({weapon:'rifle',stride:1,gaitPhase:i*Math.PI/12,peek,kick,headPitch:aim.pitch});
      sight.update('rifle',kick,i/60,aim.pitch);
      assert.ok(camera.position.equals(eye));
      assert.ok(aim.direction.distanceTo(direction)<1e-12);
      const dot = reticle.getWorldPosition(new Vector3()).project(camera);
      assert.ok(Math.hypot(dot.x,dot.y)<1e-10);
      assert.equal(camera.fov,aiming ? 49 : 67);
    }
  }
});

test('walking, turning, strafing and flight leave the horizon and magnification steady', () => {
  for (const fps of [30,60,120]) {
    const {frame,crew,camera,point} = fixture();
    for (const aiming of [false,true]) {
      camera.fov = aiming ? 49 : 68;
      camera.zoom = aiming ? 1.1 : 1;
      camera.updateProjectionMatrix();
      const projection = camera.projectionMatrix.clone();
      for (let i=0;i<3*fps;i++) {
        const t = i/fps;
        crew.grounded = t<2;
        crew.velocity.set(t<1 ? 0 : 2.6,t<1 ? -2.6 : 0,crew.grounded ? 0 : 4);
        point.set(12*Math.sin(t),-12*Math.cos(t),3).add(camera.position);
        assert.ok(Math.abs(frame(1/fps,{aiming,crouch:t<1 ? 0 : 1}))<1e-12);
        assert.equal(camera.zoom,aiming ? 1.1 : 1);
        assert.ok(camera.projectionMatrix.equals(projection));
      }
    }
  }
});

test('recoil recovers, chase and reset clear the effect, malformed samples cannot poison the camera', () => {
  const {frame,camera,motion,crew} = fixture();
  crew.velocity.set(0,0,0);
  camera.zoom = 1.1;
  const roll = frame(1/60,{kick:1});
  assert.ok(roll<0 && roll>-.005);
  assert.equal(camera.zoom,1.1);
  for (let i=0;i<60;i++) frame(1/60);
  assert.ok(Math.abs(frame(1/60))<1e-7);
  for (const value of [NaN,Infinity,-Infinity,-1,1e20]) {
    const bank = frame(value,{kick:value,crouch:value,velocity:{x:value,y:value}});
    assert.ok(Math.abs(bank)<.005);
    assert.equal(camera.zoom,1.1);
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

test('the helmet rides a cushioned stride and the leading boot settles before a slide extends', t => {
  const {root,pose,dispose} = createGoliath({field:true});
  t.after(dispose);
  const helmet = root.getObjectByName('Helmet'), boot = root.getObjectByName('Left ankle');
  const point = new Vector3(), bounds = new Box3();
  for (const stride of [.8,1,1.65]) {
    const heights = [];
    for (let i=0;i<32;i++) {
      const motion = {weapon:'rifle',stride,gaitPhase:i*Math.PI/16};
      pose(motion);
      heights.push(helmet.getWorldPosition(point).z);
      pose({...motion,slide:.5});
      boot.updateWorldMatrix(true,true);
      assert.ok(Math.abs(bounds.setFromObject(boot,true).min.z)<1e-6);
    }
    const travel = Math.max(...heights)-Math.min(...heights);
    assert.ok(travel>.015 && travel<.035,'helmet travel '+travel);
  }
  const knee = root.getObjectByName('Right knee');
  for (const clearance of [.475,Infinity]) for (const slide of [.1,.25,.5,.75,.9,1]) {
    pose({weapon:'rifle',stride:1.65,slide,clearance});
    knee.updateWorldMatrix(true,true);
    assert.ok(bounds.setFromObject(knee,true).min.z>=-1e-6);
  }
});
