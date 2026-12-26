import { describe, expect, it } from 'vitest';
import { articulate, driveList, everyPart, placeParts, rotate } from './assembly';
import { box, cylinder, heading, sphere, truss } from './partBuilders';
import { drawPlan, posedTriangles } from './drawPlan';
import { partTriangleCount, partTriangles } from './partGeometry';
import { allSpacecraftModels } from './spacecraftCatalog';
import type { SpacecraftModel, Surface } from './spacecraftModel';

/** What a set of triangles adds up to: enough to tell a misplaced, mis-turned or mis-scaled piece. */
interface Tally {
  triangles: number;
  areaM2: number;
  /** Sum of each triangle's area times its centre, m³. */
  moment: [number, number, number];
  /** Sum of each triangle's area vector (half the cross product of two edges), m². */
  areaVector: [number, number, number];
  min: [number, number, number];
  max: [number, number, number];
  /** Triangles whose listed normals do not agree with the way they are wound. */
  inconsistent: number;
}

function emptyTally(): Tally {
  return {
    triangles: 0, areaM2: 0, moment: [0, 0, 0], areaVector: [0, 0, 0],
    min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], inconsistent: 0
  };
}

function add(tally: Tally, p: ArrayLike<number>, n: ArrayLike<number>): void {
  for (let i = 0; i < p.length; i += 9) {
    const ux = p[i + 3] - p[i];
    const uy = p[i + 4] - p[i + 1];
    const uz = p[i + 5] - p[i + 2];
    const vx = p[i + 6] - p[i];
    const vy = p[i + 7] - p[i + 1];
    const vz = p[i + 8] - p[i + 2];
    const cross = [(uy * vz - uz * vy) / 2, (uz * vx - ux * vz) / 2, (ux * vy - uy * vx) / 2];
    const area = Math.hypot(cross[0], cross[1], cross[2]);
    tally.triangles += 1;
    tally.areaM2 += area;
    for (let k = 0; k < 3; k += 1) {
      tally.areaVector[k] += cross[k];
      tally.moment[k] += (area * (p[i + k] + p[i + 3 + k] + p[i + 6 + k])) / 3;
      for (let corner = 0; corner < 3; corner += 1) {
        tally.min[k] = Math.min(tally.min[k], p[i + corner * 3 + k]);
        tally.max[k] = Math.max(tally.max[k], p[i + corner * 3 + k]);
      }
    }
    if (area > 1e-9 && cross[0] * n[i] + cross[1] * n[i + 1] + cross[2] * n[i + 2] <= 0) tally.inconsistent += 1;
  }
}

/** A craft with a hinged panel carrying a tracking wing, and a mast drawn out along -X with a load on its tip. */
function deployingCraft(): SpacecraftModel {
  return {
    id: 'deploying', name: 'deploying craft', kind: 'generic', massKg: 1_000, massBasis: 'representative', sources: [],
    assumptions: 'a test body', attitude: 'nadir', cd: 2.2, cr: 1.3,
    parts: [box('bus', 'gold-foil', [0, 0, 0], [1, 1, 1])],
    joints: [],
    assemblies: [{
      label: 'panel', originM: [0.5, 0, 0], drive: { kind: 'hinge', axis: 'y', stowedDeg: -90, from: 0.2, to: 0.6 },
      parts: [box('panel', 'solar-cell', [1, 0, 0], [2, 1, 0.04])],
      children: [{
        label: 'bracket', originM: [2, 0, 0], mount: [{ axis: 'z', deg: 30 }],
        parts: [box('bracket', 'bare-metal', [0.1, 0, 0], [0.2, 0.2, 0.2])],
        children: [{
          label: 'outer wing', originM: [0.2, 0, 0], drive: { kind: 'sun', axis: 'x', normal: 'z' },
          parts: [box('outer wing', 'solar-cell', [1.5, 0, 0], [3, 1, 0.04])]
        }]
      }]
    }, {
      label: 'mast', originM: [-0.5, 0, 0], mount: heading('-x'), drive: { kind: 'extend', axis: 'x', from: 0.5, to: 1 },
      parts: [
        truss('mast', 'x', [5, 0, 0], 10, [0.3, 0.3], 1),
        box('blanket', 'solar-cell', [5, 1, 0], [10, 1.6, 0.02]),
        sphere('tip mass', 'dark', [10, 0, 0], 0.1),
        cylinder('cross beam', 'bare-metal', 'y', [10, 0, 0], 2, 0.05)
      ],
      children: [{ label: 'root fitting', originM: [0, 0, 0.3], parts: [box('root fitting', 'bare-metal', [0, 0, 0], [0.2, 0.2, 0.2])] }]
    }]
  };
}

