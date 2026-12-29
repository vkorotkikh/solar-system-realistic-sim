import { Box3, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { KITE } from '../bayDynamics';
import { floorZ, createCutter, levels } from './cutter';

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

  it('parks at the medbay and moves one compact lift between decks 04 and 10', () => {
    const kite = createCutter();
    kite.setCutaway(true);
    const cars = kite.root.getObjectsByProperty('name', 'Compact lift car');
    expect(cars).toHaveLength(1);
    const [car] = cars;
    expect(levels[3][0]).toBe('Medbay and lab');
    expect(car.position.z).toBe(floorZ(6));
    for (let i = 0; i < 10; i++) {
      if (i <= 3) kite.select(9); // Return from cargo even for ladder-only destinations.
      kite.select(i);
      kite.root.updateMatrixWorld();
      const z = floorZ(Math.min(6, 9 - i));
      expect(car.position.toArray()).toEqual([1.1, 0, z]);
      const down = new Raycaster(new Vector3(1.1, 0, z + .2), new Vector3(0, 0, -1));
      expect(down.intersectObject(car)[0].point.z).toBeCloseTo(z);
    }
    kite.select(null);
    expect(car.position.z).toBe(floorZ(6));
  });

  it('keeps both sides of the narrow platform open at every landing', () => {
    const kite = createCutter();
    kite.setCutaway(true);
    kite.root.updateMatrixWorld();
    const car = kite.root.getObjectByName('Compact lift car')!;
    const meshes = car.parent!.getObjectsByProperty('isMesh', true);
    // Measure the platform itself just below its tread, independent of any fittings.
    const platform = new Vector3(1.1, 0, floorZ(6) - .04);
    for (const sign of [-1, 1]) {
      for (const [dx, dy, halfSpan] of [[sign, 0, .6], [0, sign, .74]]) {
        const direction = new Vector3(dx, dy, 0);
        const ray = new Raycaster(platform.clone().sub(direction), direction);
        expect(ray.intersectObject(car)[0].distance).toBeCloseTo(1 - halfSpan);
      }
    }
    for (let deck = 0; deck <= 6; deck++) {
      kite.select(9 - deck);
      kite.root.updateMatrixWorld();
      for (const y of [-.35, 0, .35]) {
        for (const h of [.4, 1.6]) {
          const ray = new Raycaster(new Vector3(.4, y, floorZ(deck) + h), new Vector3(1, 0, 0), 0, 1.4);
          expect(ray.intersectObjects(meshes)).toHaveLength(0);
        }
      }
    }
  });

  it('closes the lift shaft above deck 04 and connects the upper decks by ladder', () => {
    const { root } = createCutter();
    root.updateMatrixWorld();
    const landings = root.getObjectByName('Ten pressure decks')!.children.filter(o => o instanceof Mesh);
    const down = new Vector3(0, 0, -1);
    const top = floorZ(6) + 2.4;
    for (const x of [.54, 1.1, 1.66]) {
      for (const y of [-.69, 0, .69]) {
        const shaft = new Raycaster(new Vector3(x, y, top), down, 0, top - floorZ(0));
        expect(shaft.intersectObjects(landings)).toHaveLength(0);
      }
      for (const deck of [7, 8, 9]) {
        const floor = new Raycaster(new Vector3(x, 0, floorZ(deck) + .2), down);
        expect(floor.intersectObjects(landings)[0].point.z).toBeCloseTo(floorZ(deck));
      }
    }
    // The opposite side needs a continuous run of rungs from the bridge to the medbay.
    const ladder = new Raycaster(new Vector3(-1.1, .35, floorZ(9)), down, 0, 3 * KITE.pitchM);
    const rungs = [0, ...ladder.intersectObjects(landings).map(hit => hit.distance), ladder.far];
    for (let i = 1; i < rungs.length; i++) expect(rungs[i] - rungs[i-1]).toBeLessThan(.5);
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
