import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { rigBattery } from './mount.mjs';
import { fitFeed } from './feeder.mjs';
import { Magazine, cycleSeconds, setbackM } from './cycle.mjs';

// Use the actual makeHull export with browser texture decoding disabled.
const file = new URL('../models/battlecruiser-heavy-v3.glb', import.meta.url);
const loader = new GLTFLoader().register(() => ({
  name: 'geometry-only', loadMaterial: async () => new T.MeshStandardMaterial(),
}));
const { scene } = await loader.parseAsync(Uint8Array.from(readFileSync(file)).buffer, '');

function hullModel() {
  const hull = scene.children[0].clone();
  hull.rotation.set(0, 0, 0);
  return hull;
}

const forward = new T.Vector3(0, 0, 1);
const bounds = mesh => new T.Box3().setFromObject(mesh, true);
function close(actual, expected) {
  assert.ok(actual.distanceTo(expected) < 1e-5, `${actual.toArray()} vs ${expected.toArray()}`);
}

test('both split lips follow their own slew and setback while the axle and socket stay fixed', () => {
  const hull = hullModel();
  for (const side of [1, -1]) {
    const { pivot, length, carriage, set } = rigBattery(hull, side);
    const id = side === 1 ? 1 : 2;
    const rails = hull.getObjectByName('rails-main-' + id);
    const pin = hull.getObjectByName('trunnion-' + id + '-pins');
    const axle = hull.getObjectByName('trunnion-' + id);
    const socket = hull.getObjectByName('socket-' + id);
    hull.updateMatrixWorld();
    const fixed = [bounds(axle), bounds(socket)];
    const lip = bounds(rails);
    const tip = lip.getCenter(new T.Vector3()).setZ(lip.max.z);
    close(pivot, new T.Vector3(55.125 * side, 0, 374.5));
    close(tip, new T.Vector3(55.125 * side, 0, 450.209869));
    close(tip, pivot.clone().addScaledVector(forward, length));
    const local = rails.worldToLocal(tip.clone());

    const aim = new T.Vector3(.09 * side, -.06, 1).normalize();
    set(aim, 0, false);
    hull.updateMatrixWorld();
    const pinTransform = pin.matrixWorld.clone();
    set(aim, setbackM, false);
    hull.updateMatrixWorld();
    close(rails.localToWorld(local.clone()), pivot.clone().addScaledVector(aim, length - setbackM));
    close(carriage.getWorldDirection(new T.Vector3()), aim);
    assert.ok(pin.matrixWorld.equals(pinTransform));
    assert.deepEqual([bounds(axle), bounds(socket)], fixed);

    set(forward, 0, false);
    hull.updateMatrixWorld();
    close(rails.localToWorld(local), tip);
  }
});

test('both flanks of each barrel expose the same split ribs and rims above the recessed bed', () => {
  const hull = hullModel();
  for (const side of [1, -1]) {
    const { carriage, pivot } = rigBattery(hull, side);
    hull.updateMatrixWorld();
    // Sample rib centres near the breech, mid-barrel and just before the muzzle.
    for (const z of [21.6, 39.09, 71.17]) {
      for (const y of [-.85, .85]) {
        const depths = [-1, 1].map(face => {
          function hit(height, dz = 0) {
            const origin = pivot.clone().add(new T.Vector3(10 * face, height, z + dz));
            return new T.Raycaster(origin, new T.Vector3(-face, 0, 0)).intersectObject(carriage)[0];
          }
          const rib = hit(y), rim = hit(y, .53), bed = hit(0);
          assert.equal(rib.object.userData.key, 'rail-channel');
          assert.equal(rim.object.userData.key, 'coils-main');
          assert.equal(bed.object.userData.key, 'battery-grilles');
          assert.ok(rib.distance < rim.distance && rim.distance < bed.distance);
          return rib.distance;
        });
        assert.ok(Math.abs(depths[0] - depths[1]) < 1e-5);
      }
    }
  }
});

