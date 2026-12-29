/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Vector3, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, expect, it } from 'vitest';
import type { DamageShot } from '../../../../backend/shipyard/Martian/assault-carrier/damage.mjs';
import { J2000_JD } from '../../../constants';
import { MarsFlight } from './marsFlight';
import { DROPSHIP_MASS_KG, DROPSHIP_STATIONS, scirocco } from './vehicles';

const field = () => [{ name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 0 }];
let hull: Object3D;
beforeAll(async () => {
  const url = new URL('../../../../backend/shipyard/Martian/assault-carrier/scirocco.glb', import.meta.url);
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync(url)).buffer, '');
  hull = scene.getObjectByName('Scirocco')!;
});

function carrier() {
  const flight = new MarsFlight(J2000_JD, field, scirocco);
  flight.steer('manual');
  flight.damage!.setHull(hull);
  return flight;
}

// Broadside below the launch guides. With no boat this ray passes through empty space.
function broadside(index: number, energy = 1): DamageShot {
  return { kind: 'rail', origin: [60, -44, DROPSHIP_STATIONS[index]], direction: [-1, 0, 0], energy };
}

function hitUntil(f: MarsFlight, index: number, status: 'disabled' | 'destroyed') {
  for (let i = 0; i < 6 && f.dropDamage(index) !== status; i++) {
    const hit = f.simulateHit(broadside(index));
    expect(hit?.parts.map(part => part.id)).toContain('dropship' + (index + 1));
  }
  expect(f.dropDamage(index)).toBe(status);
}

function stern(f: MarsFlight) {
  return f.position.clone().sub(f.properties.com.clone().applyQuaternion(f.attitude.orientation));
}

it('locks only the struck berth, shedding its mass on destruction and restoring it on repair', () => {
  const f = carrier();
  const { dryMassKg } = f;
  expect(f.canLaunchDrop(1)).toBe(true);
  hitUntil(f, 1, 'disabled');
  f.advance(120); // Let the attitude jets settle the impulse before testing individual berths.
  expect(f.dryMassKg).toBe(dryMassKg);
  expect(f.canLaunchDrop(0)).toBe(true);
  expect(f.canLaunchDrop(1)).toBe(false);
  expect(f.launchDrop(1)).toMatch(/disabled/);
  const datum = stern(f), { properties } = f;
  hitUntil(f, 1, 'destroyed');
  expect(f.dryMassKg).toBe(dryMassKg - DROPSHIP_MASS_KG);
  expect(f.properties.mass).toBeCloseTo(f.mass, 5);
  expect(f.properties.inertia).not.toEqual(properties.inertia);
  expect(stern(f).distanceTo(datum)).toBeLessThan(1e-8);
  expect(f.simulateHit(broadside(1))).toBeNull();
  f.advance(120);
  expect(f.canLaunchDrop(0)).toBe(true);
  expect(f.dropSafe).toBe(true);
  expect(f.canLaunchDrop(1)).toBe(false);
  expect(f.launchDrop(1)).toMatch(/destroyed/);
  expect(f.dropships.every(boat => !boat)).toBe(true);
  expect(f.driveLocked).toBe(false);

  f.damage!.setHull(null);
  expect(f.launchDrop(1)).toMatch(/destroyed/);
  const beforeRepair = stern(f), fuel = f.propellant;
  f.repairDamage();
  expect(stern(f).distanceTo(beforeRepair)).toBeLessThan(1e-8);
  expect(f.propellant).toBe(fuel);
  expect(f.dryMassKg).toBe(dryMassKg);
  expect(f.dropDamage(1)).toBeUndefined();
  expect(f.canLaunchDrop(1)).toBe(true);
  expect(f.launchDrop(1)).toBeUndefined();
});

it('keeps the launched boat absent through repair while replacing a destroyed neighbour', () => {
  const f = carrier();
  hitUntil(f, 2, 'destroyed');
  f.simulateHit(broadside(0, .25));
  f.advance(120);
  expect(f.dropDamage(0)).toBe('damaged');
  expect(f.canLaunchDrop(0)).toBe(true);
  expect(f.launchDrop(0)).toBeUndefined();
  const boat = f.dropships[0];
  expect(f.dryMassKg).toBe(scirocco.dryMassKg - 2 * DROPSHIP_MASS_KG);
  f.repairDamage();
  expect(f.dropships[0]).toBe(boat);
  expect(f.dropDamage(0)).toBeUndefined();
  expect(f.dryMassKg).toBe(scirocco.dryMassKg - DROPSHIP_MASS_KG);
  expect(f.canLaunchDrop(2)).toBe(false); // Separation still in progress.
  f.advance(60);
  expect(f.canLaunchDrop(0)).toBe(false);
  expect(f.launchDrop(0)).toMatch(/already/);
  expect(f.simulateHit(broadside(0))).toBeNull();
  expect(f.canLaunchDrop(2)).toBe(true);
  expect(f.simulateHit(broadside(2))).toBeTruthy();
});

it('closes the launch interlock when blast damage leaves no serviceable boat', () => {
  const f = carrier();
  for (const index of [1, 0, 2]) {
    const hit = f.simulateHit({ ...broadside(index), kind: 'blast' });
    expect(hit?.parts.some(part => part.kind === 'dropship')).toBe(true);
    f.advance(180);
  }
  expect(f.dropSafe).toBe(false);
  expect(f.dropships.every((_, i) => !f.canLaunchDrop(i))).toBe(true);
  f.repairDamage();
  expect(f.dropSafe).toBe(true);
  expect(f.dropships.every((_, i) => f.canLaunchDrop(i))).toBe(true);
  expect(f.dryMassKg).toBe(scirocco.dryMassKg);
});

it('remembers a launch before the model loads and restores all berths on orbit reset', () => {
  const f = new MarsFlight(J2000_JD, field, scirocco);
  expect(f.launchDrop(0)).toBeUndefined();
  f.damage!.setHull(hull);
  f.advance(60);
  expect(f.damage!.canLaunch(0)).toBe(false);
  expect(f.simulateHit(broadside(0))).toBeNull();
  const reset = carrier();
  expect(reset.canLaunchDrop(0)).toBe(true);
  expect(reset.simulateHit(broadside(0))).toBeTruthy();
  expect(new MarsFlight(J2000_JD, field).canLaunchDrop(0)).toBe(false);
  expect(reset.canLaunchDrop(-1)).toBe(false);
});
