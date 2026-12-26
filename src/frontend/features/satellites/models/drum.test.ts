import { describe, expect, it } from 'vitest';
import { controlHardwareFor } from '../control/controlHardware';
import { everyPart, placeParts } from './assembly';
import { BUS_DRY_SHARE } from './bus';
import { drawPlan } from './drawPlan';
import { DRUM_PROPELLANT_SHARE, drumFittedOut, hasDrumBody } from './drum';
import { capsuleVolumeM3, massBudgetKg } from './kit';
import { box, cylinder } from './partBuilders';
import { spacecraftModelById } from './spacecraftCatalog';
import {
  detachedParts, envelopeM, massProperties, partHalfExtentM, partMassesKg, spacecraftProperties,
  type Part, type SpacecraftModel
} from './spacecraftModel';

function spinner(parts: Part[], fields: Partial<SpacecraftModel> = {}): SpacecraftModel {
  return {
    id: 'spinner', name: 'spinning craft', kind: 'weather', massKg: 1_000, massBasis: 'representative', sources: [],
    assumptions: 'A test drum.', attitude: 'spin', spinPeriodS: 0.6, cd: 2.2, cr: 1.3, parts, joints: [], ...fields
  };
}

/** The parts the drum added: everything the plain model did not have. */
const drumParts = (model: SpacecraftModel): Part[] => {
  const before = new Set(everyPart(model.distant!));
  return everyPart(model).filter((part) => !before.has(part));
};
const sum = (values: Iterable<number>): number => [...values].reduce((total, value) => total + value, 0);

const DRUMS = ['fengyun-2', 'dsp', 'meteosat-second-generation'] as const;

