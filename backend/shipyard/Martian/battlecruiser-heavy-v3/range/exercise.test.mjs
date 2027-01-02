import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import { chargeSeconds, cycleSeconds, exitSeconds, firingSeconds } from './cycle.mjs';
import { contact, Exercise, railLimits } from './exercise.mjs';

const spec = JSON.parse(readFileSync(new URL('../flight.json', import.meta.url), 'utf8'));
const panel = new Vector3(35.39375, 4, 318); // Waist channel on the starboard flat.
const outward = new Vector3(1, 0, 0);

function exercise(damage) {
  return new Exercise(spec, [1, -1].map(side => ({
    pivot: new Vector3(55.125 * side, 0, 374.5), length: 75.70987,
  })), damage);
}

test('default tracks use the long range settings and preserve a precise first lock', () => {
  const sim = exercise();
  assert.equal(railLimits.speed, 25_000);
  assert.equal(railLimits.maxM, 250_000);
  assert.equal(railLimits.trackingM, 500_000);
  assert.equal(railLimits.minChance, .8);
  assert.ok(sim.ready);
  for (const [index, expected] of [32_000, 44_000, 56_000].entries()) {
    sim.target = index;
    sim.updateAim(2);
    const {distance, seconds, flightSeconds} = sim.gun.solution;
    assert.ok(Math.abs(distance - expected) < 250);
    assert.ok(Math.abs(flightSeconds * railLimits.speed - distance) < 25);
    assert.equal(seconds, flightSeconds + exitSeconds);
    assert.ok(sim.lock);
  }
  sim.gun.direction.applyAxisAngle(outward, 1e-6);
  assert.equal(sim.fire(), false);
  sim.step(.01);
  assert.equal(sim.ready, true);
});

test('either side can track every drone and firing stops at zero integrity until replacement', () => {
  for (const side of [0, 1]) {
    const sim = exercise();
    sim.selected = side;
    // Start five degrees against the expected yaw to keep the full rack
    // within the aiming arc as successive single-sided impulses add up.
    const yawSign = Math.sign(sim.gun.pivot.x);
    sim.body.orientation.setFromAxisAngle(new Vector3(0, 1, 0), -yawSign * 5 * Math.PI / 180);
    for (const target of side ? [1, 2, 0] : [0, 2, 1]) {
      sim.target = target;
      sim.step(1);
      for (const health of [2, 1, 0]) {
        assert.equal(sim.fire(), true);
        assert.equal(sim.fire(), false);
        sim.step(cycleSeconds);
        assert.equal(sim.drone.health, health);
      }
      assert.equal(sim.lock, false);
      assert.equal(sim.fire(), false);
    }
    assert.equal(sim.shots, 9);
    assert.equal(sim.hits, 9);
    assert.equal(sim.gun.magazine.remaining, 3);
    assert.equal(sim.guns[1 - side].magazine.remaining, 12);
    const before = sim.body.mass;
    assert.ok(sim.replaceDrone());
    assert.equal(sim.replaceDrone(), false);
    for (let shot = 0; shot < 3; ++shot) {
      assert.ok(sim.fire());
      sim.step(cycleSeconds);
    }
    const mag = sim.gun.magazine;
    assert.ok(sim.body.orientation.y * yawSign > 0);
    assert.equal(mag.phase, 'replenishing');
    assert.equal(sim.body.mass, before - 3 * 2400);
    sim.paused = true;
    sim.step(10);
    assert.equal(mag.reserve, 960);
    assert.equal(sim.replaceDrone(), false);
    sim.paused = false;
    sim.step(4);
    assert.equal(mag.reserve, 948);
    assert.equal(mag.remaining, 12);
    assert.equal(sim.guns[1 - side].magazine.reserve, 960);
    assert.equal(sim.body.mass, before - 3 * 2400);
    assert.ok(sim.replaceDrone());
    assert.ok(sim.fire());
    sim.reset();
    assert.equal(mag.reserve, 960);
  }
});

