/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Mesh, MeshStandardMaterial, Raycaster, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { acheronJets } from './acheronJets';
import { carrierJets } from './carrierJets';
import { rigHullEffects } from './hullEffects';
import { MarsFlight } from './marsFlight';
import { pavonisJets } from './pavonisJets';
import { jetDiameters, jetSpread } from './rcsPhysics';
import { arsia, ascraeus, kite, pavonis, scirocco } from './vehicles';

it('matches all 36 Scirocco steering exhausts to their exported aperture centres and radii', async () => {
  const bytes = readFileSync(new URL('../../../../backend/shipyard/Martian/assault-carrier/scirocco.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  scene.rotation.x = Math.PI / 2;
  scene.updateMatrixWorld(true);
  const banks = carrierJets();
  expect(banks).toHaveLength(12);
  // Each drive carries a transverse row on each side. Look up both
  // tangents independently of the exhaust layout used by the renderer.
  for (const [x, y] of scirocco.nozzles) {
    const radial = new Vector3(x,y,0).normalize();
    for (const sign of [-1, 1]) {
      const tangent = new Vector3(-sign * radial.y, sign * radial.x, 0);
      const centre = new Vector3(x,y,10.6).addScaledVector(tangent, 12.773);
      const row = banks.find(b => centre.distanceTo(new Vector3(...b.ports[1])) < 1e-5);
      expect(row).toBeDefined();
      expect(new Vector3(...row!.direction, 0).dot(tangent)).toBeCloseTo(1);
      row!.ports.forEach((port, i) => {
        const target = centre.clone().addScaledVector(radial, (i - 1) * 1.9875);
        expect(new Vector3(...port).distanceTo(target)).toBeLessThan(1e-5);
      });
    }
  }
  for (const { ports, direction: [x,y], radius } of banks) {
    const outward = new Vector3(x,y,0);
    const across = new Vector3(-y,x,0);
    expect(ports).toHaveLength(3);
    for (const port of ports) {
      const probe = (fraction: number) => {
        const start = new Vector3(...port).addScaledVector(outward, .1).addScaledVector(across, fraction * radius);
        const [hit] = new Raycaster(start, outward.clone().negate(), 0, .5).intersectObject(scene);
        return hit?.distance;
      };
      if (port[2] < scirocco.lengthM / 2) {
        // Recessed throat, flaring wall, then the octagonal sleeve.
        expect(probe(0)).toBeCloseTo(.35175, 4);
        for (const side of [-1, 1]) {
          expect(probe(side * .95)).toBeCloseTo(.1312, 4);
          expect(probe(side * 1.05)).toBeCloseTo(.1, 4);
        }
        // Probe the plume perimeter out to its rendered length. The
        // diagonal thrust frame spans the gap between adjacent drives.
        for (let i = 0; i < 8; i++) {
          const edge = across.clone().applyAxisAngle(outward, i * Math.PI / 4);
          const start = new Vector3(...port).addScaledVector(outward, .001).addScaledVector(edge, radius);
          const direction = outward.clone().addScaledVector(edge, jetSpread).normalize();
          expect(new Raycaster(start, direction, 0, 2 * radius * jetDiameters).intersectObject(scene)).toHaveLength(0);
        }
        continue;
      }
      // Bow caps stand just proud of their surrounds.
      expect(probe(0)).toBeCloseTo(.1, 4);
      expect(probe(-.95)).toBeCloseTo(.1, 4);
      expect(probe(.95)).toBeCloseTo(.1, 4);
      expect(probe(1.05)).toBeGreaterThan(.12);
    }
  }
});

it.each([
  { name: 'Acheron', file: 'ascraeus.glb', packs: acheronJets },
  { name: 'Pavonis', file: 'pavonis.glb', packs: pavonisJets },
])('fires $name’s steering exhaust from the bells of her modeled packs', async ({ name, file, packs }) => {
  const bytes = readFileSync(new URL('../../../../backend/shipyard/Martian/battlecruiser-precursor/' + file, import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  scene.rotation.x = Math.PI / 2;
  scene.updateMatrixWorld(true);
  const banks = packs();
  expect(banks).toHaveLength(name === 'Acheron' ? 22 : 16);
  for (const { ports, direction: [x,y], radius } of banks) {
    const outward = new Vector3(x,y,0), across = new Vector3(-y,x,0);
    expect(ports).toHaveLength(4);
    for (const port of ports) {
      const probe = (fraction: number) => {
        const start = new Vector3(...port).addScaledVector(outward, 1).addScaledVector(across, fraction * radius);
        const [hit] = new Raycaster(start, outward.clone().negate(), 0, 6).intersectObject(scene);
        return hit && hit.distance - 1;
      };
      // The throat lies 22 cm inside the lip and fills nine tenths of the bell.
      for (const side of [-.85, 0, .85]) expect(Math.abs(probe(side)! - .22)).toBeLessThan(.045); // The bow of Pavonis tapers.
      for (const side of [-.95, .95]) expect(probe(side)).toBeGreaterThan(.27);
    }
  }
});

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
  const update = rigHullEffects(scene, vehicle);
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
  update(fast);
  fast.nudge(Math.PI / 36, 0, 0);
  fast.advance(60, update.observe);
  expect(fast.rcsPropellant).toBeGreaterThan(0);
  update(fast);
  expect(lit().length).toBeGreaterThanOrEqual(2);
  fast.advance(60, update.observe);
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
