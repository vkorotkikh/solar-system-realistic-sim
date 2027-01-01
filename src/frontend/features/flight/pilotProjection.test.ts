import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { AU_M, J2000_JD } from '../../../constants';
import { MarsFlight } from './marsFlight';
import { pilotLookPose } from './pilotLookPose';
import { pilotDirections, projectPilotCue } from './pilotProjection';

const bounds = { width: 800, height: 600, left: 20, top: 20, right: 780, bottom: 580 };
const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 4.28284e13 };

it('matches the scene in CSS pixels through roll, zoom and a shifted projection', () => {
  const camera = new PerspectiveCamera(90, 4 / 3);
  const ray = new Vector3(1, 0, -2);
  const projected = projectPilotCue(ray, camera, bounds)!;
  expect(projected.kind).toBe('visible');
  expect(projected.x).toBeCloseTo(550);
  expect(projected.y).toBeCloseTo(300);
  camera.rotateZ(Math.PI / 2);
  const rolled = projectPilotCue(ray, camera, bounds)!;
  expect(rolled.x).toBeCloseTo(400);
  expect(rolled.y).toBeCloseTo(450);
  expect(rolled.angle).toBeCloseTo(Math.PI / 2);
  expect(rolled.degrees).toBeCloseTo(26.565);

  camera.zoom = 1.25;
  camera.filmOffset = 2;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const ndc = ray.clone().project(camera);
  const cue = projectPilotCue(ray, camera, bounds)!;
  expect(cue.x).toBeCloseTo((1 + ndc.x) * 400);
  expect(cue.y).toBeCloseTo((1 - ndc.y) * 300);
});

it('keeps the same edge bearing across the eye plane and into the rear hemisphere', () => {
  const camera = new PerspectiveCamera(90, 4 / 3);
  for (const z of [-1, 0, 1]) {
    const cue = projectPilotCue(new Vector3(2, 1, z), camera, bounds)!;
    expect(cue.kind).toBe('edge');
    expect(cue.x).toBeCloseTo(780);
    expect(cue.y).toBeCloseTo(110);
    expect(cue.angle).toBeCloseTo(Math.atan2(-1, 2));
    expect(Math.sign(cue.degrees - 90)).toBe(z);
  }
  const inset = { ...bounds, bottom: 450 };
  const cue = projectPilotCue(new Vector3(-1, -2, 1), camera, inset)!;
  expect(cue.x).toBeCloseTo(325);
  expect(cue.y).toBeCloseTo(450);
  expect(projectPilotCue(new Vector3(0, 0, 1), camera, bounds)).toMatchObject({ kind: 'aft', degrees: 180 });
  expect(projectPilotCue(new Vector3(.008, 0, 1), camera, bounds)?.kind).toBe('aft');
  expect(projectPilotCue(new Vector3(.009, 0, 1), camera, bounds)?.kind).toBe('edge');
});

it('omits undefined bearings and invalid viewports', () => {
  const camera = new PerspectiveCamera();
  const ray = new Vector3(0, 0, -1);
  for (const x of [0, NaN, Infinity]) {
    expect(projectPilotCue(new Vector3(x, 0, 0), camera, bounds)).toBeNull();
    expect(projectPilotCue(ray, camera, { ...bounds, width: x })).toBeNull();
  }
  expect(projectPilotCue(ray, camera, { ...bounds, top: 590 })).toBeNull();
  camera.quaternion.set(0, 0, 0, 0);
  expect(projectPilotCue(ray, camera, bounds)).toBeNull();
  camera.quaternion.identity();
  camera.projectionMatrix.elements[0] = NaN;
  expect(projectPilotCue(ray, camera, bounds)).toBeNull();
});

it('hides invalid velocity, aim and eye-to-body vectors independently', () => {
  const f = new MarsFlight(J2000_JD, () => [mars]);
  const camera = new PerspectiveCamera();
  f.velocity.x = Infinity;
  const directions = pilotDirections(f, camera, mars.centre);
  expect(directions.velocity).toBeNull();
  expect(directions.aim).toEqual(f.bow);
  expect(directions.body).toBeNull();
  f.aim.set(0, 0, 0);
  expect(pilotDirections(f, camera, mars.centre).aim).toBeNull();
});

it('tracks the bow separately from a queued turn when looking right and aft on a rolled ship', () => {
  const f = new MarsFlight(J2000_JD, () => [mars]);
  const camera = new PerspectiveCamera(90, 4 / 3);
  const hull = f.attitude.orientation;
  hull.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2));
  f.nudge(-Math.PI / 2, 0); // Queue a right turn while paused.

  pilotLookPose(camera.quaternion, hull, Math.PI / 2, 0);
  const side = projectPilotCue(f.bow, camera, bounds)!;
  expect(side.kind).toBe('edge');
  expect(side.x).toBeCloseTo(bounds.left);
  expect(side.y).toBeCloseTo(300);
  expect(side.degrees).toBeCloseTo(90);
  expect(projectPilotCue(f.aim, camera, bounds)!.degrees).toBeCloseTo(0);

  pilotLookPose(camera.quaternion, hull, Math.PI, 0);
  expect(projectPilotCue(f.bow, camera, bounds)?.kind).toBe('aft');
  expect(projectPilotCue(f.aim, camera, bounds)!.x).toBeCloseTo(bounds.left);
});