test('the trigger stays locked during slew and outside the available arc', () => {
  const sim = exercise();
  const start = sim.gun.direction.clone();
  sim.target = 1;
  sim.updateAim(0);
  const error = sim.gun.error;
  assert.ok(error > 0);
  assert.equal(sim.ready, false);
  sim.step(.05);
  assert.ok(sim.gun.direction.angleTo(start) > 0);
  assert.ok(sim.gun.error > 0 && sim.gun.error < error);
  assert.equal(sim.fire(), false);
  sim.step(1);
  assert.equal(sim.ready, true);
  sim.body.orientation.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
  sim.step(1);
  assert.equal(sim.gun.solution.within, false);
  assert.equal(sim.lock, false);
  assert.equal(sim.fire(), false);
});

test('pausing the charge holds a round until firing, then launches once at the predicted exit time', () => {
  const sim = exercise();
  const { magazine } = sim.gun;
  const events = [];
  const step = dt => sim.step(dt, event => events.push(event));
  assert.ok(sim.fire());
  step(1.999);
  sim.paused = true;
  step(10);
  assert.equal(magazine.phase, 'charging');
  assert.equal(sim.shots, 0);
  assert.equal(magazine.remaining, 12);
  assert.equal(magazine.recoil, 0);
  assert.equal(sim.ready, false);
  sim.paused = false;
  step(.001);
  assert.equal(magazine.phase, 'firing');
  assert.equal(magazine.recoil, 0);
  assert.equal(sim.shots, 1);
  assert.equal(magazine.remaining, 11);
  step(firingSeconds / 2);
  assert.ok(Math.abs(magazine.recoil - .75) < 1e-9);
  assert.equal(sim.body.velocity.length(), 0);
  assert.equal(sim.body.momentum.length(), 0);
  assert.equal(sim.projectiles.length, 0);
  assert.deepEqual(events, []);
  step(firingSeconds / 2);
  assert.equal(magazine.phase, 'cooling');
  assert.equal(magazine.recoil, 1.5);
  assert.ok(sim.body.velocity.z < 0);
  assert.ok(sim.body.momentum.y > 0);
  assert.deepEqual(events, ['launch']);
  assert.equal(sim.projectiles.length, 1);
  step(1);
  assert.equal(magazine.recoil, 0);
  step(cycleSeconds - exitSeconds - 1);
  assert.deepEqual(events, ['launch', 'hit']);
  assert.ok(sim.ready);
});

test('the locked lead and intercept countdown follow the committed shot through the stroke', () => {
  const sim = exercise();
  const { aim, seconds, spreadM } = sim.gun.solution;
  assert.ok(sim.fire());
  sim.step(1);
  assert.ok(sim.lock);
  assert.ok(sim.gun.solution.aim.equals(aim));
  assert.ok(Math.abs(sim.gun.solution.seconds - (seconds - 1)) < 1e-9);
  sim.target = 1;
  sim.step(.5);
  assert.ok(!sim.gun.solution.aim.equals(aim));
  sim.target = 0;
  sim.step(.525);
  assert.equal(sim.gun.magazine.phase, 'firing');
  assert.ok(sim.lock);
  assert.ok(sim.gun.solution.aim.equals(aim));
  assert.equal(sim.gun.solution.spreadM, spreadM);
  assert.ok(Math.abs(sim.gun.solution.seconds - (seconds - 2.025)) < 1e-9);
  sim.step(.025);
  assert.equal(sim.projectiles.length, 1);
  assert.ok(!sim.gun.solution.aim.equals(aim));
});

test('switching targets during charging and after launch cannot redirect a committed pulse', () => {
  const sim = exercise();
  const direction = sim.gun.direction.clone();
  assert.ok(sim.fire());
  sim.target = 1;
  sim.selected = 1;
  sim.step(exitSeconds);
  assert.ok(sim.projectiles[0].velocity.angleTo(direction) < 1e-7);
  assert.ok(sim.guns[0].direction.equals(direction));
  assert.equal(sim.gun.magazine.loaded, true);
  sim.target = 2;
  sim.step(3);
  assert.deepEqual(sim.drones.map(d => d.health), [2, 3, 3]);
  assert.equal(sim.projectiles.length, 0);
});

