import { describe, expect, it } from 'vitest';
import { insetOutline, loftMesh, profileCloses, revolveMesh, rodMesh, solidMeasure, solidShadowM2, type SolidMesh } from './solids';
import {
  massProperties, partHalfExtentM, partMassOffsetM, partProjectedAreaM2, partVolumeM3,
  type LoftPart, type Point2, type RevolvePart, type RodPart, type SpacecraftModel
} from './spacecraftModel';

const base = { label: 'part', surface: 'bare-metal', centreM: [0, 0, 0] } as const;
const square: Point2[] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
const octagon = (w: number, h: number, c: number): Point2[] => [
  [w, h - c], [w - c, h], [c - w, h], [-w, h - c], [-w, c - h], [c - w, -h], [w - c, -h], [w, c - h]
];

/** Sum of the triangles' vector areas: zero for a surface with no hole in it. */
function openness(mesh: SolidMesh): number {
  const sum = [0, 0, 0];
  const p = mesh.positions;
  for (let i = 0; i < p.length; i += 9) {
    const u = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]];
    const v = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
    sum[0] += u[1] * v[2] - u[2] * v[1];
    sum[1] += u[2] * v[0] - u[0] * v[2];
    sum[2] += u[0] * v[1] - u[1] * v[0];
  }
  return Math.hypot(sum[0], sum[1], sum[2]);
}

/** Smallest dot product of a triangle's own facing and the normals stored at its corners. */
function normalsAgree(mesh: SolidMesh): number {
  let worst = 1;
  const p = mesh.positions;
  const n = mesh.normals;
  for (let i = 0; i < p.length; i += 9) {
    const u = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]];
    const v = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]];
    const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(face[0], face[1], face[2]);
    for (let corner = 0; corner < 3; corner += 1) {
      const k = i + corner * 3;
      worst = Math.min(worst, (face[0] * n[k] + face[1] * n[k + 1] + face[2] * n[k + 2]) / length);
    }
  }
  return worst;
}

describe('a lofted hull section', () => {
  const brick: LoftPart = { ...base, shape: 'loft', axis: 'z', sections: [{ atM: -1.5, outline: square }, { atM: 1.5, outline: square }] };

  it.each(['x', 'y', 'z'] as const)('is closed and faces outward about %s', (axis) => {
    const mesh = loftMesh({ ...brick, axis });
    expect(mesh.closed).toBe(true);
    expect(openness(mesh)).toBeLessThan(1e-12);
    expect(normalsAgree(mesh)).toBeGreaterThan(0.999);
  });

  it('measures as the box it is', () => {
    const measure = solidMeasure(brick);
    expect(measure.volumeM3).toBeCloseTo(12, 12);
    expect(measure.centroidM.map((v) => Math.abs(v))).toEqual([0, 0, 0]);
    // A 2 × 2 × 3 box: (b² + c²) / 12 about each axis.
    expect(measure.unitInertia[0]).toBeCloseTo((4 + 9) / 12, 12);
    expect(measure.unitInertia[2]).toBeCloseTo((4 + 4) / 12, 12);
    expect(partHalfExtentM(brick)).toEqual([1, 1, 1.5]);
  });

  it('shades as the box it is, from the side, the end and a corner', () => {
    expect(solidShadowM2(brick, [1, 0, 0])).toBeCloseTo(6, 12);
    expect(solidShadowM2(brick, [0, 0, 1])).toBeCloseTo(4, 12);
    const d = Math.sqrt(1 / 3);
    expect(solidShadowM2(brick, [d, d, d])).toBeCloseTo(d * (6 + 6 + 4), 12);
  });

  it('runs the same whichever way round its outline is written', () => {
    const clockwise: LoftPart = { ...brick, sections: brick.sections.map((s) => ({ ...s, outline: [...s.outline].reverse() })) };
    expect(solidMeasure(clockwise).volumeM3).toBeCloseTo(12, 12);
    expect(normalsAgree(loftMesh(clockwise))).toBeGreaterThan(0.999);
  });

  it('with a wall is a shell: the volume of the wall, open through the middle', () => {
    const shell: LoftPart = { ...brick, wallM: 0.1 };
    const mesh = loftMesh(shell);
    expect(openness(mesh)).toBeLessThan(1e-12);
    expect(solidMeasure(shell).volumeM3).toBeCloseTo((4 - 1.8 * 1.8) * 3, 12);
    // It still shades as the whole box.
    expect(partProjectedAreaM2(shell, [0, 0, 1])).toBeCloseTo(4, 12);
  });

  it('tapers: a frustum has its centre of mass toward the wide end', () => {
    const narrow = square.map(([u, v]): Point2 => [u / 2, v / 2]);
    const taper: LoftPart = { ...base, shape: 'loft', axis: 'x', sections: [{ atM: -1, outline: square }, { atM: 1, outline: narrow }] };
    // A square frustum: h/3 · (A1 + A2 + √(A1·A2)).
    expect(partVolumeM3(taper)).toBeCloseTo((2 / 3) * (4 + 1 + 2), 12);
    expect(partMassOffsetM(taper)[0]).toBeLessThan(-0.1);
    expect(partMassOffsetM(taper)[1]).toBeCloseTo(0, 12);
  });

  it('takes a chamfered outline through several stations', () => {
    const hull: LoftPart = {
      ...base, shape: 'loft', axis: 'x', wallM: 0.03,
      sections: [{ atM: -2, outline: octagon(1, 0.8, 0.2) }, { atM: 0, outline: octagon(1.2, 1, 0.25) }, { atM: 2, outline: octagon(1, 0.8, 0.2) }]
    };
    const mesh = loftMesh(hull);
    expect(openness(mesh)).toBeLessThan(1e-12);
    expect(mesh.positions.length / 9).toBe(2 * 8 * 2 * 2 + 2 * 8 * 2);
    expect(partHalfExtentM(hull)).toEqual([2, 1.2, 1]);
  });
});