describe('a spinning drum built out', () => {
  const body = cylinder('drum with body-mounted cells', 'solar-cell', 'z', [0.1, -0.2, 0.3], 2.4, 1.5);
  const mast = cylinder('antenna mast', 'bare-metal', 'z', [0.1, -0.2, -1.4], 1.0, 0.3);
  const before = spinner([body, mast]);
  const after = drumFittedOut(before);

  it('fills the cylinder the drum filled, weighs what it weighed, and leaves the other parts as they were', () => {
    const was = envelopeM(before);
    envelopeM(after).forEach((length, axis) => expect(length).toBeCloseTo(was[axis], 9));
    const masses = partMassesKg(after);
    expect(sum(masses.values())).toBeCloseTo(1_000, 6);
    expect(masses.get(mast)).toBeCloseTo(partMassesKg(before).get(mast)!, 9);
    expect(sum(drumParts(after).map((part) => masses.get(part)!))).toBeCloseTo(partMassesKg(before).get(body)!, 6);
    expect(after.parts).toContain(mast);
    expect(after.parts).not.toContain(body);
    expect(detachedParts(after)).toEqual([]);
    expect(after.assumptions).toMatch(/^A test drum\. Inside the drum, .* usual layout for a spinning satellite/);
    expect(after.distant).toEqual({ ...before, id: 'spinner-distant' });
  });

  it('closes with one skin of cells the size of the drum, which can be left off', () => {
    const skins = after.parts.filter((part) => part.skin);
    expect(skins).toHaveLength(1);
    const [skin] = skins;
    expect(skin.label).toBe('drum skin with body-mounted cells');
    expect(skin.surface).toBe('solar-cell');
    if (skin.shape !== 'cylinder') throw new Error('The skin is a cylinder');
    expect([skin.axis, skin.radiusM, skin.lengthM, skin.hollow, skin.openEnded]).toEqual(['z', 1.5, 2.4, true, true]);
    expect(skin.centreM).toEqual(body.centreM);
    // Everything else the drum added is behind the skin and screens nothing more.
    for (const part of drumParts(after)) {
      if (part !== skin && !/thruster/.test(part.label)) expect(`${part.label}: ${part.areaFactor}`).toBe(`${part.label}: 0`);
    }
  });

  it('stays balanced about its spin axis: the centre of mass on it, and no product of inertia with it', () => {
    const was = massProperties(before);
    const now = massProperties(after);
    expect(now.centreOfMassM[0]).toBeCloseTo(was.centreOfMassM[0], 9);
    expect(now.centreOfMassM[1]).toBeCloseTo(was.centreOfMassM[1], 9);
    // Along the axis the tanks and the platform are at the drum's middle, with boxes on both faces.
    expect(Math.abs(now.centreOfMassM[2] - was.centreOfMassM[2])).toBeLessThan(0.02 * body.lengthM);
    const [ixx, , izz, , ixz, iyz] = now.inertiaKgM2;
    expect(Math.abs(ixz)).toBeLessThan(1e-6 * ixx);
    expect(Math.abs(iyz)).toBeLessThan(1e-6 * ixx);
    // The mass is out by the rim, where a spinner carries it: it turns harder about its axis than a solid cylinder.
    expect(izz).toBeGreaterThan(was.inertiaKgM2[2]);
  });

  it('carries hydrazine in four tanks through the platform, close round the tube, with room for 8 % of the mass', () => {
    const tanks = after.parts.filter((part) => /^hydrazine tank \d$/.test(part.label));
    expect(tanks).toHaveLength(4);
    const masses = partMassesKg(after);
    let volume = 0;
    for (const part of tanks) {
      expect(part.centreM[2]).toBeCloseTo(body.centreM[2], 9);
      const radius = partHalfExtentM(part)[0];
      volume += capsuleVolumeM3(radius, 2 * radius);
      expect(masses.get(part)).toBe(masses.get(tanks[0]));
    }
    expect(volume * 0.9 * 1_004).toBeCloseTo(80, 6);
    // Opposite one another in pairs.
    for (const [a, b] of [[0, 2], [1, 3]]) {
      expect(tanks[a].centreM[0] + tanks[b].centreM[0]).toBeCloseTo(2 * body.centreM[0], 9);
      expect(tanks[a].centreM[1] + tanks[b].centreM[1]).toBeCloseTo(2 * body.centreM[1], 9);
    }
  });

  it('shares its mass by subsystem, with propellant worth 5 % of the spacecraft in the propulsion', () => {
    const drumKg = partMassesKg(before).get(body)!;
    const propellantKg = DRUM_PROPELLANT_SHARE * 1_000;
    const budget = massBudgetKg(new Map(drumParts(after).map((part) => [part, partMassesKg(after).get(part)!])));
    expect(budget.propulsion).toBeCloseTo(BUS_DRY_SHARE.propulsion * (drumKg - propellantKg) + propellantKg, 6);
    expect(budget.power).toBeCloseTo(BUS_DRY_SHARE.power * (drumKg - propellantKg), 6);
    expect(budget.payload).toBeCloseTo(BUS_DRY_SHARE.payload * (drumKg - propellantKg), 6);
    // No thermal part is drawn in a drum: its share is carried in the structure.
    expect(budget.thermal).toBe(0);
    expect(budget.structure).toBeCloseTo((BUS_DRY_SHARE.structure + BUS_DRY_SHARE.thermal) * (drumKg - propellantKg), 6);
    expect(budget.other).toBe(0);
  });

  it('sets its electronics on both faces of the platform, each box with its like opposite it', () => {
    const boxes = drumParts(after).filter((part) => part.shape === 'box' && / [12]$/.test(part.label) && !/sensor/.test(part.label));
    expect(boxes).toHaveLength(16);
    const masses = partMassesKg(after);
    for (const first of boxes.filter((part) => / 1$/.test(part.label))) {
      const second = boxes.find((part) => part.label === first.label.replace(/ 1$/, ' 2'))!;
      expect(second.group).toBe(first.group);
      expect(masses.get(second)).toBeCloseTo(masses.get(first)!, 9);
      expect(first.centreM[0] + second.centreM[0]).toBeCloseTo(2 * body.centreM[0], 9);
      expect(first.centreM[1] + second.centreM[1]).toBeCloseTo(2 * body.centreM[1], 9);
      expect(second.centreM[2]).toBeCloseTo(first.centreM[2], 9);
    }
    const above = boxes.filter((part) => part.centreM[2] > body.centreM[2]);
    expect(above).toHaveLength(8);
    // A weather satellite's radiometer is in the tube.
    expect(after.parts.some((part) => part.label === 'radiometer telescope')).toBe(true);
    expect(drumFittedOut(spinner([body, mast], { kind: 'observatory' })).parts.some((part) => part.label === 'radiometer telescope')).toBe(false);
  });

  it('draws six thrusters inside the cylinder, two out through the rim and four along the axis, and steers with none', () => {
    const placed = placeParts(after);
    const bells = placed.filter((part) => / bell$/.test(part.source.label));
    expect(bells.map((part) => part.source.label).sort()).toEqual([
      'axial thruster, +Z end, +Y side bell', 'axial thruster, +Z end, -Y side bell', 'axial thruster, -Z end, +Y side bell',
      'axial thruster, -Z end, -Y side bell', 'radial thruster, +Y rim bell', 'radial thruster, -Y rim bell'
    ]);
    for (const part of placed.filter((one) => /thruster/.test(one.source.label))) {
      const half = partHalfExtentM(part.shape);
      const dx = Math.abs(part.centreM[0] - body.centreM[0]) + half[0];
      const dy = Math.abs(part.centreM[1] - body.centreM[1]) + half[1];
      expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(part.centreM[2] - body.centreM[2]) + half[2]).toBeLessThanOrEqual(1.2);
    }
    // A spinner holds itself by spinning: the control physics gives it no hardware, and the drum no fittings.
    expect(after.fittings).toBeUndefined();
    expect(controlHardwareFor(after)).toBeNull();
  });

  it('refuses what is not a plain drum turning about Z', () => {
    expect(hasDrumBody(before)).toBe(true);
    expect(hasDrumBody(spinner([body], { attitude: 'nadir' }))).toBe(false);
    expect(hasDrumBody(spinner([cylinder('drum', 'solar-cell', 'x', [0, 0, 0], 2, 1)]))).toBe(false);
    expect(hasDrumBody(spinner([cylinder('body', 'solar-cell', 'z', [0, 0, 0], 2, 1)]))).toBe(false);
    expect(hasDrumBody(spinner([box('drum', 'solar-cell', [0, 0, 0], [1, 1, 1])]))).toBe(false);
    expect(() => drumFittedOut(spinner([body], { attitude: 'nadir' }))).toThrow(/only a plain drum/);
  });
});

