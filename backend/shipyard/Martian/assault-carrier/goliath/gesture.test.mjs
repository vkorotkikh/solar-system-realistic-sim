import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Box3, Vector3 } from 'three';
import { createGoliath } from './rig.mjs';

const {root,pose,dispose} = createGoliath();
after(dispose);
const torso = root.getObjectByName('Torso');
const arms = ['Left','Right'].map(side => ({
  side,
  upper:root.getObjectByName(side+' shoulder'),
  elbow:root.getObjectByName(side+' elbow'),
  wrist:root.getObjectByName(side+' wrist'),
}));
const flight = verticalSpeed => ({airborne:true,verticalSpeed});
const approach = {...flight(-4),airBlend:.5,brace:.9};
// Peak load at 100 ms, then the return stroke at 300 ms as the legs extend.
const loaded = {landing:1,brace:.37,rebound:.68};
const recovering = {landing:.41,brace:.05,rebound:.83};
const position = part => part.getWorldPosition(new Vector3());

function frame(options) {
  pose({ready:1,...options});
  root.updateMatrixWorld(true);
  // Remove torso rotation and translation so rocking the whole suit cannot
  // substitute for shoulder swing, elbow flexion or movement at the wrist.
  return arms.map(({upper,elbow,wrist}) => {
    const [shoulder,hinge,hand] = [upper,elbow,wrist].map(part => torso.worldToLocal(position(part)));
    const reach = hand.clone().sub(shoulder);
    const bend = hand.sub(hinge).angleTo(hinge.sub(shoulder));
    return {reach,bend,shoulder:upper.quaternion.clone(),hand:wrist.quaternion.clone()};
  });
}

test('both free arms change direction with vertical speed and prepare for contact', () => {
  const rise = frame(flight(3)), hover = frame(flight(0));
  const drift = frame(flight(-1.5)), fall = frame(flight(-4));
  const unprepared = frame({...approach,brace:0}), braced = frame(approach);
  for (const [i,{side}] of arms.entries()) {
    assert.ok(rise[i].reach.distanceTo(fall[i].reach) > .06,side+' arm frozen in flight');
    const travel = hover[i].reach.distanceTo(fall[i].reach);
    const partial = hover[i].reach.distanceTo(drift[i].reach);
    assert.ok(partial > .005 && partial < travel,side+' arm did not follow descent speed');
    assert.ok(braced[i].reach.distanceTo(unprepared[i].reach) > .03,side+' arm did not brace');
    assert.ok(braced[i].shoulder.angleTo(rise[i].shoulder) > .08,side+' shoulder locked');
    assert.ok(braced[i].hand.angleTo(rise[i].hand) > .08,side+' wrist locked');
  }
  const mirror = braced[1].reach.clone();
  mirror.x *= -1;
  assert.ok(mirror.distanceTo(braced[0].reach) > .01,'both hands reached in exact symmetry');
});

test('the elbows absorb load and the wrists follow through as the knees straighten', () => {
  const rest = frame(), contact = frame({brace:1});
  const peak = frame(loaded), kneesOnly = frame({...recovering,rebound:0});
  const follow = frame(recovering), settled = frame();
  for (const [i,{side}] of arms.entries()) {
    assert.ok(peak[i].bend > contact[i].bend+.1,side+' elbow did not flex under load');
    assert.ok(follow[i].reach.distanceTo(kneesOnly[i].reach) > .02,side+' arm stopped at peak load');
    assert.ok(settled[i].reach.distanceTo(rest[i].reach) < 1e-6,side+' arm failed to settle');
    assert.ok(settled[i].hand.angleTo(rest[i].hand) < 1e-6,side+' wrist failed to settle');
  }
});

test('the gloves clear the breastplate, belt and thigh plates through a jump', () => {
  for (const motion of [flight(3),flight(-4),approach,loaded,recovering]) {
    frame(motion);
    const armor = new Box3();
    for (const part of torso.children) {
      if (part.visible && !arms.some(({upper}) => part===upper)) armor.expandByObject(part,true);
    }
    for (const {side,wrist} of arms) {
      const glove = new Box3().setFromObject(wrist,true);
      const leg = root.getObjectByName(side+' hip');
      const at = side+' glove '+JSON.stringify(motion);
      assert.ok(!glove.intersectsBox(armor),'torso overlap '+at);
      // A single box for the whole leg would project the wide calf armor up to the hip.
      for (const part of leg.children) {
        assert.ok(!glove.intersectsBox(new Box3().setFromObject(part,true)),part.name+' overlap '+at);
      }
    }
  }
});

