import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Matrix4, PerspectiveCamera, Quaternion, Raycaster, Vector3 } from 'three';
import { createDrill } from './drill.mjs';
import { rifleReload } from './reload.mjs';
import { createGoliath, strideLength } from './rig.mjs';
import { createSight } from './sight.mjs';
import { rifleSlots } from './vestSlots.mjs';

function fixture(t) {
  const rig = createGoliath({field:true});
  const camera = new PerspectiveCamera(55,16/9,.035,85);
  camera.up.set(0,0,1);
  const sight = createSight(camera,rig.root);
  t.after(sight.dispose);
  t.after(rig.dispose);
  return {camera,rig,sight};
}

test('chase and visor fire through the pointer after a resize or pan', t => {
  const {camera,sight} = fixture(t);
  const eye = new Vector3(0,8,2.048);
  for (const visor of [false,true]) for (const aspect of [16/9,390/844]) {
    const drill = createDrill();
    const point = drill.targets[0].position.clone();
    camera.aspect = aspect;
    camera.fov = visor ? 62 : aspect > 1 ? 55 : 79;
    camera.position.copy(eye);
    if (!visor) camera.position.add(new Vector3(-1.65,3.23,-.85));
    camera.lookAt(point);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const center = sight.aim(eye,point,0,0);
    assert.ok(Math.abs(center.yaw+Math.PI/2) < 1e-12);
    assert.ok(Math.abs(center.pitch) < 1e-12);
    const target = drill.targets[3];
    const cursor = target.position.clone().project(camera);
    const line = sight.aim(eye,point,cursor.x,cursor.y);
    drill.step(.01,true,camera.position,line.direction,eye,true);
    assert.equal(target.health,82);
    assert.equal(drill.targets[0].health,100);

    point.set(8,-4,11);
    camera.lookAt(point);
    camera.updateMatrixWorld();
    for (const x of [-1,0,.9]) for (const y of [-.94,0,1]) {
      const {direction,pitch} = sight.aim(eye,point,x,y);
      const hit = camera.position.clone().addScaledVector(direction,8).project(camera);
      assert.ok(Math.hypot(hit.x-x,hit.y-y) < 1e-12);
      assert.ok(Math.abs(1-direction.length()) < 1e-12);
      assert.ok(pitch >= -.92 && pitch <= .85);
    }
  }
});

test('the wrist housing leaves the turning barrels visible through recoil', t => {
  const {camera,rig,sight} = fixture(t);
  const axis = camera.getObjectByName('Right wrist').position.clone().normalize();
  const bore = new Quaternion().setFromUnitVectors(new Vector3(0,0,-1),axis);
  for (const aspect of [16/9,390/844]) for (const fov of [49,68]) for (const kick of [0,1]) {
    camera.fov = fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    rig.pose({weapon:'wrist',kick});
    sight.update('wrist',kick);
    sight.rotor.quaternion.setFromAxisAngle(axis,-kick*Math.PI/6);
    camera.updateMatrixWorld(true);
    const parts = [];
    camera.traverseVisible(part => { if (part.isMesh) parts.push(part); });
    assert.ok(sight.rotor.getWorldPosition(new Vector3()).distanceTo(sight.muzzle('wrist')) < 1e-7);
    // Probe the outside of each jacket, 14 mm behind the crown. A visible
    // marker alone can still leave the entire rotor hidden by the cuff.
    let visible = 0;
    for (let i=0; i<6; i++) {
      const a = i*Math.PI/3;
      const point = new Vector3(.042*Math.cos(a),.042*Math.sin(a),.014).applyQuaternion(bore);
      sight.rotor.localToWorld(point);
      const screen = point.clone().project(camera);
      if (Math.abs(screen.x)>1 || Math.abs(screen.y)>1) continue;
      const ray = new Raycaster();
      ray.setFromCamera(screen,camera);
      const [hit] = ray.intersectObjects(parts,false);
      if (hit?.object.parent===sight.rotor && hit.point.distanceTo(point)<.005) visible++;
    }
    assert.ok(visible>=2,'hidden rotor '+JSON.stringify({aspect,fov,kick}));
  }
});