test('overlapping shots run separate magazine clocks', () => {
  const sim = exercise();
  assert.ok(sim.fire());
  sim.step(.5);
  sim.selected = 1;
  assert.ok(sim.fire());
  sim.step(exitSeconds);
  assert.equal(sim.projectiles.length, 2);
  sim.step(cycleSeconds - exitSeconds - .5);
  assert.equal(sim.hits, 2);
  assert.equal(sim.ready, false);
  sim.selected = 0;
  assert.equal(sim.ready, true);
});

test('launch removes one pulse from the ship and balances linear and angular momentum', () => {
  const sim = exercise();
  const { body } = sim;
  const initial = body.mass;
  const parcel = (initial - spec.dryMassKg) / (2 * (12 + 960));
  assert.ok(parcel > 0);
  assert.deepEqual(body.position.toArray(), spec.dryComM);
  assert.ok(sim.fire());
  sim.step(chargeSeconds);
  assert.equal(body.mass, initial);
  sim.step(firingSeconds);
  assert.equal(body.mass, initial - parcel);
  const [pulse] = sim.projectiles;
  const momentum = pulse.velocity.clone().multiplyScalar(parcel);
  const orbital = pulse.position.clone().sub(body.position).cross(momentum);
  assert.ok(body.velocity.clone().multiplyScalar(body.mass).add(momentum).length() < 1e-6);
  assert.ok(body.momentum.length() > 0);
  assert.ok(body.momentum.clone().add(orbital).length() < 1e-6);
  sim.step(.5);
  assert.ok(body.position.z < body.com.z);
  assert.ok(body.orientation.w < 1);
});

test('simultaneous departures conserve momentum using the final mass for both impulses', () => {
  const sim = exercise(), {body} = sim;
  const mass = body.mass;
  assert.ok(sim.fire());
  sim.selected = 1;
  assert.ok(sim.fire());
  sim.step(exitSeconds);
  assert.equal(sim.projectiles.length, 2);
  assert.equal(body.mass, mass - 2 * railLimits.massKg);
  const linear = body.velocity.clone().multiplyScalar(body.mass);
  const angular = body.momentum.clone();
  for (const p of sim.projectiles) {
    assert.ok(Math.abs(p.velocity.length() - railLimits.speed) < 1e-8);
    const momentum = p.velocity.clone().multiplyScalar(railLimits.massKg);
    linear.add(momentum);
    angular.add(p.position.clone().sub(body.position).cross(momentum));
  }
  assert.ok(linear.length() < 1e-6);
  assert.ok(angular.length() < 1e-6);
});

test('the animated lead accounts for drift, spin and an earlier exit on the other side', () => {
  const sim = exercise(), {body} = sim;
  body.velocity.set(12, -5, 7);
  body.momentum.set(7e9, 1.2e10, 3e8);
  sim.rangeOffset = 80_000;
  sim.updateAim(1);
  assert.ok(sim.fire());
  sim.step(.18);
  sim.selected = 1;
  const {flightSeconds, spreadM} = sim.gun.solution;
  const direction = sim.gun.direction.clone();
  assert.ok(sim.fire());
  sim.step(exitSeconds);
  const round = sim.projectiles[1];
  const muzzle = body.world(sim.gun.pivot).addScaledVector(direction.applyQuaternion(body.orientation),
    sim.gun.length - sim.gun.magazine.recoil);
  assert.ok(round.position.distanceTo(muzzle) < 1e-7);
  // The first sample on either side is the median of the radial distribution.
  const crossing = round.position.clone().addScaledVector(round.velocity, flightSeconds);
  sim.step(flightSeconds);
  assert.equal(sim.hits, 2);
  assert.ok(Math.abs(crossing.distanceTo(sim.drone.position) - spreadM) < .005);
});

