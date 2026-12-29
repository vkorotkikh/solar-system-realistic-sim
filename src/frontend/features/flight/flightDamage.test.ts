/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { damagePresets } from '../../../../backend/shipyard/Martian/assault-carrier/damage.mjs';
import { AU_M, J2000_JD } from '../../../constants';
import { loadFlightView } from './flightView';
import { MarsFlight } from './marsFlight';
import { arsia, scirocco } from './vehicles';

// Empty field isolates drill impulses, torque, propellant loss and steering.
const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3389500, mu: 0 }];
const ship = () => new MarsFlight(J2000_JD, field, scirocco);
const rail = (preset: number) => ({ ...damagePresets[preset], kind: 'rail' as const });

it('applies an off-axis impulse, cuts drive output and weakens steering only on the struck hull', () => {
  const f = ship(), healthy = ship();
  const other = new MarsFlight(J2000_JD, field, arsia);
  expect(other.simulateHit(rail(0))).toBeNull();
  expect(other.damage).toBeUndefined();
  f.demand = healthy.demand = .38;
  expect(f.simulateHit(rail(0))?.exit).toBeTruthy();
  expect(f.velocity.length()).toBeGreaterThan(0);
  expect(f.attitude.omega.length()).toBeGreaterThan(0);
  expect(f.driveLimit).toBe('damage');
  expect(f.gravity).toBeCloseTo(.38 * f.damage!.thrust);
  expect(f.gravity).toBeLessThan(healthy.gravity);
  expect(f.sustainedGravity).toBeLessThan(healthy.sustainedGravity);
  expect(healthy.damage!.history).toHaveLength(0);
  for (const craft of [f, healthy]) {
    craft.nudge(Math.PI / 2, 0);
    craft.advance(.2);
  }
  expect(f.spentDv).toBeLessThan(healthy.spentDv);
  expect(f.rcsPropellant / healthy.rcsPropellant).toBeCloseTo(f.damage!.attitude);
  expect(f.rcsPropellant).toBeLessThan(healthy.rcsPropellant);
});

it('vents propellant while coasting and pressure only as time advances, with no drive heat', () => {
  const f = ship();
  f.simulateHit(rail(1));
  f.simulateHit(rail(2));
  const leak = f.leakKgS;
  expect(leak).toBeGreaterThan(0);
  const before = f.propellant;
  f.advance(0);
  expect(f.propellant).toBe(before);
  expect(f.damage!.pressure).toBe(1);
  f.advance(10);
  expect(f.propellant).toBeCloseTo(before - 10 * leak - f.rcsPropellant, 5);
  expect(f.properties.mass).toBeCloseTo(f.mass, 5);
  expect(f.thermal.jetPower).toBe(0);
  expect(f.damage!.pressure).toBeLessThan(1);
  const left = f.propellant;
  f.repairDamage();
  expect(f.propellant).toBe(left);
  expect(f.leakKgS).toBe(0);
  expect(f.damage!.pressure).toBe(1);
  expect(f.damage!.history).toHaveLength(0);
});

it('splits a fast-forward at depletion, including a terminal coast, without counting vented gas as thrust', () => {
  const f = ship();
  f.simulateHit(rail(1));
  f.steer('manual');
  f.demand = .38;
  const acceleration = f.gravity * scirocco.standardGravity;
  const remaining = f.endurance;
  expect(remaining).toBeLessThan(f.propellant / f.leakKgS);
  f.advance(remaining + 60);
  expect(f.propellant).toBe(0);
  expect(f.demand).toBe(0);
  expect(f.spentDv).toBeCloseTo(remaining * acceleration, 2);
  expect(f.thermal.jetPower).toBe(0);
  f.refillPropellant();
  expect(f.leakKgS).toBeGreaterThan(0);
  f.advance(f.endurance + 5);
  expect(f.propellant).toBe(0);
});

it('binds the drill to the metre frame of the exported GLB, then clears scars and plumes on orbit reset', async () => {
  const url = new URL('../../../../backend/shipyard/Martian/assault-carrier/scirocco.glb', import.meta.url);
  const model = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(url)).buffer, '');
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
  const camera = new PerspectiveCamera(58, 1.6, 1e-10, 20000);
  const view = await loadFlightView(camera, new OrbitControls(camera), scirocco);
  loader.mockRestore();
  const f = ship(), mars = new Group();
  mars.position.set(1.4, -.5, .03);
  view.update(f, mars);
  f.demand = .38;
  f.simulateHit(rail(0));
  f.simulateHit(rail(0));
  const hit = f.simulateHit(rail(1))!;
  f.advance(.1);
  view.update(f, mars, true);
  const overlay = view.root.getObjectByName('Scirocco damage')!;
  const world = overlay.localToWorld(new Vector3(...hit.entry));
  const point = world.sub(mars.position).multiplyScalar(AU_M).sub(f.position)
    .applyQuaternion(f.attitude.orientation.clone().invert()).add(f.properties.com);
  expect(point.distanceTo(new Vector3(...hit.entry))).toBeLessThan(.001);
  const jets = view.root.getObjectByName('Main drive plumes')!;
  expect(jets.children[0].visible).toBe(false);
  expect(jets.children[4].visible).toBe(true);
  expect(overlay.children.length).toBeGreaterThan(0);
  view.update(ship(), mars);
  expect(overlay.children).toHaveLength(0);
  expect(jets.visible).toBe(false);
  view.dispose();
}, 30_000);