describe('insetting an outline', () => {
  it('moves every edge inward by the same distance', () => {
    expect(insetOutline(square, 0.25)).toEqual([[0.75, 0.75], [-0.75, 0.75], [-0.75, -0.75], [0.75, -0.75]]);
    const inner = insetOutline(octagon(1, 1, 0.3), 0.1);
    // The flats move in by the wall; the chamfers stay parallel.
    expect(inner[0][0]).toBeCloseTo(0.9, 12);
    expect(inner[1][1]).toBeCloseTo(0.9, 12);
    expect(inner[1][0] - inner[0][0]).toBeCloseTo(-(inner[1][1] - inner[0][1]), 12);
  });
});

describe('a turned profile', () => {
  const can: RevolvePart = { ...base, shape: 'revolve', axis: 'z', profile: [[-1, 0], [-1, 0.5], [1, 0.5], [1, 0]], sides: 96 };

  it.each(['x', 'y', 'z'] as const)('is closed, faces outward and carries normals that agree about %s', (axis) => {
    const mesh = revolveMesh({ ...can, axis });
    expect(mesh.closed).toBe(true);
    expect(openness(mesh)).toBeLessThan(1e-12);
    expect(normalsAgree(mesh)).toBeGreaterThan(0.99);
  });

  it('measures close to the cylinder it stands for', () => {
    const measure = solidMeasure(can);
    expect(measure.volumeM3 / (Math.PI * 0.25 * 2)).toBeCloseTo(1, 2);
    expect(measure.unitInertia[2] / (0.25 / 2)).toBeCloseTo(1, 2);
    expect(measure.unitInertia[0] / ((3 * 0.25 + 4) / 12)).toBeCloseTo(1, 2);
    expect(solidShadowM2(can, [1, 0, 0]) / 2).toBeCloseTo(1, 2);
    expect(solidShadowM2(can, [0, 0, 1]) / (Math.PI * 0.25)).toBeCloseTo(1, 2);
  });

  it('written from the far end back gives the same solid', () => {
    const reversed: RevolvePart = { ...can, profile: [...can.profile].reverse() };
    expect(solidMeasure(reversed).volumeM3).toBeCloseTo(solidMeasure(can).volumeM3, 12);
    expect(normalsAgree(revolveMesh(reversed))).toBeGreaterThan(0.99);
  });

  it('left open is a thin shell weighed by its area', () => {
    const bell: RevolvePart = { ...base, shape: 'revolve', axis: 'x', profile: [[0, 0.1], [0.4, 0.3]], shellM: 0.001, sides: 96 };
    expect(profileCloses(bell.profile)).toBe(false);
    const slant = Math.hypot(0.4, 0.2);
    expect(solidMeasure(bell).volumeM3 / (Math.PI * (0.1 + 0.3) * slant * 0.001)).toBeCloseTo(1, 2);
    // Its shadow is that of the cone filled in: end-on a disc of the wide end.
    expect(solidShadowM2(bell, [1, 0, 0]) / (Math.PI * 0.09)).toBeCloseTo(1, 2);
    expect(normalsAgree(revolveMesh(bell))).toBeGreaterThan(0.99);
  });

  it('a profile that returns to its start is a ring', () => {
    const hoop: RevolvePart = { ...base, shape: 'revolve', axis: 'y', profile: [[-0.1, 1], [0.1, 1], [0.1, 1.2], [-0.1, 1.2], [-0.1, 1]], sides: 96 };
    expect(profileCloses(hoop.profile)).toBe(true);
    expect(openness(revolveMesh(hoop))).toBeLessThan(1e-12);
    expect(solidMeasure(hoop).volumeM3 / (Math.PI * (1.44 - 1) * 0.2)).toBeCloseTo(1, 2);
  });

  it('a dome shaded smooth keeps unit normals', () => {
    const dome: RevolvePart = {
      ...base, shape: 'revolve', axis: 'z', smooth: true,
      profile: Array.from({ length: 9 }, (_, i): Point2 => [Math.sin((i / 8) * Math.PI / 2), Math.cos((i / 8) * Math.PI / 2)])
    };
    const { normals } = revolveMesh(dome);
    for (let i = 0; i < normals.length; i += 3) expect(Math.hypot(normals[i], normals[i + 1], normals[i + 2])).toBeCloseTo(1, 9);
  });
});

