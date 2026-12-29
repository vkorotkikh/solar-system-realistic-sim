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
  assert.ok(finishes.size <= 7,finishes.size+' material batches');
  assert.ok(triangles <= 1572,triangles+' triangles per magazine');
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