/** The plan's triangles for a state of the drives, by surface. */
function planned(model: SpacecraftModel, state: readonly number[]): Map<Surface, Tally> {
  const out = new Map<Surface, Tally>();
  for (const piece of posedTriangles(drawPlan(model), state)) {
    const tally = out.get(piece.surface) ?? emptyTally();
    out.set(piece.surface, tally);
    add(tally, piece.positions, piece.normals);
  }
  return out;
}

/** The same straight from the parts, one at a time, with no joining. */
function direct(model: SpacecraftModel, state: readonly number[]): Map<Surface, Tally> {
  const out = new Map<Surface, Tally>();
  for (const placed of placeParts(model, state)) {
    const tally = out.get(placed.source.surface) ?? emptyTally();
    out.set(placed.source.surface, tally);
    const { positions, normals } = partTriangles(placed.shape);
    for (let i = 0; i < positions.length; i += 3) {
      const p = rotate(placed.rotation, [positions[i], positions[i + 1], positions[i + 2]]);
      const n = rotate(placed.rotation, [normals[i], normals[i + 1], normals[i + 2]]);
      for (let k = 0; k < 3; k += 1) {
        positions[i + k] = placed.centreM[k] + p[k];
        normals[i + k] = n[k];
      }
    }
    add(tally, positions, normals);
  }
  return out;
}

function expectSame(model: SpacecraftModel, state: readonly number[], skip: readonly Surface[] = []): void {
  const a = planned(model, state);
  const b = direct(model, state);
  expect([...a.keys()].sort()).toEqual([...b.keys()].sort());
  for (const [surface, want] of b) {
    if (skip.includes(surface)) continue;
    const got = a.get(surface);
    if (!got) throw new Error(`${model.id}: no ${surface}`);
    const where = `${model.id} ${surface}`;
    expect(`${where}: ${got.triangles}`).toBe(`${where}: ${want.triangles}`);
    expect(`${where}: ${got.inconsistent}`).toBe(`${where}: 0`);
    // Positions are kept as 32-bit numbers: good to a few micrometres at the tip of a 50 m wing.
    expect(Math.abs(got.areaM2 - want.areaM2)).toBeLessThan(1e-3 + 1e-5 * want.areaM2);
    for (let k = 0; k < 3; k += 1) {
      expect(Math.abs(got.moment[k] - want.moment[k])).toBeLessThan(1e-2 + 1e-5 * want.areaM2 * 60);
      expect(Math.abs(got.areaVector[k] - want.areaVector[k])).toBeLessThan(1e-3 + 1e-5 * want.areaM2);
      expect(Math.abs(got.min[k] - want.min[k])).toBeLessThan(1e-4);
      expect(Math.abs(got.max[k] - want.max[k])).toBeLessThan(1e-4);
    }
  }
}

/** Every model of the catalogue under its id, for the tests that take one model each. */
const EVERY_MODEL = allSpacecraftModels().map((model) => [model.id, model] as const);

