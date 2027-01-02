import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Triangle, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { addBay } from './bay.mjs';
import { addInterior } from './interior.mjs';
import { makeScirocco } from './model.mjs';
import layout from './layout.json' with { type:'json' };

const decks = new Group();
addInterior(decks);
decks.position.z = layout.deckOffsetM;
decks.updateMatrixWorld(true);
const reserve = decks.getObjectByName('Reserve Chariot');
const craft = reserve.getObjectByName('Stowed Chariot');
const sled = reserve.getObjectByName('Skid cradle');
const bounds = object => new Box3().setFromObject(object,true);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-4,`${a} vs ${b}`);

// A material batch can span both sides of the guard. Check its individual
// triangles against the complete stowed envelope, including empty corners.
function clear(root,box) {
  const tri = new Triangle();
  root.traverse(mesh => {
    if (!mesh.isMesh || !box.intersectsBox(bounds(mesh))) return;
    const {index,attributes:{position}} = mesh.geometry;
    const at = i => index ? index.getX(i) : i;
    for (let i=0;i<(index ?? position).count;i+=3) {
      tri.setFromAttributeAndIndices(position,at(i),at(i+1),at(i+2));
      for (const p of [tri.a,tri.b,tri.c]) p.applyMatrix4(mesh.matrixWorld);
      assert.ok(!box.intersectsTriangle(tri),mesh.name+' / '+mesh.material.name);
    }
  });
}

test('the reserve has a full airframe, an empty fitted cabin and no deployment slot', () => {
  const {min,max} = bounds(craft);
  min.toArray().forEach((v,i)=>near(v,[-8.8,-42.78,171][i]));
  max.toArray().forEach((v,i)=>near(v,[8.8,-33.95,193][i]));
  assert.deepEqual(craft.getWorldDirection(new Vector3()).toArray(),[0,0,1]);
  assert.equal(craft.children.filter(g=>g.name.startsWith('Marine seat ')).length,12);
  assert.equal(craft.getObjectsByProperty('name','Flight station').length,2);
  assert.equal(craft.getObjectsByProperty('name','Goliath clamp').length,4);
  assert.equal(craft.getObjectByName('Goliath'),undefined);
  assert.ok(craft.getObjectByName('Forward PDC'));
  assert.equal(layout.dropshipStations.length,3);
  const copy = reserve.clone();
  batch(copy);
  assert.ok(copy.children.length<=16);
});

test('four retracted skids sit flush on the cradle without penetrating the chocks', () => {
  const seats = sled.children.map(m=>bounds(m).expandByScalar(-.0001));
  craft.traverse(m => {
    if (!m.isMesh) return;
    const box = bounds(m);
    assert.ok(!seats.some(s=>s.intersectsBox(box)),m.name+' / '+m.material.name);
  });
  for (const x of [-5.32,5.32]) for (const z of [177.35,186.65]) {
    const sole = new Raycaster(new Vector3(x,-43,z),new Vector3(0,1,0)).intersectObject(craft)[0];
    const cushion = new Raycaster(new Vector3(x,-42,z),new Vector3(0,-1,0)).intersectObject(sled)[0];
    near(sole.point.y,-42.78);
    near(cushion.point.y,sole.point.y);
  }
});

test('the stowed reserve clears the closed guard, trainer, repair stores and three launch paths', () => {
  const hull = makeScirocco();
  hull.updateMatrixWorld(true);
  clear(hull,bounds(craft).expandByScalar(.4));
  clear(hull,bounds(sled).expandByScalar(-.0001));
  const launches = hull.children.filter(g=>/^Dropship \d+$/.test(g.name));
  assert.equal(launches.length,3);
  for (const [i,active] of launches.entries()) {
    // Separation translates the boat along -Y at a fixed hull station.
    // Even the forward craft keeps over five metres to the yard spare.
    const launch = bounds(active);
    near(bounds(craft).min.z - launch.max.z,[37.37,21.37,5.37][i]);
    launch.min.y = -Infinity;
    assert.ok(!launch.expandByScalar(5).intersectsBox(bounds(reserve)),active.name);
  }
  for (const name of ['Mosquito boarding trainer','Forward replenishment']) {
    assert.ok(bounds(craft).max.y + 8.7 < bounds(decks.getObjectByName(name)).min.y);
  }

  // Recover the removable part before the hull's material batching step.
  const raw = new Group();
  addBay(raw);
  hull.getObjectByName('Ventral launch bay').removeFromParent();
  const guard = raw.getObjectByName('Ventral launch bay');
  hull.add(guard);
  hull.updateMatrixWorld(true);
  const plug = hull.getObjectByName('Forward guard service plug');
  for (const x of [-5.32,5.32]) {
    const bed = new Raycaster(new Vector3(x,-43,182),new Vector3(0,-1,0)).intersectObject(plug)[0];
    near(bed.point.y,bounds(sled).min.y);
  }

  // Lower the whole assembly. The bed is already outside the opening,
  // while the airframe and skid cradle must pass through the fixed collar.
  const cap = bounds(plug);
  near(cap.max.y,-43.0625);
  cap.max.y -= .0001;
  const load = bounds(reserve).expandByScalar(.5);
  plug.removeFromParent();
  const collar = new Vector3(0,cap.max.y+.0002,182);
  const reach = (x,y,z) => new Raycaster(collar,new Vector3(x,y,z)).intersectObject(guard)[0];
  near(reach(1,0,0).distance + reach(-1,0,0).distance,19.875);
  near(reach(0,0,1).distance + reach(0,0,-1).distance,26.61925);
  near(reach(0,1,0).point.y - bounds(sled).min.y,13.23675);
  for (const sweep of [cap,load]) {
    sweep.min.y = -100;
    clear(hull,sweep);
    for (const section of decks.children) {
      if (section!==reserve) assert.ok(!sweep.intersectsBox(bounds(section)),section.name);
    }
  }
});
