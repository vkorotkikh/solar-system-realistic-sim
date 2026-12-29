import { describe, expect, it } from 'vitest';
import { articulate, bodyAssemblies, driveList, everyPart, placeParts, rotate, type PlacedPart } from '../assembly';
import { drawPlan } from '../drawPlan';
import { spacecraftModelById } from '../spacecraftCatalog';
import {
  ballisticCoefficientKgM2, detachedParts, envelopeM, massProperties, partMassesKg, spacecraftProperties,
  type Assembly, type SpacecraftModel
} from '../spacecraftModel';

const unit = (x: number, y: number, z: number): [number, number, number] => {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
};
const SUNS = [unit(1, 0, 0), unit(0.3, -0.5, -0.81), unit(-0.45, 0.8, 0.25), unit(0.1, 0.2, 1), unit(-0.7, -0.1, -0.7), unit(0, 1, 0.02)];
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function find(model: SpacecraftModel, label: string): Assembly {
  const search = (assemblies: readonly Assembly[]): Assembly | undefined => {
    for (const assembly of assemblies) {
      if (assembly.label === label) return assembly;
      const below = assembly.children && search(assembly.children);
      if (below) return below;
    }
    return undefined;
  };
  const found = search(bodyAssemblies(model));
  if (!found) throw new Error(`${model.id} has no assembly called ${label}`);
  return found;
}

/** Mass of an assembly with everything it carries, kg. */
function massOf(model: SpacecraftModel, label: string): number {
  const masses = partMassesKg(model);
  const sum = (assembly: Assembly): number => assembly.parts.reduce((total, part) => total + (masses.get(part) ?? 0), 0)
    + (assembly.children ?? []).reduce((total, child) => total + sum(child), 0);
  return sum(find(model, label));
}

/** How far the parts whose label matches reach along a body axis, m. */
function span(placed: readonly PlacedPart[], pattern: RegExp, axis: 0 | 1 | 2): number {
  let min = Infinity;
  let max = -Infinity;
  for (const part of placed) {
    if (!pattern.test(part.source.label)) continue;
    // The half-length of the part along the axis, from its own shape turned into the body frame.
    const shape = part.shape;
    const half: [number, number, number] = shape.shape === 'box' ? [shape.sizeM[0] / 2, shape.sizeM[1] / 2, shape.sizeM[2] / 2]
      : shape.shape === 'sphere' ? [shape.radiusM, shape.radiusM, shape.radiusM]
        : shape.shape === 'dish' ? [shape.radiusM, shape.radiusM, shape.radiusM]
          : shape.shape === 'truss' ? [shape.lengthM / 2, shape.lengthM / 2, shape.lengthM / 2]
            : [
              shape.axis === 'x' ? shape.lengthM / 2 : Math.max(shape.radiusM, shape.endRadiusM ?? 0),
              shape.axis === 'y' ? shape.lengthM / 2 : Math.max(shape.radiusM, shape.endRadiusM ?? 0),
              shape.axis === 'z' ? shape.lengthM / 2 : Math.max(shape.radiusM, shape.endRadiusM ?? 0)
            ];
    const row = [part.rotation[axis * 3], part.rotation[axis * 3 + 1], part.rotation[axis * 3 + 2]];
    const reach = Math.abs(row[0]) * half[0] + Math.abs(row[1]) * half[1] + Math.abs(row[2]) * half[2];
    min = Math.min(min, part.centreM[axis] - reach);
    max = Math.max(max, part.centreM[axis] + reach);
  }
  return max - min;
}

/** The way each matching flat part faces: its own +Z in the body frame. */
function faces(placed: readonly PlacedPart[], pattern: RegExp): [number, number, number][] {
  return placed.filter((part) => pattern.test(part.source.label)).map((part) => rotate(part.rotation, [0, 0, 1]));
}

const total = (model: SpacecraftModel) => [...partMassesKg(model).values()].reduce((sum, mass) => sum + mass, 0);

/** What drawing a model costs. Pinned so that a change is seen; README and docs quote these figures. */
function cost(model: SpacecraftModel): { parts: number; drives: number; pieces: number; triangles: number } {
  const plan = drawPlan(model);
  return { parts: everyPart(model).length, drives: plan.driveCount, pieces: plan.pieceCount, triangles: plan.triangleCount };
}