describe('a rod', () => {
  const strut: RodPart = { ...base, shape: 'rod', spanM: [3, 0, 4], radiusM: 0.05 };

  it('is a closed bar between its ends', () => {
    const mesh = rodMesh(strut);
    expect(openness(mesh)).toBeLessThan(1e-12);
    expect(normalsAgree(mesh)).toBeGreaterThan(0.9);
    expect(partVolumeM3(strut)).toBeCloseTo(Math.PI * 0.0025 * 5, 12);
  });

  it('reaches half its span along each axis, plus its thickness where it leans', () => {
    const half = partHalfExtentM(strut);
    expect(half[0]).toBeCloseTo(1.5 + 0.05 * 0.8, 12);
    expect(half[1]).toBeCloseTo(0.05, 12);
    expect(half[2]).toBeCloseTo(2 + 0.05 * 0.6, 12);
  });

  it('shades by its length across the view', () => {
    expect(partProjectedAreaM2(strut, [0, 1, 0])).toBeCloseTo(2 * 0.05 * 5, 12);
    expect(partProjectedAreaM2(strut, [0.6, 0, 0.8])).toBeCloseTo(Math.PI * 0.0025, 12);
  });
});

describe('mass properties with shaped parts', () => {
  it('puts a tapered part\'s mass at its centre of volume, turned with its assembly', () => {
    const narrow = square.map(([u, v]): Point2 => [u / 4, v / 4]);
    const taper: LoftPart = {
      ...base, shape: 'loft', axis: 'x', massKg: 10, sections: [{ atM: -1, outline: square }, { atM: 1, outline: narrow }]
    };
    const offset = partMassOffsetM(taper)[0];
    const model: SpacecraftModel = {
      id: 'taper', name: 'Taper', kind: 'generic', massKg: 10, massBasis: 'test', sources: [], assumptions: '', attitude: 'nadir',
      cd: 2.2, cr: 1.3, parts: [], joints: [],
      assemblies: [{ label: 'turned', originM: [5, 0, 0], mount: [{ axis: 'z', deg: 90 }], parts: [taper] }]
    };
    const { centreOfMassM } = massProperties(model);
    // The part's x axis now lies along body +y.
    expect(centreOfMassM[0]).toBeCloseTo(5, 12);
    expect(centreOfMassM[1]).toBeCloseTo(offset, 12);
  });
});
