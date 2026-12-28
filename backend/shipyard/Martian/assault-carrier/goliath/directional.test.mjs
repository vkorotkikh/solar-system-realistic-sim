import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { createGoliath, strideLength } from './rig.mjs';

test('strafing and backpedaling plant each ankle in world space and clear the deck', t => {
  const {root,pose,dispose} = createGoliath();
  t.after(dispose);
  const boots = ['Left ankle','Right ankle'].map(name => root.getObjectByName(name));
  const sole = new Box3(), point = new Vector3(), planted = new Vector3();
  for (const travelAngle of [Math.PI,Math.PI/2,-Math.PI/2,Math.PI/4,-3*Math.PI/4]) {
    const direction = new Vector3(Math.sin(travelAngle),-Math.cos(travelAngle),0);
    for (const stride of [.33,1]) {
      // Long lateral steps shorten contact to keep the boots from crossing.
      // Sample both sides of mid-stance and the entire swing, including touchdown.
      const contactFrames = stride===1 && travelAngle!==Math.PI ? 6 : 12;
      for (const [half,stance] of boots.entries()) {
        const swing = boots[1-half];
        for (let frame=-12; frame<=12; frame++) {
          const cycle = half/2 + .25 + frame/48;
          root.position.copy(direction).multiplyScalar(cycle*stride*strideLength);
          pose({stride,travelAngle,ready:1-stride,gaitPhase:cycle*2*Math.PI,time:cycle});
          root.updateMatrixWorld(true);
          const at = JSON.stringify({travelAngle,stride,cycle,stance:stance.name});
          const low = sole.setFromObject(stance,true).min.z;
          const lifted = sole.setFromObject(swing,true).min.z;
          assert.ok(low >= -1e-6 && lifted >= -1e-6,'boot under deck '+at);
          if (frame===0) assert.ok(lifted > .04*stride,'missing step '+at);
          if (Math.abs(frame) > contactFrames) continue;
          stance.getWorldPosition(point);
          if (frame===-contactFrames) planted.copy(point);
          assert.ok(point.distanceTo(planted) < 1e-6,'sliding ankle '+at);
          assert.ok(low < 1e-6,'floating sole '+at);
        }
      }
    }
  }
});

test('releasing the boots mid-step clears the deck and bulkhead through drift and boost', t => {
  const {root,pose,dispose} = createGoliath();
  t.after(dispose);
  const meshes = ['Left ankle','Right ankle'].flatMap(name => root.getObjectByName(name).getObjectsByProperty('isMesh',true));
  const point = new Vector3();
  // The operator can release the magnetic boots without gaining altitude.
  for (const step of [
    {travelAngle:-Math.PI/2},
    {gaitPhase:Math.PI/8,clearance:.475},
    {travelAngle:7*Math.PI/8,clearance:.475},
  ]) {
    for (const boost of [false,true]) {
      for (const airBlend of [.1,.25,.5,.6,.75,1]) {
        const options = {...step,stride:1,airborne:true,boost,airBlend};
        pose(options);
        root.updateMatrixWorld(true);
        let low = Infinity, radiusSq = 0;
        for (const mesh of meshes) {
          const vertices = mesh.geometry.attributes.position;
          for (let i=0; i<vertices.count; i++) {
            point.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);
            low = Math.min(low,point.z);
            radiusSq = Math.max(radiusSq,point.x**2+point.y**2);
          }
        }
        const radius = Math.sqrt(radiusSq);
        assert.ok(low >= -1e-6 && radius <= (step.clearance ?? Infinity),JSON.stringify({options,low,radius}));
      }
    }
  }
});

test('each free arm swings opposite its leg and bends at the elbow in both directions', t => {
  const {root,pose,dispose} = createGoliath();
  t.after(dispose);
  for (const travelAngle of [0,Math.PI]) {
    for (const side of ['Left','Right']) {
      const joints = ['shoulder','elbow','wrist','ankle'].map(name => root.getObjectByName(side+' '+name));
      const bend = [], hands = [], feet = [];
      for (let i=0; i<16; i++) {
        pose({stride:1,travelAngle,gaitPhase:i*Math.PI/8,time:i/16});
        const [shoulder,elbow,wrist,ankle] = joints.map(joint => joint.getWorldPosition(new Vector3()));
        hands.push(wrist.y);
        feet.push(ankle.y);
        bend.push(shoulder.sub(elbow).angleTo(wrist.sub(elbow)));
      }
      const at = JSON.stringify({side,travelAngle});
      const swing = hands[8]-hands[0];
      assert.ok(swing*(feet[8]-feet[0]) < 0,'same-side arm and leg in phase '+at);
      assert.ok(Math.abs(swing) > .3,'short arm swing '+at);
      assert.ok(Math.max(...bend)-Math.min(...bend) > .12,'stiff elbow '+at);
    }
  }
});