// Measure the deformed surface so the outermost finger pads count.
function armRadius(group) {
  const vertex = new Vector3();
  let max = 0;
  group.traverseVisible(part => {
    if (!part.isMesh) return;
    for (let i=0; i<part.geometry.attributes.position.count; i++) {
      part.getVertexPosition(i,vertex).applyMatrix4(part.matrixWorld);
      max = Math.max(max,vertex.x**2+vertex.y**2);
    }
  });
  return Math.sqrt(max);
}

test('the moving gloves and bracers tuck inside a narrow aisle during flight and recovery', () => {
  const motions = [
    {...flight(3),airBlend:.5,boost:1,stride:.65,ready:.35},
    flight(3),flight(0),{...flight(-4),boost:1,brace:1},approach,{brace:1},loaded,recovering,
    {...recovering,stride:.7,ready:.3,travelAngle:Math.PI,gaitPhase:7*Math.PI/4},
  ];
  // A partial arm spread can hit a wall even when the tightest aisle passes.
  for (const clearance of [.475,.6,.7,.8,.9]) for (const motion of motions) {
    frame({...motion,clearance});
    for (const {upper} of arms) {
      const radius = armRadius(upper);
      assert.ok(radius <= clearance,upper.name+' extends to '+radius+' '+JSON.stringify({clearance,...motion}));
    }
  }
});

test('the hands spread gradually as the suit leaves an aisle during descent', () => {
  const narrow = frame({...approach,clearance:.475});
  let previous = narrow;
  for (let mm=500; mm<=1100; mm+=25) {
    const current = frame({...approach,clearance:mm/1000});
    for (const [i,{side}] of arms.entries()) {
      const travel = current[i].reach.distanceTo(previous[i].reach);
      assert.ok(travel < .06,side+' wrist jumped '+travel+' m at '+mm+' mm clearance');
    }
    previous = current;
  }
  for (const [i,{side}] of arms.entries()) {
    assert.ok(Math.abs(previous[i].reach.x) > Math.abs(narrow[i].reach.x)+.1,side+' arm stayed tucked');
  }
});

test('the aiming arm stays on target and both rifle grips stay planted through touchdown', t => {
  const field = createGoliath({field:true});
  t.after(field.dispose);
  const headPitch = -.25;
  const target = new Vector3(0,-Math.cos(headPitch),Math.sin(headPitch));
  for (const [weapon,name] of [['wrist','Wrist muzzle'],['rifle','Rifle muzzle']]) {
    const muzzle = field.root.getObjectByName(name);
    let grips;
    for (const motion of [{},flight(3),approach,loaded,recovering,{}]) {
      field.pose({ready:1,weapon,headPitch,...motion});
      field.root.updateMatrixWorld(true);
      const axis = new Vector3(0,-1,0).transformDirection(muzzle.matrixWorld);
      assert.ok(axis.angleTo(target) < 1e-5,weapon+' aim drifted');
      if (weapon!=='rifle') continue;
      const hands = arms.map(({side}) => muzzle.worldToLocal(position(field.root.getObjectByName(side+' wrist'))));
      grips ??= hands;
      hands.forEach((p,i) => assert.ok(p.distanceTo(grips[i]) < .002,arms[i].side+' wrist slipped'));
    }
  }
});

test('a latched rack suit recovers its original arm transforms after a pose reset', t => {
  const rig = createGoliath({detail:'rack'});
  t.after(rig.dispose);
  const joints = arms.flatMap(({upper,elbow,wrist}) => [upper,elbow,wrist].map(p => rig.root.getObjectByName(p.name)));
  rig.root.updateMatrixWorld(true);
  const rest = joints.map(joint => joint.matrixWorld.clone());
  for (const motion of [flight(3),approach,loaded,recovering,{}]) rig.pose(motion);
  rig.root.updateMatrixWorld(true);
  joints.forEach((joint,i) => assert.ok(joint.matrixWorld.equals(rest[i]),joint.name+' failed to reset'));
});
