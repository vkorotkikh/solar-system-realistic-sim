import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { bindDamageParts } from './damageParts.mjs';
import { addDrives } from './drives.mjs';
import { addHull } from './hull.mjs';
import { addInterior } from './interior.mjs';
import { outerFrames, saddleStations } from './structure.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type:'json' };

// Put the deck fittings into the same drawing frame as the outer armor.
const outside = new Group(), decks = new Group();
outerFrames(outside);
batch(outside.children[0]);
outside.updateMatrixWorld(true);
addInterior(decks);
decks.scale.setScalar(1/hullScale);
decks.position.z = layout.deckOffsetM/hullScale;
decks.updateMatrixWorld(true);
const girders = decks.getObjectByName('Longitudinal girders');
const sides = [-1,1];
const cradles = [55.3,61,67,73,78.7];
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b);

test('the frame starts at the new taper seam with 1.75 m clear of the drive couplings', () => {
  const drives = new Group();
  addDrives(drives);
  const tip = new Box3().setFromObject(drives,true).max.z;
  for (const group of [outside,girders]) {
    const start = new Box3().setFromObject(group,true).min.z;
    near(start,55);
    assert.ok((start-tip)*hullScale > 1.75);
  }
});

test('upper, lower and keel stringers align with girders across the full thickness of the armor', () => {
  const hull = new Group();
  addHull(hull);
  hull.updateMatrixWorld(true);
  for (const s of sides) for (const z of [55.3,65,110,156]) {
    // Measure up the sloping plates from the chine, independently of
    // the construction frames. Include the first cradle beside the taper.
    const chine = new Vector3(s*31,-4,z);
    const up = new Vector3(-s*14.5,21,0).normalize(), down = new Vector3(-s*10,-16,0).normalize();
    const sites = [
      [chine.clone().addScaledVector(up,10.52),new Vector3(s*21,14.5,0).normalize()],
      [chine.clone().addScaledVector(down,Math.hypot(5,8)-5.5),new Vector3(s*16,-10,0).normalize()],
      [new Vector3(s*20.3,-20,z),new Vector3(0,-1,0)],
    ];
    for (const [point, normal] of sites) {
      // Shoot both ways from mid-plate and back from each rail, so a
      // step in the armor cannot leave the matching rails unsupported.
      const inward = normal.clone().negate();
      const start = point.addScaledVector(normal,-.45);
      near(new Raycaster(start,normal).intersectObject(outside)[0]?.distance,.45);
      near(new Raycaster(start,inward).intersectObject(girders)[0]?.distance,.45);
      for (const direction of [normal,inward]) {
        const origin = start.clone().addScaledVector(direction,-.9);
        near(new Raycaster(origin,direction).intersectObject(hull)[0]?.distance,.45);
      }
    }
  }
});

test('transverse ties run down each bevel with a diagonal web between consecutive ties', () => {
  const stations = [...cradles,86,94,106,118,130,138,142,150,152,166,171];
  for (const s of sides) {
    const inward = new Vector3(-s*16,10,0).normalize();
    const tangent = new Vector3(s*10,16,0).normalize();
    function depth(z,t) {
      const point = new Vector3(s*26,-12,z).addScaledVector(tangent,t);
      return new Raycaster(point,inward).intersectObject(girders)[0]?.distance;
    }
    for (const [i,z] of stations.entries()) {
      for (const t of [-8.5,-4,0,4.5]) near(depth(z,t),.9);
      if (i) near(depth((stations[i-1]+z)/2,-.075),1.09);
    }
  }
});

test('the frame shoes land on the pressure saddles and both lower tank cradles', () => {
  function joint(s,y,z,name,x) {
    const saddle = new Raycaster(new Vector3(s*38,y,z),new Vector3(-s,0,0));
    const shoe = new Raycaster(new Vector3(0,y,z),new Vector3(s,0,0));
    near(saddle.intersectObject(decks.getObjectByName(name))[0]?.point.x,s*x);
    near(shoe.intersectObject(girders)[0]?.point.x,s*x);
  }
  for (const side of sides) {
    for (const z of saddleStations) {
      joint(side,3.77,z,'Hull framing and service lines',24);
      joint(side,-9.1,z,'Hull framing and service lines',26.2);
    }
    for (const z of cradles) joint(side,-18.9,z,'CO₂ main tanks',14.81);
  }
});

test('diagonal webs and keel feet clear the cooling banks, service pipes and boarding passages', () => {
  // An axis-aligned box around a diagonal would fill in the open truss.
  const beams = [];
  girders.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    beams.push(new OBB().fromBox3(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
  });
  const pipes = 'Hull framing and service lines';
  for (const name of [pipes,'Secondary cooling','Flank service galleries','Chariot ready rooms','Boarding locks']) {
    decks.getObjectByName(name).traverse(mesh => {
      if (!mesh.isMesh || (name===pipes && mesh.geometry.type!=='CylinderGeometry')) return;
      const bounds = new Box3().setFromObject(mesh,true).expandByScalar(.01/hullScale);
      assert.ok(!beams.some(b => b.intersectsBox3(bounds)),name+' at '+mesh.position.toArray());
    });
  }
});

test('a destroyed keel stringer section leaves the opposite side and its neighbors in place', () => {
  const state = new Map();
  const { trace } = bindDamageParts(outside,state,new Set());
  function keel(side,z) {
    const from = new Vector3(side*20.3,-30,z).multiplyScalar(hullScale);
    return trace(from,new Vector3(0,1,0))[0]?.part;
  }
  const struck = keel(1,111);
  assert.equal(struck.kind,'structure');
  state.set(struck.id,{ health:0 });
  assert.equal(keel(1,111),undefined);
  for (const part of [keel(-1,111),keel(1,100),keel(1,125)]) assert.equal(part.health,1);
});
