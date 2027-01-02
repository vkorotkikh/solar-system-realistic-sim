import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Raycaster, Vector3 } from 'three';
import { material } from './kit.mjs';
import { makeMagazine } from './rifleMagazine.mjs';

test('the magazine fits the shared palm and vest clearance within the original render budget', () => {
  const magazine = makeMagazine();
  const clearance = new Box3(new Vector3(-.024,-.034,-.076),new Vector3(.024,.034,.114));
  const bounds = new Box3().setFromObject(magazine);
  assert.ok(clearance.containsBox(bounds));
  assert.ok(bounds.min.z < -.073 && bounds.max.z > .11);
  assert.ok(bounds.containsPoint(new Vector3()));
  const finishes = new Set();
  let triangles = 0;
  for (const part of magazine.children) {
    const finish = part.material.name;
    assert.ok(!finishes.has(finish),'unbatched '+finish);
    finishes.add(finish);
    assert.notEqual(part.material,material(finish.slice('Goliath '.length)));
    triangles += (part.geometry.index ?? part.geometry.attributes.position).count/3;
  }
  assert.deepEqual(finishes,new Set(['plate','shadow','edge','rubber','orange','light']
    .map(key => material(key).name)));
  assert.ok(triangles <= 1572,triangles+' triangles per magazine');
});

test('the feed lips stand above the follower and the neck fits the well', () => {
  const magazine = makeMagazine();
  magazine.updateMatrixWorld();
  const top = x => new Raycaster(new Vector3(x,0,.14),new Vector3(0,0,-1))
    .intersectObject(magazine);
  const [trough] = top(0);
  assert.equal(trough.object.material.name,material('rubber').name);
  for (const side of [-1,1]) {
    assert.ok(top(side*.01)[0].point.z > trough.point.z+.003);
    const [collar,body] = top(side*.0165);
    assert.equal(collar.object.material.name,material('plate').name);
    assert.ok(collar.point.z>body.point.z+.001,'case overlaps the collar finish');
  }
  for (const {geometry} of magazine.children) {
    const p = geometry.attributes.position;
    for (let i=0;i<p.count;i++) {
      if (p.getZ(i)<.074) continue;
      assert.ok(Math.abs(p.getX(i))<=.0211 && Math.abs(p.getY(i))<=.0296);
    }
  }
});

test('both sides have a recessed painted field tapering toward the forward heel', () => {
  const magazine = makeMagazine();
  magazine.updateMatrixWorld();
  for (const side of [-1,1]) {
    const probe = (y,z) => new Raycaster(new Vector3(side*.05,y,z),new Vector3(-side,0,0))
      .intersectObject(magazine)[0];
    const face = probe(0,.01), lip = probe(-.02,.01);
    assert.equal(face.object.material.name,material('orange').name);
    assert.equal(lip.object,face.object);
    assert.ok(face.distance-lip.distance>.001);
    assert.equal(probe(.012,.01).object,face.object);
    assert.notEqual(probe(.012,-.04).object,face.object);
    assert.equal(probe(-.01,-.04).object,face.object);
  }
});

test('the vest chevrons face forward and the loaded indicators face back', () => {
  const magazine = makeMagazine();
  magazine.updateMatrixWorld();
  function surface(x,y,z) {
    const ray = new Raycaster(new Vector3(x,y,z),new Vector3(0,-Math.sign(y),0));
    const [hit] = ray.intersectObject(magazine);
    return hit?.object.material.name;
  }
  for (const z of [.035,.045]) assert.equal(surface(0,-.1,z),material('orange').name);
  for (const x of [-.008,0,.008]) assert.equal(surface(x,.1,-.067),material('light').name);
});
