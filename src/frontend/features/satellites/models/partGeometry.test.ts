import { describe, expect, it } from 'vitest';
import { partTriangleCount, partTriangles, type Triangles } from './partGeometry';
import type { Part } from './spacecraftModel';

const base = { label: 'part', surface: 'bare-metal', centreM: [0, 0, 0] } as const;
const box: Part = { ...base, shape: 'box', sizeM: [1, 2, 3] };
const tube: Part = { ...base, shape: 'cylinder', axis: 'x', lengthM: 4, radiusM: 1 };
const cone: Part = { ...base, shape: 'cylinder', axis: 'z', lengthM: 2, radiusM: 1.5, endRadiusM: 0 };
const nozzle: Part = { ...base, shape: 'cylinder', axis: 'y', lengthM: 1, radiusM: 0.2, endRadiusM: 0.5, openEnded: true };
const hexagon: Part = { ...base, shape: 'cylinder', axis: 'y', lengthM: 10, radiusM: 2, sides: 6 };
const ball: Part = { ...base, shape: 'sphere', radiusM: 2 };
const dishUp: Part = { ...base, shape: 'dish', axis: 'z', facing: 1, radiusM: 1, depthM: 0.3 };
const dishDown: Part = { ...base, shape: 'dish', axis: 'x', facing: -1, radiusM: 1, depthM: 0.3 };
const girder: Part = { ...base, shape: 'truss', axis: 'y', lengthM: 12, sectionM: [1, 2], bayM: 3 };

type Point = [number, number, number];
interface Triangle { corners: [Point, Point, Point]; normals: [Point, Point, Point]; face: Point; area: number }

function triangles(mesh: Triangles): Triangle[] {
  const out: Triangle[] = [];
  for (let i = 0; i < mesh.positions.length; i += 9) {
    const corner = (k: number): Point => [mesh.positions[i + 3 * k], mesh.positions[i + 3 * k + 1], mesh.positions[i + 3 * k + 2]];
    const normal = (k: number): Point => [mesh.normals[i + 3 * k], mesh.normals[i + 3 * k + 1], mesh.normals[i + 3 * k + 2]];
    const [a, b, c] = [corner(0), corner(1), corner(2)];
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const face: Point = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    out.push({ corners: [a, b, c], normals: [normal(0), normal(1), normal(2)], face, area: Math.hypot(...face) / 2 });
  }
  return out;
}
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const area = (part: Part) => triangles(partTriangles(part)).reduce((sum, triangle) => sum + triangle.area, 0);

/** How many triangles meet at each edge. */
function edgeUse(part: Part): number[] {
  const key = (p: Point) => p.map((value) => Math.round(value * 1e6)).join(',');
  const uses = new Map<string, number>();
  for (const { corners } of triangles(partTriangles(part))) {
    for (let k = 0; k < 3; k += 1) {
      const [a, b] = [key(corners[k]), key(corners[(k + 1) % 3])].sort();
      uses.set(`${a}|${b}`, (uses.get(`${a}|${b}`) ?? 0) + 1);
    }
  }
  return [...uses.values()];
}

function extent(part: Part): Point {
  const reach: Point = [0, 0, 0];
  const { positions } = partTriangles(part);
  for (let i = 0; i < positions.length; i += 1) reach[i % 3] = Math.max(reach[i % 3], Math.abs(positions[i]));
  return reach;
}

describe('a box drawn as strips', () => {
  const blanket: Part = { ...base, shape: 'box', sizeM: [8, 2, 0.02], strips: { along: 'x', count: 8, gapM: 0.1 } };

  it('draws one slab for each strip, inside the box, with the gaps left open', () => {
    const mesh = partTriangles(blanket);
    expect(mesh.positions.length / 9).toBe(8 * 12);
    expect(extent(blanket)).toEqual([4, 1, 0.01]);
    // Seen face-on it covers the box less its seven gaps.
    const faceOn = triangles(mesh).filter((triangle) => triangle.normals[0][2] > 0.99).reduce((sum, triangle) => sum + triangle.area, 0);
    expect(faceOn).toBeCloseTo((8 - 7 * 0.1) * 2, 9);
  });

  it('leans each strip one way and the next the other, like a concertina', () => {
    const folded: Part = { ...base, shape: 'box', sizeM: [8, 2, 0.02], strips: { along: 'x', count: 4, gapM: 0, tiltDeg: 10 } };
    const faces = triangles(partTriangles(folded)).filter((triangle) => Math.abs(triangle.normals[0][2]) > 0.9 && triangle.normals[0][2] > 0);
    const leans = faces.map((triangle) => Math.round((Math.atan2(triangle.normals[0][0], triangle.normals[0][2]) * 180) / Math.PI));
    expect([...new Set(leans)].sort((a, b) => a - b)).toEqual([-10, 10]);
    // The folds rise out of the plane of the box by half a strip's length times the sine of the lean.
    expect(extent(folded)[2]).toBeGreaterThan(Math.sin((10 * Math.PI) / 180));
    // And each strip still fills its share of the length.
    expect(extent(folded)[0]).toBeCloseTo(4, 2);
  });
});