describe('the three stations', () => {
  it.each(['iss', 'mir', 'tiangong'])('%s is whole: no part hangs loose, every kilogram is placed, its sources are named', (id) => {
    const model = spacecraftModelById(id);
    expect(model.kind).toBe('station');
    expect(detachedParts(model).map((part) => part.label)).toEqual([]);
    expect(total(model)).toBeCloseTo(model.massKg, 6);
    expect(model.sources.length).toBeGreaterThan(5);
    // Each state of the drives is a finite number, and none is left out.
    const states = articulate([], model, { sunBody: SUNS[1], flowBody: [7.66, 0, 0], deployment: 0.4 });
    expect(states).toHaveLength(driveList(model).length);
    for (const state of states) expect(Number.isFinite(state)).toBe(true);
  });
});

describe('International Space Station', () => {
  const iss = spacecraftModelById('iss');
  const deployed = placeParts(iss);

  it('measures what NASA gives: 109 m end to end, 73 m over the arrays, 67 m of modules', () => {
    const [x, y, z] = envelopeM(iss);
    expect(y).toBeCloseTo(109, 1);
    expect(z).toBeCloseTo(73, 1);
    expect(x).toBeCloseTo(67, 0);
  });

  it('carries each module and vehicle at its published mass, and 419,725 kg in all', () => {
    expect(iss.massKg).toBe(419_725);
    expect(massOf(iss, 'Zarya')).toBeCloseTo(24_968, 6);
    expect(massOf(iss, 'Zvezda')).toBeCloseTo(24_604, 6);
    expect(massOf(iss, 'Quest')).toBeCloseTo(9_923, 6);
    expect(massOf(iss, 'Poisk')).toBeCloseTo(3_670, 6);
    expect(massOf(iss, 'Rassvet')).toBeCloseTo(5_075, 6);
    expect(massOf(iss, 'Prichal')).toBeCloseTo(3_890, 6);
    expect(massOf(iss, 'BEAM')).toBeCloseTo(1_413, 6);
    expect(massOf(iss, 'Canadarm2')).toBeCloseTo(1_800, 6);
    // Four control moment gyros of about 272 kg on the Z1 truss.
    const gyros = everyPart(iss).filter((part) => part.label === 'control moment gyro');
    expect(gyros.map((part) => part.massKg)).toEqual([272, 272, 272, 272]);
  });

  it('has eight wings on two alpha joints, each wing on a beta joint with a roll-out array in front', () => {
    const drives = driveList(iss);
    expect(drives).toHaveLength(32);
    const alpha = drives.filter((drive) => / alpha joint$/.test(drive.label));
    expect(alpha.map((drive) => drive.children?.length)).toEqual([4, 4]);
    const wings = drives.filter((drive) => /^[SP][46] (upper|lower) wing$/.test(drive.label));
    expect(wings).toHaveLength(8);
    for (const wing of wings) expect(wing.drive).toEqual({ kind: 'sun', axis: 'x', normal: 'z' });
    expect(drives.filter((drive) => drive.label === 'roll-out array blanket')).toHaveLength(8);
    // Each wing: two blankets of cells 4.6 m wide down a 31.8 m mast, 35 m from the truss centre line to the tip.
    const cells = everyPart(iss).filter((part) => /^S4 upper wing blanket$/.test(part.label))
      .reduce((sum, part) => sum + (part.shape === 'box' ? part.sizeM[0] * part.sizeM[1] : 0), 0);
    expect(cells).toBeGreaterThan(285);
    expect(cells).toBeLessThan(295);
    // Published: 19 m by 6 m.
    expect(span(deployed, /^roll-out array/, 2) / 2).toBeGreaterThan(18);
  });

  it('turns all eight wings square to the Sun with its two joints, wherever the Sun is', () => {
    for (const sun of SUNS) {
      const placed = placeParts(iss, articulate([], iss, { sunBody: sun }));
      const wings = faces(placed, /wing blanket$/);
      expect(wings).toHaveLength(8 * 16);
      for (const face of wings) expect(dot(face, sun)).toBeGreaterThan(1 - 1e-9);
      // The roll-out arrays are canted ten degrees from the wings behind them.
      for (const face of faces(placed, /^roll-out array blanket$/)) expect(dot(face, sun)).toBeCloseTo(Math.cos((10 * Math.PI) / 180), 9);
    }
  });

  it('keeps the big radiators edge-on to the Sun', () => {
    for (const sun of SUNS) {
      const placed = placeParts(iss, articulate([], iss, { sunBody: sun }));
      const radiators = faces(placed, /^[SP]1 radiator$/);
      expect(radiators).toHaveLength(48);
      // The beam turns about Y: the Sun's X and Z are what it can turn away from.
      for (const face of radiators) expect(Math.abs(face[0] * sun[0] + face[2] * sun[2])).toBeLessThan(1e-9);
    }
  });

  it('feathers the wings edge-on to the flight direction in shadow', () => {
    const placed = placeParts(iss, articulate([], iss, { sunBody: SUNS[3], flowBody: [7.66, 0, 0], feathered: true }));
    for (const face of faces(placed, /wing blanket$/)) expect(Math.abs(face[0])).toBeLessThan(1e-9);
  });

  it('folds its wings: the station launched 73 m across the arrays is under 20 m with them stowed', () => {
    const stowed = placeParts(iss, articulate([], iss, { sunBody: [1, 0, 0], deployment: 0 }));
    expect(span(stowed, /wing (blanket|mast|tip beam)/, 2)).toBeLessThan(20);
    expect(span(deployed, /wing (blanket|mast|tip beam)/, 2)).toBeCloseTo(73, 1);
  });

  it('has inertia of the size and order of NASA\'s check case', () => {
    // NESC flight-simulation check case, an idealised 400 t station: 1.02e8, 0.91e8 and 1.64e8 kg m².
    const [ixx, iyy, izz] = massProperties(iss).inertiaKgM2;
    expect(iyy).toBeLessThan(ixx);
    expect(ixx).toBeLessThan(izz);
    expect(ixx / 1.02e8).toBeGreaterThan(0.7);
    expect(ixx / 1.02e8).toBeLessThan(1.6);
    expect(iyy / 0.91e8).toBeGreaterThan(0.7);
    expect(iyy / 0.91e8).toBeLessThan(1.6);
    expect(izz / 1.64e8).toBeGreaterThan(0.7);
    expect(izz / 1.64e8).toBeLessThan(1.6);
    // Turning the wings moves mass about: the inertia is not one fixed tensor.
    const turned = massProperties(iss, articulate([], iss, { sunBody: [0, 0, 1] })).inertiaKgM2;
    expect(Math.abs(turned[0] - ixx)).toBeGreaterThan(1e5);
  });

  it('keeps a ballistic coefficient of the order of 100 kg/m²', () => {
    const ballistic = ballisticCoefficientKgM2(spacecraftProperties(iss));
    expect(ballistic).toBeGreaterThan(60);
    expect(ballistic).toBeLessThan(200);
  });

  it('is drawn in about a hundred pieces, not one for each of its 655 parts', () => {
    expect(cost(iss)).toEqual({ parts: 655, drives: 32, pieces: 102, triangles: 50_284 });
  });
});

