/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Mesh, MeshStandardMaterial, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { createPlumeMaterial } from './driveGlare';
import { rigHullEffects } from './hullEffects';
import { MarsFlight } from './marsFlight';
import { arsia, ascraeus, kite, pavonis, scirocco } from './vehicles';

it.each([
  { vehicle: arsia, file: 'battlecruiser-heavy-v3/models/battlecruiser-heavy-v3.glb' },
  { vehicle: pavonis, file: 'battlecruiser-precursor/pavonis.glb' },
  { vehicle: ascraeus, file: 'battlecruiser-precursor/ascraeus.glb' },
  { vehicle: scirocco, file: 'assault-carrier/scirocco.glb' },
  { vehicle: kite, file: 'battlecruiser-heavy-v3/models/kite-corvette.glb' },
])('$vehicle.name balances steering exhaust for both directions of pitch, yaw and roll', async ({ vehicle, file }) => {
  const bytes = readFileSync(new URL('../../../../backend/shipyard/Martian/' + file, import.meta.url));
  const loader = new GLTFLoader().register(() => ({
    name: 'skip-images', loadMaterial: async () => new MeshStandardMaterial(),
  }));
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  // Restore the +Z bow body frame used by the attitude controller.
  scene.rotation.x = Math.PI / 2;
  const update = rigHullEffects(scene, createPlumeMaterial(), vehicle);
  const banks = scene.getObjectsByProperty('name', 'Steering exhaust')
    .filter((o): o is Mesh<BufferGeometry, ShaderMaterial> => o instanceof Mesh && o.material instanceof ShaderMaterial);
  const lit = () => banks.filter(bank => bank.visible);
  const field = () => [{ name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3_389_500 }];
  const idle = new MarsFlight(2451545, field, vehicle);
  expect(lit()).toHaveLength(0);
  update(idle);
  expect(lit()).toHaveLength(0);

  const turns = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, -1, 1]];
  for (const [yaw, pitch, roll] of turns) for (const sign of [-1, 1]) {
    const flight = new MarsFlight(2451545, field, vehicle);
    const step = sign * Math.PI / 36;
    flight.nudge(yaw * step, pitch * step, roll * step);
    flight.advance(.1);
    update(flight);
    expect(flight.nozzleThrust).toBe(0);
    expect(flight.attitude.rcsFlow).toBeGreaterThan(0);
    const firing = lit();
    expect(firing.length).toBeGreaterThanOrEqual(2);

    // Local -Y is exhaust. Reconstruct the opposite force at each physical
    // exit and verify the rendered couple turns the ship in the commanded sense.
    scene.updateMatrixWorld(true);
    const net = new Vector3(), moment = new Vector3();
    for (const jet of firing) {
      expect(jet.material.uniforms.power.value).toBeGreaterThan(0);
      const force = new Vector3(0, 1, 0).transformDirection(jet.matrixWorld);
      net.addScaledVector(force, jet.scale.y ** 2);
      const arm = new Vector3().setFromMatrixPosition(jet.matrixWorld);
      moment.addScaledVector(arm.cross(force), jet.scale.y ** 2);
    }
    // Allow tiny steering corrections below the plume visibility threshold.
    expect(net.length()).toBeLessThan(.001);
    expect(moment.distanceTo(flight.attitude.torque.clone().divideScalar(vehicle.rcs.jetN))).toBeLessThan(.2);
    expect(moment.normalize().dot(flight.attitude.torque.clone().normalize())).toBeGreaterThan(.99);

    // A stale torque sample must never keep the jets lit on impact or when dry.
    if (sign < 0) flight.impact = 'Mars';
    else flight.propellant = 0;
    update(flight);
    expect(lit()).toHaveLength(0);
  }

  // A 5° turn can start and finish between frames at 3,600×.
  const fast = new MarsFlight(2451545, field, vehicle);
  fast.nudge(Math.PI / 36, 0, 0);
  fast.advance(60);
  expect(fast.rcsPropellant).toBeGreaterThan(0);
  update(fast);
  expect(lit().length).toBeGreaterThanOrEqual(2);
  fast.advance(60);
  update(fast);
  expect(lit()).toHaveLength(0);

  // Automatic pointing must use the same banks, including the reverse
  // impulse to stop at the new heading after the initial slew.
  const auto = new MarsFlight(2451545, field, vehicle);
  auto.steer('normal');
  auto.advance(.5);
  update(auto);
  const starting = lit();
  expect(starting.length).toBeGreaterThanOrEqual(2);
  const first = auto.attitude.torque.clone();
  for (let i = 0; i < 240 && auto.attitude.torque.dot(first) >= 0; i++) auto.advance(.5);
  expect(auto.attitude.torque.dot(first)).toBeLessThan(0);
  update(auto);
  expect(lit().filter(jet => !starting.includes(jet)).length).toBeGreaterThanOrEqual(2);
});
