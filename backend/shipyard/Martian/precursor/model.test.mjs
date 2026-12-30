import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { assemble } from './assembly.mjs';
import { byId, catalogue } from './catalogue.mjs';

const bounds = object => new Box3().setFromObject(object, true);
const size = object => bounds(object).getSize(new Vector3());

test('display and export agree on scale, placement and ground contact', () => {
  assert.equal(byId.size, catalogue.length);
  const orbital = new Set(['thermal', 'electric', 'orbiter']);
  const normal = new Vector3();
  for (const entry of catalogue.filter(item => item.make)) {
    for (const state of entry.actions ? [false, true] : [false]) {
      const source = assemble(entry, state, false);
      const exported = bounds(source);
      const displayed = bounds(assemble(entry, state));
      for (const corner of ['min', 'max']) {
        assert.ok(displayed[corner].distanceTo(exported[corner]) < 0.0001, entry.id);
      }
      if (!orbital.has(entry.id)) assert.ok(Math.abs(exported.min.y) < 0.001, entry.id);
      source.traverse(part => {
        if (!part.isMesh) return;
        const normals = part.geometry.attributes.normal;
        for (let i = 0; i < normals.count; ++i) {
          const length = normal.fromBufferAttribute(normals, i).length();
          assert.ok(Math.abs(length - 1) < 0.0005, entry.id);
        }
      });
    }
  }
});

test('first deployment unpacks both independent radio and solar systems', () => {
  const site = byId.get('arcadia');
  const landed = assemble(site, 1, false);
  assert.deepEqual(landed.children.map(x => x.userData.id), ['lander']);
  assert.ok(size(landed).x < 5.1);
  const unloading = assemble(site, 2, false);
  const transport = unloading.children.find(x => x.userData.id === 'lander');
  assert.ok(size(transport).x > 14.7);
  for (const tray of ['Primary relay tray', 'Direct link tray']) {
    assert.ok(transport.getObjectByName(tray).getObjectByName('Solar power cartridge'));
  }
  assert.ok(size(unloading.children.find(x => x.userData.id === 'hauler')).z > 1.5);
  const field = assemble(site, 0, false);
  assert.equal(field.getObjectByName('Solar power cartridge'), undefined);
  assert.ok(field.getObjectByName('Field power leads'));
  const units = id => field.children.filter(x => x.userData.id === id);
  assert.equal(units('primary').length, 1);
  assert.equal(units('backup').length, 1);
  assert.equal(units('solar').length, 2);
  assert.ok(size(units('hauler')[0]).z < 1.5);
  for (const scene of catalogue.filter(m => m.layout)) {
    for (const [phase, step] of (scene.phases ?? [{}]).entries()) {
      const ids = assemble(scene, phase, false).children.map(x => x.userData.id);
      for (const pin of step.pins ?? scene.pins) assert.ok(ids.includes(pin), pin);
    }
  }
});

test('both chemical freighters retract their lift and shut their doors', () => {
  for (const id of ['carrier', 'utility']) {
    const open = byId.get(id).make(false);
    const closed = byId.get(id).make(true);
    assert.ok(open.getObjectByName('Guided lift and pallet'));
    assert.equal(closed.getObjectByName('Guided lift and pallet'), undefined);
    assert.equal(closed.getObjectByName('Side hinge').rotation.y, 0);
    assert.ok(size(open).z > size(closed).z);
    assert.ok(Math.abs(size(open).y - 52) < 0.001);
  }
});

test('the two scout rotors retain opposing motion after mesh batching', () => {
  const scout = assemble(byId.get('flyer'), true).children[0];
  assert.ok(Math.abs(size(scout).x - 1.25) < 0.001);
  const top = scout.getObjectByName('Upper rotor');
  const bottom = scout.getObjectByName('Lower rotor');
  const a = top.rotation.y, b = bottom.rotation.y;
  scout.userData.update(0.1);
  assert.ok((top.rotation.y - a) * (bottom.rotation.y - b) < 0);
});
