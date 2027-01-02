import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Box3, Vector3 } from 'three';
import { outboardJets, sternJet } from './manifold.mjs';
import { rifleReload } from './reload.mjs';
import { createGoliath, strideLength } from './rig.mjs';

const {root,pose,dispose} = createGoliath({field:true});
after(dispose);
const joint = name => root.getObjectByName(name);
const position = part => part.getWorldPosition(new Vector3());
const sole = boot => new Box3().setFromObject(boot,true).min.z;
const boots = ['Left ankle','Right ankle'].map(joint);
const torso = joint('Torso');

function frame(options,x=0) {
  root.position.x = x;
  pose(options);
  root.updateMatrixWorld(true);
}

test('the suit reaches for the deck and absorbs the impact on both planted feet', () => {
  frame({airborne:true,verticalSpeed:3});
  const raised = boots.map(sole);
  frame({airborne:true,verticalSpeed:-4});
  boots.forEach((boot,i) => {
    const height = sole(boot);
    assert.ok(height >= 0 && height < raised[i]-.03,boot.name+' should extend on descent');
  });

  frame({ready:1});
  const hips = position(torso);
  const knees = ['Left knee','Right knee'].map(joint);
  const rest = knees.map(knee => knee.rotation.x);
  const planted = boots.map(position);
  for (const landing of [.2,.5,.8,1,.6,.3,0]) {
    frame({ready:1,landing});
    const drop = hips.z-position(torso).z;
    if (landing===1) {
      assert.ok(drop > .1 && drop < .25,'hip compression in metres '+drop);
      assert.ok(torso.position.y > hips.y+.05,'weight should shift back over the heels');
      knees.forEach((knee,i) => assert.ok(knee.rotation.x > rest[i]+.5,knee.name+' did not flex'));
    }
    if (!landing) assert.ok(position(torso).distanceTo(hips) < 1e-6,'hips did not recover');
    boots.forEach((boot,i) => {
      assert.ok(position(boot).distanceTo(planted[i]) < 1e-6,boot.name+' slid');
      assert.ok(Math.abs(sole(boot)) < 1e-6,boot.name+' lost contact');
    });
  }
});

test('the landing crouch keeps the bracers inside the collision radius in a narrow aisle', () => {
  const clearance = .475;
  const vertex = new Vector3();
  for (const motion of [{ready:1},{stride:1,travelAngle:Math.PI,gaitPhase:7*Math.PI/4}]) {
    frame({...motion,landing:1,clearance});
    for (const name of ['Left elbow','Right elbow']) {
      let radiusSq = 0;
      joint(name).traverseVisible(part => {
        if (!part.isMesh) return;
        const vertices = part.geometry.attributes.position;
        for (let i=0; i<vertices.count; i++) {
          vertex.fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld);
          radiusSq = Math.max(radiusSq,vertex.x**2+vertex.y**2);
        }
      });
      assert.ok(radiusSq <= clearance**2,name+' extends to '+Math.sqrt(radiusSq));
    }
  }
});

test('the rifle stays stowed inside the worn suit envelope on a close landing', () => {
  const clearance = .475;
  const cradle = joint('Rifle cradle');
  const v = new Vector3();
  for (const motion of [{ready:1},{airborne:true,boost:true,verticalSpeed:3},
    {stride:1,travelAngle:1.2*Math.PI,gaitPhase:1.5*Math.PI,landing:1,brace:.4,rebound:.7}]) {
    frame({...motion,time:-1,clearance});
    assert.ok(joint('Docked rifle').visible && !joint('Rifle muzzle').parent.visible);
    cradle.traverseVisible(mesh => {
      if (!mesh.isMesh) return;
      for (let i=0; i<mesh.geometry.attributes.position.count; ++i) {
        mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
        assert.ok(v.x*v.x+v.y*v.y <= clearance**2 && v.z <= 2.24,mesh.name);
      }
    });
  }
});

