import { Mesh, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createCutter } from './cutter';
import type { Point } from './kiteSection';

function probeHull() {
  const { root } = createCutter();
  const hull: Mesh[] = [];
  root.updateMatrixWorld();
  root.traverseVisible(part => { if (part instanceof Mesh) hull.push(part); });
  return (from: Point, direction: Point) => {
    const ray = new Raycaster(new Vector3(...from), new Vector3(...direction));
    const [hit] = ray.intersectObjects(hull, false);
    expect(hit, `Missing armour from ${from} towards ${direction}`).toBeDefined();
    return hit.point;
  };
}

it('measures 67.5 m from the tallest aerial to all six split landing shoes', () => {
  const probe = probeHull();
  expect(probe([-2.77, 3.55, 35], [0, 0, -1]).z).toBeCloseTo(33.75, 5);
  for (let i = 0; i < 6; i++) {
    const angle = (i + .5) * Math.PI / 3, c = Math.cos(angle), s = Math.sin(angle);
    for (const offset of [-.46, .46]) {
      const foot = probe([offset * c + 4.86 * s, offset * s - 4.86 * c, -35], [0, 0, 1]);
      expect(foot.z).toBeCloseTo(-33.75, 5);
    }
  }
});

it('keeps the aft shell broad from the shoulders through cargo to the drive collar', () => {
  const probe = probeHull();
  // Offset the rays to miss the capture pads, cargo lock and gun wells.
  for (const [z, halfBeam, halfDepth] of [
    [-6.4, 7.02, 6.93], [-8, 6.91, 6.9], [-12.5, 6.91, 6.9],
    [-16.85, 6.91, 6.9], [-17.73, 6.91, 6.90], [-21.55, 6.86, 6.26],
  ]) {
    for (const side of [-1, 1]) {
      const flank = probe([side * 15, 1.7, z], [-side, 0, 0]);
      const face = probe([-2.2, side * 15, z], [0, -side, 0]);
      expect(side * flank.x, `Flank at z=${z}`).toBeCloseTo(halfBeam, 1);
      expect(side * face.y, `Depth at z=${z}`).toBeCloseTo(halfDepth, 1);
    }
  }
});

it('ends the bow in a flat chamfered rim around the recessed sensors', () => {
  const probe = probeHull();
  const bow = (x: number, y: number) => probe([x, y, 35], [0, 0, -1]).z;
  const rim = 25.95;
  for (const side of [-1, 1]) {
    expect(bow(side * 1.9, .12)).toBeCloseTo(rim);
    expect(bow(.12, side * 1.6)).toBeCloseTo(rim);
    const slot = bow(side * 1.15, .22);
    expect(slot).toBeLessThan(rim - .06);
    expect(slot).toBeGreaterThan(rim - .15);
    const bevel = probe([side * 15, .12, 25.75], [-side, 0, 0]);
    expect(side * bevel.x).toBeCloseTo(2.13, 1);
  }
  const lens = bow(.04, .04);
  expect(lens).toBeLessThan(rim);
  expect(lens).toBeGreaterThan(rim - .06);
});
