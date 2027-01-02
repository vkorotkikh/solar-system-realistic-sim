import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { airDistribution } from './airDistribution.mjs';
import { carrierDecks } from './deckTour.mjs';
import { lifeSupport, supportPaint } from './lifeSupport.mjs';
import { localSupport } from './localSupport.mjs';
import layout from './layout.json' with { type: 'json' };

const decks = [3,4,6,7,11,12,13,14,15,16,17,18].map(n => carrierDecks[n-1]);
const room = new Group();
localSupport(room);
room.updateMatrixWorld(true);
const parts = room.children.map(mesh => ({ mesh, box:new Box3().setFromObject(mesh,true) }));
const bay = (side,z) => parts.filter(({mesh}) => side*mesh.position.x > 0
  && mesh.position.z >= z && mesh.position.z < z+4);

// Start at a known connection and follow touching solids. Allow for
// Float32 vertex rounding on the 158 m station.
function connected(boxes,start) {
  const pending = new Set(boxes), found = [start];
  for (const item of found) {
    const probe = item.clone().expandByScalar(.00002);
    for (const next of pending) if (probe.intersectsBox(next)) {
      found.push(next);
      pending.delete(next);
    }
  }
  return found.slice(1);
}

test('each D08 main feeds twelve local buffers and only starboard branches to D09', () => {
  const plant = new Group();
  lifeSupport(plant);
  airDistribution(plant);
  const paint = supportPaint('water');
  const mains = plant.children.filter(m => m.material === paint).map(m => new Box3().setFromObject(m,true));
  const local = parts.filter(p => p.mesh.material === paint).map(p => p.box);
  for (const side of [-1,1]) {
    const pump = new Vector3(side*7.26,14.5,layout.lifeSupportDeck+1.47);
    const line = connected([...mains,...local],new Box3(pump,pump));
    assert.ok(line.every(b => side*b.min.x > 0 && side*b.max.x > 0), 'crossed water mains');
    const branch = new Vector3(side*7.26,14.56,layout.bridgeDeck+1.47);
    if (side > 0) assert.ok(line.some(b => b.distanceToPoint(branch)<.00002), 'D09 disconnected');
    else assert.ok(!mains.some(b => b.distanceToPoint(branch)<.00002), 'unused port branch at D09');
    for (const {id,z} of decks) {
      const neck = new Vector3(side*7.26,14.56,z+1.47);
      assert.ok(line.some(b => b.containsPoint(neck)), id+' wall branch');
      const valve = line.find(b => b.min.y < 10.4 && b.max.y > 10.4 && b.min.z < z+2.31 && b.max.z > z+2.31);
      assert.ok(valve && Math.abs(valve.max.x)<2.4, id+' buffer disconnected');
    }
  }
});

test('both air paths join each service bay and leave the center aisle and adjacent furniture clear', () => {
  for (const {id,z} of decks) for (const side of [-1,1]) {
    const boxes = bay(side,z).map(p => p.box);
    const shallow = id === 'D06' || layout.troopDecks.includes(z);
    // Cabin, ward and Marine bulkheads start at 3.05, 2.90 and 2.118 m.
    // The narrow pipes can turn behind even the 14.20 m Marine racks.
    for (const {min,max} of boxes) {
      assert.ok(Math.min(Math.abs(min.x),Math.abs(max.x)) >= (shallow ? 1.64 : 1.78),id+' aisle');
      assert.ok(min.y >= 9.95 && max.y <= 14.57 && min.z >= z && max.z <= z+3.76001,id+' clearance');
      if (min.y < 14.20) assert.ok(Math.max(Math.abs(min.x),Math.abs(max.x)) < (shallow ? 2.118 : 2.9),id+' wall');
    }
    for (const [x,h] of [[4.6,3.11],[6.2,.55]]) {
      const at = new Vector3(side*x,14.405,z+h);
      const duct = connected(boxes.filter(b => b.min.z <= at.z && b.max.z >= at.z),new Box3(at,at));
      assert.ok(duct.some(b => b.min.y < 13 && Math.abs(b.max.x)<2.9),id+' missing air branch '+x);
    }
    const base = boxes.find(b => b.min.z === z);
    assert.ok(base,id+' missing cabinet');
    assert.equal(connected(boxes,base).length,boxes.length,id+' detached fitting');
  }
});

test('each cabinet exposes the labeled reserves and scrubber from the Walk aisle', () => {
  for (const {id,z} of decks) for (const side of [-1,1]) {
    const meshes = bay(side,z).map(p => p.mesh);
    const ceramics = meshes.filter(m => m.material === supportPaint('ceramic'));
    assert.equal(ceramics.filter(m => m.scale.z>1.5).length,3,id+' oxygen pair and water buffer');
    assert.equal(ceramics.filter(m => m.geometry.type === 'BufferGeometry').length,4,id+' filter media');
    const eye = new Vector3(-side*.65,11.95,z+1.65);
    const x = side*(id === 'D06' || layout.troopDecks.includes(z) ? 1.667 : 1.809);
    for (const center of [10.99,12.9]) for (const dy of [-.77,.77]) for (const dh of [-.111,.111]) {
      const target = new Vector3(x,center+dy,z+2.745+dh);
      const ray = new Raycaster(eye,target.clone().sub(eye).normalize());
      const [hit] = ray.intersectObjects(meshes);
      assert.ok(hit && hit.distance>eye.distanceTo(target) && hit.distance<eye.distanceTo(target)+.02,
        id+' placard obstructed or unsupported');
    }
  }
});
