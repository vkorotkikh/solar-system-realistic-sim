import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { addInterior } from './interior.mjs';
import { carrierDecks } from './deckTour.mjs';
import { transferPlant } from './transferPlant.mjs';
import layout from './layout.json' with { type: 'json' };

const rooms = new Group();
transferPlant(rooms);
rooms.updateMatrixWorld(true);
const bounds = p => new Box3().setFromObject(p,true);
const boxes = rooms.children.map(bounds);
const floors = ['D17','D13','D09'].map(id => carrierDecks.find(d => d.id === id).z);
const ray = (x,y,z,dx,dy,dz) => new Raycaster(new Vector3(x,y,z), new Vector3(dx,dy,dz))
  .intersectObject(rooms);
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-4, a+' vs '+b);

test('halls, hoists and service skids fit between the pressure shell, trainer and keel braces', () => {
  const envelope = bounds(rooms);
  envelope.min.toArray().forEach((v,i) => near(v,[-18,-29.15,90.21][i]));
  envelope.max.toArray().forEach((v,i) => near(v,[18,-14.89,136.76][i]));
  const ship = new Group();
  addInterior(ship);
  ship.updateMatrixWorld(true);
  const mounted = ship.getObjectByName('Chariot ready rooms');
  assert.ok(envelope.equals(bounds(mounted)));
  // Check each fitting before batching. The carrier wall bears on the
  // edge of each floor, but the keel braces must clear the racks below.
  for (const group of ship.children) {
    if (group===mounted) continue;
    const gap = group.name==='Pressure decks and lift' ? -.0001 :
      group.name==='Hull framing and service lines' ? .1 : .005;
    if (!bounds(group).expandByScalar(gap).intersectsBox(envelope)) continue;
    group.traverse(part => {
      if (!part.isMesh) return;
      const other = bounds(part).expandByScalar(gap);
      if (!other.intersectsBox(envelope)) return;
      assert.ok(!boxes.some(box => box.intersectsBox(other)),group.name+' at '+part.position.toArray());
    });
  }
});

test('each full-width hall has an open cross aisle and a level route through its staging apron', () => {
  for (const floor of floors) {
    for (const [half,y0,y1,head] of [[1.8,-29.15,-14.89,2.61],[14,-20.89,-19.11,2.7]]) {
      const aisle = new Box3(new Vector3(-half,y0,floor+.02),new Vector3(half,y1,floor+head-.001));
      assert.ok(!boxes.some(box => box.intersectsBox(aisle)), 'obstructed aisle at '+[half,floor]);
    }
    for (const s of [-1,1]) {
      const [jamb] = ray(0,-29.05,floor+1.3,s,0,0);
      const [lintel] = ray(s,-29.05,floor+1.3,0,0,1);
      near(jamb.distance,2.25);
      near(lintel.point.z,floor+2.61);
      for (const x of [2,6,10,14]) {
        const [deck] = ray(s*x,-20.5,floor+1,0,0,-1);
        const [roof] = ray(s*x,-20.5,floor+1,0,0,1);
        near(deck.point.z,floor);
        near(roof.point.z-floor,floor===layout.bridgeDeck ? 6.56 : 3.56);
      }
    }
  }
});

test('every berth has a locker and apron seat per Marine plus a check station per Goliath', () => {
  for (const floor of floors) for (const s of [-1,1]) {
    const checks = [9.6,12.6];
    assert.equal(checks.length*2,layout.dropshipClamps);
    for (const x of checks) for (const t of [-1,1]) {
      const [coupler] = ray(s*x+t*.22,-19,floor+1.85,0,1,0);
      assert.equal(coupler.object.material.name,'oxide');
      near(coupler.point.y,-16.255);
    }
    for (let i=0;i<layout.dropshipSeats/2;i++) {
      const y = -16.5-i*1.425;
      const [visor] = ray(s*14,y,floor+1.91,s,0,0);
      const [suit] = ray(s*14,y,floor+1.27,s,0,0);
      assert.equal(visor.object.material.name,'black');
      assert.equal(suit.object.material.name,'oxide');
      const [bench] = ray(s*(3.51+i*.68),-28.2,floor+1,0,0,-1);
      near(bench.point.z,floor+.489);
    }
  }
});

test('casualty and pallet drills, Goliath rigs and high belay lines occupy separate halls', () => {
  const [watch, recon, bridge] = floors;
  for (const x of [9.6,12.6]) {
    const [litter] = ray(-x,-23.34,watch+1.6,0,0,-1);
    const [pallet] = ray(x+.17,-22.906,watch+1.6,0,0,-1);
    assert.equal(litter.object.material.name,'oxide');
    assert.equal(pallet.object.material.name,'cream');
    near(litter.point.z,watch+1.0795);
    near(pallet.point.z,watch+1.382);
    for (const s of [-1,1]) for (const t of [-1,1]) {
      const [pivot] = ray(s*x+t*.803,-21,recon+1.71,0,-1,0);
      near(pivot.point.y,-22.754);
      for (const h of [1.3,5.5]) {
        const [line] = ray(s*x+t*.164,-21,bridge+h,0,-1,0);
        assert.equal(line.object.material.name,'cream');
        near(line.point.y,-22.993);
      }
    }
  }
});

test('a strapped case fits the hoist shaft and lands clear of the boarding lane', () => {
  for (const floor of floors) for (const s of [-1,1]) {
    const [lid] = ray(s*4.12,-19.86,floor+1,0,0,-1);
    near(lid.point.z,floor+.004);
    const [crate] = ray(s*3.49,-17.24,floor-2.6,0,0,-1);
    const [strap] = ray(s*3.49,-16.66,floor-2.6,0,0,-1);
    assert.equal(strap.object.material.name,'oxide');
    const load = bounds(crate.object).union(bounds(strap.object)).getSize(new Vector3());
    assert.ok(load.x < lid.object.scale.x && load.y < lid.object.scale.y);
    const center = lid.point.clone();
    center.z += load.z/2+.02;
    const landed = new Box3().setFromCenterAndSize(center,load);
    assert.ok(!boxes.some(box => box.intersectsBox(landed)),'case at '+center.toArray());
    assert.ok(Math.abs(center.x)-load.x/2>1.8);
    // Sweep the entire loaded footprint between the stores floor and
    // the underside of the closed lid, including the trolley flanges.
    const [bed] = ray(center.x,center.y,floor-1,0,0,-1);
    const [hatch] = ray(center.x,center.y,floor-1,0,0,1);
    near(bed.point.z,floor-7.57);
    near(hatch.point.z,floor-.24);
    const shaft = landed.clone();
    shaft.min.z = bed.point.z+.001;
    shaft.max.z = hatch.point.z-.001;
    assert.ok(!boxes.some(box => box.intersectsBox(shaft)),'shaft at '+center.toArray());
  }
});

test('the halls batch to ten finishes plus removable overheads and lighting', () => {
  const assembly = rooms.clone();
  batch(assembly);
  const paints = assembly.children.map(part => part.material.name);
  for (const paint of ['Hall overhead','Hall lighting']) assert.ok(paints.includes(paint));
  assert.ok(paints.length <= 12);
  const triangles = assembly.children.reduce((n,m) => n+m.geometry.attributes.position.count/3,0);
  assert.ok(triangles < 55000,triangles+' triangles');
});
