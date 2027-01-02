import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Raycaster, Vector3 } from 'three';
import { missionBins } from './companionway.mjs';
import { marineCell } from './dropshipHull.mjs';
import { dropshipInterior } from './dropshipInterior.mjs';

const cabin = new Group();
dropshipInterior(cabin,true,false);
cabin.updateMatrixWorld(true);
const bounds = object => new Box3().setFromObject(object,true);

test('six latched cases leave the ladder clear and expose their placards to the aisle', () => {
  const racks = cabin.getObjectsByProperty('name','Mission rack');
  assert.equal(racks.length,2);
  const eye = new Vector3(0,-1.275,7.6);
  const loads = new Set();
  for (const rack of racks) {
    const {min,max} = bounds(rack);
    assert.ok(min.y>=marineCell.floor-1e-5 && max.y<=marineCell.roof+1e-5);
    assert.ok(min.z>=3.6-1e-5 && max.z<marineCell.aft);
    assert.ok(min.x>=-2.25 && max.x<=2.25 && (max.x<=-.8 || min.x>=.8));
    const rows = [];
    for (const {name,x,y,z} of missionBins(Math.sign(rack.position.x))) {
      loads.add(name);
      const bin = rack.getObjectByName('Mission bin · '+name);
      assert.equal(bin.getObjectsByProperty('name','Case latch').length,2);
      const box = bounds(bin);
      assert.ok(rows.every(row=>!row.intersectsBox(box)),name+' clears adjacent cases');
      rows.push(box);
      // Trace each corner to the black backing just beneath the decal.
      for (const dx of [-.407,.407]) for (const dy of [-.079,.079]) {
        const corner = new Vector3(x+dx,y+.108+dy,z+.0045);
        const [hit] = new Raycaster(eye,corner.clone().sub(eye).normalize()).intersectObject(cabin);
        assert.ok(hit?.object.parent===bin && hit.point.distanceTo(corner)<.001,name+' placard');
      }
    }
    assert.equal(rows.length,3);
  }
  assert.equal(loads.size,6);
});

test('every Marine can pull their pack above the boot bar with the pan up or down', () => {
  const kits = cabin.getObjectsByProperty('name','Underseat kit');
  assert.equal(kits.length,12);
  assert.equal(new Set(kits.map(kit=>kit.parent)).size,12);
  const fittings = [];
  cabin.traverse(mesh=>{
    if (mesh.isMesh) fittings.push({owner:mesh.parent,box:bounds(mesh)});
  });
  for (const kit of kits) {
    const chair = kit.parent;
    assert.match(chair.name,/^Marine seat /);
    const pan = chair.getObjectByName('Seat pan') || chair.getObjectByName('Folded pan');
    const sweep = bounds(kit);
    assert.ok(sweep.max.y<bounds(pan).min.y);
    assert.ok(sweep.max.x<-1.81 || sweep.min.x>1.81,'pack clear of boarding aisle');
    // Sweep the entire pack to the centreline, allowing flush runner contact.
    sweep.expandByScalar(-1e-5);
    if (chair.position.x<0) sweep.max.x = 0;
    else sweep.min.x = 0;
    assert.ok(!fittings.some(({owner,box})=>owner!==kit && box.intersectsBox(sweep)),chair.name);
  }
});