test('incoming markers track a moving hull and apply one impulse at contact', () => {
  const sim = exercise();
  const { body } = sim;
  body.orientation.setFromAxisAngle(new Vector3(0, 1, 0), .4);
  body.velocity.set(0, 1, 0);
  const events = [];
  const notify = (type, value) => events.push([type, value]);
  for (const kind of ['kinetic', 'blast']) {
    const velocity = body.velocity.clone();
    assert.ok(sim.incomingTest(kind, panel, outward));
    assert.equal(sim.incomingTest(kind, panel, outward), false);
    sim.step(.5, notify);
    assert.deepEqual(body.velocity, velocity);
    assert.ok(sim.incoming.position.distanceTo(body.world(panel)) > 0);
    sim.step(.5, notify);
    assert.equal(sim.incoming, null);
    const [event, hit] = events.at(-1);
    assert.equal(event, 'strike');
    assert.equal(hit.kind, kind);
    assert.ok(hit.position.distanceTo(body.world(panel)) < 1e-6);
    const normal = outward.clone().applyQuaternion(body.orientation);
    assert.ok(body.velocity.clone().sub(velocity).dot(normal) < 0);
  }
  assert.equal(sim.strikes, 2);
  assert.equal(events.length, 2);
});

test('pause blocks inputs and freezes live markers, and reset restores the initial exercise', () => {
  const sim = exercise();
  sim.paused = true;
  assert.equal(sim.ready, false);
  assert.equal(sim.fire(), false);
  assert.equal(sim.incomingTest('blast', panel, outward), false);
  sim.paused = false;
  assert.ok(sim.fire());
  assert.ok(sim.incomingTest('blast', panel, outward));
  sim.step(.5);
  sim.paused = true;
  const paused = structuredClone(sim);
  sim.step(5, assert.fail);
  assert.deepEqual(structuredClone(sim), paused);
  sim.paused = false;
  sim.step(3);
  assert.equal(sim.hits, 1);
  assert.equal(sim.strikes, 1);
  sim.target = 1;
  sim.selected = 1;
  sim.predict = false;
  sim.step(1);
  assert.ok(sim.fire());
  sim.paused = true;
  sim.reset();
  assert.deepEqual(sim, exercise());
});

test('a shot without lead can miss and expires exactly once', () => {
  const sim = exercise();
  sim.predict = false;
  sim.step(1);
  assert.ok(sim.fire());
  const events = [];
  sim.step(exitSeconds + railLimits.lifetime, event => events.push(event));
  assert.deepEqual(events, ['launch', 'miss']);
  assert.equal(sim.hits, 0);
  assert.equal(sim.projectiles.length, 0);
});

test('invalid steps do nothing and coarse or fine frames produce the same events', () => {
  for (const frames of [1, 84, 175, 504]) {
    const sim = exercise();
    assert.ok(sim.fire());
    for (const dt of [0, -1, NaN, Infinity]) sim.step(dt, assert.fail);
    assert.equal(sim.time, 0);
    const events = [];
    for (let i = 0; i < frames; i++) sim.step(cycleSeconds / frames, event => events.push(event));
    assert.deepEqual(events, ['launch', 'hit']);
    assert.ok(Math.abs(sim.time - cycleSeconds) < 1e-9);
    assert.equal(sim.drone.health, 2);
    assert.equal(sim.ready, true);
  }
});

test('irregular frames split exactly at launch and the hit stops on the moving practice sphere', () => {
  const sim = exercise();
  let muzzle, contactPoint;
  const notify = (event, data) => {
    if (event === 'launch') {
      assert.ok(Math.abs(sim.time - exitSeconds) < 1e-9);
      muzzle = data.point;
    }
    if (event === 'hit') contactPoint = data.point;
  };
  assert.ok(sim.fire());
  for (let i = 0; i < 150; ++i) sim.step(.017, notify);
  const [round] = sim.projectiles;
  assert.ok(Math.abs(round.age - .5) < 1e-9);
  assert.ok(Math.abs(round.position.distanceTo(muzzle) - 12_500) < 1e-7);
  sim.step(1, notify);
  assert.ok(round.position.equals(contactPoint));
  const reference = exercise();
  reference.step(exitSeconds + round.age);
  assert.ok(Math.abs(reference.drone.position.distanceTo(contactPoint) - reference.drone.radius) < .001);
});

test('an open breach receives no extra impulse or spin', () => {
  const sim = exercise({ strike: () => ({ stage: 'open', parts: 0 }) });
  sim.body.velocity.set(.3, 0, .04);
  const velocity = sim.body.velocity.clone();
  for (const kind of ['kinetic', 'blast']) {
    assert.ok(sim.incomingTest(kind, panel, outward));
    sim.step(1);
    assert.deepEqual(sim.body.velocity, velocity);
    assert.equal(sim.body.momentum.length(), 0);
  }
});

