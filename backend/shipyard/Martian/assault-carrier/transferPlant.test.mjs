import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { addInterior } from './interior.mjs';
import { hullScale } from './scale.mjs';
import { transferPlant } from './transferPlant.mjs';
import layout from './layout.json' with { type: 'json' };

const rooms = new Group();
transferPlant(rooms);
rooms.updateMatrixWorld(true);
const boxes = rooms.children.map(p => new Box3().setFromObject(p,true));
const berths = layout.dropshipStations.map(station => station*hullScale-layout.deckOffsetM);
const ray = (x,y,z,dx,dy,dz) => new Raycaster(new Vector3(x,y,z), new Vector3(dx,dy,dz))
  .intersectObject(rooms);

test('ready rooms, hoists and service skids clear the armor, trainer, braces and boarding sleeves', () => {
  const { min, max } = new Box3().setFromObject(rooms,true);
  assert.ok(min.z > 90 && max.z < 133);
  assert.ok(min.x > -18.3 && max.x < 18.3);
  assert.ok(min.y > -25.2 && max.y < -15.5);
  const ship = new Group();
  addInterior(ship);
  ship.updateMatrixWorld(true);
  const mounted = ship.getObjectByName('Chariot ready rooms');
  assert.ok(new Box3(min,max).equals(new Box3().setFromObject(mounted,true)));
  for (const name of ['Boarding locks','Hull framing and service lines','Mosquito boarding trainer']) {
    const section = ship.getObjectByName(name);
    for (const part of section.children) {
      const other = new Box3().setFromObject(part,true).expandByScalar(.005);
      assert.ok(!boxes.some(box => box.intersectsBox(other)),name+' at '+part.position.toArray());
    }
  }
});

test('each Chariot has two armored rooms with a clear approach to its transfer hatch', () => {
  for (const z of berths) for (const s of [-1,1]) {
    const [outer,inner] = ray(s*6.6,-27,z,0,1,0);
    assert.ok(outer.point.y < -25 && inner.distance-outer.distance > .26);
    const [floor] = ray(s*12,-22.5,z,0,0,-1);
    const [ceiling] = ray(s*12,-22.5,z,0,0,1);
    assert.ok(ceiling.point.z-floor.point.z > 3);
    const [seal] = ray(0,-22,z,s,0,0);
    assert.ok(seal.distance > 1.7 && seal.distance < 1.8);
    const aisle = new Box3().setFromCenterAndSize(
      new Vector3(s*9.8,-22,floor.point.z+1.38), new Vector3(11.9,1.78,2.66));
    assert.ok(!boxes.some(box => box.intersectsBox(aisle)), 'obstructed approach at '+[s,z]);
    for (const y of [-17.19,-19.48]) for (const t of [-1,1]) {
      const [coupler] = ray(s*6.2,y+t*.22,z+.47,s,0,0);
      assert.equal(coupler.object.material.name,'oxide');
    }
    for (let i=0;i<layout.dropshipSeats/2;i++) {
      const y = -16.5-i*1.425;
      const [visor] = ray(s*13,y,z+.53,s,0,0);
      const [suit] = ray(s*13,y,z-.11,s,0,0);
      assert.equal(visor.object.material.name,'black');
      assert.equal(suit.object.material.name,'oxide');
    }
  }
});

test('a strapped case fits the hoist and clears the hatch and stairs on arrival', () => {
  for (const z of berths) for (const s of [-1,1]) {
    const [lid] = ray(s*4.12,-19.86,z,0,0,-1);
    const [crate] = ray(s*3.49,-17.24,z-4.5,0,0,-1);
    const [strap] = ray(s*3.49,-16.66,z-4.5,0,0,-1);
    assert.equal(strap.object.material.name,'oxide');
    const load = new Box3().setFromObject(crate.object).expandByObject(strap.object).getSize(new Vector3());
    assert.ok(load.x < lid.object.scale.x && load.y < lid.object.scale.y);
    const center = lid.point.clone();
    center.z += load.z/2+.02;
    const landed = new Box3().setFromCenterAndSize(center,load);
    assert.ok(!boxes.some(box => box.intersectsBox(landed)));
  }
});

test('the ready rooms batch to ten finishes or fewer', () => {
  const assembly = rooms.clone();
  batch(assembly);
  assert.ok(assembly.children.length <= 10);
  const triangles = assembly.children.reduce((n,m) => n+m.geometry.attributes.position.count/3,0);
  assert.ok(triangles < 45000,triangles+' triangles');
});
