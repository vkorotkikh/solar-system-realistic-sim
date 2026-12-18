import { describe, expect, it } from 'vitest';
import fixture from '../shared/cube-faces-points.json' with { type: 'json' };
import layout from '../shared/cube-faces.json' with { type: 'json' };
import { atlasIndex, cellKm2, cellSteradians, checkLayout, direction, directionToFace, edgeKm, latLon, locate, neighbour, wrapLongitude, type Texel } from './cubeFaces';

const SPHERE = { equatorialKm: 6371, polarKm: 6371 };
const angle = (a: readonly number[], b: readonly number[]) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
const steps = ({ face, i, j }: Texel, n: number) =>
  [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].map(([a, b]) => neighbour(face, a, b, n));
/** The texels just outside a face, with the edge texel inside each one is reached from. */
function edgeCrossings(n: number) {
  const out: { inside: Texel; outside: [number, number, number] }[] = [];
  for (let face = 0; face < 6; face++) for (let k = 0; k < n; k++) {
    out.push({ inside: { face, i: 0, j: k }, outside: [face, -1, k] }, { inside: { face, i: n - 1, j: k }, outside: [face, n, k] },
      { inside: { face, i: k, j: 0 }, outside: [face, k, -1] }, { inside: { face, i: k, j: n - 1 }, outside: [face, k, n] });
  }
  return out;
}

describe('cube-face layout: shared/cube-faces.json read in TypeScript', () => {
  it.each([
    ['0 N 0 E', 0, 0, 0], ['0 N 180 E', 0, 180, 1], ['0 N 90 E', 0, 90, 2],
    ['0 N 90 W', 0, -90, 3], ['the north pole', 90, 0, 4], ['the south pole', -90, 0, 5],
  ])('puts %s at the middle of face %i', (_, lat, lon, face) => {
    const t = locate(lat, lon);
    expect(t.face).toBe(face);
    expect([255, 256]).toContain(t.i);
    expect([255, 256]).toContain(t.j);
  });

  it('turns each face as the table says: on face 0 east is +i and north is +j; on face 4 Greenwich is -j', () => {
    // 10 degrees from a face centre is tan(10 deg) / 2 = 0.08816 in s or t: texel floor(0.58816 * 512) = 301,
    // or on the other side floor(0.41184 * 512) = 210.
    expect(locate(0, 10)).toMatchObject({ face: 0, i: 301 });
    expect(locate(10, 0)).toMatchObject({ face: 0, j: 301 });
    expect(locate(80, 0)).toMatchObject({ face: 4, j: 210 });
  });

  it('lands each of the 30 fixture places on its face and texel', () => {
    for (const p of fixture.points) expect(locate(p.latDeg, p.lonDeg), p.name).toEqual({ face: p.face, i: p.i, j: p.j });
  });

  it('gives the latitude and longitude of each fixture texel centre', () => {
    for (const p of fixture.points) {
      const [lat, lon] = latLon(p.face, p.i, p.j);
      expect(lat, p.name).toBeCloseTo(p.texelCentreLatDeg, 8);
      expect(lon, p.name).toBeCloseTo(p.texelCentreLonDeg, 8);
    }
  });

  it('finds every texel of a 64-sample face again from its centre', () => {
    for (let face = 0; face < 6; face++) for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) {
      const [lat, lon] = latLon(face, i, j, 64);
      const back = locate(lat, lon, 64);
      if (back.face !== face || back.i !== i || back.j !== j) expect(back).toEqual({ face, i, j });
    }
  });

  it.each([8, 64, 512])('comes back to the same texel after crossing any of the 24 face edges and stepping back (N = %i)', (n) => {
    for (const { inside, outside } of edgeCrossings(n)) {
      const across = neighbour(...outside, n);
      expect(across.face).not.toBe(inside.face);
      if (!steps(across, n).some((t) => t.face === inside.face && t.i === inside.i && t.j === inside.j)) {
        expect({ from: inside, across }).toBe('a way back');
      }
    }
  });

  it('puts the texel across an edge about as far away as the texel inward', () => {
    for (const n of [8, 64]) for (const { inside, outside } of edgeCrossings(n)) {
      const across = neighbour(...outside, n);
      const inward = neighbour(inside.face, inside.i + (outside[1] === -1 ? 1 : outside[1] === n ? -1 : 0), inside.j + (outside[2] === -1 ? 1 : outside[2] === n ? -1 : 0), n);
      const here = direction(inside.face, inside.i, inside.j, n);
      const ratio = angle(here, direction(across.face, across.i, across.j, n)) / angle(here, direction(inward.face, inward.i, inward.j, n));
      expect(ratio).toBeGreaterThan(0.5);
      expect(ratio).toBeLessThan(1.5);
    }
  });

  it('lays the faces side by side in the atlas, row 0 first', () => {
    expect(atlasIndex(0, 0, 0)).toBe(0);
    expect(atlasIndex(0, 511, 0)).toBe(511);
    expect(atlasIndex(1, 0, 0)).toBe(512);
    expect(atlasIndex(0, 0, 1)).toBe(3072);
    expect(atlasIndex(5, 511, 511)).toBe(6 * 512 * 512 - 1);
  });

  it('covers each face with cells whose solid angles add up to 4 pi / 6', () => {
    for (let face = 0; face < 6; face++) {
      let sum = 0;
      for (let i = 0; i < 512; i++) for (let j = 0; j < 512; j++) sum += cellSteradians(face, i, j);
      expect(Math.abs(sum / 2.0943951023931953 - 1)).toBeLessThan(1e-9);
    }
  });

  it('gives cell areas on the WGS84 ellipsoid that add up to its 510,065,605 km2', () => {
    let sum = 0;
    for (let face = 0; face < 6; face++) for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) sum += cellKm2(face, i, j, 64);
    expect(Math.abs(sum / 510_065_604.944 - 1)).toBeLessThan(1e-6);
  });

  it('on a sphere of 6,371 km, gives a face 85,010,745 km2 and a face edge 7,842.44 km', () => {
    let area = 0, edge = 0;
    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 16; j++) area += cellKm2(2, i, j, 16, SPHERE);
      edge += edgeKm(2, i, 0, 16, SPHERE)[2];
    }
    expect(Math.abs(area / 85_010_745.318 - 1)).toBeLessThan(1e-6);
    expect(Math.abs(edge / 7_842.442448 - 1)).toBeLessThan(1e-6);
  });

  it('gives each texel R squared times its solid angle on a sphere', () => {
    for (const n of [16, 512]) for (const face of [0, 3, 5]) for (const [i, j] of [[0, 0], [n - 1, 0], [0, n >> 1], [n >> 1, n >> 1], [n - 1, n - 1], [7, 11]]) {
      const want = cellSteradians(face, i, j, n) * 6371 ** 2;
      expect(Math.abs(cellKm2(face, i, j, n, SPHERE) / want - 1), `face ${face} (${i}, ${j}) of ${n}`).toBeLessThan(1e-8);
    }
  });

  it('gives a shared edge the same length from both cells', () => {
    for (const [face, i, j] of [[0, 10, 20], [4, 300, 7], [5, 511, 100]]) {
      expect(edgeKm(face, i, j)[1]).toBeCloseTo(edgeKm(face, i + 1, j)[0], 9);
      expect(edgeKm(face, i, j)[3]).toBeCloseTo(edgeKm(face, i, j + 1)[2], 9);
    }
  });

  it('gives each fixture texel the solid angle, area and edge lengths the fixture records for it', () => {
    const near = (got: number, want: number, what: string) => expect(Math.abs(got / want - 1), what).toBeLessThan(1e-12);
    for (const p of fixture.points) {
      near(cellSteradians(p.face, p.i, p.j), p.cellSteradians, `${p.name} sr`);
      near(cellKm2(p.face, p.i, p.j), p.cellKm2, `${p.name} km2`);
      edgeKm(p.face, p.i, p.j).forEach((km, e) => near(km, p.edgeKm[e], `${p.name} edge ${e}`));
    }
  });
});