describe('a lattice girder of any section', () => {
  it('runs a longeron along each corner, with battens round every frame and a diagonal across each face of each bay', () => {
    const hexagon: Part = {
      ...base, shape: 'truss', axis: 'y', lengthM: 9, sectionM: [4, 4.6], bayM: 3,
      outline: [[2, -1.3], [0, -2.3], [-2, -1.3], [-2, 1.3], [0, 2.3], [2, 1.3]]
    };
    // 6 longerons, 4 frames of 6 battens, 3 bays of 6 diagonals; each bar is four faces.
    expect(partTriangles(hexagon).positions.length / 9).toBe((6 + 24 + 18) * 8);
    const reach = extent(hexagon);
    expect(reach[0]).toBeCloseTo(2.03, 2);
    expect(reach[1]).toBeCloseTo(4.5, 1);
    expect(reach[2]).toBeCloseTo(2.33, 2);
  });
});

describe('triangles of a part', () => {
  it('lists unit normals that agree with the way each triangle is wound', () => {
    for (const part of [box, tube, cone, nozzle, hexagon, ball, dishUp, dishDown, girder]) {
      const mesh = partTriangles(part);
      expect(mesh.positions.length).toBe(mesh.normals.length);
      expect(mesh.positions.length % 9).toBe(0);
      for (const triangle of triangles(mesh)) {
        expect(triangle.area).toBeGreaterThan(0);
        for (const normal of triangle.normals) {
          expect(Math.hypot(...normal)).toBeCloseTo(1, 12);
          expect(dot(normal, triangle.face)).toBeGreaterThan(0);
        }
      }
    }
  });

  it('faces outward on closed solids, and toward the open side on a dish', () => {
    for (const part of [box, tube, cone, hexagon, ball]) {
      for (const { corners, face } of triangles(partTriangles(part))) {
        const centre: Point = [0, 1, 2].map((k) => (corners[0][k] + corners[1][k] + corners[2][k]) / 3) as Point;
        expect(dot(centre, face)).toBeGreaterThan(0);
      }
    }
    for (const { face } of triangles(partTriangles(dishUp))) expect(face[2]).toBeGreaterThan(0);
    for (const { face } of triangles(partTriangles(dishDown))) expect(face[0]).toBeLessThan(0);
  });

  it('closes a box, a capped cylinder, a cone and a sphere: two triangles at every edge', () => {
    for (const part of [box, tube, cone, hexagon, ball]) expect(new Set(edgeUse(part))).toEqual(new Set([2]));
    // An open nozzle and a dish have a rim.
    expect(edgeUse(nozzle).filter((uses) => uses === 1)).toHaveLength(2 * 28);
    expect(edgeUse(dishUp).filter((uses) => uses === 1)).toHaveLength(28);
  });

  it('reaches exactly as far as the part is sized', () => {
    expect(extent(box)).toEqual([0.5, 1, 1.5]);
    expect(extent(tube).map((value) => Number(value.toFixed(9)))).toEqual([2, 1, 1]);
    expect(extent(cone).map((value) => Number(value.toFixed(9)))).toEqual([1.5, 1.5, 1]);
    expect(extent(ball)[2]).toBeCloseTo(2, 12);
    expect(extent(dishUp).map((value) => Number(value.toFixed(9)))).toEqual([1, 1, 0.15]);
    // A girder's bars stand half a bar's thickness proud of its section and of its ends.
    expect(extent(girder).map((value) => Number(value.toFixed(9)))).toEqual([0.53, 6.03, 1.03]);
  });

  it('has the surface area of the shape, to the accuracy of its facets', () => {
    expect(area(box)).toBeCloseTo(2 * (1 * 2 + 1 * 3 + 2 * 3), 12);
    // 28 flat facets fall 0.4 % short of a circle's rim and 0.8 % short of its area.
    const round = 2 * Math.PI * 1 * 4 + 2 * Math.PI;
    expect(area(tube) / round).toBeGreaterThan(0.99);
    expect(area(tube) / round).toBeLessThan(1);
    expect(area(ball) / (4 * Math.PI * 4)).toBeGreaterThan(0.97);
    expect(area(ball) / (4 * Math.PI * 4)).toBeLessThan(1);
    // A regular hexagon of circumradius 2: side 2, area 6 sqrt(3).
    expect(area(hexagon)).toBeCloseTo(6 * 2 * 10 + 2 * 6 * Math.sqrt(3), 9);
  });

  it('counts what the drawing will cost', () => {
    expect(partTriangleCount(box)).toBe(12);
    expect(partTriangleCount(tube)).toBe(4 * 28);
    expect(partTriangleCount(cone)).toBe(2 * 28);
    expect(partTriangleCount(nozzle)).toBe(2 * 28);
    expect(partTriangleCount(hexagon)).toBe(4 * 6);
    expect(partTriangleCount({ ...tube, radiusM: 0.05 })).toBe(4 * 8);
    expect(partTriangleCount(ball)).toBe(24 * (2 * 14 - 2));
    expect(partTriangleCount(dishUp)).toBe(28 * (2 * 8 - 1));
    // Four bays: 4 longerons, 5 rings of 4 battens and 16 diagonals, 8 triangles a bar.
    expect(partTriangleCount(girder)).toBe((4 + 20 + 16) * 8);
  });
});