test('visor copies the live rifle, magazine and support hand during a view change', t => {
  const {camera,rig,sight} = fixture(t);
  camera.position.set(0,8,2.048);
  const point = new Vector3(0,-10,2.048);
  camera.lookAt(point);
  camera.updateMatrixWorld();
  const shoulder = camera.getObjectByName('Left shoulder');
  const elbow = camera.getObjectByName('Left elbow');
  const {pitch} = sight.aim(camera.position,point,-.4,.24);
  for (const reload of [0,.13,.22,.25,.36,.47,.6,.76,.9,1]) {
    rig.pose({weapon:'rifle',reload,headPitch:pitch});
    sight.update(undefined);
    assert.equal(camera.getObjectByName('Visor arms').visible,false);
    sight.update('rifle',0,0,pitch,reload);
    const arm = rig.root.getObjectByName('Left elbow').position.clone();
    assert.ok(shoulder.localToWorld(arm).distanceTo(elbow.getWorldPosition(new Vector3())) < 1e-10);
    const anchor = shoulder.getWorldPosition(new Vector3()).project(camera);
    assert.ok(anchor.y < -1 || anchor.x < -1,'shoulder came up across the visor');
    for (const name of ['Rifle magazine','Spent magazine','Rifle slide','Left wrist']) {
      function relative(root) {
        const position = root.getObjectByName(name).getWorldPosition(new Vector3());
        return root.getObjectByName('Rifle muzzle').worldToLocal(position);
      }
      assert.equal(camera.getObjectByName(name).visible,rig.root.getObjectByName(name).visible);
      const actual = relative(camera), expected = relative(rig.root);
      if (name==='Spent magazine' && reload>rifleReload.swap && reload<rifleReload.dropEnd) {
        // Only the released box can accelerate down out of the visor.
        const muzzle = camera.getObjectByName('Rifle muzzle');
        const visor = p => camera.worldToLocal(muzzle.localToWorld(p));
        const fall = visor(actual).sub(visor(expected));
        assert.ok(fall.y<0 && Math.hypot(fall.x,fall.z)<1e-10);
      } else assert.ok(actual.distanceTo(expected)<1e-10,name);
    }
  }
});

test('the illuminated dot remains visible on the shot ray through breathing, recoil and a resize', t => {
  const {camera,rig,sight} = fixture(t);
  const reticle = camera.getObjectByName('Rifle reticle');
  const point = new Vector3(2,-10,8);
  camera.position.set(1,8,2);
  camera.lookAt(point);
  camera.fov = 62;
  for (const aspect of [16/9,390/844]) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    for (const x of [-.9,0,.8]) for (const y of [-.97,0,.92]) for (const kick of [0,1]) {
      const {direction,pitch} = sight.aim(camera.position,point,x,y);
      rig.pose({weapon:'rifle',headPitch:pitch,kick,stride:.75,time:3.2});
      sight.update('rifle',kick,3.2,pitch);
      camera.updateMatrixWorld(true);
      const dot = reticle.getWorldPosition(new Vector3()).project(camera);
      assert.ok(Math.hypot(dot.x-x,dot.y-y)<1e-9);
      const parts = [];
      camera.traverseVisible(part => { if (part.isMesh) parts.push(part); });
      const hits = new Raycaster(camera.position,direction,camera.near).intersectObjects(parts,false);
      assert.equal(hits[0]?.object.name,'Rifle reticle','blocked sight line');
    }
  }
});

test('the visor keeps the glove and each replacement magazine in frame through the draw', t => {
  const {camera,rig,sight} = fixture(t);
  const magazine = camera.getObjectByName('Rifle magazine');
  const clip = new Matrix4(), p = new Vector3();
  for (const aspect of [16/9,390/844]) for (const fov of [49,62,68]) {
    camera.fov = fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    for (const rifleSlot of rifleSlots.keys()) for (const reload of [.5,.525,.55,.58,.62,.67,.72]) {
      rig.pose({weapon:'rifle',reload,rifleSlot});
      sight.update('rifle',0,0,0,reload,fov===49 ? 1 : 0);
      camera.updateMatrixWorld(true);
      // A visible palm can still leave the witness lights or feed lips
      // off-screen. Include the extremities of every finished batch.
      let extent = 0;
      for (const mesh of magazine.children) {
        clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
        const points = mesh.geometry.attributes.position;
        for (let i=0;i<points.count;i++) {
          p.fromBufferAttribute(points,i).applyMatrix4(clip);
          extent = Math.max(extent,Math.abs(p.x),Math.abs(p.y),Math.abs(p.z));
        }
      }
      assert.ok(extent<1,'missed slot '+rifleSlot+' at '+reload+' on aspect '+aspect+' FOV '+fov);
    }
  }
});

