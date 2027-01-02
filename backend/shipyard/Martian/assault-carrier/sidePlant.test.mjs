import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { carrierDecks, flankLifts } from './deckTour.mjs';
import { addInterior } from './interior.mjs';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';
import { angle, chine, keel, podSlot } from './section.mjs';
import { sideLifts } from './sideLifts.mjs';

const ship = new Group();
addInterior(ship);
ship.updateMatrixWorld(true);
const gallery = ship.getObjectByName('Flank service galleries');
const bounds = gallery.children.map(part => new Box3().setFromObject(part, true));
const pods = layout.podStations.map(z => z*hullScale - layout.deckOffsetM);

test('the galleries clear the pod locks, framing, pressure vessel and beveled armor', () => {
  for (const name of ['Hull framing and service lines', 'Boarding locks']) {
    const section = ship.getObjectByName(name);
    for (const part of section.children) {
      const box = new Box3().setFromObject(part, true).expandByScalar(.05);
      assert.ok(!bounds.some(b => b.intersectsBox(box)), name + ' at ' + part.position.toArray());
    }
  }
  // Check the sloped shields at their actual corners. Reserve the full
  // depth of the recessed pod bank, even between the sockets.
  const lower = Math.atan2(keel.x-chine.x, chine.y-keel.y);
  const p = new Vector3();
  for (const part of gallery.children) {
    const vertices = part.geometry.attributes.position;
    for (let i=0;i<vertices.count;i++) {
      p.fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld);
      assert.ok(Math.abs(p.x) > 20.5 && p.y > -13.5 && p.z > 86 && p.z < 172);
      const dx = Math.abs(p.x)/hullScale - chine.x, dy = p.y/hullScale - chine.y;
      assert.ok(dx*Math.cos(lower) + dy*Math.sin(lower) < -.9);
      assert.ok(dx*Math.cos(angle) + dy*Math.sin(angle) < -podSlot.depth-.18);
    }
  }
});

test('both flanks retain through access and spaced protection beside every pod', () => {
  for (const side of [-1, 1]) {
    const aisle = new Box3().setFromCenterAndSize(new Vector3(side*25.1, .5, 129), new Vector3(1.89, 2.19, 86));
    assert.ok(!bounds.some(box => box.intersectsBox(aisle)));
    for (const z of pods) {
      const across = y => new Raycaster(new Vector3(side*38, y, z), new Vector3(-side, 0, 0), 0, 18)
        .intersectObject(gallery);
      assert.deepEqual(across(-5), []);
      for (const y of [-9, 10]) {
        const [outer, ...hits] = across(y);
        const inner = hits.find(hit => hit.object !== outer.object);
        const spacing = inner.distance - outer.distance;
        assert.ok(spacing > .4 && spacing < 1.2, 'spaced liners at ' + [side,y,z]);
      }
    }
    for (let i = 1; i < pods.length; i++) {
      const z = (pods[i-1] + pods[i])/2;
      const ray = new Raycaster(new Vector3(side*23, -5, z-2), new Vector3(0,0,1), 0, 4);
      assert.ok(ray.intersectObject(gallery).length, 'partition between pods at ' + z);
    }
  }
});

test('both lift casings clear the galleries, boarding locks and hull frames', () => {
  const lifts = new Group();
  sideLifts(lifts);
  const casings = flankLifts.map(({side,width,name}) => {
    const casing = new Box3();
    for (const part of lifts.children) if (part.position.x*side > 0) casing.expandByObject(part,true);
    const center = casing.getCenter(new Vector3()), size = casing.getSize(new Vector3());
    assert.ok(Math.abs(center.x-side*22)<.001 && Math.abs(center.y)<.001,name);
    assert.ok(size.x <= 4.001 && size.y <= width+1.801,name);
    assert.ok(Math.abs(casing.min.z-carrierDecks.at(-1).z+.24)<.001 && Math.abs(casing.max.z-172)<.001,name);
    return casing.expandByScalar(.02);
  });
  for (const group of ship.children) {
    if (group.userData.fittings || group.name === 'Pressure decks and lift') continue;
    // A frame group spans both flanks. Test each solid in deck coordinates
    // so the empty space between its port and starboard beams stays clear.
    group.traverse(part => {
      if (!part.isMesh) return;
      const box = new Box3().setFromObject(part,true);
      assert.ok(!casings.some(casing => casing.intersectsBox(box)),group.name+' at '+box.getCenter(new Vector3()).toArray());
    });
  }
  batch(lifts);
  const triangles = lifts.children.reduce((n, part) => n + part.geometry.attributes.position.count/3, 0);
  assert.ok(lifts.children.length <= 8 && triangles < 4200, triangles+' triangles');
});