test('the wrist gun and rifle stay on target while braking and absorbing recoil', () => {
  for (const [weapon,name] of [['rifle','Rifle muzzle'],['wrist','Wrist muzzle']]) {
    for (const headPitch of [-.6,.4]) {
      const target = new Vector3(0,-Math.cos(headPitch),Math.sin(headPitch));
      const options = {weapon,headPitch,travelAngle:Math.PI,stride:.8,gaitPhase:1.2};
      for (const motion of [{airborne:true,verticalSpeed:-5,boost:.6},{landing:.8},{}]) {
        frame({...options,...motion});
        const muzzle = joint(name);
        const axis = () => new Vector3(0,-1,0).transformDirection(muzzle.matrixWorld);
        assert.ok(axis().angleTo(target) < 1e-5,name+' wandered');
        const start = position(muzzle), hip = position(torso);
        frame({...options,...motion,kick:1});
        assert.ok(axis().angleTo(target) < .05,name+' excessive recoil');
        assert.ok(torso.position.y > hip.y+.002,'torso did not take the recoil');
        frame({...options,...motion});
        assert.ok(position(muzzle).distanceTo(start) < 1e-6,name+' did not settle');
      }
    }
  }
});

test('the support hand releases and recovers the rifle grip while strafing', () => {
  const gun = joint('Rifle muzzle').parent;
  const hand = joint('Left wrist');
  const grip = new Vector3(0,-.34,0);
  const stride = .4;
  for (const side of [-1,1]) {
    // Two full gait cycles span the reload. Each half-cycle transfers support.
    let planted, stance;
    for (let i=0; i<=100; i++) {
      const reload = i/100;
      const cycle = 2*reload;
      frame({weapon:'rifle',stride,travelAngle:side*Math.PI/2,gaitPhase:cycle*2*Math.PI,reload,time:cycle},
        side*strideLength*stride*cycle);
      const boot = boots[Math.floor(cycle*2)%2];
      const ankle = position(boot);
      if (stance!==boot) planted = ankle;
      stance = boot;
      assert.ok(ankle.distanceTo(planted) < 1e-6,'stance boot slipped');
      // Transform the curled palm into the rifle frame to remove the strafe and stock movement.
      const palm = hand.localToWorld(new Vector3(-.042,-.032,-.093));
      const distance = gun.worldToLocal(palm).distanceTo(grip);
      if (reload===0 || reload===1) assert.ok(distance < .015,'support hand missed grip by '+distance);
      // Release the forward grip before taking the magazine out of the stock.
      if (reload>=rifleReload.release && reload<=rifleReload.seat) {
        assert.ok(distance > .1,'support hand stayed on foregrip at '+reload);
      }
      if (reload===rifleReload.swap) assert.ok(distance > .35,'hand did not draw the magazine clear');
    }
  }
});

test('throttle changes scale the three backpack plumes and both calf jets without firing from the belt', () => {
  const jets = root.getObjectsByProperty('name','Boost jet');
  const pack = jets.filter(jet => jet.parent===torso);
  assert.equal(pack.length,3);
  for (const name of ['Left knee','Right knee']) {
    assert.equal(jets.filter(jet => jet.parent===joint(name)).length,1);
  }
  assert.equal(jets.length,5);
  frame({boost:true});
  for (const {position:lip,axis} of [sternJet,...outboardJets]) {
    const jet = pack.find(jet => position(jet).distanceTo(new Vector3(...lip)) < 1e-6);
    assert.ok(jet,'missing plume at '+lip);
    assert.ok(new Vector3(0,0,-1).transformDirection(jet.matrixWorld).dot(new Vector3(...axis)) > .9999);
  }
  const full = jets.map(jet => jet.scale.z);
  frame({boost:.25});
  jets.forEach((jet,i) => assert.ok(jet.visible && jet.scale.z > 0 && jet.scale.z < full[i]));
  frame({boost:0,thrust:.5});
  assert.ok(jets.every(jet => !jet.visible && jet.scale.z===0),'residual stance kept a jet burning');
});
