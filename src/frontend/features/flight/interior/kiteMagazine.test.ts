import { Box3, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { createKiteDetail, floorZ } from './cutter';
import { magazine } from './kiteOperations';
import { Section, type Point } from './kiteSection';

it('fits six separate PDC cassettes below the D08 hoist with room to pull each forward', () => {
  const deck = createKiteDetail(7);
  deck.updateMatrixWorld();
  const z = floorZ(2);
  const surface = ([x, y, h]: Point, direction: Point) => {
    const ray = new Raycaster(new Vector3(x, y, z + h), new Vector3(...direction));
    return ray.intersectObject(deck)[0].point;
  };
  for (const x of [2.63, 3.56, 4.49]) {
    for (const h of [.445, .965]) {
      // Probe from the gaps beside, above and behind each box. Pass just
      // inboard of the red strap to measure the body without its fittings.
      const left = surface([x - .455, 1, h], [1, 0, 0]).x;
      const right = surface([x + .455, 1, h], [-1, 0, 0]).x;
      const bottom = surface([x, 1, h - .24], [0, 0, 1]).z;
      const top = surface([x, 1, h + .24], [0, 0, -1]).z;
      const front = surface([x + .333, -1, h], [0, 1, 0]).y;
      const back = surface([x + .333, 1.82, h], [0, -1, 0]).y;
      expect(right - left).toBeCloseTo(.88);
      expect(top - bottom).toBeCloseTo(.47);
      expect(back - front).toBeCloseTo(1.29);
      const grip = surface([x, -1, h], [0, 1, 0]).y;
      expect(front - grip).toBeGreaterThan(.1);
      expect(back - grip).toBeLessThan(1.45); // Clear width of the handling aisle.
    }
  }
});

it.each([false, true])('keeps both full-size reserve drums behind D08 guards and off the aisle (near %s)', near => {
  const section = new Section(true, near);
  magazine(section, 0);
  const fittings = section.build('D08');
  const hit = (start: Point, direction: Point) =>
    new Raycaster(new Vector3(...start), new Vector3(...direction)).intersectObject(fittings)[0].point;
  expect(new Box3().setFromObject(fittings).min.y).toBeGreaterThan(.35);
  for (const h of [.755, 1.865]) {
    // Measure the closed drums from inside the shrouds, clear of the retaining rings.
    const left = hit([-.23, 1.35, h], [1, 0, 0]).x;
    const right = hit([1.83, 1.35, h], [-1, 0, 0]).x;
    const bottom = hit([.8, 1.35, h - .48], [0, 0, 1]).z;
    const top = hit([.8, 1.35, h + .48], [0, 0, -1]).z;
    expect(right - left).toBeCloseTo(2);
    expect(top - bottom).toBeCloseTo(.9);
    const drum = hit([.8, 0, h], [0, 1, 0]).y;
    expect(drum).toBeCloseTo(.9);
    // The inspection opening has a protective rib on either side, and
    // a closed backing beyond the full .9 m drum depth.
    const backing = hit([.8, drum + .91, h], [0, 1, 0]).y;
    expect(backing).toBeLessThan(1.99); // D08 pressure wall
    for (const side of [-1, 1]) {
      for (const dz of [-.14, 0, .14]) {
        const rib = hit([.8, drum - .11, h + dz], [side, 0, 0]).x;
        expect(Math.abs(rib - .8)).toBeLessThan(.45);
      }
    }
    for (const offset of [-.32, .32]) {
      const guard = hit([.8, 0, h + offset], [0, 1, 0]).y;
      expect(guard).toBeGreaterThan(.68);
      expect(guard).toBeLessThan(drum);
    }
  }
});
