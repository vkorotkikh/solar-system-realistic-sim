import { Box3, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { KITE } from '../bayDynamics';
import { createCutter } from './cutter';
import { AIRLOCK, PAD_Z } from './kiteSection';
import { createHangar } from './hangar';

describe('Hyperion ventral bay', () => {
  it('matches the thrust deck, overhead and back wall in ship coordinates', () => {
    const bay = createHangar();
    bay.setCutaway(false);
    bay.root.updateMatrixWorld();
    const depth = (x: number, y: number, z: number) =>
      new Raycaster(new Vector3(), new Vector3(x, y, z)).intersectObject(bay.root)[0].distance;
    expect(depth(0, 0, -1)).toBeCloseTo(36, 1);
    expect(depth(0, 0, 1)).toBeCloseTo(36, 1);
    expect(depth(0, 1, 0)).toBeCloseTo(37.7 * 1.125, 3);
  });

  it('meets the twelve yard gallery edges and opens the rail only at the boarding level', () => {
    const bay = createHangar();
    bay.root.updateMatrixWorld();
    const wall = bay.root.getObjectByName('Maintenance bulkhead')!;
    const towardWall = new Vector3(0, 1, 0);
    for (let i = 0; i < 12; i++) {
      const z = -33 + 6 * i;
      const edge = new Raycaster(new Vector3(0, 36, z - .25), towardWall).intersectObject(wall)[0];
      expect(edge.point.y).toBeCloseTo(37.6, 4);
      for (const h of [.59, 1.16]) {
        const rail = new Raycaster(new Vector3(0, 36, z + h), towardWall, 0, 2);
        expect(rail.intersectObject(wall).length > 0).toBe(z !== AIRLOCK.floor);
      }
    }
    expect(bay.root.getObjectByName('Boarding bridge')!.position.y).toBeCloseTo(37.6, 4);
  });

  it('connects gallery 08 to the airlock and retracts the bridge behind the berth', () => {
    const bay = createHangar();
    const bridge = bay.root.getObjectByName('Boarding bridge')!;
    bay.root.updateMatrixWorld();
    expect(AIRLOCK.floor).toBe(9);
    const sample = (y: number) => new Raycaster(
      new Vector3(AIRLOCK.x, y, AIRLOCK.floor + 1), new Vector3(0, 0, -1),
    ).intersectObject(bay.root)[0].point.z;
    // Both landings and all telescoping sections must meet without a step or incline.
    for (let y = AIRLOCK.y + .01; y <= 39; y += .25) {
      expect(sample(y)).toBeCloseTo(AIRLOCK.floor, 5);
    }
    const bounds = new Box3();
    expect(bounds.setFromObject(bridge, true).min.y).toBeCloseTo(AIRLOCK.y, 5);
    for (const x of [-.6, 0, .6]) {
      const route = new Raycaster(new Vector3(x, AIRLOCK.y, AIRLOCK.floor + .6), new Vector3(0, 1, 0));
      expect(route.intersectObject(bay.root)[0].point.y).toBeGreaterThan(40);
    }
    // The airlock fittings project 14 cm beyond the threshold. The sill
    // must fold away from them before any of the walking surfaces rise.
    const sill = bay.root.getObjectByName('Airlock sill')!;
    for (const f of [.025, .05, .1, .25, .5, 1, .05, 0]) {
      bay.setState(1, f);
      bay.root.updateMatrixWorld();
      bounds.setFromObject(sill, true);
      if (bounds.max.z > AIRLOCK.floor + 1e-5) expect(bounds.min.y).toBeGreaterThan(AIRLOCK.y + .14);
      if (f === 1) expect(bounds.setFromObject(bridge, true).min.y).toBeGreaterThan(34);
    }
    expect(bounds.setFromObject(bridge, true).min.y).toBeCloseTo(AIRLOCK.y, 5);
  });

  it('opens both 19.125 m leaves equally and returns them to the centre seam', () => {
    const bay = createHangar();
    const left = bay.root.getObjectByName('Door 1')!;
    const right = bay.root.getObjectByName('Door 2')!;
    for (const f of [0, .4, 1, 0]) {
      bay.setState(f, 0);
      expect(new Box3().setFromObject(left).max.x).toBeCloseTo(-19.125 * f);
      expect(new Box3().setFromObject(right).min.x).toBeCloseTo(19.125 * f);
      expect(new Box3().setFromObject(right).max.z).toBeCloseTo(31.5);
      expect(new Box3().setFromObject(left).min.z).toBeCloseTo(-31.5);
    }
  });

  it('moves the white alignment strips with the doors while both thresholds stay lit', () => {
    const bay = createHangar();
    const fromOutside = (x: number, z: number) =>
      new Raycaster(new Vector3(x, -52, z), new Vector3(0, 1, 0), 0, 9.9);
    // Measured light centres on the yard model relative to station 147.5.
    for (const fraction of [0, .5, 1]) {
      bay.setState(fraction, fraction);
      bay.root.updateMatrixWorld();
      for (const side of [-1, 1]) {
        // The fully retracted strips pass behind the jamb.
        const leaf = bay.root.getObjectByName(side < 0 ? 'Door 1' : 'Door 2')!;
        for (const z of [-18.35, -16.07, -13.79, -11.51, 15.82, 18.1, 20.41, 22.54]) {
          const x = side * (1.49 * 1.125 + 19.125 * fraction);
          expect(fromOutside(x, z).intersectObject(leaf)[0].object.name).toBe(leaf.name + ' lights');
        }
        for (let i = 0; i < 4; i++) {
          const x = side * (2.47 + i * 1.18) * 1.125;
          for (const z of [-32.87, 32.88]) {
            expect(fromOutside(x, z).intersectObject(bay.root)[0].object.name).toBe('Threshold lights');
          }
        }
      }
    }
  });

  it('leaves the full 38.25 m by 63 m ventral aperture clear between the jambs', () => {
    const bay = createHangar();
    bay.setState(1, 1);
    bay.root.updateMatrixWorld();
    const blocked = (x: number, z: number) => new Raycaster(
      new Vector3(x, -52, z), new Vector3(0, 1, 0), 0, 9.9,
    ).intersectObject(bay.root).length > 0;
    for (const s of [-1, 1]) {
      expect(blocked(s * 19.12, 31.49)).toBe(false);
      expect(blocked(s * 19.12, -31.49)).toBe(false);
      expect(blocked(s * 19.13, 0)).toBe(true);
      expect(blocked(0, s * 31.51)).toBe(true);
    }
  });

  it('keeps the berth visible through the cutaway with both leaves shut', () => {
    const bay = createHangar();
    const eye = new Vector3(115, -90, 42);
    const ray = new Raycaster(eye, eye.clone().normalize().negate(), 0, eye.length());
    function occluded() {
      const visible: Mesh[] = [];
      bay.root.traverseVisible(o => { if (o instanceof Mesh) visible.push(o); });
      return ray.intersectObjects(visible, false).length > 0;
    }
    bay.root.updateMatrixWorld();
    expect(occluded()).toBe(false);
    bay.setCutaway(false);
    expect(occluded()).toBe(true);
    bay.setCutaway(true);
    expect(occluded()).toBe(false);
  });

  it('seats four clamp faces and captures the pad shoulders along both load axes', () => {
    const bay = createHangar();
    const kite = createCutter();
    bay.root.updateMatrixWorld();
    kite.root.updateMatrixWorld();
    for (const side of [-1, 1]) {
      for (const z of PAD_Z) {
        const face = new Raycaster(new Vector3(0, 0, z), new Vector3(side, 0, 0));
        expect(face.intersectObject(bay.root)[0].distance).toBeCloseTo(KITE.padOffsetM);
        const centre = new Vector3(side * (KITE.padOffsetM - (z < 0 ? .08 : .2)), 0, z);
        for (const axis of [new Vector3(0, 1, 0), new Vector3(0, 0, 1)]) {
          for (const sign of [-1, 1]) {
            // Look out from the pad and back in from beyond it. The steel
            // lip and the pad shoulder should meet without overlap or a gap.
            const outward = axis.clone().multiplyScalar(sign);
            const lip = new Raycaster(centre, outward).intersectObject(bay.root)[0];
            const outside = centre.clone().addScaledVector(outward, 2);
            const pad = new Raycaster(outside, outward.clone().negate()).intersectObject(kite.root)[0];
            expect(lip.point.distanceTo(pad.point)).toBeLessThan(1e-5);

            // Check the inside of the jaw and its outer edge against the
            // plating, including the lip just forward of the cargo hatch.
            for (const offset of [1.4, 1.66]) {
              const point = outward.clone().multiplyScalar(offset);
              point.z += z;
              const jaw = new Raycaster(point, new Vector3(side, 0, 0)).intersectObject(bay.root)[0];
              point.x = side * 15;
              const hull = new Raycaster(point, new Vector3(-side, 0, 0)).intersectObject(kite.root)[0];
              expect(jaw.distance - side * hull.point.x).toBeGreaterThan(.02);
            }
          }
        }
      }
    }
  });

  it('keeps half a metre clear through the full pitch and straight ventral departure', () => {
    const bay = createHangar();
    bay.setState(1, 1);
    bay.setCutaway(false);
    bay.root.updateMatrixWorld();
    const kite = createCutter();
    kite.root.updateMatrixWorld();
    const v = new Vector3();
    let radius = 0;
    kite.root.traverse(o => {
      if (!(o instanceof Mesh)) return;
      const { position } = o.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
        radius = Math.max(radius, Math.hypot(v.y, v.z));
      }
    });
    const clearance = .5;
    // Pitch stays inside a cylinder about X. During departure towards -Y
    // any point still aft of the pivot (+Y) moves closer to that axis.
    // The cylinder covers it until it crosses Y = 0. Only the forward
    // half needs a straight passage, with the old Y extent now along Z.
    const hull = new Box3().setFromObject(kite.root, true).expandByScalar(clearance);
    const passage = new Box3(
      new Vector3(hull.min.x, -Infinity, hull.min.y),
      new Vector3(hull.max.x, clearance, hull.max.y),
    );
    const triangle = new Box3();
    bay.root.traverse(o => {
      if (!(o instanceof Mesh)) return;
      const { index, attributes } = o.geometry;
      for (let i = 0; i < (index?.count ?? attributes.position.count); i += 3) {
        triangle.makeEmpty();
        for (let j = i; j < i + 3; j++) {
          v.fromBufferAttribute(attributes.position, index?.getX(j) ?? j);
          triangle.expandByPoint(v.applyMatrix4(o.matrixWorld));
        }
        const { min, max } = triangle;
        if (max.x < hull.min.x || min.x > hull.max.x) continue;
        const y = Math.max(0, min.y, -max.y), z = Math.max(0, min.z, -max.z);
        if (Math.hypot(y, z) < radius + clearance) throw new Error(o.name + ' obstructs the turn');
        if (passage.intersectsBox(triangle)) throw new Error(o.name + ' obstructs departure');
      }
    });
  });

  it('withdraws the restraints into the towers and reseats them on return', () => {
    const bay = createHangar();
    for (const f of [0, .5, 1, .5, 0]) {
      bay.setState(1, f);
      bay.root.updateMatrixWorld();
      for (const side of [-1, 1]) {
        const name = side < 0 ? 'Port' : 'Starboard';
        const outward = new Vector3(side, 0, 0);
        const clamp = bay.root.getObjectByName(name + ' clamps')!;
        const ram = bay.root.getObjectByName(name + ' rams')!;
        const ray = new Raycaster(new Vector3(0, 0, PAD_Z[0]), outward);
        expect(ray.intersectObject(clamp)[0].distance).toBeCloseTo(KITE.padOffsetM + 5.9 * f);
        const headBounds = new Box3().setFromObject(clamp);
        const ramBounds = new Box3().setFromObject(ram);
        expect(headBounds[side < 0 ? 'min' : 'max'].x).toBeCloseTo(ramBounds[side < 0 ? 'max' : 'min'].x);
      }
    }
  });
});
