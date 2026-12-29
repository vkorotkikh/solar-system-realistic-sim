import { describe, expect, it } from 'vitest';
import { everyPart } from './assembly';
import { assembly, box, chamfered, latticeGirder, loft, polygon, revolve, rod, weighed } from './partBuilders';
import { solidMeasure } from './solids';
import { partHalfExtentM, partMassesKg, partVolumeM3, type SpacecraftModel } from './spacecraftModel';

describe('builders for shaped parts', () => {
  it('centres a lofted section on the box that holds it, wherever its outlines were written', () => {
    const part = loft('adapter', 'bare-metal', 'z', [1, 2, 3], [
      { atM: 0, outline: chamfered(1, 0.6, 0.2, 0.5, 0) }, { atM: 2, outline: chamfered(0.5, 0.3, 0.1, 0.5, 0) }
    ]);
    const { lowM, highM } = solidMeasure(part);
    for (let k = 0; k < 3; k += 1) expect(lowM[k] + highM[k]).toBeCloseTo(0, 12);
    // The wide end spans x from 0.5 - 1 to 0.5 + 1 about the origin it was written from, z from 0 to 2.
    expect(part.centreM).toEqual([1.5, 2, 4]);
    expect(partHalfExtentM(part)).toEqual([1, 0.6, 1]);
  });

  it('cuts the corners off a rectangle, never by more than the sides allow', () => {
    expect(chamfered(1, 0.5, 0.2)).toEqual([[1, 0.3], [0.8, 0.5], [-0.8, 0.5], [-1, 0.3], [-1, -0.3], [-0.8, -0.5], [0.8, -0.5], [1, -0.3]]);
    expect(chamfered(1, 0.1, 5)[0][1]).toBeCloseTo(0.03, 12);
  });

  it('lays out a regular outline from its first corner', () => {
    const square = polygon(4, Math.SQRT2, 45);
    expect(square.map(([u, v]) => [Math.round(u), Math.round(v)])).toEqual([[1, 1], [-1, 1], [-1, -1], [1, -1]]);
  });

  it('centres a turned profile on its own length', () => {
    const part = revolve('tank', 'titanium', 'x', [10, 0, 0], [[1, 0], [1, 0.5], [3, 0.5], [3, 0]]);
    expect(part.centreM).toEqual([12, 0, 0]);
    expect(part.profile[0][0]).toBe(-1);
    expect(partHalfExtentM(part)[0]).toBeCloseTo(1, 12);
  });

  it('runs a rod between two points', () => {
    const part = rod('strut', 'bare-metal', [0, 0, 0], [3, 4, 0], 0.05);
    expect(part.centreM).toEqual([1.5, 2, 0]);
    expect(partVolumeM3(part)).toBeCloseTo(Math.PI * 0.0025 * 5, 12);
  });

  it('gives a lattice girder the box of its outline', () => {
    const part = latticeGirder('truss', 'y', [0, 0, 0], 6, [[2, -1.3], [0, -2.3], [-2, -1.3], [-2, 1.3], [0, 2.3], [2, 1.3]], 2);
    expect(part.sectionM).toEqual([4, 4.6]);
    expect(partHalfExtentM(part)).toEqual([2, 3, 2.3]);
  });

  it('shares one mass over a whole tree of assemblies and keeps masses already stated', () => {
    const whole = weighed(assembly('arm', [0, 0, 0], [box('upper', 'white-paint', [0, 0, 0], [2, 1, 1])], {
      children: [assembly('hand', [2, 0, 0], [
        box('lower', 'white-paint', [0, 0, 0], [1, 1, 1]), box('camera', 'bare-metal', [0, 0, 1], [1, 1, 1], { massKg: 4 })
      ])]
    }), 100);
    const model: SpacecraftModel = {
      id: 'arm', name: 'Arm', kind: 'generic', massKg: 100, massBasis: 'test', sources: [], assumptions: '', attitude: 'nadir',
      cd: 2.2, cr: 1.3, parts: [], joints: [], assemblies: [whole]
    };
    const masses = [...partMassesKg(model)].map(([part, mass]) => `${part.label} ${mass}`);
    expect(masses).toEqual(['upper 64', 'lower 32', 'camera 4']);
    expect(everyPart(model).every((part) => part.massKg !== undefined)).toBe(true);
  });
});
