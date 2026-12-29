import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3, BoxGeometry, Matrix4, PlaneGeometry, Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { tileMesh, tiledGroups } from './damageTiles.mjs';
import { makeScirocco } from './model.mjs';
import { hullScale } from './scale.mjs';

const drawing = new Matrix4().makeScale(hullScale,hullScale,hullScale);
const hull = 'Armored troop hull';

test('a small fitting crossing three seams stays whole, with its source geometry intact', () => {
  const source = new BoxGeometry(2,2,2).toNonIndexed();
  const matrix = drawing.clone().multiply(new Matrix4().makeTranslation(16,4,108));
  const {geometry,tiles} = tileMesh(hull,{geometry:source,matrix});
  assert.equal(geometry,source);
  assert.equal(tiles.length,1);
  assert.equal(tiles[0].faces.length,12);
  assert.equal(tiles[0].kind,'armor');
});

test('subdividing a long indexed backing preserves local winding, area and texture coordinates', () => {
  const source = new PlaneGeometry(40,120);
  const matrix = drawing.clone().multiply(new Matrix4().makeTranslation(0,-20,118))
    .multiply(new Matrix4().makeRotationX(Math.PI/2));
  const {geometry,tiles} = tileMesh(hull,{geometry:source,matrix});
  assert.notEqual(geometry,source);
  assert.equal(source.index.count,6);
  assert.equal(source.attributes.position.count,4);
  assert.ok(tiles.length > 20);
  const {position,normal,uv} = geometry.attributes;
  for (let i=0; i<position.count; i++) {
    assert.ok(Math.abs(uv.getX(i) - position.getX(i)/40 - .5) < 1e-6);
    assert.ok(Math.abs(uv.getY(i) - position.getY(i)/120 - .5) < 1e-6);
    assert.equal(normal.getZ(i),1);
  }
  const triangle = new Triangle(), n = new Vector3();
  let area = 0;
  for (let i=0; i<geometry.index.count; i+=3) {
    const index = geometry.index;
    triangle.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
    assert.ok(triangle.getNormal(n).z > .999);
    area += triangle.getArea();
  }
  assert.ok(Math.abs(area-40*120) < 1e-5);
});

function inventory(ship) {
  const parts = new Map(), groups = new Set(), p = new Vector3();
  ship.updateMatrixWorld(true);
  for (const group of ship.children) {
    const name = group.name.replaceAll('_',' ');
    if (!tiledGroups.has(name)) continue;
    groups.add(name);
    for (const mesh of group.children) {
      // Both models have the same local drawing below their different roots.
      const matrix = drawing.clone().multiply(group.matrix).multiply(mesh.matrix);
      const {geometry,tiles} = tileMesh(name,{geometry:mesh.geometry,matrix});
      const owners = new Uint8Array((geometry.index ?? geometry.attributes.position).count/3);
      for (const {id,name,kind,faces} of tiles) {
        if (!parts.has(id)) parts.set(id,{name,kind,bounds:new Box3(),count:0});
        const part = parts.get(id);
        assert.equal(part.name,name);
        assert.equal(part.kind,kind);
        assert.ok(faces instanceof Uint32Array && faces.length);
        part.count += faces.length;
        for (const face of faces) {
          owners[face]++;
          for (let i=3*face; i<3*face+3; i++) {
            const index = geometry.index?.getX(i) ?? i;
            part.bounds.expandByPoint(p.fromBufferAttribute(geometry.attributes.position,index).applyMatrix4(matrix));
          }
        }
      }
      assert.ok(owners.every(count => count === 1),mesh.name);
    }
  }
  assert.deepEqual(groups,tiledGroups);
  return parts;
}

test('all exterior batch faces belong to the same local pieces in the yard and the flight GLB', async () => {
  const bytes = readFileSync(new URL('./scirocco.glb',import.meta.url));
  const {scene} = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  const yard = inventory(makeScirocco()), flight = inventory(scene.getObjectByName('Scirocco'));
  assert.equal(flight.size,yard.size);
  for (const [id,part] of yard) {
    const copy = flight.get(id);
    assert.equal(copy?.name,part.name,id);
    assert.equal(copy.kind,part.kind,id);
    assert.equal(copy.count,part.count,id);
    assert.ok(part.count >= 4,part.name);
    for (const edge of ['min','max']) {
      assert.ok(copy.bounds[edge].distanceTo(part.bounds[edge]) < 1e-5,id);
    }
    const size = part.bounds.getSize(new Vector3());
    assert.ok(Math.max(size.x,size.y,size.z) < 25,part.name);
  }
  const names = Array.from(yard.values(),part => part.name);
  assert.equal(new Set(names).size,yard.size);
  assert.equal(names.filter(name => name.includes('PDC')).length,8);
  assert.equal(names.filter(name => name.includes('breaching pod')).length,12);
  assert.equal(names.filter(name => name.includes('bow launcher')).length,10);
});