describe('Mir', () => {
  const mir = spacecraftModelById('mir');
  const placed = placeParts(mir);

  it('carries each module at its published mass, and 129,700 kg in all', () => {
    expect(mir.massKg).toBe(129_700);
    expect(massOf(mir, 'Mir core')).toBeCloseTo(20_400, 6);
    expect(massOf(mir, 'Kvant-1') - massOf(mir, 'Sofora girder') - massOf(mir, 'Rapana girder')).toBeCloseTo(11_000, 6);
    expect(massOf(mir, 'Kvant-2')).toBeCloseTo(19_565, 6);
    expect(massOf(mir, 'Spektr')).toBeCloseTo(19_640, 6);
    expect(massOf(mir, 'Kristall')).toBeCloseTo(19_640, 6);
    expect(massOf(mir, 'Priroda')).toBeCloseTo(19_700, 6);
    expect(massOf(mir, 'docking module')).toBeCloseTo(4_090, 6);
    expect(massOf(mir, 'Soyuz-TM')).toBeCloseTo(7_070, 6);
    expect(massOf(mir, 'Progress-M')).toBeCloseTo(7_130, 6);
  });

  it('measures what is published along its three lines of modules', () => {
    // Core and Kvant-1 together 19 m; 33 m with the Soyuz and the Progress on the ends.
    expect(span(placed, /^(Mir core|Kvant-1)( |$)/, 0)).toBeCloseTo(18.9, 0);
    expect(span(placed, /^(Mir core|Kvant-1|Soyuz-TM|Progress-M)( |$)/, 0)).toBeCloseTo(33.1, 0);
    // Kvant-2 to Spektr across the docking ball: 31 m.
    expect(span(placed, /^(Kvant-2|Spektr)( |$)/, 1)).toBeCloseTo(31, 0);
    // The main arrays of the core span 29.73 m.
    expect(span(placed, /^core array/, 1)).toBeCloseTo(29.73, 0);
    expect(span(placed, /^Sofora girder$/, 2)).toBeGreaterThan(13.5);
  });

  it('flies held against the stars, eleven wings each on its own drive', () => {
    expect(mir.attitude).toBe('inertial');
    const drives = driveList(mir);
    expect(drives).toHaveLength(11);
    for (const drive of drives) expect(drive.drive?.kind).toBe('sun');
    // One drive each: a wing faces the Sun as far as a turn about its own length allows.
    for (const sun of SUNS) {
      const turned = placeParts(mir, articulate([], mir, { sunBody: sun }));
      const wing = turned.filter((part) => part.source.label === 'Kvant-2 array panel');
      expect(wing).toHaveLength(8);
      for (const panel of wing) {
        const along = dot(rotate(panel.rotation, [1, 0, 0]), sun);
        expect(dot(rotate(panel.rotation, [0, 0, 1]), sun)).toBeCloseTo(Math.sqrt(1 - along * along), 9);
      }
    }
    // Six of the twelve gyrodynes ride outside, on Kvant-2.
    expect(everyPart(mir).filter((part) => part.label === 'gyrodyne')).toHaveLength(6);
  });

  it('is drawn in 32 pieces', () => {
    expect(cost(mir)).toEqual({ parts: 172, drives: 11, pieces: 32, triangles: 17_112 });
  });
});

