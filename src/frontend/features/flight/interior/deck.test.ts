import { Box3, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Crew } from './crew';
import { createDeck } from './deck';

const { root, ceiling, obstacles } = createDeck(16);
const sectors = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4);

// Distance from the centre of a walker to the nearest rotated wall rectangle.
function clearance(radius: number, angle: number, offset = 0, head = 1.85) {
  const x = radius * Math.cos(angle) - offset * Math.sin(angle);
  const y = radius * Math.sin(angle) + offset * Math.cos(angle);
  return Math.min(...obstacles.map(w => {
    if (w.minZ !== undefined && w.minZ > head) return Infinity;
    const c = Math.cos(w.angle), s = Math.sin(w.angle);
    const dx = Math.abs((x - w.x) * c + (y - w.y) * s) - w.hx;
    const dy = Math.abs((y - w.y) * c - (x - w.x) * s) - w.hy;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  }));
}

describe('Arsia pressure deck', () => {
  it('fits the pressure vessel, with the finished floor at zero and removable overhead', () => {
    expect(ceiling.parent).toBe(root);
    expect(ceiling.visible).toBe(false);
    const { min, max } = new Box3().setFromObject(root);
    expect(max.x - min.x).toBeCloseTo(44);
    expect(max.y - min.y).toBeCloseTo(44);
    expect(min.z).toBeCloseTo(-.16);
    expect(max.z).toBeCloseTo(3.34);
  });

  it('accepts only numbered Arsia decks', () => {
    for (const n of [0, 1.5, 33]) expect(() => createDeck(n)).toThrow(RangeError);
    expect(createDeck(1).root.name).toBe('D01');
    expect(createDeck(32).root.name).toBe('D32');
  });

  it('leaves room for a walker on both ring aisles and through all sixteen doors', () => {
    for (let i = 0; i < 360; i++) {
      for (const r of [4.8, 21]) expect(clearance(r, i * Math.PI / 180)).toBeGreaterThan(.3);
    }
    for (const angle of sectors) {
      expect(clearance(6.34, angle)).toBeCloseTo(.85);
      expect(clearance(13.175, angle)).toBeCloseTo(1);
      expect(clearance(6.34, angle, 1.2)).toBe(0);
      expect(clearance(13.175, angle, 1.2)).toBe(0);
      expect(clearance(10, angle + Math.PI / 8)).toBe(0);
      expect(clearance(3, angle)).toBe(0);
      expect(clearance(21.8, angle)).toBe(0);
    }
  });

  it('lets a crew member walk from each lobby entrance to the perimeter rail', () => {
    const gravity = new Vector3(0, 0, -9.81);
    for (const [index, angle] of sectors.entries()) {
      const person = new Crew(obstacles, index);
      const forward = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      person.step(8, forward, () => gravity);
      expect(person.position.dot(forward)).toBeCloseTo(21.61 - .25);
    }
  });

  it('blocks floating crew at the lintels and their sloping corners', () => {
    for (const r of [6.34, 13.175]) {
      expect(clearance(r, 0, 0, 2.2)).toBeGreaterThan(.3);
      expect(clearance(r, 0, .69, 2.2)).toBe(0);
      expect(clearance(r, 0, 0, 2.4)).toBe(0);
    }
  });

  it('has actual openings in the visible structure all the way to the hull', () => {
    root.updateMatrixWorld();
    for (const angle of sectors) {
      const direction = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      const start = direction.clone().multiplyScalar(4.8).setZ(1.8);
      const hits = new Raycaster(start, direction).intersectObject(root);
      expect(hits[0].distance + 4.8).toBeGreaterThan(21.5);
      expect(hits[0].distance + 4.8).toBeLessThan(22);
    }
  });
});
