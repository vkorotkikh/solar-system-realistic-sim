import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { createGoliath } from './rig.mjs';

const {root,pose,dispose} = createGoliath({field:true});
after(dispose);
const joint = name => root.getObjectByName(name);
const knee = joint('Right knee');
const ankle = joint('Right ankle');
const leg = joint('Right hip').getObjectsByProperty('isMesh',true).filter(mesh => mesh.visible);

test('the trailing leg clears the deck and a close bulkhead through the drop and first stride', () => {
  const clearance = .475, point = new Vector3();
  for (const travelAngle of [0,Math.PI/2,Math.PI]) {
    for (let i=0;i<=48;i++) {
      const crouch = Math.min(1,i/24);
      const stride = .33*Math.max(0,i/24-1);
      pose({weapon:'rifle',crouch,stride,ready:1-stride,travelAngle,clearance,gaitPhase:i*Math.PI/12});
      root.updateMatrixWorld(true);
      let low = Infinity, radiusSq = 0;
      for (const mesh of leg) {
        const vertices = mesh.geometry.attributes.position;
        for (let j=0;j<vertices.count;j++) {
          point.fromBufferAttribute(vertices,j).applyMatrix4(mesh.matrixWorld);
          low = Math.min(low,point.z);
          radiusSq = Math.max(radiusSq,point.x**2+point.y**2);
        }
      }
      assert.ok(low >= -1e-6 && radiusSq <= clearance**2,JSON.stringify({low,radiusSq,crouch,stride,travelAngle}));
      assert.ok(knee.rotation.x < 2.8 && Math.abs(ankle.quaternion.w) > .84);
    }
  }
});

test('the right thigh swings clear of the lower magazines on a low step', () => {
  const ray = new Raycaster();
  ray.far = .18;
  const spares = [1,2,3,4].map(i => joint('Rifle spare '+i));
  for (const [stride,travelAngle] of [[.15,0],[.418,0],[.318,Math.PI/2],[.318,-Math.PI/2],[.368,Math.PI]]) {
    for (let i=0;i<8;i++) {
      pose({weapon:'rifle',crouch:1,ready:1-stride,stride,travelAngle,gaitPhase:i*Math.PI/4});
      root.updateMatrixWorld(true);
      for (const spare of spares) {
        // Trace down the case and along both rear corners, nearest the thigh.
        ray.ray.direction.set(0,0,-1).transformDirection(spare.matrixWorld);
        for (const x of [0,-.014,.014]) {
          ray.ray.origin.set(x,x ? .02 : 0,.105).applyMatrix4(spare.matrixWorld);
          assert.equal(ray.intersectObjects(leg,false).length,0,spare.name+' at stride '+stride);
        }
      }
    }
  }
});
