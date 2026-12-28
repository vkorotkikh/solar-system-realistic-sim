import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Quaternion, Raycaster, Vector3 } from 'three';
import { sternJet } from './manifold.mjs';
import { frame } from './pack.mjs';
import { createGoliath } from './rig.mjs';

const hero = createGoliath();
const rack = createGoliath({detail:'rack'});
const lateral = new Vector3(1,0,0), rear = new Vector3(0,1,0), up = new Vector3(0,0,1);

// Measure the first visible surface relative to the expected opening.
// Ignore child joints and hidden plumes in the baked rest pose.
function probe(joint,point,axis) {
  const start = point.clone().addScaledVector(axis,.1);
  const ray = new Raycaster(start,axis.clone().negate());
  const [hit] = ray.intersectObjects(joint.children.filter(p => p.isMesh && p.visible),false);
  assert.ok(hit,'missing surface at '+point.toArray());
  return {depth:hit.distance-.1,finish:hit.object.material.name};
}

// Rack suits omit the markers but share the playable suit's firing axes.
for (const [detail,{root,dispose}] of Object.entries({hero,rack})) {
  root.updateMatrixWorld(true);
  after(dispose);
  const torso = root.getObjectByName('Torso');

  test(detail+' wrist gun has six recessed bores in a crown at least 56 mm across', () => {
    const elbow = root.getObjectByName('Right elbow');
    const muzzle = hero.root.getObjectByName('Wrist muzzle');
    const tip = muzzle.getWorldPosition(new Vector3());
    const axis = new Vector3(0,-1,0).transformDirection(muzzle.matrixWorld);
    const rotation = new Quaternion().setFromUnitVectors(new Vector3(0,0,-1),axis);
    for (let i=0; i<6; i++) {
      const a = i*Math.PI/3;
      const spoke = new Vector3(Math.cos(a),Math.sin(a),0).applyQuaternion(rotation);
      const bore = probe(elbow,tip.clone().addScaledVector(spoke,.021),axis);
      const rim = probe(elbow,tip.clone().addScaledVector(spoke,.028),axis);
      assert.ok(Math.abs(rim.depth) < .002,'missing crown at barrel '+i);
      assert.ok(bore.depth-rim.depth > .004 && bore.depth < .015,'blocked bore '+i);
    }
  });

  test(detail+' missile is visible in the recessed slot and fits the launch socket', () => {
    const tip = hero.root.getObjectByName('Missile muzzle').getWorldPosition(new Vector3());
    const top = x => probe(torso,tip.clone().addScaledVector(lateral,x),up).depth;
    assert.ok(top(0) > .04,'blocked launch axis');
    for (const s of [-1,1]) {
      const rim = top(s*.016);
      assert.ok(rim >= 0 && rim < .01 && top(s*.011)-rim > .04,'launch socket too narrow or misaligned');
    }
    // The D13 umbilical starts at Y = 293.5 mm behind the lower casing.
    const slot = (x,z) => probe(torso,new Vector3(tip.x+x,.2935,z),rear);
    for (const x of [-.045,.019,.045]) {
      const {depth} = slot(x,1.716);
      assert.ok(depth > 0 && depth < .04,'cassette width or clearance at '+x);
    }
    assert.ok(slot(0,1.738).depth-slot(.019,1.738).depth > .005,'covered inspection slot');
    for (const z of [1.716,1.761]) assert.equal(slot(0,z).finish,'Goliath gold');
  });

  test(detail+' rear manifold has seven recessed ports and a clear boost nozzle', () => {
    // Surface positions and sample radii in millimetres on the formed pack.
    for (const [u,z,r] of [[-24,1576,16],[24,1576,16],[-89,1556,14],[89,1556,14],
      [-169,1571,22],[169,1571,22],[0,1525,18]]) {
      const {p,normal,across} = frame(u,z);
      const center = probe(torso,p.clone().multiplyScalar(.001),normal);
      const rim = probe(torso,p.addScaledVector(across,r).multiplyScalar(.001),normal);
      assert.ok(center.depth-rim.depth > .003,'blocked port '+u+','+z);
    }
    const lip = new Vector3(...sternJet.position), axis = new Vector3(...sternJet.axis);
    const throat = probe(torso,lip,axis);
    const rim = probe(torso,lip.addScaledVector(lateral,.020),axis);
    assert.ok(Math.abs(rim.depth) < .006 && throat.depth-rim.depth > .004,'blocked nozzle');
  });
}