test('the rail controller distinguishes a lost track, expired flight, low confidence and lead off', () => {
  const sim = exercise();
  assert.deepEqual(sim.drones.map(d => d.effectiveM), [152395, 99153, 57125]);
  sim.target = 2;
  sim.autoFire = true;
  sim.rangeOffset = 550_000;
  assert.equal(sim.rangeOffset, 500_000);
  sim.step(2);
  assert.equal(sim.autoHold, 'Lost track');
  assert.equal(sim.gun.solution.tracked, false);
  assert.equal(sim.fire(), false);
  sim.rangeOffset = 210_000;
  sim.step(2);
  assert.equal(sim.gun.solution.tracked, true);
  assert.equal(sim.gun.solution.reachable, false);
  assert.equal(sim.autoHold, 'Out of range');
  assert.equal(sim.fire(), false);
  sim.rangeOffset = 55_000;
  sim.step(2);
  assert.equal(sim.autoHold, 'Low confidence');
  assert.ok(sim.ready);
  assert.ok(sim.gun.solution.chance < railLimits.minChance);
  sim.predict = false;
  sim.rangeOffset = 0;
  sim.step(2);
  assert.equal(sim.autoHold, 'Lead off');
  assert.equal(sim.shots, 0);
  sim.predict = true;
  sim.step(chargeSeconds + 1);
  assert.equal(sim.shots, 1);
});

test('automatic fire respects the charge, selected battery and outstanding shot on a shared track', () => {
  const sim = exercise();
  assert.equal(sim.autoFire, false);
  sim.autoFire = true;
  sim.step(.1);
  assert.equal(sim.gun.magazine.phase, 'charging');
  assert.equal(sim.canSetRange, false);
  sim.rangeOffset = 300;
  assert.equal(sim.rangeOffset, 0);
  sim.selected = 1;
  assert.equal(sim.autoHold, 'Awaiting result');
  sim.step(exitSeconds - .1);
  assert.equal(sim.projectiles.length, 1);
  assert.equal(sim.canSetRange, false);
  sim.rangeOffset = 500;
  assert.equal(sim.rangeOffset, 0);
  sim.paused = true;
  sim.step(20);
  assert.equal(sim.shots, 1);
  sim.paused = false;
  sim.step(15);
  assert.equal(sim.autoHold, 'Disabled');
  assert.equal(sim.shots, 3);
  assert.equal(sim.hits, 3);
  assert.equal(sim.guns[0].magazine.fired, 1);
  assert.equal(sim.guns[1].magazine.fired, 2);
  assert.equal(sim.canSetRange, true);
  sim.reset();
  assert.deepEqual(sim, exercise());
});

test('manual fire inside the practice limit produces real, repeatable misses at low confidence', () => {
  const sim = exercise();
  function replay() {
    sim.reset();
    sim.target = 2;
    sim.rangeOffset = 12_000;
    sim.step(1);
    const events = [];
    for (let shot = 0; shot < 3; ++shot) {
      assert.equal(sim.autoHold, 'Low confidence');
      assert.ok(sim.fire());
      sim.step(exitSeconds, event => events.push(event));
      const [round] = sim.projectiles;
      const start = round.position.clone();
      sim.step(railLimits.lifetime, event => events.push(event));
      assert.ok(round.position.distanceTo(start) <= railLimits.maxM + .01);
      assert.equal(sim.projectiles.length, 0);
    }
    assert.equal(sim.drone.health, 1);
    return events;
  }
  const events = replay();
  assert.deepEqual(events, ['launch', 'hit', 'launch', 'hit', 'launch', 'miss']);
  assert.deepEqual(replay(), events);
});

test('swept contact stops at the end of a partial projectile lifetime', () => {
  const drone = {previous: new Vector3(3, 0, 0), position: new Vector3(), radius:.1};
  const start = new Vector3(-1, 0, 0), end = new Vector3(1, 0, 0);
  assert.ok(contact(start, end, drone));
  assert.equal(contact(start, end, drone, .5), false);
});
