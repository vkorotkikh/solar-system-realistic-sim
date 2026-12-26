import { describe, expect, it } from 'vitest';
import { WHEEL_LAYOUT, allocateThrusters, thrusterEffects, thrusterOutput } from '../control/actuators';
import { controlHardwareFor } from '../control/controlHardware';
import type { Vec3 } from '../physics/vec';
import { everyPart, placeParts } from './assembly';
import { BUS_DRY_SHARE } from './bus';
import { drawPlan } from './drawPlan';
import { capsuleVolumeM3, massBudgetKg } from './kit';
import { hasRingModule, ringModuleFittedOut } from './ringModule';
import { spacecraftModelById } from './spacecraftCatalog';
import {
  detachedParts, envelopeM, massProperties, partHalfExtentM, partMassesKg, spacecraftProperties,
  type Part, type SpacecraftModel
} from './spacecraftModel';

const model = spacecraftModelById('xmm-newton');
const plain = model.distant!;
const [tube, module] = plain.parts;
/** The parts the module added: everything the plain model did not have. */
const added: Part[] = (() => {
  const before = new Set(everyPart(plain));
  return everyPart(model).filter((part) => !before.has(part));
})();
const sum = (values: Iterable<number>): number => [...values].reduce((total, value) => total + value, 0);
/** How far a point is from the line the light travels along. */
const fromAxis = (point: readonly number[]): number => Math.hypot(point[1] - module.centreM[1], point[2] - module.centreM[2]);

