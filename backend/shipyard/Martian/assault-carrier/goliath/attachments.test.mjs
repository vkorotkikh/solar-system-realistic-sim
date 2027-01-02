import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Quaternion, Raycaster, Vector3 } from 'three';
import { outboardJets, sternJet } from './manifold.mjs';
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

  test(detail+' wrist gun has six recessed bores in a crown at least 84 mm across', () => {
    const elbow = root.getObjectByName('Right elbow');
    const muzzle = hero.root.getObjectByName('Wrist muzzle');
    const tip = muzzle.getWorldPosition(new Vector3());
    const wrist = root.getObjectByName('Right wrist').getWorldPosition(new Vector3());
    assert.ok(tip.z < wrist.z-.14 && tip.z > wrist.z-.16,'muzzle should reach the curled fingertips');
    const axis = new Vector3(0,-1,0).transformDirection(muzzle.matrixWorld);
    const rotation = new Quaternion().setFromUnitVectors(new Vector3(0,0,-1),axis);
    for (let i=0; i<6; i++) {
      const a = i*Math.PI/3;
      const spoke = new Vector3(Math.cos(a),Math.sin(a),0).applyQuaternion(rotation);
      const bore = probe(elbow,tip.clone().addScaledVector(spoke,.030),axis);
      const rim = probe(elbow,tip.clone().addScaledVector(spoke,.042),axis);
      assert.ok(Math.abs(rim.depth) < .002,'missing crown at barrel '+i);
      assert.ok(bore.depth-rim.depth > .004 && bore.depth < .015,'blocked bore '+i);
      // The gap between each pair of tubes should extend all the way
      // back to the drum, past the thin retaining hoop.
      const between = spoke.applyAxisAngle(axis,Math.PI/6);
      const drum = probe(elbow,tip.clone().addScaledVector(between,.027),axis);
      assert.ok(drum.depth>.09 && drum.depth<.11,'short or missing barrel '+i);
    }
  });

  test(detail+' missile is visible in the recessed slot and fits the launch socket', () => {
    const tip = hero.root.getObjectByName('Missile muzzle').getWorldPosition(new Vector3());
    assert.ok(tip.z > 2.03,'launcher should extend above the collar');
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
    for (const z of [1.716,1.8]) assert.equal(slot(0,z).finish,'Goliath gold');
    const nose = slot(0,1.9);
    assert.equal(nose.finish,'Goliath shadow');
    assert.ok(nose.depth > slot(0,1.738).depth && nose.depth < .026,'tapered nose hidden');
  });

  test(detail+' nape guard rises above the badge and nameplate', () => {
    const cap = probe(torso,new Vector3(0,.25,1.98),rear);
    assert.ok(cap.depth > 0 && cap.depth < .06,'missing raised cap');
    if (detail==='hero') {
      for (const x of [-.045,.045]) {
        const badge = probe(torso,new Vector3(x,.25,1.9),rear);
        assert.equal(badge.finish,'Goliath steel');
      }
    }
  });

  test(detail+' rear manifold has five recessed couplings and a clear lower bell', () => {
    // Surface positions and sample radii in millimetres on the formed pack.
    for (const [u,z,r] of [[-24,1576,16],[24,1576,16],[-89,1556,14],[89,1556,14],[0,1525,18]]) {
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

  test(detail+' outboard ports face down with both plume origins centered in the lips', () => {
    assert.equal(outboardJets.length,2);
    for (const [i,{position,axis,radius}] of outboardJets.entries()) {
      const lip = new Vector3(...position), normal = new Vector3(...axis);
      const side = i===0 ? -1 : 1;
      assert.ok(side*lip.x > .14 && lip.z > 1.5 && lip.z < 1.6,'outside lower pack');
      assert.ok(Math.abs(normal.length()-1) < 1e-6);
      assert.ok(Math.abs(Math.asin(-normal.z)-Math.PI/3)<.01,'expected a 60 degree cant');
      assert.ok(normal.y > 0 && side*normal.x > 0,'misdirected exhaust');
      assert.ok(probe(torso,lip,normal).depth > .008,'blocked exhaust');
      const across = new Vector3().crossVectors(normal,up).normalize();
      for (const tangent of [across,across.clone().cross(normal)]) {
        for (const sign of [-1,1]) {
          const radial = r => probe(torso,lip.clone().addScaledVector(tangent,sign*r),normal);
          assert.ok(Math.abs(radial(radius+.001).depth) < .0001,'plume misses the lip');
          // The formed shell extends past the liner all the way around.
          const guard = radial(detail==='hero' ? .021 : .019);
          assert.ok(guard.depth < -.001 && guard.depth > -.006,'exposed nozzle');
          if (detail==='hero') assert.ok(radial(.017).depth > .002,'missing recessed seal');
        }
      }
    }
  });

  test(detail+' outboard armor slopes continuously into the pack below the door seam', () => {
    for (const side of [-1,1]) {
      let previous = Infinity;
      for (const z of [1570,1580,1590,1600]) {
        const {p,normal} = frame(side*167,z);
        const height = -probe(torso,p.multiplyScalar(.001),normal).depth;
        assert.ok(height < previous,'hood turns back under the mount at '+z);
        if (z===1570) assert.ok(height > .023,'missing hood above the exhaust');
        if (z===1600) assert.ok(Math.abs(height) < .005,'hood sticks out at door seam');
        previous = height;
      }
    }
  });

  test(detail+' waist is clear of the former nozzles and their rims', () => {
    for (const side of [-1,1]) {
      const point = new Vector3(side*.176,.152,1.235);
      const axis = new Vector3(side*.24,.4,-.884534).normalize();
      const across = new Vector3().crossVectors(axis,up).normalize();
      for (const r of [-.021,0,.021]) {
        assert.ok(probe(torso,point.clone().addScaledVector(across,r),axis).depth > .01);
      }
    }
  });
}
