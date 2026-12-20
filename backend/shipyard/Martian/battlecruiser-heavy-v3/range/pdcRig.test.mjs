import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import { makeHull } from '../model.mjs';
import { makeClearance } from './clearance.mjs';
import { damageModel } from './damage.mjs';
import { aimStation } from './pdcRig.mjs';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const data = JSON.parse(page.match(/window\.shipData=(.*?);<\/script>/)[1]);
const spec = data.pdc;
const hull = makeHull({ ...data, parts: data.parts.filter(p => p.group === 'defence') });
const { stations } = makeClearance(hull, [], spec);

test('aiming a shield, bow or stern gun turns only its head and keeps the barrel tips on axis', () => {
  for (const key of ['pdc-forward', 'pdc-bow', 'pdc-pink']) {
    const [station, twin] = stations.filter(s => s.mesh.userData.key === key);
    const { mesh, pivot, up } = station;
    const home = mesh.geometry;
    const direction = up.clone().add(new Vector3(.13, .65, -.2)).normalize();
    assert.ok(aimStation(station, direction, spec));
    const live = mesh.geometry;
    assert.notEqual(live, home);
    assert.equal(twin.mesh.geometry, home);
    const { position, normal, color, uv } = live.attributes;
    assert.deepEqual(color.array, home.attributes.color.array);
    assert.deepEqual(uv.array, home.attributes.uv.array);
    const centre = new Vector3();
    let tips = 0;
    for (let i = 0; i < position.count; i++) {
      const vertex = new Vector3().fromBufferAttribute(position, i);
      const rest = new Vector3().fromBufferAttribute(home.attributes.position, i);
      // Both bracket rings and the foot are fixed, including their end caps.
      const height = key === 'pdc-pink' ? -rest.z : rest.x;
      if (height < spec.baseTopM + .001 || Math.abs(height - (spec.pivotM - .27)) < .001) {
        assert.deepEqual(vertex, rest);
      }
      assert.ok(live.boundingBox.containsPoint(vertex));
      const offset = vertex.applyMatrix4(mesh.matrix).sub(pivot);
      if (Math.abs(offset.dot(direction) - spec.muzzleM) < .001) {
        centre.add(offset);
        tips++;
      }
    }
    assert.ok(tips > 0);
    assert.ok(centre.divideScalar(tips).distanceTo(direction.clone().multiplyScalar(spec.muzzleM)) < .001);
    const before = [position.array.slice(), normal.array.slice()];
    aimStation(station, up, spec);
    assert.notDeepEqual(normal.array, before[1]);
    aimStation(station, direction, spec);
    assert.equal(mesh.geometry, live);
    assert.deepEqual([position.array, normal.array], before);
    aimStation(station, null, spec);
    assert.equal(mesh.geometry, home);
  }
});

test('a dented head stays in place until the hull is repaired', () => {
  const station = stations[0];
  const { mesh, pivot, up } = station;
  const home = mesh.geometry;
  const damage = damageModel(hull);
  aimStation(station, up, spec);
  damage.strike(pivot, up, 'kinetic', mesh.userData.key);
  const dent = mesh.geometry;
  assert.ok(dent.index);
  assert.equal(aimStation(station, new Vector3(0, 0, 1), spec), false);
  assert.equal(aimStation(station, null, spec), false);
  assert.equal(mesh.geometry, dent);
  damage.reset();
  aimStation(station, null, spec);
  assert.equal(mesh.geometry, home);
});
