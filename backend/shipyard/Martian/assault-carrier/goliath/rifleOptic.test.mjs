import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Raycaster, Vector3 } from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { addHologram, buildOptic, reticleCenter } from './rifleOptic.mjs';

test('the rifle has an open window around the projected dot after batching', () => {
  const g = new Group();
  buildOptic(g);
  batch(g);
  for (const part of g.children) part.geometry.scale(.001,.001,.001);
  addHologram(g);
  g.updateMatrixWorld();
  const reticle = g.getObjectByName('Rifle reticle');
  assert.deepEqual(reticle.position.toArray(),reticleCenter);
  assert.equal(reticle.position.x,0);
  const ray = new Raycaster();
  function through(x,z) {
    const eye = reticle.position.clone().add(new Vector3(0,.45,0));
    ray.set(eye,new Vector3(x,-.45,z).normalize());
    return ray.intersectObject(g);
  }

  // Sample the centre and the corners of a clear 48 × 34 mm rectangle.
  for (const x of [-.024,0,.024]) for (const z of [-.017,0,.017]) {
    const hits = through(x,z);
    assert.ok(hits.length && hits.every(hit => hit.object===reticle));
  }
  for (const [x,z] of [[.032,0],[-.032,0],[0,.026],[0,-.026]]) {
    assert.ok(through(x,z).some(hit => !hit.object.material.transparent));
  }
});

test('the visor clone shares one depth-tested, unlit glass and reticle pass', () => {
  const g = new Group();
  addHologram(g);
  const reticle = g.getObjectByName('Rifle reticle');
  const copy = g.clone().getObjectByName('Rifle reticle');
  const {material} = reticle;
  assert.equal(copy.geometry,reticle.geometry);
  assert.equal(copy.material,material);
  assert.ok(material.transparent && material.depthTest && !material.depthWrite);
  assert.ok(!material.toneMapped && !material.lights);
  assert.ok(material.forceSinglePass);
});
