import assert from 'node:assert/strict';
import test from 'node:test';
import { cargoKg, inventory, robots, tray } from './manifest.mjs';
import { chapterAt, duration, shot } from './sequence.mjs';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { prepareForGLB } from './kit.mjs';
import { assemble } from './assembly.mjs';
import { byId, catalogue } from './catalogue.mjs';

const bounds = object => new Box3().setFromObject(object, true);
const size = object => bounds(object).getSize(new Vector3());

test('display and export agree on scale, placement and ground contact', () => {
  assert.equal(byId.size, catalogue.length);
  const orbital = new Set(['thermal', 'electric', 'orbiter']);
  const normal = new Vector3(), tangent = new Vector3();
  for (const entry of catalogue.filter(item => item.make)) {
    for (const state of entry.actions?.keys() ?? [0]) {
      const source = assemble(entry, state, false);
      const exported = bounds(source);
      const displayed = bounds(assemble(entry, state));
      for (const corner of ['min', 'max']) {
        assert.ok(displayed[corner].distanceTo(exported[corner]) < 0.0001, entry.id);
      }
      if (!orbital.has(entry.id)) assert.ok(Math.abs(exported.min.y) < 0.001, entry.id);
      prepareForGLB(source);
      source.traverse(part => {
        if (!part.isMesh) return;
        const normals = part.geometry.attributes.normal;
        for (let i = 0; i < normals.count; ++i) {
          const length = normal.fromBufferAttribute(normals, i).length();
          assert.ok(Math.abs(length - 1) < 0.0005, entry.id);
          if (part.material.normalMap) {
            tangent.fromBufferAttribute(part.geometry.attributes.tangent, i);
            assert.ok(Math.abs(tangent.length()-1) < .0005 && Math.abs(tangent.dot(normal)) < .0005, entry.id);
          }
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
  const haulers = unloading.children.filter(x => x.userData.id === 'hauler');
  assert.equal(haulers.length, 2);
  assert.ok(haulers.every(h => size(h).z < 1.5), 'The solar skids are still on the trays');
  const field = assemble(site, 0, false);
  assert.equal(field.getObjectByName('Solar power cartridge'), undefined);
  assert.ok(field.getObjectByName('Field power leads'));
  const units = id => field.children.filter(x => x.userData.id === id);
  assert.equal(units('primary').length, 1);
  assert.equal(units('backup').length, 1);
  assert.equal(units('solar').length, 2);
  assert.equal(units('survey').length, 2);
  assert.equal(units('flyer').filter(x => x.position.y > 0).length, 1);
  assert.ok(bounds(field.getObjectByName('Field power leads')).min.y > 0);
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

test('T1 trays and deployed teams conserve the manifest through rollout', () => {
  assert.deepEqual(inventory, {biped:4, hauler:4, micro:10, flyer:8});
  assert.equal(robots, 26);
  assert.equal(cargoKg, 2260);
  assert.equal(2500-cargoKg, 240);
  assert.equal(cargoKg+460, 2720);
  const labels = {biped:'Technician cradle', hauler:'Stowed service hauler',
    micro:'Stowed micro rover', flyer:'Flight case'};
  const packed = byId.get('lander').make();
  for (const trayName of ['Primary relay tray','Direct link tray']) {
    const rack = packed.getObjectByName(trayName);
    for (const {id, count} of tray.filter(row => row.id)) {
      assert.equal(rack.getObjectsByProperty('name',labels[id]).length, count, id);
    }
  }
  for (const phase of [0, 2]) {
    const site = assemble(byId.get('arcadia'),phase,false);
    for (const [id, expected] of Object.entries(inventory)) {
      const stored = site.getObjectsByProperty('name',labels[id]).length;
      const active = site.children.filter(obj => obj.userData.id === id).length;
      assert.equal(stored + active, expected, id);
    }
  }
});

test('storm curtains, raised array, and rock tools match each selected configuration', () => {
  const site = byId.get('works');
  for (const closed of [false, true]) {
    const depot = assemble(site, closed, false);
    assert.equal(depot.getObjectsByProperty('name','Perimeter seal').length, closed ? 2 : 0);
    assert.equal(depot.getObjectsByProperty('name','Cam lever').length, 12);
  }
  const solar = byId.get('solar').make();
  const cells = solar.children.map(m => m.getObjectByName('Raised photovoltaic blanket · 20 m²')).filter(Boolean);
  assert.equal(cells.length, 2);
  for (const pack of cells) assert.ok(bounds(pack).min.y > .49);
  for (const [id, mode, label] of [['hauler',2,'Deployed geology pick and hammer'],['biped',1,'Geology pick']]) {
    assert.ok(byId.get(id).make(mode).getObjectByName(label));
    assert.equal(byId.get(id).make(0).getObjectByName(label), undefined);
  }
});

test('replaying the construction shot resets the 36 panels and closes both doors', () => {
  const camera = new PerspectiveCamera(36,16/9);
  const paving = shot(chapterAt(28));
  const tiles = [];
  paving.root.traverse(p => { if (/^Paver [A-F][1-6]$/.test(p.name)) tiles.push(p); });
  assert.equal(tiles.length,36);
  for (const time of [32.9,28,32.9]) {
    paving.update(time,camera);
    assert.equal(tiles.filter(p => p.visible).length,time===28 ? 6 : 36);
    if (time>28) assert.ok(tiles.every(p => p.position.y===0));
  }
  const depot = shot(chapterAt(duration));
  depot.update(duration,camera);
  const seals = depot.root.getObjectsByProperty('name','Perimeter seal');
  assert.equal(seals.length,2);
  assert.ok(seals.every(p => p.position.y===0 && p.scale.y===1));
});


test('each full-size rover can reach an orbiter or Earth before the local stations arrive', () => {
  for (const second of [false,true]) {
    const rover = byId.get('survey').make(second);
    assert.ok(rover.getObjectByName('UHF orbiter relay antenna'));
    assert.ok(rover.getObjectByName('Steerable X-band high-gain antenna'));
    assert.ok(rover.getObjectByName('X-band low-gain receive antenna'));
  }
  const micro = byId.get('micro').make();
  assert.ok(micro.getObjectByName('Local link antenna'));
  assert.equal(micro.getObjectByName('Steerable X-band high-gain antenna'), undefined);
  for (const id of ['micro','biped','hauler','flyer']) {
    assert.match(byId.get(id).stats['Earth link'], /T1-P or T1-B/);
  }
});

test('eight engine plumes cut off at touchdown and dust settles on replay', () => {
  const landing = shot(chapterAt(4));
  const camera = new PerspectiveCamera(36,16/9);
  const jets = landing.root.getObjectByName('Descent plume');
  const dust = landing.root.getObjectByName('Radial dust');
  assert.equal(jets.geometry.instanceCount, 8);
  for (const t of [7,9,10,7]) {
    landing.update(t,camera);
    assert.equal(jets.visible, t < 8.8);
    assert.equal(dust.visible, t < 10);
    if (t >= 8.8) assert.equal(jets.parent.position.y,0);
  }
});