test('both side shafts seal the machinery gap and light every landing', () => {
  const lifts = new Group();
  sideLifts(lifts);
  lifts.updateMatrixWorld(true);
  const roof = layout.aftRoom.roof;
  const sill = carrierDecks.find(deck => deck.id === 'D20').z - .24;
  for (const { name,side,width } of flankLifts) {
    // Probe the center and both returns, clear of the pressure wall and the guides.
    const across = new Raycaster(new Vector3(),new Vector3(side,0,0),0,.4);
    for (const z of [roof+.01,(roof+sill)/2,sill-.01]) for (const sign of [-1,0,1]) {
      across.ray.origin.set(side*19.8,sign*(width/2+.5),z);
      const [skin] = across.intersectObject(lifts);
      assert.ok(skin && Math.abs(side*skin.point.x-20)<.001, name+' open shaft at '+[sign,z]);
    }
    const down = new Raycaster(new Vector3(),new Vector3(0,0,-1),0,.15);
    for (const { id,z } of carrierDecks) {
      down.ray.origin.set(side*23.69,0,z+.1);
      assert.equal(down.intersectObject(lifts)[0]?.object.material.name,'lamp',name+' sill at '+id);
    }
  }
});

test('side cars have a continuous run and a clear doorway on every deck', () => {
  const pressure = ship.getObjectByName('Pressure decks and lift');
  const parts = pressure.children.map(part => new Box3().setFromObject(part,true));
  const bottom = carrierDecks.at(-1).z - .18;
  for (const { name,side,width } of flankLifts) {
    const stop = carrierDecks.find(d => d.id === (side < 0 ? 'D03' : 'D19'));
    const volume = (from,to,y,bottom,top) => new Box3().setFromPoints([
      new Vector3(side*from,-y,bottom), new Vector3(side*to,y,top),
    ]);
    // Check the full car travel, including the platform under the feet.
    // Only the parked car belongs between the guides and the two caps.
    const travel = volume(20.161,23.439,width/2+.319,bottom,171.75);
    const moving = parts.filter(part => travel.intersectsBox(part));
    assert.ok(moving.length && moving.every(box => box.min.z >= stop.z-.171 && box.max.z <= stop.z+3.041),name);
    const down = new Raycaster(new Vector3(side*22,.21,stop.z+1),new Vector3(0,0,-1));
    const [platform] = down.intersectObject(pressure);
    assert.ok(Math.abs(platform.point.z-stop.z)<.001, name+' car at '+stop.id);
    for (const {id,z} of carrierDecks) {
      const opening = volume(20.001,23.2,width/2-.001,z+.141,z+2.55);
      assert.ok(!parts.some(box => opening.intersectsBox(box)), name+' doorway at '+id);
    }
  }
});

test('D19 transfers two stacked pallets onto the freight rollers at the same height', () => {
  const freight = ship.getObjectByName('Pressure decks and lift');
  const stores = ship.getObjectByName('Medical, services and engineering');
  const stack = new Box3().setFromCenterAndSize(new Vector3(21.74,0,91.121),new Vector3(3.1,2.75,1.96));
  assert.ok(!freight.children.some(part => stack.intersectsBox(new Box3().setFromObject(part,true))));
  for (const y of [-1.096,1.096]) {
    for (const [x,group] of [[17.88,stores],[21.74,freight]]) {
      const ray = new Raycaster(new Vector3(x,y,91),new Vector3(0,0,-1));
      const [hit] = ray.intersectObject(group);
      assert.ok(Math.abs(hit.point.z-90.14)<.001, 'roller at '+[x,y]);
    }
  }
});

test('service details stay within the cutaway budget', () => {
  const assembly = gallery.clone();
  batch(assembly);
  const triangles = assembly.children.reduce((n, part) => n + part.geometry.attributes.position.count/3, 0);
  assert.ok(assembly.children.length <= 10);
  assert.ok(triangles < 16000, triangles + ' triangles');
});
