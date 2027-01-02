import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Raycaster, Vector3 } from 'three';
import { landingRamp } from './dropshipHull.mjs';
import { rifleSlots } from './goliath/vestSlots.mjs';
import { bakeLandingCrew, landingCrew } from './landingCrew.mjs';

const crew = landingCrew();
crew.updateMatrixWorld(true);
const suits = crew.getObjectsByProperty('name','Goliath Mk II');

function inspectVisor(helmet,target) {
  const ray = new Raycaster(helmet.localToWorld(new Vector3(.031,-.4,.108)),
    new Vector3(0,1,0).transformDirection(helmet.matrixWorld),0,.4);
  const [glass,face] = ray.intersectObject(target);
  assert.equal(glass.object.material.name,'Goliath visor');
  assert.ok(glass.object.material.transparent && glass.object.material.opacity<1);
  assert.equal(face.object.material.name,'Goliath wearer');
  return [glass.object,face.object];
}

test('the four Mk II suits share occupied helmets and carry the six loaded vest pockets',()=>{
  assert.equal(suits.length,4);
  const faces = new Set(), shields = new Set();
  for (const [i,suit] of suits.entries()) {
    const helmet = suit.getObjectByName('Helmet');
    const [glass,face] = inspectVisor(helmet,helmet);
    shields.add(glass.geometry);
    faces.add(face.geometry);
    if (i<3) assert.equal(suit.getObjectsByProperty('name','Unit plate G'+(i+2)).length,2);
    const vest = suit.getObjectByName('Chest rig');
    for (const {position,quaternion} of rifleSlots) {
      // Face the exposed chevrons just above the pocket's retaining flap.
      const front = new Vector3(0,-.12,.045).applyQuaternion(quaternion).add(position);
      const ray = new Raycaster(vest.localToWorld(front),
        new Vector3(0,1,0).applyQuaternion(quaternion).transformDirection(vest.matrixWorld));
      const [mark] = ray.intersectObject(vest);
      assert.equal(mark.object.material.name,'Goliath orange');
      assert.ok(mark.distance<.09);
    }
  }
  assert.equal(faces.size,1);
  assert.equal(shields.size,1);
});

test('staggered strides clear each other, with the opposite arm forward and eyes up',()=>{
  const boxes = [];
  const leadFeet = [];
  for (const suit of suits) {
    const box = new Box3().setFromObject(suit,true);
    assert.ok(box.min.x>-1.95 && box.max.x<1.95,'clear of the ramp rails');
    assert.ok(!boxes.some(other=>box.intersectsBox(other)),'separate files or steps');
    boxes.push(box);
    const boots = suit.getObjectsByProperty('name','Ramp boot');
    if (!boots.length) continue;
    const at = part=>part.getWorldPosition(new Vector3());
    const origin = at(suit);
    const [front,rear] = boots.map(at).sort((a,b)=>b.z-a.z);
    const lead = Math.sign(front.x-origin.x);
    leadFeet.push(lead);
    assert.ok(front.z>origin.z && rear.z<origin.z && rear.z>landingRamp.z);
    const wrist = at(suit.getObjectByName(lead>0 ? 'Right wrist' : 'Left wrist'));
    assert.ok(wrist.z>front.z,'opposite arm drives forward');
    const gaze = new Vector3(0,-1,0).transformDirection(suit.getObjectByName('Helmet').matrixWorld);
    assert.ok(gaze.z>.8 && Math.abs(gaze.y)<.15);
  }
  assert.deepEqual(leadFeet,[-1,1,-1]);
});

test('the inspection group keeps worn plates and lit faces in compact indexed batches',()=>{
  const baked = bakeLandingCrew();
  let bytes=0, triangles=0;
  for (const {geometry,material} of baked.children) {
    const {attributes,index} = geometry;
    assert.ok(index);
    assert.ok(!material.isShaderMaterial,'no active thrust plumes');
    if (material.vertexColors) assert.equal(attributes.color.count,attributes.position.count);
    for (const attr of Object.values(attributes)) {
      bytes += attr.array.byteLength;
      assert.ok(attr.array.every(Number.isFinite));
    }
    bytes += index.array.byteLength;
    triangles += index.count/3;
  }
  const plate = baked.children.find(m=>m.material.name==='Goliath plate');
  assert.ok(plate.material.vertexColors && plate.geometry.attributes.color.array.some(x=>x>1));
  const tints = new Set();
  for (const suit of suits) {
    const [,face] = inspectVisor(suit.getObjectByName('Helmet'),baked);
    assert.ok(face.material.vertexColors);
    tints.add(face.material.color.getHex());
  }
  assert.equal(tints.size,4);
  assert.ok(baked.children.length<=24 && triangles<315000 && bytes<11*1024*1024,
    JSON.stringify({draws:baked.children.length,triangles,bytes}));
});