describe('cube-face layout: edges, corners, meridians and the file itself', () => {
  const origins = layout.faces.map((f) => f.origin);
  const orthogonal = (a: number, b: number) => origins[a].reduce((sum, x, c) => sum + x * origins[b][c], 0) === 0;
  const sum = (...faces: number[]) => [0, 1, 2].map((c) => faces.reduce((x, f) => x + origins[f][c], 0)) as [number, number, number];

  it('puts a direction exactly on an edge or a corner on the lowest face id it touches', () => {
    let edges = 0, corners = 0;
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
      if (!orthogonal(a, b)) continue;
      edges++;
      expect(directionToFace(sum(a, b)).face, `edge ${a}-${b}`).toBe(a);
      for (let c = b + 1; c < 6; c++) if (orthogonal(a, c) && orthogonal(b, c)) {
        corners++;
        expect(directionToFace(sum(a, b, c)).face, `corner ${a}-${b}-${c}`).toBe(a);
      }
    }
    expect([edges, corners]).toEqual([12, 8]);
  });

  it.each([-60, -30, 0, 30, 45, 60])('gives one texel for one meridian however its longitude is written (latitude %i)', (lat) => {
    for (const [a, b] of [[180, -180], [0, 360], [90, -270], [-90, 270], [540, 180], [-540, 180]]) {
      expect(locate(lat, b), `${a} and ${b}`).toEqual(locate(lat, a));
    }
    expect([180, -180, 360, 540, -90, 270].map(wrapLongitude)).toEqual([180, 180, 0, 180, -90, -90]);
  });

  it('refuses a layout that is not the one the readers assume', () => {
    expect(() => checkLayout(layout)).not.toThrow();
    const face0 = layout.faces[0];
    const bad = [
      { ...layout, mapping: 'equiangular' },
      { ...layout, version: 2 },
      { ...layout, faces: [...layout.faces].reverse() },
      { ...layout, atlas: { ...layout.atlas, width: 512 } },
      { ...layout, faces: [{ ...face0, u: [-1, 0, 0] }, ...layout.faces.slice(1)] },
      { ...layout, faces: [{ ...face0, u: face0.v, v: face0.u }, ...layout.faces.slice(1)] },
      { ...layout, faces: [{ ...face0, u: [2, 0, 0] }, ...layout.faces.slice(1)] },
    ];
    for (const l of bad) expect(() => checkLayout(l)).toThrow(/cube-faces.json/);
  });
});
