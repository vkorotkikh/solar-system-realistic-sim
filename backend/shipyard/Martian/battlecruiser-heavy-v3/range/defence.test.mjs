import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Raycaster, Vector3 } from 'three';
import { makeHull } from '../model.mjs';
import { makeClearance } from './clearance.mjs';
import { damageModel, hullContact } from './damage.mjs';
import { DefenceDrill } from './defence.mjs';
import { Exercise } from './exercise.mjs';
import { rigBattery } from './mount.mjs';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const data = JSON.parse(page.match(/window\.shipData=(.*?);<\/script>/)[1]);
const spec = JSON.parse(readFileSync(new URL('../flight.json', import.meta.url), 'utf8'));
const model = makeHull(data);

function setup() {
  const hull = model.clone();
  hull.rotation.set(0, 0, 0);
  const rigs = [1, -1].map(side => rigBattery(hull, side));
  const sim = new Exercise(spec, rigs, damageModel(hull));
  const clearance = makeClearance(hull, rigs, data.pdc);
  const drill = new DefenceDrill(clearance, data.pdc);
  const site = hullContact(hull, new Raycaster(new Vector3(6, 0, 1100), new Vector3(0, 0, -1)));
  assert.ok(site);
  return {hull, rigs, sim, clearance, drill, site};
}

test('automatic defence intercepts the missile and disables the skiff while the rails operate independently', () => {
  for (const frames of [1, 360]) {
    const {hull, rigs, sim, drill, site, clearance} = setup();
    const {body} = sim;
    const shoulder = clearance.stations.find(s => s.name === 'pdc-forward-1');
    if (frames > 1) {
      sim.autoFire = true;
      body.orientation.setFromAxisAngle(new Vector3(0, 0, 1), .4);
      body.velocity.set(0, -2, 3);
    }
    assert.ok(drill.start('mixed', body, site));
    const events = [];
    let heldSeconds = 0;
    for (let i = 0; i < frames; i++) {
      const dt = 6 / frames;
      sim.step(dt);
      hull.quaternion.copy(body.orientation);
      hull.position.copy(body.world(new Vector3()));
      rigs.forEach((rig, j) => rig.set(sim.guns[j].direction, sim.guns[j].magazine.recoil, false));
      hull.updateMatrixWorld(true);
      drill.step(dt, sim, (type, threat) => events.push([type, threat.kind]));
      if (drill.holds.get(shoulder) === 'rail') {
        heldSeconds += dt;
        assert.equal(drill.aims.has(shoulder), false);
      }
    }
    if (frames > 1) assert.ok(heldSeconds >= 1, 'the passing skiff should show a visible rail hold');
    assert.equal(sim.shots > 0, sim.autoFire);
    assert.equal(sim.strikes, 0);
    assert.deepEqual(drill.threats.map(t => t.result), ['Intercepted', 'Disabled']);
    assert.equal(drill.kills, 2);
    assert.equal(drill.hits, 17);
    assert.ok(drill.shots >= drill.hits);
    assert.equal(events.length, drill.hits);
    assert.ok(events.every(([type]) => type === 'defence-hit'));
    assert.equal(events.filter(([, kind]) => kind === 'missile').length, 3);
    assert.equal(drill.busy, false);
    assert.equal(drill.aims.size, 0);
    assert.equal(drill.holds.size, 0);
  }
});

test('each battery interrupts a shoulder burst when it crosses the sightline and clears it again', () => {
  const {hull, rigs, sim, clearance} = setup();
  const forward = new Vector3(0, 0, 1);
  for (const rig of rigs) {
    const side = Math.sign(rig.pivot.x);
    const station = clearance.stations.find(s => s.name.startsWith('pdc-forward-') && s.pivot.x * side > 0);
    const drill = new DefenceDrill({...clearance, stations:[station]}, data.pdc);
    assert.ok(drill.start('skiff', sim.body));
    // Park the skiff beyond the rail tip at the end of the sweep.
    const turned = new Vector3(.12 * side, .12 * Math.sign(station.pivot.y), 1).normalize();
    const [skiff] = drill.threats;
    skiff.position.copy(rig.pivot).addScaledVector(turned, rig.length - 2).lerp(station.pivot, -3);
    skiff.velocity.set(0, 0, 0);
    function volley(direction) {
      rig.set(direction, 0, false);
      hull.updateMatrixWorld(true);
      drill.step(.15, sim, assert.fail);
    }
    volley(forward);
    assert.equal(drill.shots, 1);
    volley(turned);
    assert.equal(drill.holds.get(station), 'rail');
    assert.equal(drill.aims.size, 0);
    assert.equal(drill.shots, 1);
    volley(forward);
    assert.equal(drill.holds.size, 0);
    assert.ok(drill.aims.has(station));
    assert.equal(drill.shots, 2);
  }
});

test('pause freezes live tracks and tracers, reset clears the burst and permits another drill', () => {
  const {sim, drill, site, clearance} = setup();
  assert.equal(drill.start('missile', sim.body), false);
  assert.ok(drill.start('mixed', sim.body, site));
  drill.step(.4, sim, assert.fail);
  assert.ok(drill.rounds.length);
  assert.equal(drill.start('skiff', sim.body), false);
  const snapshot = () => structuredClone([drill.age, drill.shots, drill.rounds, drill.threats]);
  const frozen = snapshot();
  for (const dt of [0, -1, NaN, Infinity]) drill.step(dt, sim, assert.fail);
  assert.deepEqual(snapshot(), frozen);
  sim.paused = true;
  drill.step(15, sim, assert.fail);
  assert.deepEqual(snapshot(), frozen);
  sim.paused = false;
  drill.step(.15, sim, assert.fail);
  assert.ok(drill.age > .4);
  drill.automatic = false;
  drill.reset();
  assert.deepEqual(drill, new DefenceDrill(clearance, data.pdc));
  assert.ok(drill.start('missile', sim.body, site));
});

test('with defence off, the missile delivers one blast to the selected plate and the skiff escapes', () => {
  const {sim, drill, site} = setup();
  drill.automatic = false;
  assert.ok(drill.start('mixed', sim.body, site));
  const events = [];
  const step = dt => drill.step(dt, sim, (type, value) => events.push([type, value]));
  step(8.99);
  assert.equal(sim.strikes, 0);
  step(.01);
  assert.equal(sim.strikes, 1);
  const blast = events[0][1];
  assert.equal(blast.kind, 'blast');
  assert.equal(blast.key, site.key);
  assert.deepEqual(blast.position, sim.body.world(site.point));
  assert.ok(blast.hit.parts > 0);
  assert.ok(sim.body.velocity.dot(site.normal) < 0);
  step(10);
  assert.deepEqual(events.map(([type]) => type), ['strike', 'escaped']);
  assert.deepEqual(drill.threats.map(t => t.result), ['Impact', 'Escaped']);
  assert.equal(drill.shots, 0);
  assert.equal(drill.kills, 0);
  assert.equal(drill.busy, false);
  assert.ok(Math.abs(drill.age - drill.threats[1].duration) < 1e-9);
});
