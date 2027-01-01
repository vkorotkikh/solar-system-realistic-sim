import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Triangle, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { airDistribution, freshwaterFeed, potable } from './airDistribution.mjs';
import { dorsalPlant } from './dorsalPlant.mjs';
import { banks, bankLitres, freshwater } from './freshwater.mjs';
import layout from './layout.json' with { type:'json' };
import { hullScale } from './scale.mjs';
import { addSpine } from './spine.mjs';

function solids(draw) {
  const group = new Group(), parts = [];
  draw(group);
  group.updateMatrixWorld(true);
  group.traverse(mesh => {
    if (mesh.isMesh) parts.push({mesh, box:new Box3().setFromObject(mesh,true)});
  });
  return parts;
}

const reserves = solids(freshwater);
const cylinders = reserves.filter(p => p.mesh.geometry.type === 'CylinderGeometry');
const bays = banks.map(({side,stationM}) => {
  const z = stationM-layout.deckOffsetM;
  const bounds = new Box3().setFromPoints([
    new Vector3(side*6,25.75,z-5.5), new Vector3(side*12.4,33.3,z+5.5),
  ]).expandByScalar(1e-5);
  return {side,stationM,z,bounds};
});

test('four separate freshwater banks each expose four full-size cylinders at the inspection cut', () => {
  assert.equal(new Set(banks.map(b => b.stationM)).size,4);
  for (const {box} of reserves) {
    assert.ok(bays.some(b => b.bounds.containsBox(box)), 'outside bank at '+box.min.toArray());
  }
  for (const {stationM,z,bounds} of bays) {
    assert.ok(!bays.some(b => b.bounds !== bounds && bounds.intersectsBox(b.bounds)));
    const bodies = cylinders.filter(({mesh,box}) => bounds.containsBox(box)
      && box.min.z < z && box.max.z > z && mesh.geometry.parameters.height === 9);
    const shells = bodies.filter(({mesh}) => mesh.geometry.parameters.radiusTop === 1.14);
    assert.equal(shells.length,4,stationM+' m jackets');
    let litres = 0;
    for (const {box} of shells) {
      assert.ok(!shells.some(c => c.box !== box && box.intersectsBox(c.box)),stationM+' m overlap');
      const bores = bodies.filter(c => c.box !== box && box.containsBox(c.box));
      assert.equal(bores.length,1,stationM+' m bore');
      const {radiusTop,height} = bores[0].mesh.geometry.parameters;
      assert.equal(radiusTop,1.08);
      litres += 1000*Math.PI*radiusTop**2*height;
    }
    assert.equal(Math.round(litres),bankLitres);
  }
});

test('the full bank envelopes clear the sloping spine armor, truss and both cable runs', () => {
  const spine = new Group();
  addSpine(spine);
  dorsalPlant(spine);
  batch(spine);
  const clearances = bays.map(b => b.bounds.clone().expandByScalar(.3));
  const face = new Triangle();
  for (const mesh of spine.children) {
    const p = mesh.geometry.attributes.position;
    for (let i=0; i<p.count; i+=3) {
      face.setFromAttributeAndIndices(p,i,i+1,i+2);
      for (const v of [face.a,face.b,face.c]) {
        v.multiplyScalar(hullScale);
        v.z -= layout.deckOffsetM;
      }
      assert.ok(!clearances.some(box => box.intersectsTriangle(face)), mesh.name+' at '+face.a.toArray());
    }
  }
});

test('each outlet connects to its own potable main, clear of truss frames and air machinery', () => {
  const feeds = solids(freshwaterFeed), air = solids(airDistribution);
  const truss = solids(g => {
    g.scale.setScalar(hullScale);
    g.position.z = -layout.deckOffsetM;
    dorsalPlant(g);
  });
  // The pipes pass through the roof tiles and three armor plates above
  // the duct bay, and meet the mains below it. Include the crossovers.
  const ducts = air.filter(({box}) => box.min.y < 20.31 && box.max.y > 15.4);
  for (const {box} of [...truss,...ducts]) {
    const clearance = box.clone().expandByScalar(.1);
    assert.ok(!feeds.some(f => f.box.intersectsBox(clearance)), 'feed collision at '+box.min.toArray());
  }
  // Trace touching pipe bounds on both sides of the outlet. Exclude the
  // cradle and valve housings so structural ties cannot bridge a broken pipe.
  const water = p => p.mesh.material.name === 'ECLSS water';
  const mains = air.filter(water);
  const pipes = [...feeds.filter(water), ...cylinders.filter(p => p.mesh.geometry.parameters.radiusTop < .13)];
  for (const {side,z,stationM,bounds} of bays) {
    const outlet = new Vector3(side*potable.x,25.75,z);
    const tap = new Vector3(side*potable.x,potable.y,z);
    assert.ok(mains.some(p => p.box.distanceToPoint(tap)<1e-5),stationM+' m main');
    const pending = new Set(pipes), path = [new Box3(outlet,outlet)];
    for (const box of path) {
      const probe = box.clone().expandByScalar(1e-5);
      for (const next of pending) if (probe.intersectsBox(next.box)) {
        path.push(next.box);
        pending.delete(next);
      }
    }
    assert.ok(path.some(box => box.distanceToPoint(tap)<1e-5),stationM+' m feed disconnected');
    const liners = cylinders.filter(p => bounds.containsBox(p.box) && p.mesh.geometry.parameters.height === 9
      && p.mesh.geometry.parameters.radiusTop === 1.08);
    for (const liner of liners) {
      assert.ok(path.some(box => box.intersectsBox(liner.box)),stationM+' m vessel disconnected');
    }
  }
});