describe('Tiangong', () => {
  const tiangong = spacecraftModelById('tiangong');
  const placed = placeParts(tiangong);

  it('carries each module and vehicle at its published mass', () => {
    expect(tiangong.massKg).toBe(90_000);
    expect(massOf(tiangong, 'Wentian')).toBeCloseTo(23_000, 6);
    expect(massOf(tiangong, 'Mengtian')).toBeCloseTo(23_000, 6);
    expect(massOf(tiangong, 'Shenzhou')).toBeCloseTo(8_000, 6);
    expect(massOf(tiangong, 'Tianzhou')).toBeCloseTo(13_500, 6);
    // What is left is Tianhe with its wings and arm: 22,500 kg.
    expect(total(tiangong) - 2 * 23_000 - 8_000 - 13_500).toBeCloseTo(22_500, 6);
  });

  it('measures what is published: modules of 16.6 and 17.9 m, laboratory wings spanning over 55 m', () => {
    expect(span(placed, /^Tianhe (?!wing|arm)/, 0)).toBeCloseTo(16.6, 0);
    expect(span(placed, /^(Shenzhou |Tianzhou |Tianhe (?!wing|arm))/, 0)).toBeCloseTo(9.25 + 16.6 + 10.6, 0);
    expect(span(placed, /^Wentian wing/, 0)).toBeGreaterThan(55);
    expect(span(placed, /^Wentian wing/, 0)).toBeLessThan(56);
    // Tianhe's own wings: 12.6 m each, out from a hull 2.8 m across.
    expect(span(placed, /^Tianhe wing/, 1)).toBeCloseTo(2 * 12.6 + 2.8, 0);
    expect(everyPart(tiangong).filter((part) => part.label === 'control moment gyro')).toHaveLength(6);
  });

  it('turns the laboratory wings square to the Sun on two axes, and the core wings as far as one allows', () => {
    for (const sun of SUNS) {
      const turned = placeParts(tiangong, articulate([], tiangong, { sunBody: sun }));
      const big = faces(turned, /^(Wentian|Mengtian) wing panel$/);
      expect(big).toHaveLength(40);
      for (const face of big) expect(dot(face, sun)).toBeGreaterThan(1 - 1e-9);
      // The core wings run along Y and turn about it.
      for (const face of faces(turned, /^Tianhe wing panel$/)) {
        expect(dot(face, sun)).toBeCloseTo(Math.sqrt(1 - sun[1] * sun[1]), 9);
      }
    }
  });

  it('is drawn in 27 pieces', () => {
    expect(cost(tiangong)).toEqual({ parts: 145, drives: 12, pieces: 27, triangles: 16_720 });
  });
});
