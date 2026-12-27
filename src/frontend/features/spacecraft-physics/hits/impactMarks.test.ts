import { Vector3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { createImpactMarks } from './impactMarks';

describe('marks of hits on a craft', () => {
  it('stands each mark on its wall and tells held, holed and leaking apart by shape', () => {
    const marks = createImpactMarks();
    marks.show([
      { pointM: [1, 2, 3], normal: [0, 1, 0], holed: false, leaking: false },
      { pointM: [4, 0, 0], normal: [0, 0, -1], holed: true, leaking: false },
      { pointM: [4, 0, 0], normal: [0, 0, -1], holed: true, leaking: true }
    ]);
    expect(marks.group.children.map((mark) => mark.children.length)).toEqual([1, 2, 3]);
    const [held, , leaking] = marks.group.children;
    expect(held.position.y).toBeGreaterThan(2);
    expect(new Vector3(0, 0, 1).applyQuaternion(held.quaternion).y).toBeCloseTo(1, 12);
    // The air leaves outward from the hole.
    const jet = leaking.children[2] as Mesh;
    jet.geometry.computeBoundingBox();
    expect(jet.geometry.boundingBox!.min.z).toBeCloseTo(0, 6);
    expect(jet.geometry.boundingBox!.max.z).toBeGreaterThan(5);
    marks.show([]);
    expect(marks.group.children).toHaveLength(0);
    marks.dispose();
  });
});
