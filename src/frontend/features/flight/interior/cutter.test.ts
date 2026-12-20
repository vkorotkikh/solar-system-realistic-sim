import { Box3, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { KITE } from '../bayDynamics';
import { floorZ, createCutter } from './cutter';

describe('Kite', () => {
  it('fits its transfer envelope and meets all four capture pads', () => {
    const { root } = createCutter();
    const bounds = new Box3().setFromObject(root, true);
    expect(bounds.getCenter(new Vector3()).length()).toBeCloseTo(0);
    expect(bounds.max.z).toBe(KITE.lengthM / 2);
    expect(bounds.max.x).toBeCloseTo(KITE.radiusM, 5);
    expect(bounds.max.y).toBeLessThanOrEqual(KITE.radiusM);

    for (const side of [-1, 1]) {
      for (const z of [-10, 10]) {
        const ray = new Raycaster(new Vector3(side * 15, 0, z), new Vector3(-side, 0, 0));
        expect(ray.intersectObject(root)[0].point.x).toBeCloseTo(side * KITE.padOffsetM, 5);
      }
    }
  });

  it('exposes both cabins on each deck and restores the sealed hull', () => {
    const { root, setCutaway } = createCutter();
    root.updateMatrixWorld();
    for (const on of [false, true, true, false]) {
      setCutaway(on);
      const visible: Mesh[] = [];
      root.traverseVisible(o => { if (o instanceof Mesh) visible.push(o); });
      expect(visible.length).toBeLessThanOrEqual(7);
      for (const x of [-3, 3]) {
        for (let z = floorZ(0)+1.5; z < floorZ(10); z += KITE.pitchM) {
          const ray = new Raycaster(new Vector3(x, -10, z), new Vector3(0, 1, 0));
          const hit = ray.intersectObjects(visible)[0];
          expect(hit.object.parent?.name).toBe(on ? 'Ten pressure decks' : 'Ventral armour');
          if (on) expect(hit.point.y).toBeGreaterThanOrEqual(0);
          else expect(hit.point.y).toBeLessThan(-3);
        }
      }
    }
  });

  it('removes the same side from the nose, flank racks, reactor and nozzle', () => {
    const { root, setCutaway } = createCutter();
    root.updateMatrixWorld();
    for (const on of [false, true]) {
      setCutaway(on);
      const visible: Mesh[] = [];
      root.traverseVisible(o => { if (o instanceof Mesh) visible.push(o); });
      const probe = (x: number, z: number) => new Raycaster(new Vector3(x, -15, z), new Vector3(0, 1, 0))
        .intersectObjects(visible)[0];
      for (const [x, z] of [[0, 23.51], [-6.08, 1], [7.44, 1], [0, -18.8]]) {
        expect(probe(x, z).object.parent?.name).toBe(on ? 'Ten pressure decks' : 'Ventral armour');
      }
      const liner = probe(1, -29);
      expect(liner.object.parent?.name).toBe(on ? 'Airframe and drive' : 'Ventral armour');
      expect(Math.sign(liner.point.y)).toBe(on ? 1 : -1);
    }
  });

  it('uses one centred lift at every landing with an unobstructed vertical shaft', () => {
    const kite = createCutter();
    kite.setCutaway(true);
    const car = kite.root.getObjectByName('Central lift car')!;
    for (let i = 0; i < 10; i++) {
      kite.select(i);
      const bounds = new Box3().setFromObject(car, true);
      const centre = bounds.getCenter(new Vector3());
      expect(centre.x).toBeCloseTo(0);
      expect(centre.y).toBeCloseTo(0);
      expect(car.position.z).toBe(floorZ(9-i));
    }
    kite.select(null);
    expect(car.position.z).toBe(9);
    const landings = car.parent!.children.filter(o => o instanceof Mesh);
    for (const x of [-1, -.5, 0, .5, 1]) {
      const ray = new Raycaster(new Vector3(x, 0, floorZ(10)), new Vector3(0, 0, -1), 0, KITE.pitchM*10);
      expect(ray.intersectObjects(landings)).toHaveLength(0);
    }
  });

  it('builds finite indexed triangles with unit normals in every batch', () => {
    createCutter().root.traverse(o => {
      if (!(o instanceof Mesh)) return;
      const { index, attributes } = o.geometry;
      expect(index.count % 3).toBe(0);
      expect(index.array.every((i: number) => i < attributes.position.count)).toBe(true);
      expect(attributes.position.array.every(Number.isFinite)).toBe(true);
      const normal = new Vector3();
      let maxError = 0;
      for (let i = 0; i < attributes.position.count; i++) {
        maxError = Math.max(maxError, Math.abs(normal.fromBufferAttribute(attributes.normal, i).length() - 1));
      }
      expect(maxError).toBeLessThan(1e-5);
    });
  });
});
