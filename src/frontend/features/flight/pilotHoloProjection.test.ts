import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../constants';
import type { CourseReference } from './courseTypes';
import { MarsFlight } from './marsFlight';
import { projectPilotHolo } from './pilotHoloProjection';
import { pilotLookPose } from './pilotLookPose';
import { pilotDirections, projectPilotCue } from './pilotProjection';

const x = new Vector3(1, 0, 0), y = new Vector3(0, 1, 0), z = new Vector3(0, 0, 1);

function cockpit() {
  const mars = { name: 'Mars', centre: new Vector3(), velocity: new Vector3(), radius: 3_389_500, mu: 4.28284e13 };
  const earth = { name: 'Earth', centre: new Vector3(1e11, 0, 0), velocity: new Vector3(34_000, 0, 0),
    radius: 6_378_000, mu: 3.986e14 };
  const f = new MarsFlight(J2000_JD, () => [mars, earth]);
  const camera = new PerspectiveCamera();
  camera.up.copy(z);
  camera.quaternion.copy(f.attitude.orientation).multiply(new Quaternion(0, 1, 0, 0));
  const project = (reference: CourseReference = mars) => projectPilotHolo(f, camera, reference);
  return { f, camera, earth, project };
}

function expectDirection(actual: Vector3 | null, expected: Vector3) {
  expect(actual?.distanceTo(expected)).toBeLessThan(1e-9);
}

it('keeps the actual bow aligned with the eye and travel during a queued reversal', () => {
  const { f, project } = cockpit();
  f.nudge(Math.PI, 0);
  expect(f.aim.dot(f.bow)).toBeCloseTo(-1);
  const { attitude, sight, travel } = project();
  expectDirection(z.clone().applyQuaternion(attitude), sight);
  expectDirection(travel, sight);
  expectDirection(sight, new Vector3(0, 0, -1));
});

it('reports actual stern roll even when the camera rolls too, and hides the scale in free look', () => {
  const { f, camera, project } = cockpit();
  const initial = f.attitude.orientation.clone();
  f.nudge(0, 0, Math.PI / 2);
  expect(project().sternRoll).toBeCloseTo(0);
  for (const roll of [Math.PI / 2, -.33, 2.6]) {
    const hull = f.attitude.orientation.copy(initial).multiply(new Quaternion().setFromAxisAngle(z, roll));
    pilotLookPose(camera.quaternion, hull, 0, 0);
    expect(project().sternRoll).toBeCloseTo(roll);
    for (const yaw of [Math.PI / 2, Math.PI]) {
      pilotLookPose(camera.quaternion, hull, yaw, 0);
      expect(project().sternRoll).toBeNull();
    }
  }
});

it('projects pitch, yaw and roll in the hull frame while inertial travel stays fixed', () => {
  const { f, project } = cockpit();
  const initial = f.attitude.orientation.clone();
  const { attitude, sight } = project();
  function turn(axis: Vector3, angle: number) {
    f.attitude.orientation.copy(initial).multiply(new Quaternion().setFromAxisAngle(axis, angle));
    f.bow.copy(z).applyQuaternion(f.attitude.orientation);
    const frame = project();
    expectDirection(frame.travel, sight);
    return frame.attitude;
  }
  const side = x.clone().applyQuaternion(attitude);
  const dorsal = y.clone().applyQuaternion(attitude);
  expectDirection(z.clone().applyQuaternion(turn(x, -Math.PI / 2)), dorsal);
  expectDirection(z.clone().applyQuaternion(turn(y, Math.PI / 2)), side);
  const roll = turn(z, Math.PI / 2);
  expectDirection(x.clone().applyQuaternion(roll), dorsal);
  expectDirection(z.clone().applyQuaternion(roll), sight);
  expectDirection(z.clone().applyQuaternion(turn(y, Math.PI)), sight.clone().negate());
});

it('rotates the hull and flight path together under free look without changing the flight or camera', () => {
  const { f, camera, project } = cockpit();
  const centered = project();
  camera.rotateY(Math.PI / 2);
  const pose = () => [camera.quaternion, f.attitude.orientation, f.bow, f.velocity, f.position].map(v => v.toArray());
  const before = pose();
  const { attitude, sight, travel } = project();
  const right = x.clone().negate().applyQuaternion(centered.attitude);
  expectDirection(z.clone().applyQuaternion(attitude), right);
  expectDirection(travel, right);
  expectDirection(sight, centered.sight);
  expect(pose()).toEqual(before);
});

