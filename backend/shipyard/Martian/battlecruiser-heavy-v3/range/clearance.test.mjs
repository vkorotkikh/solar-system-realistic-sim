import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { makeHull } from '../model.mjs';
import { readOfflineShip } from './offlineShip.mjs';
import { makeClearance } from './clearance.mjs';
import { rigBattery } from './mount.mjs';

const data = readOfflineShip();
const model = makeHull(data);

function setup() {
  const hull = model.clone();
  hull.rotation.set(0, 0, 0);
  const rigs = [1, -1].map(side => rigBattery(hull, side));
  return {hull, rigs, ...makeClearance(hull, rigs, data.pdc)};
}

test('every station points out of its seat and clearance ends at the target', () => {
  const {stations, check} = setup();
  assert.equal(new Set(stations.map(s => s.name)).size, 67);
  for (const station of stations) {
    const {name, pivot, up, mesh} = station;
    if (name.startsWith('pdc-pink-')) assert.ok(up.z < -.999);
    else assert.ok(up.dot(mesh.position) > 0);
    assert.ok(Math.abs(pivot.distanceTo(mesh.position) - data.pdc.pivotM) < 1e-6);
    assert.equal(check(station, pivot.clone().addScaledVector(up, 100)), null, name);
    // A short segment stays inside the station's own casting. Extend it
    // through the mounting plate and the ship must mask the line.
    assert.equal(check(station, pivot.clone().addScaledVector(up, -.3)), null, name);
    assert.equal(check(station, pivot.clone().addScaledVector(up, -15)), 'hull', name);
  }
});

test('all six shoulder mounts clear the bow with the batteries at rest', () => {
  const {stations, check} = setup();
  const shoulders = stations.filter(s => s.name.startsWith('pdc-forward-'));
  assert.equal(shoulders.length, 6);
  const forward = new Vector3(0, 0, 1000);
  for (const station of shoulders) {
    assert.equal(check(station, station.pivot.clone().add(forward)), null, station.name);
  }
});

test('slewing either battery masks a shoulder PDC until the rail clears in the moving ship frame', () => {
  const {hull, rigs, stations, check} = setup();
  hull.position.set(145, -23, 2);
  hull.rotation.set(.31, -.9, .8);
  const forward = new Vector3(0, 0, 1);
  for (const rig of rigs) {
    const side = Math.sign(rig.pivot.x);
    const station = stations.find(s => s.name.startsWith('pdc-forward-') && s.pivot.x * side > 0);
    const turned = new Vector3(.12 * side, .12 * Math.sign(station.pivot.y), 1).normalize();
    // Sight past the spot the rail tip will occupy at the end of its sweep.
    const target = rig.pivot.clone().addScaledVector(turned, rig.length - 2).lerp(station.pivot, -3);
    const pose = (direction, recoil = 0, cut = false) => {
      rig.set(direction, recoil, cut);
      hull.updateMatrixWorld(true);
      return check(station, target);
    };
    assert.equal(pose(forward), null);
    assert.equal(pose(turned), 'rail');
    assert.equal(pose(turned, 1.5, true), 'rail');
    assert.equal(pose(forward), null);
  }
});

test('opening the Feed camera cutaway does not uncover a line through the missing receiver half', () => {
  const {hull, rigs: [rig], check} = setup();
  const point = dx => rig.pivot.clone().add(new Vector3(dx, 0, 0));
  const observer = {pivot: point(15)};
  const target = point(1);
  assert.equal(check(observer, target), 'rail');
  rig.set(new Vector3(0, 0, 1), 0, true);
  hull.updateMatrixWorld(true);
  assert.equal(check(observer, target), 'rail');
});