test('one powered lens moves from low ready onto the shot and stays lit through a reload', t => {
  const {camera,rig,sight} = fixture(t);
  const reticle = camera.getObjectByName('Rifle reticle');
  assert.equal(camera.getObjectsByProperty('name','Rifle reticle').length,1);
  assert.equal(reticle.material.uniforms.power.value,1);
  assert.equal(reticle.material,rig.root.getObjectByName('Rifle reticle').material);
  const point = new Vector3(0,-10,1.6);
  camera.lookAt(point);
  const {pitch} = sight.aim(camera.position,point,0,0);
  rig.pose({weapon:'rifle',headPitch:pitch,time:1});
  for (const focus of [0,.5,.99,1,.5,0]) {
    sight.update('rifle',0,1,pitch,0,focus,.6);
    camera.updateMatrixWorld(true);
    const dot = reticle.getWorldPosition(new Vector3()).project(camera);
    assert.ok(reticle.visible);
    assert.equal(reticle.material.uniforms.power.value,1);
    if (focus===1) assert.ok(Math.hypot(dot.x,dot.y)<1e-9);
    else assert.ok(dot.y<0);
  }
  // A lit material can still be hidden by the rear of the hood, the
  // stock or a glove. Trace to the actual glass through each movement.
  const ray = new Raycaster();
  ray.near = camera.near;
  for (const aspect of [16/9,390/844]) for (const focus of [0,.5,1]) {
    camera.aspect = aspect;
    camera.fov = 68-19*focus;
    camera.updateProjectionMatrix();
    for (const reload of [0,.12,.22,.31,.42,.5,.58,.72,.8,.94,1]) {
      const kick = reload===0 ? 1 : 0;
      rig.pose({weapon:'rifle',reload,kick});
      sight.update('rifle',kick,0,0,reload,focus);
      camera.updateMatrixWorld(true);
      const dot = reticle.getWorldPosition(new Vector3());
      ray.set(camera.position,dot.clone().sub(camera.position).normalize());
      const parts = [];
      camera.traverseVisible(part => { if (part.isMesh) parts.push(part); });
      assert.equal(ray.intersectObjects(parts,false)[0]?.object.name,'Rifle reticle',
        'blocked at '+[aspect,focus,reload]);
      assert.equal(reticle.material.uniforms.power.value,1);
      dot.project(camera);
      assert.ok(Math.max(Math.abs(dot.x),Math.abs(dot.y))<1,'lens left the frame');
    }
  }
  rig.pose({weapon:'rifle'});
  sight.update('rifle',NaN,Infinity,NaN,NaN,NaN,Infinity);
  assert.ok(sight.muzzle('rifle').toArray().every(Number.isFinite));
  sight.update('rifle');
  assert.ok(reticle.visible);
});

test('the visor holds the optic, barrel and support hand steady from rest to a jog', t => {
  const {camera,rig,sight} = fixture(t);
  const parts = ['Rifle reticle','Rifle muzzle','Left wrist'].map(name => camera.getObjectByName(name));
  const pixel = part => {
    const p = part.getWorldPosition(new Vector3()).project(camera);
    return p.set(p.x*960,p.y*540,0);
  };
  for (const focus of [0,1]) {
    camera.fov = focus ? 49 : 68;
    camera.updateProjectionMatrix();
    let rest;
    for (let i=0;i<=120;i++) {
      const time = i/30, stride = Math.min(1,time*4);
      rig.pose({weapon:'rifle',time,stride,gaitPhase:11*time});
      sight.update('rifle',0,time,0,0,focus,stride);
      camera.updateMatrixWorld(true);
      rest ??= parts.map(pixel);
      for (const [j,part] of parts.entries()) {
        assert.ok(pixel(part).distanceTo(rest[j])<2,part.name+' drifted over 2 pixels at 1080p');
      }
    }
  }
});