describe('the drums of the catalogue', () => {
  it.each(DRUMS)('%s keeps its size and mass, and stays balanced about its spin axis', (id) => {
    const model = spacecraftModelById(id);
    const plain = model.distant!;
    expect(hasDrumBody(plain)).toBe(true);
    const was = envelopeM(plain);
    envelopeM(model).forEach((length, axis) => expect(length).toBeCloseTo(was[axis], 6));
    expect(sum(partMassesKg(model).values())).toBeCloseTo(plain.massKg, 6);
    expect(detachedParts(model)).toEqual([]);
    const now = massProperties(model);
    const before = massProperties(plain);
    expect(Math.hypot(now.centreOfMassM[0] - before.centreOfMassM[0], now.centreOfMassM[1] - before.centreOfMassM[1])).toBeLessThan(1e-6);
    expect(Math.abs(now.centreOfMassM[2] - before.centreOfMassM[2])).toBeLessThan(0.01);
    expect(Math.abs(now.inertiaKgM2[4])).toBeLessThan(1e-6 * now.inertiaKgM2[0]);
    expect(Math.abs(now.inertiaKgM2[5])).toBeLessThan(1e-6 * now.inertiaKgM2[0]);
    [0, 1, 2].forEach((axis) => {
      expect(now.inertiaKgM2[axis] / before.inertiaKgM2[axis]).toBeGreaterThan(0.9);
      expect(now.inertiaKgM2[axis] / before.inertiaKgM2[axis]).toBeLessThan(1.2);
    });
    expect(controlHardwareFor(model)).toBeNull();
  });

  it.each(DRUMS)('%s presents to the flow what its plain drum presented, within 0.5 %%', (id) => {
    const model = spacecraftModelById(id);
    expect(Math.abs(spacecraftProperties(model).dragAreaM2 / spacecraftProperties(model.distant!).dragAreaM2 - 1)).toBeLessThan(0.005);
  });

  it('catch the light the plain drums caught, but for the stack that hides behind Meteosat\'s drum seen end on', () => {
    const change = (id: string): number => {
      const model = spacecraftModelById(id);
      return spacecraftProperties(model).srpAreaM2 / spacecraftProperties(model.distant!).srpAreaM2 - 1;
    };
    expect(Math.abs(change('fengyun-2'))).toBeLessThan(0.005);
    expect(Math.abs(change('dsp'))).toBeLessThan(0.005);
    // The plain sum counted the antenna stack and the nozzle again where the drum's end already covered them.
    expect(change('meteosat-second-generation')).toBeGreaterThan(-0.12);
    expect(change('meteosat-second-generation')).toBeLessThan(-0.09);
  });

  it.each(DRUMS)('%s stays within what a spacecraft up close may cost to draw', (id) => {
    const model = spacecraftModelById(id);
    const plan = drawPlan(model);
    expect(plan.triangleCount).toBeLessThan(5_000);
    expect(plan.pieceCount).toBeLessThanOrEqual(14);
    expect(everyPart(model).length).toBeLessThan(80);
  });
});
