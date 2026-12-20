import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { Box3, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makePavonis } from './model.mjs';

test('Pavonis exports at 463 m, bow up, with four drives and both rails', async () => {
  const data = readFileSync(new URL('./pavonis.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
  const size = new Box3().setFromObject(scene, true).getSize(new Vector3());
  assert.equal(Math.round(size.y), 463);
  assert.ok(scene.children[0].getWorldDirection(new Vector3()).y > 0.99999);

  const groups = [];
  scene.traverse(node => {
    const name = (node.userData.name ?? node.name).replaceAll('_', ' ');
    if (/^(Drive \d+|Port rail|Starboard rail)$/.test(name)) {
      assert.ok(node.getObjectByProperty('isMesh', true), name + ' should contain geometry');
      groups.push(name);
    }
  });
  assert.deepEqual(groups.sort(), [
    'Drive 1', 'Drive 2', 'Drive 3', 'Drive 4', 'Port rail', 'Starboard rail',
  ]);
});

test('offline viewer contains one bundled script and the Three.js license', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 1);
  assert.ok(html.includes(readFileSync(new URL('./views/comparison.jpg', import.meta.url), 'base64')));
  const [, attributes, code] = scripts[0];
  assert.equal(attributes, '');
  assert.match(code, /WebGLRenderer/);
  new Script(code);
  assert.match(html, /The MIT License\s+Copyright .*three\.js authors/);
});

test('four exhausts share a stern plane and both rail bays open through the bow', () => {
  const ship = makePavonis();
  const bounds = node => new Box3().setFromObject(node, true);
  const hull = bounds(ship);
  assert.equal(hull.min.z, 0);
  assert.equal(hull.max.z, 463);
  assert.equal(ship.userData.yearsBeforeArsia, 20);

  const drives = ship.children.filter(group => group.name.startsWith('Drive '));
  const axes = drives.map(group => {
    assert.equal(bounds(group).min.z, 0);
    return group.position.toArray();
  });
  assert.deepEqual(axes.sort(), [[39,36,0], [-39,36,0], [-39,-36,0], [39,-36,0]].sort());

  const forecastle = bounds(ship.getObjectByName('Forecastle'));
  for (const name of ['Port rail', 'Starboard rail']) {
    const rail = ship.getObjectByName(name);
    const bay = bounds(rail);
    assert.ok(forecastle.containsBox(bay));
    assert.ok(forecastle.max.z - bay.max.z > 12);
    const ray = new Raycaster(new Vector3(rail.position.x, 8, 470), new Vector3(0, 0, -1));
    const [hit] = ray.intersectObject(ship);
    assert.equal(hit.object.parent, rail);
    assert.equal(hit.point.z, 371);
  }
});