test('a sprint lowers both rifles, yields to a reload and clears the shot before firing', t => {
  const {camera,rig,sight} = fixture(t);
  const reticle = camera.getObjectByName('Rifle reticle');
  const barrel = rig.root.getObjectByName('Rifle muzzle');
  function frame(sprint,focus=0,reload=0) {
    rig.pose({weapon:'rifle',stride:1,sprint,reload});
    sight.update('rifle',0,0,0,reload,focus,1,sprint);
    camera.updateMatrixWorld(true);
    return {
      dot:reticle.getWorldPosition(new Vector3()).project(camera),
      muzzle:sight.muzzle('rifle').project(camera),
      live:barrel.getWorldPosition(new Vector3()),
    };
  }
  for (const aspect of [16/9,390/844]) {
    camera.aspect = aspect;
    camera.fov = 68;
    camera.updateProjectionMatrix();
    const jog = frame(0), run = frame(1);
    assert.ok(run.dot.y < jog.dot.y-.28 && run.dot.y > -1 && Math.abs(run.dot.x)<1);
    assert.ok(run.muzzle.y < jog.muzzle.y-.35 && run.muzzle.y > -1);
    assert.ok(run.live.z < jog.live.z-.28);
    assert.deepEqual(frame(1,0,.5),frame(0,0,.5));
  }
  const lifted = frame(0,1);
  for (const fps of [30,60,120]) {
    for (let i=0;i<fps/4;i++) sight.carry(1,1/fps,false);
    assert.equal(sight.carry(1,0,false),1);
    const partial = sight.carry(0,1/fps,false);
    assert.ok(partial>0 && partial<1);
    for (let i=0;i<fps/4;i++) sight.carry(0,1/fps,false);
    assert.equal(sight.carry(0,0,false),0);
    sight.carry(1,.25,false);
    assert.deepEqual(frame(sight.carry(1,1/fps,true),1),lifted);
  }
  assert.ok(Math.hypot(lifted.dot.x,lifted.dot.y)<1e-9);
  assert.deepEqual(frame(NaN,1),lifted);
});

test('running contacts stay planted before a braced slide puts the right knee on deck', t => {
  const {rig} = fixture(t);
  const part = name => rig.root.getObjectByName(name);
  const position = name => part(name).getWorldPosition(new Vector3());
  const stride = 1.65;
  for (let i=-12;i<=12;i++) {
    const cycle = .25+i/48/stride;
    rig.root.position.y = -strideLength*stride*cycle;
    rig.pose({weapon:'rifle',stride,sprint:1,gaitPhase:cycle*2*Math.PI});
    const planted = position('Left ankle');
    assert.ok(Math.abs(planted.y+.25*strideLength*stride)<1e-6);
    assert.ok(Math.abs(planted.z-.157)<1e-6);
  }
  rig.root.position.y = 0;
  const sole = new Box3();
  for (const clearance of [Infinity,.475]) {
    for (const gaitPhase of [0,Math.PI/2,Math.PI]) {
      rig.pose({weapon:'rifle',stride,slide:1,clearance,gaitPhase});
      rig.root.updateMatrixWorld(true);
      assert.ok(position('Right knee').z<.13);
      assert.ok(Math.abs(sole.setFromObject(part('Left ankle'),true).min.z)<1e-6);
      assert.ok(Math.abs(sole.setFromObject(part('Right ankle'),true).min.z)<.001);
      assert.ok(position('Left ankle').y <= (clearance===Infinity ? -.37 : 1e-6));
      assert.ok(new Vector3(0,-1,0).transformDirection(part('Rifle muzzle').matrixWorld).y<-.99999);
    }
  }
});

test('reduced motion suppresses visor sway and recoil without hiding the weapon', t => {
  const preference = {matches:false};
  globalThis.matchMedia = () => preference;
  t.after(() => { delete globalThis.matchMedia; });
  const {camera,rig,sight} = fixture(t);
  const view = camera.getObjectByName('Visor arms');
  for (const weapon of ['rifle','wrist']) {
    rig.pose({weapon});
    preference.matches = false;
    sight.update(weapon,0,0,0,0,0,0);
    const origin = view.position.clone(), rotation = view.quaternion.clone();
    sight.update(weapon,1,1,0,0,0,1);
    assert.ok(!view.position.equals(origin));
    preference.matches = true;
    sight.update(weapon,1,1,0,0,0,1);
    assert.ok(view.visible);
    assert.ok(view.position.equals(origin));
    assert.ok(view.quaternion.equals(rotation));
  }
});
