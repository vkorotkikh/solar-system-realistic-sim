import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Triangle, Vector3 } from 'three';
import { batch } from '../battlecruiser-precursor/model.mjs';
import { dorsalPlant } from './dorsalPlant.mjs';
import { addHull } from './hull.mjs';
import { launchPlant } from './launchPlant.mjs';
import { hullScale } from './scale.mjs';
import layout from './layout.json' with { type:'json' };

const spine = new Group();
dorsalPlant(spine);
spine.updateMatrixWorld(true);
const bounds = part => new Box3().setFromObject(part,true);
const volume = (a,b) => new Box3(new Vector3(...a),new Vector3(...b));
const rounds = spine.getObjectsByProperty('name','Light round');
const solids = [];
spine.traverse(part => {
  if (part.isMesh && !rounds.includes(part.parent)) solids.push(bounds(part));
});
const clear = box => !solids.some(other => other.intersectsBox(box));

test('each dorsal reload fits its cell and slides into an unobstructed center lane', () => {
  const { radius, length } = layout.launchers.light;
  const cells = rounds.map(bounds);
  assert.equal(cells.length,48);
  assert.equal(cells.filter(b => b.min.z<215/hullScale && b.max.z>215/hullScale).length,6);
  for (const cell of cells) {
    const { x,y,z } = cell.getSize(new Vector3());
    assert.ok(Math.abs(x-2*radius)<1e-5 && Math.abs(y-2*radius)<1e-5 && Math.abs(z-length)<1e-5);
    // The lower edge rests on the cradle. Shrink only for contact tolerance.
    const sweep = cell.clone().expandByScalar(-1e-5);
    sweep.min.x = Math.min(sweep.min.x,-radius);
    sweep.max.x = Math.max(sweep.max.x,radius);
    assert.ok(clear(sweep),cell.getCenter(new Vector3()).toArray().join());
    assert.ok(!cells.some(other => other!==cell && sweep.intersectsBox(other)));
  }
  assert.ok(clear(volume([-.34,20.68,132.5],[.34,24.12,167.6])));
});

test('the hoist clears the truss, three armor layers and bow cross slide', () => {
  const hull = new Group();
  addHull(hull);
  launchPlant(hull);
  batch(hull);
  // The bounds of each pierced plate span the opening. Test the triangles
  // against the full stroke, including both ends of the horizontal round.
  const stroke = volume([-.34,13.21,152.14],[.34,24.1,154.86]);
  assert.ok(clear(stroke));
  const rim = [-1,1].map(s => volume([1.2*s-.01,16,153],[1.2*s+.01,18.6,154]));
  const layers = rim.map(() => new Set());
  const face = new Triangle();
  for (const part of hull.children) {
    const vertices = part.geometry.attributes.position;
    for (let i=0; i<vertices.count; i+=3) {
      face.setFromAttributeAndIndices(vertices,i,i+1,i+2);
      assert.ok(!stroke.intersectsTriangle(face),part.name);
      rim.forEach((box,j) => {
        if (box.intersectsTriangle(face)) layers[j].add(face.a.y.toFixed(2));
      });
    }
  }
  for (const heights of layers) assert.deepEqual(heights,new Set(['16.10','17.00','16.90','17.80','17.72','18.50']));
});

test('the access way stops at the magazine and leaves the upper truss clear', () => {
  assert.ok(clear(volume([-.72,22.02,60.05],[.72,23.98,131.55])));
  assert.ok(!clear(volume([-.72,22.02,131.7],[.72,23.98,131.9])));
  const frame = spine.children.filter(part => part.isMesh).map(bounds);
  for (const group of spine.children.filter(part => part.isGroup)) {
    assert.ok(bounds(group).max.y<26,group.name);
    group.traverse(part => {
      if (!part.isMesh) return;
      const box = bounds(part).expandByScalar(-1e-5);
      assert.ok(!frame.some(b => b.intersectsBox(box)),group.name);
    });
  }
  const copy = spine.clone();
  batch(copy);
  assert.ok(copy.children.length<=8);
  const triangles = copy.children.reduce((n,p) => n+p.geometry.attributes.position.count/3,0);
  assert.ok(triangles<17000,triangles+' triangles');
});