it('keeps the physical bow and motion centered while a paused roll changes the next yaw axis', () => {
  const f = new MarsFlight(J2000_JD, () => [mars]);
  const camera = new PerspectiveCamera(90, 4 / 3);
  camera.quaternion.copy(f.attitude.orientation).multiply(new Quaternion(0, 1, 0, 0));
  camera.position.copy(f.position).divideScalar(AU_M);
  const step = Math.PI / 36;
  for (let i = 0; i < 18; i++) f.nudge(0, 0, step); // E
  const queued = pilotDirections(f, camera, mars.centre);
  expect(projectPilotCue(queued.aim!, camera, bounds)!.degrees).toBeCloseTo(0);
  f.nudge(-step, 0); // D
  const directions = pilotDirections(f, camera, mars.centre);
  const aim = projectPilotCue(directions.aim!, camera, bounds)!;
  expect(aim.x).toBeCloseTo(400);
  expect(aim.y).toBeCloseTo(300 + 300 * Math.tan(step));
  expect(aim.degrees).toBeCloseTo(5);
  expect(projectPilotCue(directions.velocity!, camera, bounds)!.degrees).toBeCloseTo(0);
  expect(projectPilotCue(directions.body!, camera, bounds)!.x).toBeCloseTo(bounds.left);
  expect(f.elapsed).toBe(0);
});

it('retains the moving body after takeover, measures from the eye and clears all cues on impact', () => {
  const earth = { name: 'Earth', centre: new Vector3(-2 * AU_M, .53 * AU_M, 0),
    velocity: new Vector3(34_000, 0, 0), radius: 6_378_000, mu: 3.986e14 };
  const f = new MarsFlight(J2000_JD, () => [mars, earth]);
  f.startNavigation('Earth');
  f.stopNavigation();
  const camera = new PerspectiveCamera();
  const origin = new Vector3(1.42, -.52, .03);
  camera.position.copy(origin).addScaledVector(earth.centre, 1 / AU_M);
  camera.position.z += 7_000_000 / AU_M;
  f.velocity.copy(earth.velocity);
  expect(pilotDirections(f, camera, origin).velocity).toBeNull();
  f.velocity.y = .1;
  expect(pilotDirections(f, camera, origin).velocity).toBeNull();
  f.velocity.y = 0;
  f.velocity.z = 10;
  const directions = pilotDirections(f, camera, origin);
  expect(directions.body!.distanceTo(new Vector3(0, 0, -1))).toBeLessThan(1e-12);
  expect(projectPilotCue(directions.velocity!, camera, bounds)?.kind).toBe('aft');
  expect(f.velocity.x).toBe(34_000);
  f.startNavigation('Mars');
  expect(pilotDirections(f, camera, origin).velocity!.x).toBeGreaterThan(.99);

  // A cached hazard can name a different body from the active destination.
  const stale = { ...earth, centre: earth.centre.clone().setY(0), velocity: new Vector3() };
  const aim = f.aim.clone();
  const hazard = pilotDirections(f, camera, origin, stale);
  expect(hazard.body).toEqual(directions.body);
  expect(hazard.velocity).toEqual(directions.velocity);
  expect(hazard.aim!.distanceTo(aim)).toBeLessThan(1e-12);
  expect(f.pilot?.target.name).toBe('Mars');
  expect(f.aim).toEqual(aim);
  f.impact = 'Earth';
  expect(pilotDirections(f, camera, origin)).toEqual({ velocity: null, aim: null, body: null });
});

it('keeps a moving contact aligned with the eye and relative velocity aligned with the COM through roll and reversal', () => {
  const f = new MarsFlight(J2000_JD, () => [mars]);
  const contact = { name: 'Traffic', centre: f.position.clone(), velocity: new Vector3(0, 3000, 0), radius: 10 };
  f.position.z += 1_500;
  f.velocity.copy(contact.velocity).setZ(-50);
  const camera = new PerspectiveCamera(90, 4 / 3);
  const origin = new Vector3(1.42, -.52, .03);
  camera.position.copy(origin).addScaledVector(f.position, 1 / AU_M);
  camera.position.x += 25 / AU_M; // The eye is 25 m to the right of the COM.
  camera.rotateZ(Math.PI / 2);
  const { body, velocity } = pilotDirections(f, camera, origin, contact);
  const cue = projectPilotCue(body!, camera, bounds)!;
  expect(cue.x).toBeCloseTo(400);
  expect(cue.y).toBeCloseTo(295);
  expect(projectPilotCue(velocity!, camera, bounds)?.degrees).toBeCloseTo(0);

  camera.rotateY(Math.PI);
  const behind = projectPilotCue(body!, camera, bounds)!;
  expect(behind.kind).toBe('edge');
  expect(behind.y).toBeCloseTo(bounds.top);
  expect(projectPilotCue(velocity!, camera, bounds)?.kind).toBe('aft');
  expect(f.velocity.toArray()).toEqual([0, 3000, -50]);
  expect(contact.velocity.toArray()).toEqual([0, 3000, 0]);
});
