import { describe, expect, it } from 'vitest';
import { articulate, driveList, placeParts } from './assembly';
import { PANEL_KG_M2, craft, dishOn, foldingWing, strut } from './familyBuilders';
import { box } from './partBuilders';
import { detachedParts, envelopeM, massProperties, type SpacecraftModel } from './spacecraftModel';

const SUN: [number, number, number] = [0.6, 0, -0.8];

function twoWinged(panels = 4): SpacecraftModel {
  return craft({
    id: 'test', name: 'Test craft', kind: 'weather', massKg: 2_000, massBasis: 'test', sources: [], assumptions: 'A test body.',
    parts: [box('body', 'gold-foil', [0, 0, 0], [2, 2, 3])], halfWidthM: 1, wing: { lengthM: 8, widthM: 2.2, panels }
  });
}

/** How far the centres of a model's parts reach from the origin along each body axis, m. */
function reach(model: SpacecraftModel, deployment: number): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  for (const { centreM } of placeParts(model, articulate([], model, { sunBody: SUN, deployment }))) {
    for (let k = 0; k < 3; k += 1) out[k] = Math.max(out[k], Math.abs(centreM[k]));
  }
  return out;
}

describe('folding solar wing', () => {
  it('reaches its full length when deployed and touches the body', () => {
    const model = twoWinged();
    expect(detachedParts(model)).toEqual([]);
    // 1 m to the body's side, then 8 m of wing on each side.
    expect(envelopeM(model)[1]).toBeCloseTo(18, 6);
    const cells = placeParts(model).filter(({ source }) => source.surface === 'solar-cell');
    expect(cells).toHaveLength(8);
  });

  it('lies folded flat against the body side at launch', () => {
    const model = twoWinged();
    const stowed = reach(model, 0);
    // Every part within a hand of the side wall, and no further along the body than one panel's length.
    expect(stowed[1]).toBeLessThan(1 + 0.25);
    expect(stowed[2]).toBeLessThan((8 - 0.8) / 4);
    expect(stowed[0]).toBeLessThan(0.01);
  });

  it('swings the yoke out first, then opens the panels, then turns to the Sun', () => {
    const model = twoWinged();
    const drives = driveList(model).map((entry) => entry.drive?.kind);
    expect(drives.slice(0, 6)).toEqual(['sun', 'hinge', 'hinge', 'hinge', 'hinge', 'hinge']);
    const at = (deployment: number) => articulate([], model, { sunBody: SUN, deployment });
    // Folded: the drive at rest, the yoke a quarter turn in, each panel folded back on the last.
    expect(at(0).slice(0, 6).map((angle) => Number((angle / Math.PI).toFixed(3)))).toEqual([0, 0.5, -1, 1, -1, 1]);
    // The yoke is out before the panels have moved far.
    expect(at(0.3)[1]).toBeCloseTo(0, 9);
    expect(Math.abs(at(0.3)[2])).toBeGreaterThan(3);
    // Panels flat at nine tenths, with the drive still at rest.
    expect(at(0.9).slice(0, 6).every((angle) => Math.abs(angle) < 1e-9)).toBe(true);
    // Deployed: only the drive is turned, toward the Sun.
    const open = at(1);
    expect(Math.abs(open[0])).toBeGreaterThan(0.1);
    expect(open.slice(1, 6).every((angle) => angle === 0)).toBe(true);
    // The widest reach grows all the way through.
    let last = 0;
    for (const deployment of [0, 0.2, 0.4, 0.6, 0.8, 0.9]) {
      const now = reach(model, deployment)[1];
      expect(now).toBeGreaterThanOrEqual(last - 1e-9);
      last = now;
    }
  });

  it('keeps the mass and moves the inertia as it opens', () => {
    const model = twoWinged();
    const folded = massProperties(model, articulate([], model, { sunBody: SUN, deployment: 0 }));
    const open = massProperties(model, articulate([], model, { sunBody: SUN, deployment: 1 }));
    expect(folded.massKg).toBeCloseTo(open.massKg, 9);
    // About the flight axis, the wings out along Y count for far more than when folded.
    expect(open.inertiaKgM2[0]).toBeGreaterThan(folded.inertiaKgM2[0] * 1.5);
    expect(open.inertiaKgM2[2]).toBeGreaterThan(folded.inertiaKgM2[2] * 1.5);
  });

  it('weighs its panels by area', () => {
    const model = twoWinged();
    const panels = placeParts(model).filter(({ source }) => source.surface === 'solar-cell').map(({ source }) => source.massKg);
    // Eight panels of 1.8 × 2.2 m at 4 kg for each square metre.
    expect(panels).toHaveLength(8);
    for (const mass of panels) expect(mass).toBeCloseTo(1.8 * 2.2 * PANEL_KG_M2, 9);
    const heavy = craft({
      id: 'test', name: 'Test craft', kind: 'weather', massKg: 2_000, massBasis: 'test', sources: [], assumptions: 'A test body.',
      parts: [box('body', 'gold-foil', [0, 0, 0], [2, 2, 3])], halfWidthM: 1,
      wing: { lengthM: 8, widthM: 2.2, panels: 4, arealDensityKgM2: 10 }, wingSides: [1]
    });
    expect(placeParts(heavy).find(({ source }) => source.surface === 'solar-cell')?.source.massKg).toBeCloseTo(39.6, 9);
    expect(massProperties(heavy).massKg).toBeCloseTo(2_000, 9);
  });

  it('folds a single panel back along its yoke', () => {
    const model = twoWinged(1);
    expect(detachedParts(model)).toEqual([]);
    expect(reach(model, 0)[1]).toBeLessThan(1.25);
  });

  it('runs along any body direction', () => {
    const aft = foldingWing('solar array', [-2, 0, 0], '-x', { lengthM: 6, widthM: 2, panels: 3 });
    const model: SpacecraftModel = { ...twoWinged(), assemblies: [aft], parts: [box('body', 'gold-foil', [0, 0, 0], [4, 2, 2])] };
    expect(detachedParts(model)).toEqual([]);
    expect(envelopeM(model)[0]).toBeCloseTo(10, 6);
  });
});

describe('small builders', () => {
  it('sets a dish down with the back of its bowl where it is told', () => {
    const up = dishOn('antenna', 'z', 1, [1, 2, 3], 1);
    expect(up.centreM).toEqual([1, 2, 3.15]);
    const back = dishOn('antenna', 'x', -1, [1, 2, 3], 1, 0.4);
    expect(back.centreM).toEqual([0.8, 2, 3]);
  });

  it('runs a strut between two points', () => {
    const part = strut('boom', [1, 0, 0.3], [4, 0, 0.3]);
    expect(part.shape === 'box' && part.centreM).toEqual([2.5, 0, 0.3]);
    expect(part.shape === 'box' && part.sizeM).toEqual([3, 0.08, 0.08]);
  });
});