describe('the draw plan of a model', () => {
  it('holds every triangle of every part, once', () => {
    for (const model of allSpacecraftModels()) {
      const plan = drawPlan(model);
      expect(`${model.id}: ${plan.triangleCount}`)
        .toBe(`${model.id}: ${everyPart(model).reduce((sum, part) => sum + partTriangleCount(part), 0)}`);
      expect(plan.driveCount).toBe(driveList(model).length);
      expect(drawPlan(model)).toBe(plan);
    }
  });

  // One model to a test: together they are more triangles than one test's time limit allows on a busy machine.
  it.each(EVERY_MODEL)('puts every triangle where the parts are, for every model as it flies: %s', (_id, model) => {
    expectSame(model, []);
    expectSame(model, articulate([], model, { sunBody: [0.3, -0.5, -0.81] }));
    expectSame(model, articulate([], model, { sunBody: [-0.45, 0.8, 0.25], flowBody: [7.6, 0.1, 0], feathered: true }));
  });

  it('follows a hinge, a chain of drives and a mast through deployment', () => {
    const model = deployingCraft();
    const plan = drawPlan(model);
    // The bracket rides on the hinged panel and the fitting on the bus: neither is a piece of its own.
    expect(plan.nodes.map((node) => node.label)).toEqual(['panel', 'mast']);
    expect(plan.nodes[0].children.map((node) => node.label)).toEqual(['outer wing']);
    expect(plan.nodes[1].loose.map((piece) => piece.label)).toEqual(['tip mass', 'cross beam']);
    for (const deployment of [0, 0.3, 0.5, 0.6, 0.85, 1]) {
      for (const sunBody of [[0.2, 0.6, -0.77], [-0.9, 0.1, 0.4]] as const) {
        // A girder drawn in keeps the thickness of its bars in the parts and has them squashed in the drawing.
        expectSame(model, articulate([], model, { sunBody, deployment }), ['truss']);
      }
    }
    expectSame(model, [-0.4, 1.1, 1]);
  });

  it('numbers its drives as the model lists them', () => {
    for (const model of [...allSpacecraftModels(), deployingCraft()]) {
      const labels = driveList(model).map((drive) => drive.label);
      const seen: string[] = [];
      const visit = (nodes: ReturnType<typeof drawPlan>['nodes']): void => {
        for (const node of nodes) {
          seen[node.driveIndex] = node.label;
          visit(node.children);
        }
      };
      visit(drawPlan(model).nodes);
      expect(seen).toEqual(labels);
    }
  });

  it('keeps outer skin and fine detail in pieces of their own, so either can be left out', () => {
    const model: SpacecraftModel = {
      id: 'layers', name: 'Layers', kind: 'generic', massKg: 100, massBasis: 'test', sources: [], assumptions: '', attitude: 'nadir',
      cd: 2.2, cr: 1.3, joints: [],
      parts: [
        box('frame', 'bare-metal', [0, 0, 0], [1, 1, 1]),
        box('panel', 'bare-metal', [0.55, 0, 0], [0.1, 1, 1], { skin: true }),
        box('bolt', 'bare-metal', [0, 0.55, 0], [0.1, 0.1, 0.1], { fine: true }),
        box('second panel', 'bare-metal', [-0.55, 0, 0], [0.1, 1, 1], { skin: true })
      ]
    };
    const plan = drawPlan(model);
    expect(plan.body.map((batch) => `${batch.surface}:${batch.skin ? 'skin' : ''}${batch.fine ? 'fine' : ''}:${batch.positions.length / 9}`).sort())
      .toEqual(['bare-metal::12', 'bare-metal:fine:12', 'bare-metal:skin:24']);
    expect(plan.pieceCount).toBe(3);
    expect(plan.triangleCount).toBe(48);
  });

  it('draws one piece for each surface of each group that moves as one, in each of its layers, not one for each part', () => {
    for (const model of allSpacecraftModels()) {
      const groups = 1 + driveList(model).length;
      // A surface is drawn apart for the skin and for the fine detail it has, so that either can be left out.
      const layered = new Set(everyPart(model).map((part) => `${part.surface}:${part.skin ? 'skin' : ''}${part.fine ? 'fine' : ''}`)).size;
      expect(drawPlan(model).pieceCount).toBeLessThanOrEqual(Math.min(groups * layered, everyPart(model).length));
    }
  });
});
