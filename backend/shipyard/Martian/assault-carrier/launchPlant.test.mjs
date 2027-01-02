import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { addInterior } from './interior.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type:'json' };

const decks = new Group();
addInterior(decks);
decks.position.z = layout.deckOffsetM;
decks.updateMatrixWorld(true);
const plant = decks.getObjectByName('Forward launch tubes and magazines');
const rounds = plant.children.filter(part => part.name.endsWith(' round'));
const hardware = plant.children.filter(part => !rounds.includes(part));
const bounds = part => new Box3().setFromObject(part,true);
const point = (x,y,z) => new Vector3(x,y,z).multiplyScalar(hullScale);

test('each loaded and stored round has the declared physical size and a separate berth', () => {
  const berths = [];
  for (const [name,diameter,length,ready,stored] of [
    ['Main round',1.4575,6.625,20,60],
    ['Light round',.742,3.445,5,10],
  ]) {
    const inventory = rounds.filter(round => round.name===name);
    const loaded = inventory.filter(round => Math.abs(bounds(round).max.z/hullScale-180.05)<1e-5);
    assert.equal(loaded.length,ready,name);
    assert.equal(inventory.length-loaded.length,stored,name);
    for (const round of inventory) {
      const box = bounds(round);
      const size = box.getSize(new Vector3());
      assert.ok(size.distanceTo(new Vector3(diameter,diameter,length))<1e-5,name);
      assert.ok(!berths.some(other => box.intersectsBox(other)),round.position.toArray().join());
      berths.push(box);
    }
  }
});

// Sample the axis and 16 rays at full radius, including the flats between
// vertices. Exclude the rounds themselves from the transfer sweeps.
function passage(center,radius,from,to) {
  const ray = new Raycaster(new Vector3(),new Vector3(0,0,1),0,to-from);
  for (let i=0;i<=16;i++) {
    const a = i*Math.PI/8, r = i===16 ? 0 : radius;
    ray.ray.origin.set(center.x+r*Math.cos(a),center.y+r*Math.sin(a),from);
    const [hit] = ray.intersectObjects(hardware);
    assert.ok(!hit,'blocked at '+hit?.object.position.toArray());
  }
}

test('the guide collars and sleeves admit the full cylindrical envelope at all 95 positions', () => {
  for (const round of rounds) {
    const box = bounds(round);
    passage(box.getCenter(new Vector3()),(box.max.x-box.min.x)/2,box.min.z,box.max.z);
  }
});

test('all 25 loaded positions have a close-fitting inner sleeve around a clear bore', () => {
  const axis = (x,y,r) => {
    for (const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const ray = new Raycaster(point(x,y,178.5),new Vector3(u,v,0));
      const [wall] = ray.intersectObjects(hardware);
      assert.ok(Math.abs(wall?.distance/hullScale-r)<1e-5,'bore at '+[x,y]);
    }
  };
  for (let i=-2;i<=2;i++) {
    for (const dx of [-1,1]) for (const dy of [-1,1]) axis(i*6.5+dx,8.9+dy,.62);
    axis(i*5.26,13.48,.34);
  }
});

test('the light feed and all five paired hoists have room for the transfer stroke', () => {
  const fittings = hardware.map(bounds);
  function open(a,b) {
    const sweep = new Box3(point(...a),point(...b)).expandByScalar(-.001);
    assert.ok(!fittings.some(box => box.intersectsBox(sweep)),'blocked at '+a);
  }
  open([-.32,13.2,152.15],[.32,14.8,154.85]);
  open([-10.8,13.2,152.2],[10.8,13.76,154.8]);
  for (let i=-2;i<=2;i++) {
    passage(point(i*5.26,13.48,0),.28*hullScale,152.2*hullScale,174.9*hullScale);
    const x = i*6.5;
    open([x-1.55,2.85,166.3],[x+1.55,10.45,171.3]);
  }
});

test('the magazine abuts D01 and clears the hull saddles and service lines', () => {
  const {min,max} = bounds(plant);
  assert.ok(Math.abs(min.z-200)<1e-5 && Math.abs(max.z-180.8*hullScale)<1e-5);
  assert.ok(min.y>=-10.7*hullScale && max.y<=14.8*hullScale+.001);
  const framing = decks.getObjectByName('Hull framing and service lines');
  const frames = framing.children.map(bounds);
  plant.traverse(part => {
    if (!part.isMesh) return;
    const box = bounds(part);
    assert.ok(!frames.some(frame => frame.intersectsBox(box)),part.position.toArray().join());
  });
});
