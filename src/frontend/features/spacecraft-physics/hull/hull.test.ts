import { describe, expect, it } from 'vitest';
import { HullBuilder, zoneAreasM2, type Vec3 } from './hull';
import { buildOccluder } from './occlusion';
import { annulus, areaM2, dome, facesAwayFrom, tube } from './primitives';
import { SHIELDS } from './shields';

const cabin = { id: 'cabin', name: 'Cabin', kind: 'cabin' as const, volumeM3: 50, volume: { evidence: 'assumed' as const, source: 'test' } };
const shield = SHIELDS['iss-us-whipple'];

describe('wall surfaces', () => {
  it('face outward and have the area of the shape', () => {
    const barrel = tube([1, 2, 3], [1, 2, 13], 2);
    expect(facesAwayFrom(barrel, [1, 2, 8])).toBe(true);
    expect(areaM2(barrel) / (2 * Math.PI * 2 * 10)).toBeCloseTo(1, 2);
    const cone = tube([0, 0, 0], [4, 0, 0], 3, 0);
    expect(facesAwayFrom(cone, [1, 0, 0])).toBe(true);
    const cap = dome([0, 0, 0], [0, 1, 0], 2, 2);
    expect(facesAwayFrom(cap, [0, 0, 0])).toBe(true);
    expect(areaM2(cap) / (2 * Math.PI * 4)).toBeGreaterThan(0.97);
    expect(areaM2(annulus([0, 0, 0], [0, 0, -1], 3, 1)) / (Math.PI * 8)).toBeCloseTo(1, 2);
    expect(facesAwayFrom(annulus([0, 0, 0], [0, 0, -1], 3, 1), [0, 0, 1])).toBe(true);
  });
});

describe('collecting a hull', () => {
  it('keeps the area when it cuts long walls into short pieces', () => {
    const wall = tube([0, 0, 0], [0, 0, 20], 2);
    const hull = new HullBuilder('t', 'Test', 'test', 1).compartment(cabin).shield(shield)
      .zone({ id: 'side', name: 'Side', compartmentId: 'cabin', shieldId: shield.id }).wall(wall, 'side').build();
    expect(zoneAreasM2(hull)[0]).toBeCloseTo(areaM2(wall), 6);
    expect(hull.elements.length).toBeGreaterThan(48 * 2 * 15);
    for (const { a, b, c, normal, centroid } of hull.elements) {
      // No piece is longer than a strip's depth and its side together.
      for (const [p, q] of [[a, b], [b, c], [c, a]] as const) expect(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])).toBeLessThan(1.3);
      expect(normal[0] * centroid[0] + normal[1] * centroid[1]).toBeGreaterThan(0);
    }
  });

  it('refuses walls, zones and shields that do not belong together', () => {
    const builder = new HullBuilder('t', 'Test', 'test').compartment(cabin).shield(shield);
    expect(() => builder.zone({ id: 'z', name: 'z', compartmentId: 'nowhere', shieldId: shield.id })).toThrow();
    expect(() => builder.zone({ id: 'z', name: 'z', compartmentId: 'cabin', shieldId: 'none' })).toThrow();
    expect(() => builder.wall(tube([0, 0, 0], [0, 0, 1], 1), 'z')).toThrow();
    builder.zone({ id: 'z', name: 'z', compartmentId: 'cabin', shieldId: shield.id });
    expect(() => builder.build()).toThrow();
  });
});

describe('what stands in the way', () => {
  it('gives the same answer as trying every triangle', () => {
    const triangles = Float64Array.from([
      ...tube([0, 0, 0], [0, 0, 10], 2), ...tube([5, 0, 3], [9, 4, 3], 1), ...annulus([0, 6, 2], [1, 1, 0], 2, 1)
    ]);
    const all = buildOccluder(triangles);
    const singles = Array.from({ length: triangles.length / 9 }, (_, t) => buildOccluder(triangles.slice(t * 9, t * 9 + 9)));
    let blocked = 0;
    for (let k = 0; k < 300; k += 1) {
      const origin: Vec3 = [Math.sin(k) * 12, Math.cos(k * 1.7) * 12, Math.sin(k * 0.3) * 12];
      const aim: Vec3 = [2 - origin[0] + Math.sin(k * 5) * 4, 1 - origin[1] + Math.cos(k * 3) * 4, 4 - origin[2]];
      const size = Math.hypot(...aim);
      const direction: Vec3 = [aim[0] / size, aim[1] / size, aim[2] / size];
      const answer = all.blocked(origin, direction);
      expect(answer).toBe(singles.some((one) => one.blocked(origin, direction)));
      if (answer) blocked += 1;
    }
    expect(blocked).toBeGreaterThan(50);
    expect(blocked).toBeLessThan(290);
  });
});