it('matches the HUD velocity bearing through a rolled braking flip and free look', () => {
  const { f, camera, earth, project } = cockpit();
  const bounds = { width: 600, height: 600, left: 20, top: 20, right: 580, bottom: 580 };
  const initial = f.attitude.orientation.clone();
  f.velocity.copy(earth.velocity).addScaledVector(f.bow, 60);
  for (const [turn, yaw, pitch] of [
    [0, .18, -.12], [Math.PI / 2, 0, 0], [Math.PI, 0, 0], [Math.PI, Math.PI, .2],
  ]) {
    const hull = f.attitude.orientation.copy(initial)
      .multiply(new Quaternion().setFromAxisAngle(y, turn))
      .multiply(new Quaternion().setFromAxisAngle(z, .73));
    f.bow.copy(z).applyQuaternion(hull);
    pilotLookPose(camera.quaternion, hull, yaw, pitch);
    const { velocity } = pilotDirections(f, camera, new Vector3(), earth);
    const cue = projectPilotCue(velocity!, camera, bounds)!;
    // The visor rolls with the seat. Project its cue into the level exterior camera.
    const angle = cue.degrees * Math.PI / 180;
    const ray = new Vector3(Math.sin(angle) * Math.cos(cue.angle),
      -Math.sin(angle) * Math.sin(cue.angle), -Math.cos(angle)).applyQuaternion(camera.quaternion);
    const exterior = new PerspectiveCamera();
    exterior.up.copy(z);
    exterior.lookAt(camera.getWorldDirection(new Vector3()));
    expectDirection(project(earth).travel, ray.applyQuaternion(exterior.quaternion.invert()));
  }
});

it('keeps the bow centered at both ecliptic poles without disturbing the seated camera', () => {
  const { f, camera, project } = cockpit();
  for (const pitch of [0, Math.PI]) {
    f.attitude.orientation.setFromAxisAngle(x, pitch);
    pilotLookPose(camera.quaternion, f.attitude.orientation, 0, 0);
    const original = camera.quaternion.clone();
    const { attitude, sight } = project();
    expectDirection(z.clone().applyQuaternion(attitude), new Vector3(0, 0, -1));
    expectDirection(sight, new Vector3(0, 0, -1));
    expect(camera.quaternion.toArray()).toEqual(original.toArray());
  }
});

it('retains the Aft view roll when a near-polar bow still has a bearing', () => {
  const { f, camera, project } = cockpit();
  // At this small tilt toward +X, the dorsal axis lies to the left in Aft view.
  f.attitude.orientation.setFromAxisAngle(y, 5e-7);
  pilotLookPose(camera.quaternion, f.attitude.orientation, 0, 0);
  expect(project().sternRoll).toBeCloseTo(-Math.PI / 2, 8);
});

it('keeps the same momentum and radial directions under a shared translation and velocity offset', () => {
  const { f, camera, earth, project } = cockpit();
  f.position.copy(earth.centre).add(new Vector3(7_000_000, -30_000, 100_000));
  f.velocity.copy(earth.velocity).add(new Vector3(-12, 3, 5));
  const before = project(earth);
  const shift = new Vector3(-1e11, 2e10, 3e9);
  const boost = new Vector3(15_000, -8000, 2300);
  for (const position of [f.position, earth.centre]) position.add(shift);
  for (const velocity of [f.velocity, earth.velocity]) velocity.add(boost);
  camera.position.set(2, -3, 4);
  const after = project(earth);
  expectDirection(after.travel, before.travel!);
  expectDirection(after.up, before.up!);
});

it('uses the live named body for both radial up and relative motion, falling back to a traffic contact', () => {
  const { f, earth, project } = cockpit();
  f.startNavigation('Mars');
  f.position.copy(earth.centre).addScaledVector(f.bow, 1e7);
  f.velocity.copy(earth.velocity).addScaledVector(f.bow, -50);
  const stale = { ...earth, centre: new Vector3(), velocity: new Vector3() };
  for (const reference of [stale, { ...earth, name: 'Traffic' }]) {
    const { sight, up, travel } = project(reference);
    expectDirection(up, sight);
    expectDirection(travel, sight.clone().negate());
  }
});

it('omits undefined directions independently and suppresses travel on impact', () => {
  const { f, earth, project } = cockpit();
  f.velocity.copy(earth.velocity);
  for (const speed of [0, .1, NaN, Infinity]) {
    f.velocity.y = speed;
    const frame = project(earth);
    expect(frame.travel).toBeNull();
    expect(frame.up?.length()).toBeCloseTo(1);
  }
  f.velocity.y = .11;
  f.position.copy(earth.centre);
  for (const offset of [0, NaN, Infinity]) {
    f.position.y = offset;
    const frame = project(earth);
    expect(frame.up).toBeNull();
    expect(frame.travel?.length()).toBeCloseTo(1);
  }
  f.position.y = 1e7;
  f.impact = 'Earth';
  expect(project(earth).travel).toBeNull();
});

it.each(['hull', 'camera'])('falls back to a finite centered view for an invalid %s', source => {
  const { f, camera, project } = cockpit();
  const q = source === 'hull' ? f.attitude.orientation : camera.quaternion;
  for (const value of [0, NaN, Infinity]) {
    q.set(0, 0, 0, value);
    const { attitude, sight, up, travel } = project();
    expect(attitude.length()).toBeCloseTo(1);
    expectDirection(z.clone().applyQuaternion(attitude), sight);
    expect(up).toBeNull();
    expect(travel).toBeNull();
  }
});