describe('XMM-Newton\'s service module built as a ring round the light path', () => {
  it('fills the cylinder the module filled, weighs what it weighed, and leaves the other parts as they were', () => {
    expect(hasRingModule(plain)).toBe(true);
    const was = envelopeM(plain);
    envelopeM(model).forEach((length, axis) => expect(length).toBeCloseTo(was[axis], 6));
    const masses = partMassesKg(model);
    expect(sum(masses.values())).toBeCloseTo(3_800, 6);
    expect(sum(added.map((part) => masses.get(part)!))).toBeCloseTo(partMassesKg(plain).get(module)!, 6);
    for (const part of plain.parts) {
      if (part === module) expect(model.parts).not.toContain(part);
      else expect(masses.get(part)).toBeCloseTo(partMassesKg(plain).get(part)!, 9);
    }
    expect(model.parts[0]).toBe(tube);
    expect(detachedParts(model)).toEqual([]);
    expect(model.assumptions).toMatch(/Inside the service module, .* representative layout round the telescope's light path/);
    expect(plain.id).toBe('xmm-newton-distant');
    expect(plain.distant).toBeUndefined();
  });

  it('closes with one blanket the size of the module, which can be left off, over two ring decks', () => {
    const skins = added.filter((part) => part.skin);
    expect(skins).toHaveLength(1);
    const [skin] = skins;
    if (skin.shape !== 'cylinder') throw new Error('The blanket is a cylinder');
    expect([skin.label, skin.axis, skin.radiusM, skin.lengthM, skin.hollow, skin.openEnded]).toEqual(['service module blanket', 'x', 2, 1.5, true, true]);
    expect(skin.centreM).toEqual(module.centreM);
    expect(added.filter((part) => / ring deck$/.test(part.label)).map((part) => part.areaFactor)).toEqual([0, 0]);
  });

  it('keeps the light path clear of all but the mirrors: three modules of nested shells inside the tube\'s radius', () => {
    if (tube.shape !== 'cylinder') throw new Error('The telescope tube is a cylinder');
    const mirrors = added.filter((part) => /^mirror module \d$/.test(part.label));
    expect(mirrors).toHaveLength(3);
    for (const mirror of mirrors) {
      if (mirror.shape !== 'cylinder') throw new Error('A mirror module is a cylinder');
      expect(fromAxis(mirror.centreM) + mirror.radiusM).toBeLessThan(tube.radiusM);
      expect(added.filter((part) => part.label === `${mirror.label} inner shells`)).toHaveLength(2);
    }
    // A third of a turn apart, and not touching.
    const gaps = [[0, 1], [1, 2], [2, 0]].map(([a, b]) => Math.hypot(...mirrors[a].centreM.map((value, k) => value - mirrors[b].centreM[k])));
    gaps.forEach((gap) => {
      expect(gap).toBeCloseTo(gaps[0], 9);
      if (mirrors[0].shape === 'cylinder') expect(gap).toBeGreaterThan(2 * mirrors[0].radiusM);
    });
    // Everything else the ring holds is outside the tube's radius.
    const placed = placeParts(model);
    for (const part of placed) {
      if (!added.includes(part.source) || /mirror|light path wall|blanket|ring deck|propellant line/.test(part.source.label)) continue;
      const half = partHalfExtentM(part.shape);
      const nearest = Math.hypot(
        Math.max(0, Math.abs(part.centreM[1] - module.centreM[1]) - half[1]), Math.max(0, Math.abs(part.centreM[2] - module.centreM[2]) - half[2])
      );
      expect(`${part.source.label}: ${nearest >= tube.radiusM}`).toBe(`${part.source.label}: true`);
    }
  });

  it('carries the hydrazine of a launch mass in four tanks on the diagonals of the ring', () => {
    const tanks = added.filter((part) => /^hydrazine tank \d$/.test(part.label));
    expect(tanks).toHaveLength(4);
    let volume = 0;
    for (const part of tanks) {
      const radius = partHalfExtentM(part)[1];
      volume += capsuleVolumeM3(radius, 2 * radius);
      expect(fromAxis([0, part.centreM[1], part.centreM[2]])).toBeGreaterThan(1 + radius);
      expect(fromAxis([0, part.centreM[1], part.centreM[2]])).toBeLessThan(2 - radius);
      expect(Math.abs(part.centreM[1] - module.centreM[1])).toBeCloseTo(Math.abs(part.centreM[2] - module.centreM[2]), 9);
    }
    // A tenth of the 3,800 kg at launch, nine tenths full.
    expect(volume * 0.9 * 1_004).toBeCloseTo(380, 6);
  });

  it('weighs each mirror module at the published 500 kg, and shares what is left of the module by subsystem', () => {
    const masses = partMassesKg(model);
    for (const index of [1, 2, 3]) {
      const shells = added.filter((part) => part.label.startsWith(`mirror module ${index}`));
      expect(shells).toHaveLength(3);
      expect(sum(shells.map((part) => masses.get(part)!))).toBeCloseTo(500, 9);
    }
    // The plain model states the module's mass: the mirrors, the hydrazine and 700 kg of structure and systems.
    const moduleKg = partMassesKg(plain).get(module)!;
    expect(moduleKg).toBe(2_580);
    const budget = massBudgetKg(new Map(added.map((part) => [part, masses.get(part)!])));
    expect(budget.propulsion).toBeCloseTo(BUS_DRY_SHARE.propulsion * 700 + 380, 6);
    expect(budget.payload).toBeCloseTo(BUS_DRY_SHARE.payload * 700 + 1_500, 6);
    expect(budget.thermal).toBeCloseTo(BUS_DRY_SHARE.thermal * 700, 6);
    expect(budget.other).toBe(0);
    // Without a published mass the mirrors share the payload's with its boxes, and a module too light for them is refused.
    const unweighed = ringModuleFittedOut(plain);
    expect(massBudgetKg(partMassesKg(unweighed)).payload).toBeCloseTo(BUS_DRY_SHARE.payload * (2_580 - 380), 6);
    expect(() => ringModuleFittedOut(plain, { mirrorModuleKg: 800 })).toThrow(/cannot hold its mirrors and its propellant/);
  });

  it('spins four wheels in the ring about the axes the control physics gives four wheels', () => {
    const hardware = controlHardwareFor(model)!;
    const axes = WHEEL_LAYOUT.pyramid();
    model.fittings!.wheels.forEach((wheel, index) => {
      wheel.axis.forEach((value, k) => expect(value).toBeCloseTo(axes[index][k], 12));
      expect(fromAxis(wheel.positionM)).toBeGreaterThan(1.2);
      expect(fromAxis(wheel.positionM)).toBeLessThan(1.8);
    });
    if (hardware.momentum?.kind !== 'wheels') throw new Error('XMM-Newton turns on wheels');
    expect(hardware.momentum.count).toBe(4);
    hardware.momentum.axes!.forEach((axis, index) => axis.forEach((value, k) => expect(value).toBeCloseTo(axes[index][k], 12)));
  });

  it('turns about any axis on twelve thrusters at its rim without pushing itself, none firing along Y', () => {
    const hardware = controlHardwareFor(model)!;
    const jets = model.fittings!.thrusters;
    expect(jets).toHaveLength(12);
    expect(jets.filter((jet) => Math.abs(jet.exhaust[0]) === 1)).toHaveLength(8);
    expect(jets.filter((jet) => Math.abs(jet.exhaust[2]) === 1)).toHaveLength(4);
    expect(jets.every((jet) => jet.exhaust[1] === 0 && jet.role === 'attitude' && jet.thrustN === undefined)).toBe(true);
    for (const jet of jets) {
      expect(fromAxis(jet.positionM)).toBeLessThanOrEqual(2);
      expect(fromAxis(jet.positionM)).toBeGreaterThan(1.85);
      expect(Math.abs(jet.positionM[0] - module.centreM[0])).toBeLessThanOrEqual(0.75 + 1e-9);
    }
    // The hardware table rates them: nothing is published here, so ten newtons each for a body of this mass.
    expect(hardware.thrusters).toHaveLength(12);
    hardware.thrusters.forEach((thruster, index) => {
      expect(thruster.positionM).toEqual(jets[index].positionM);
      expect(thruster.thrustN).toBe(10);
    });
    const effects = thrusterEffects(hardware.thrusters, massProperties(model).centreOfMassM);
    const largest = Math.max(...effects.torque.map((torque) => Math.hypot(...torque)));
    for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]] as Vec3[]) {
      const wanted: Vec3 = [axis[0] * largest * 0.05, axis[1] * largest * 0.05, axis[2] * largest * 0.05];
      const levels = allocateThrusters([], effects, { force: null, torque: wanted, allowed: () => true, armM: 5 });
      const force: Vec3 = [0, 0, 0];
      const torque: Vec3 = [0, 0, 0];
      thrusterOutput(force, torque, effects, levels);
      torque.forEach((value, k) => expect(Math.abs(value - wanted[k])).toBeLessThan(0.01 * largest * 0.05));
      expect(Math.hypot(...force)).toBeLessThan(1e-4 * hardware.thrusters[0].thrustN);
    }
  });

  it('balances and presents itself much as the plain module did, but turns more easily about its line of sight', () => {
    const was = massProperties(plain);
    const now = massProperties(model);
    expect(Math.hypot(...now.centreOfMassM.map((value, k) => value - was.centreOfMassM[k]))).toBeLessThan(0.12);
    [1, 2].forEach((axis) => expect(Math.abs(now.inertiaKgM2[axis] / was.inertiaKgM2[axis] - 1)).toBeLessThan(0.03));
    // About the line of sight it turns more easily: the mirrors are 1,500 kg inside the light path, not spread over the module's 2 m.
    expect(now.inertiaKgM2[0] / was.inertiaKgM2[0]).toBeGreaterThan(0.75);
    expect(now.inertiaKgM2[0] / was.inertiaKgM2[0]).toBeLessThan(0.82);
    expect(Math.abs(spacecraftProperties(model).dragAreaM2 / spacecraftProperties(plain).dragAreaM2 - 1)).toBeLessThan(0.005);
    expect(Math.abs(spacecraftProperties(model).srpAreaM2 / spacecraftProperties(plain).srpAreaM2 - 1)).toBeLessThan(0.005);
  });

  it('stays within what a spacecraft up close may cost to draw, and refuses what is not such a module', () => {
    const plan = drawPlan(model);
    expect(plan.triangleCount).toBeLessThan(9_500);
    expect(plan.pieceCount).toBeLessThanOrEqual(34);
    expect(everyPart(model).length).toBeLessThan(260);
    const other: SpacecraftModel = spacecraftModelById('chandra').distant!;
    expect(hasRingModule(other)).toBe(false);
    expect(() => ringModuleFittedOut(other)).toThrow(/only a plain service module/);
    expect(hasRingModule(model)).toBe(false);
  });
});
