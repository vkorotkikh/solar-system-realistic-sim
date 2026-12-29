import { describe, expect, it } from 'vitest';
import { placeParts } from './assembly';
import { box, cylinder, sphere, truss } from './partBuilders';
import { shadedAreaM2 } from './shading';
import { allSpacecraftModels, spacecraftModelById } from './spacecraftCatalog';
import {
  ballisticCoefficientKgM2, dragAreaM2, projectedAreaM2, shadowAreaM2, spacecraftProperties, type Part, type SpacecraftModel
} from './spacecraftModel';

function craft(parts: Part[]): SpacecraftModel {
  return {
    id: 'shaded', name: 'shaded craft', kind: 'generic', massKg: 100, massBasis: 'representative', sources: [],
    assumptions: 'a test body', attitude: 'nadir', cd: 2.2, cr: 1.3, parts, joints: []
  };
}

const unit = (x: number, y: number, z: number): [number, number, number] => {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
};
const DIRECTIONS = [unit(1, 0, 0), unit(0, 1, 0), unit(0, 0, 1), unit(1, 1, 0), unit(1, 2, 3), unit(0.3, -0.2, 0.93), unit(-1, 0.001, 0.4)];
const shadow = (parts: Part[], direction: readonly [number, number, number]) => shadedAreaM2(placeParts(craft(parts)), direction);

describe('the shadow of parts that hide one another', () => {
  it('gives a part alone its own shadow, whatever its shape and however it is seen', () => {
    const alone: Part[] = [
      box('brick', 'dark', [0.3, -1, 2], [2, 3, 4]),
      box('wing', 'solar-cell', [0, 0, 0], [35, 12, 0.02]),
      cylinder('tank', 'dark', 'x', [1, 1, 1], 4, 1),
      cylinder('cone', 'dark', 'z', [0, 0, 0], 2, 1, { endRadiusM: 0.4 }),
      sphere('ball', 'dark', [0, 2, 0], 0.7),
      truss('girder', 'y', [0, 0, 0], 12, [2, 2], 2)
    ];
    for (const part of alone) {
      for (const direction of DIRECTIONS) {
        const own = projectedAreaM2(craft([part]), direction);
        expect(Math.abs(shadow([part], direction) - own)).toBeLessThan(1e-4 * Math.max(own, 1));
      }
    }
  });

  it('counts a part behind another once, and parts side by side each', () => {
    const front = box('front', 'dark', [3, 0, 0], [1, 2, 3]);
    const behind = box('behind', 'dark', [-3, 0, 0], [1, 2, 3]);
    expect(shadow([front, behind], [1, 0, 0])).toBeCloseTo(6, 4);
    expect(shadow([front, behind], [-1, 0, 0])).toBeCloseTo(6, 4);
    expect(shadow([front, behind], [0, 1, 0])).toBeCloseTo(6, 4);
    // Half hidden: the half that shows is added.
    const offset = box('offset', 'dark', [-3, 1, 0], [1, 2, 3]);
    expect(shadow([front, offset], [1, 0, 0])).toBeCloseTo(9, 2);
    // A smaller part in front of a larger one adds nothing, wherever it sits on it.
    const small = box('small', 'dark', [3, 0.31, -0.77], [0.2, 0.4, 0.5]);
    expect(shadow([behind, small], [1, 0, 0])).toBeCloseTo(6, 4);
  });

  it('lets a lattice stop only what its members stop, and nothing where a solid part stands behind it', () => {
    const girder = truss('girder', 'y', [0, 0, 0], 12, [2, 2], 2);
    const members = projectedAreaM2(craft([girder]), [1, 0, 0]);
    expect(members).toBeLessThan(0.5 * 12 * 2);
    const plate = box('plate', 'dark', [-4, 0, 0], [0.1, 12, 2]);
    expect(shadow([girder, plate], [1, 0, 0])).toBeCloseTo(24, 3);
    // Two lattices in line are two screens: less than their sum, more than one.
    const second = truss('second girder', 'y', [5, 0, 0], 12, [2, 2], 2);
    const both = shadow([girder, second], [1, 0, 0]);
    expect(both).toBeGreaterThan(1.5 * members);
    expect(both).toBeLessThan(2 * members);
    expect(both).toBeCloseTo(24 * (1 - (1 - members / 24) ** 2), 2);
  });

  it('heeds a part\'s area factor: nothing for a part marked as hidden, a share for a mesh', () => {
    const hidden = box('hidden', 'dark', [0, 0, 0], [1, 2, 3], { areaFactor: 0 });
    expect(shadow([hidden], [1, 0, 0])).toBe(0);
    const mesh = box('mesh', 'dark', [0, 0, 0], [0.1, 2, 3], { areaFactor: 0.5 });
    expect(shadow([mesh], [1, 0, 0])).toBeCloseTo(3, 4);
    const another = box('another mesh', 'dark', [2, 0, 0], [0.1, 2, 3], { areaFactor: 0.5 });
    expect(shadow([mesh, another], [1, 0, 0])).toBeCloseTo(4.5, 4);
  });

  it('never exceeds the plain sum of the parts\' own shadows, for any model', () => {
    for (const model of allSpacecraftModels()) {
      for (const direction of DIRECTIONS.slice(0, 5)) {
        const sum = projectedAreaM2(model, direction);
        // The grid measures a lone part to a part in ten thousand.
        expect(`${model.id}: ${shadowAreaM2(model, direction) <= sum * (1 + 1e-4) + 1e-9}`).toBe(`${model.id}: true`);
      }
    }
  });

  it('finds the station\'s modules and truss hiding one another end-on and along the truss', () => {
    const iss = spacecraftModelById('iss');
    // Along the truss the wings stand edge-on in a row and the segments are in line.
    expect(shadowAreaM2(iss, [0, 1, 0]) / projectedAreaM2(iss, [0, 1, 0])).toBeLessThan(0.4);
    // From ahead the wings are face-on and side by side: most of the plain sum is real.
    expect(shadowAreaM2(iss, [1, 0, 0]) / projectedAreaM2(iss, [1, 0, 0])).toBeGreaterThan(0.7);
    expect(shadowAreaM2(iss, [1, 0, 0]) / projectedAreaM2(iss, [1, 0, 0])).toBeLessThan(0.9);
  });

  it('gives the station a drag area near 1,900 m² and a ballistic coefficient near 100 kg/m²', () => {
    const iss = spacecraftModelById('iss');
    expect(dragAreaM2(iss)).toBeGreaterThan(1_750);
    expect(dragAreaM2(iss)).toBeLessThan(2_050);
    const ballistic = ballisticCoefficientKgM2(spacecraftProperties(iss));
    expect(ballistic).toBeGreaterThan(90);
    expect(ballistic).toBeLessThan(110);
  });

  it('works a model\'s areas out once', () => {
    const iss = spacecraftModelById('iss');
    expect(spacecraftProperties(iss)).toBe(spacecraftProperties(iss));
    expect(Object.isFrozen(spacecraftProperties(iss))).toBe(true);
  });
});