test('cutaway exposes the feed and open rail channel on just the selected side', () => {
  const hull = hullModel();
  const rigs = [1, -1].map(side => rigBattery(hull, side));
  function surface({ carriage, pivot }, z) {
    const side = Math.sign(pivot.x);
    const ray = new T.Raycaster(pivot.clone().add(new T.Vector3(15 * side, 0, z)), new T.Vector3(-side, 0, 0));
    const meshes = [];
    carriage.traverseVisible(mesh => { if (mesh.isMesh) meshes.push(mesh); });
    return ray.intersectObjects(meshes, false)[0];
  }
  for (const rig of rigs) {
    const other = rigs.find(r => r !== rig);
    const closed = surface(rig, 0);
    assert.ok(closed.distance < 11 && surface(rig, 35));
    rig.set(forward, 0, true);
    const section = surface(rig, 0);
    assert.equal(section.object.userData.key, 'receiver');
    close(section.point, rig.pivot);
    assert.equal(surface(rig, 35).object.userData.key, 'battery-grilles');
    const inner = surface(rig, 12);
    assert.equal(inner.object.userData.key, 'battery-liner');
    assert.ok(inner.distance > 15.98 && inner.distance < 16.02);
    assert.ok(surface(other, 0).distance < 11 && surface(other, 35));
    rig.set(forward, 0, false);
    assert.equal(surface(rig, 0).object, closed.object);
  }
});

test('both cutaways show every unfired cartridge and follow the moving carriage through a full rack', () => {
  const hull = hullModel();
  for (const side of [1, -1]) {
    const rig = rigBattery(hull, side);
    const direction = new T.Vector3(side * .09, .03, 1).normalize();
    const mag = new Magazine(), feed = fitFeed(rig.carriage, side);
    mag.reserve = 0; // Isolate the local feed from the shipboard exchange.
    const section = rig.carriage.getObjectByName('Magazine section');
    const cells = section.children.filter(m => m.name === 'Pulse cartridge');
    const load = cells.at(-1);
    const pulse = section.getObjectByName('Channel pulse');
    const sled = section.getObjectByName('Transfer sled');
    function check() {
      rig.set(direction, mag.recoil, true);
      feed(mag, true);
      assert.equal(section.visible, true);
      assert.equal(cells.filter(c => c.visible).length, mag.remaining);
      assert.equal(pulse.visible, mag.phase === 'firing');
      if (pulse.visible) {
        const t = mag.progress;
        const distance = 5.5 + (rig.length - 5.5) * t * t * (2 - t) - mag.recoil;
        const expected = rig.pivot.clone().addScaledVector(direction, distance);
        assert.ok(pulse.getWorldPosition(new T.Vector3()).distanceTo(expected) < .02);
      }
      if (mag.loaded || mag.phase === 'charging') {
        assert.ok(load.visible);
        assert.deepEqual(load.position.toArray(), [0, 0, 5.5]);
        assert.equal(mag.recoil, 0);
      }
      if (mag.phase === 'feeding') assert.equal(load.position.y, sled.position.y);
      if (mag.phase === 'chambering') assert.equal(load.position.y, 0);
    }
    check();
    for (let shot = 0; shot < mag.capacity; ++shot) {
      assert.ok(mag.fire());
      check();
      for (let tick = 0; tick < Math.ceil(cycleSeconds * 120); ++tick) {
        const prior = load.position.clone(), active = load.visible;
        const last = sled.position.clone();
        mag.step(1 / 120);
        check();
        if (active && load.visible) assert.ok(load.position.distanceTo(prior) < .35);
        assert.ok(sled.position.distanceTo(last) < .11);
      }
    }
    assert.equal(mag.phase, 'empty');
    feed(mag, false);
    assert.equal(section.visible, false);
    mag.reset();
    check();
  }
});
