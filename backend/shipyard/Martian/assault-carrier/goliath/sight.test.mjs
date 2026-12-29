import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { createDrill } from './drill.mjs';
import { createGoliath } from './rig.mjs';
import { createSight } from './sight.mjs';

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
      assert.ok(relative(camera).distanceTo(relative(rig.root)) < 1e-10,name);
    }
  }
});
