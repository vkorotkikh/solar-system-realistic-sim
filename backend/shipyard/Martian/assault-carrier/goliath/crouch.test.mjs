import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Box3, Vector3 } from 'three';
import { createGoliath, crouchDrop, strideLength } from './rig.mjs';

const {root,pose,dispose} = createGoliath({field:true});
after(dispose);
const part = name => root.getObjectByName(name);
const position = joint => joint.getWorldPosition(new Vector3());
const boots = ['Left ankle','Right ankle'].map(part);
const knees = ['Left knee','Right knee'].map(part);
const helmet = part('Helmet');

test('ducking under cover keeps the left sole planted and settles onto the right knee and toe', () => {
  assert.equal(crouchDrop,.68);
  for (const clearance of [Infinity,.475]) {
    const ready = {weapon:'rifle',ready:1,clearance};
    pose(ready);
    const upright = position(helmet);
    const planted = boots.map(position);
    for (const crouch of [.25,.5,.75,1,2,.5,0,-1]) {
      pose({...ready,crouch});
      root.updateMatrixWorld(true);
      const drop = upright.z-position(helmet).z;
      assert.ok(Math.abs(drop-crouchDrop*Math.min(1,Math.max(0,crouch))) < .01,'helmet drop '+drop);
      assert.ok(position(boots[0]).distanceTo(planted[0]) < 1e-6);
      assert.ok(Math.abs(new Box3().setFromObject(boots[0],true).min.z) < 1e-6);
      const toe = new Box3().setFromObject(boots[1],true).min.z;
      assert.ok(toe >= -1e-6);
      if (crouch <= .25) assert.ok(position(boots[1]).distanceTo(planted[1]) < 1e-6);
      const axis = new Vector3(0,-1,0).transformDirection(part('Rifle muzzle').matrixWorld);
      assert.ok(axis.y < -.99999);
      if (crouch>=1) {
        assert.ok(toe < .001 && position(boots[1]).z > .22);
        assert.ok(position(knees[0]).z > .60 && position(knees[1]).z < .13);
        const plate = new Box3();
        for (const part of knees[1].children) if (part.isMesh && part.visible) plate.expandByObject(part,true);
        assert.ok(Math.abs(plate.min.z) < .001,'right knee plate at '+plate.min.z);
        assert.ok(new Box3().setFromObject(helmet,true).max.z < 1.66);
      }
      if (crouch<=0) assert.ok(position(helmet).distanceTo(upright)<1e-6);
    }
  }
});

test('a low walk keeps the support boot still in every direction during a reload', () => {
  const stride = .33;
  const sole = new Box3();
  for (const travelAngle of [0,Math.PI/2,Math.PI,-Math.PI/2]) {
    const direction = new Vector3(Math.sin(travelAngle),-Math.cos(travelAngle),0);
    for (const [side,boot] of boots.entries()) {
      let plant;
      for (let frame=-12;frame<=12;frame++) {
        const cycle = side/2+.25+frame/48;
        root.position.copy(direction).multiplyScalar(stride*strideLength*cycle);
        pose({weapon:'rifle',crouch:1,travelAngle,stride,gaitPhase:cycle*2*Math.PI,reload:cycle});
        root.updateMatrixWorld(true);
        plant ??= position(boot);
        assert.ok(position(boot).distanceTo(plant)<1e-6);
        assert.ok(Math.abs(sole.setFromObject(boot,true).min.z)<1e-6);
        const lift = sole.setFromObject(boots[1-side],true).min.z;
        assert.ok(lift >= -1e-6);
        if (!frame) assert.ok(lift>.01);
      }
    }
  }
  root.position.set(0,0,0);
});

test('legs and free arms tuck beside a panel while ducking into a step', () => {
  const clearance = .475;
  const point = new Vector3();
  for (const crouch of [.25,.5,.75,1]) {
    for (const [travelAngle,gaitPhase] of [[Math.PI/4,Math.PI/4],[Math.PI,15*Math.PI/16],[0,Math.PI/2]]) {
      pose({weapon:'missile',stride:1,crouch,clearance,travelAngle,gaitPhase});
      root.updateMatrixWorld(true);
      for (const name of ['Left hip','Right hip','Left shoulder','Right shoulder']) {
        let radiusSq = 0;
        part(name).traverseVisible(mesh => {
          if (!mesh.isMesh) return;
          const vertices = mesh.geometry.attributes.position;
          for (let i=0;i<vertices.count;i++) {
            point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);
            radiusSq = Math.max(radiusSq,point.x**2+point.y**2);
          }
        });
        assert.ok(radiusSq<=clearance**2,name+' extends to '+Math.sqrt(radiusSq)+' at crouch '+crouch);
      }
    }
  }
});

test('the toe clears the deck through boost and release from a low stance', () => {
  const bounds = new Box3();
  for (const boost of [true,false]) {
    for (const airBlend of [.25,.5,1]) {
      for (const verticalSpeed of [0,3,-3]) {
        pose({crouch:1,airborne:true,airBlend,boost,verticalSpeed});
        root.updateMatrixWorld(true);
        for (const boot of boots) assert.ok(bounds.setFromObject(boot,true).min.z >= -1e-6);
      }
    }
  }
});
