import { Box3, Group, InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import ship from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { createStack } from './stack';

const forward = new Vector3(0, 1, 0);

describe('Arsia longitudinal section', () => {
  it('centres the annular floors outside the command hall on the 352 m station', () => {
    const {root, select} = createStack(ship.decks);
    select(16);
    const floors = root.getObjectByName('Transverse floors') as InstancedMesh;
    const annular = ship.decks.filter(d => d.number < 14 || d.number > 16);
    expect(floors.count).toBe(29);
    const transform = new Matrix4();
    for (let i = 0; i < floors.count; i++) {
      floors.getMatrixAt(i, transform);
      expect(new Vector3().setFromMatrixPosition(transform).z).toBe(annular[i].floor_m - 352);
    }
    floors.geometry.computeBoundingBox();
    expect(floors.geometry.boundingBox!.max.x).toBeCloseTo(22);
    const bounds = new Box3().setFromObject(root);
    expect(bounds.min.z).toBeCloseTo(-56);
    expect(bounds.max.z).toBeCloseTo(56);
    let calls = 0;
    root.traverseVisible(o => { if (o instanceof Mesh) calls++; });
    expect(calls).toBeLessThan(12);
  });

  it('leaves a three-deck well beside the staggered bridges in the square section', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const structure = root.getObjectByName('Bulkheads and fittings')!;
    const section = structure.parent!;
    // Cast down from just below the common ceiling. X and Y are measured
    // along and into the cut face, Z is relative to the floor of D16.
    function firstFloor(x: number, y: number) {
      const origin = section.localToWorld(new Vector3(x, y, 9.5));
      const ray = new Raycaster(origin, new Vector3(0, 0, -1));
      return ray.intersectObject(structure)[0]?.point.z;
    }
    expect(firstFloor(1, 6)).toBeCloseTo(.06);
    expect(firstFloor(1, .5)).toBeLessThan(.3);
    expect(firstFloor(1, 8.4)).toBeCloseTo(3.66);
    expect(firstFloor(-10, 5)).toBeGreaterThanOrEqual(7);
    expect(firstFloor(4.15, 7)).toBeCloseTo(7.16);
    expect(firstFloor(10.08, 7)).toBeCloseTo(3.66);
  });

  it('picks every level through the open trunk and moves one highlight between floors', () => {
    const {root, pick, select} = createStack([...ship.decks].reverse());
    const marker = root.getObjectByName('Selected deck')!;
    for (const deck of ship.decks) {
      const z = deck.floor_m - 352;
      expect(pick(new Raycaster(new Vector3(0, -90, z+1.75), forward))).toBe(deck.number);
      select(deck.number);
      expect(marker.visible).toBe(true);
      expect(marker.position.z).toBe(z);
    }
    select(0);
    expect(marker.visible).toBe(false);
  });

  it('rejects misses, respects ray ranges and picks the outermost level from either end', () => {
    const {pick} = createStack(ship.decks);
    expect(pick(new Raycaster(new Vector3(38, -100, 1), forward))).toBeNull();
    expect(pick(new Raycaster(new Vector3(0, -100, 57), forward))).toBeNull();
    expect(pick(new Raycaster(new Vector3(0, -100, 1), forward, 0, 40))).toBeNull();
    expect(pick(new Raycaster(new Vector3(0, 10, 90), new Vector3(0, 0, -1)))).toBe(1);
    expect(pick(new Raycaster(new Vector3(0, 10, -90), new Vector3(0, 0, 1)))).toBe(32);
  });

  it('still picks the section when the camera orbits into the exposed interior', () => {
    const {pick} = createStack(ship.decks);
    expect(pick(new Raycaster(new Vector3(0, 10, 1), new Vector3(0, -1, 0)))).toBe(16);
  });

  it('resolves the deck sign in world space even before the first render', () => {
    const {root, pick} = createStack(ship.decks);
    const scene = new Group();
    scene.add(root);
    scene.position.set(-25, 44, 12);
    scene.scale.setScalar(.5);
    scene.rotation.x = Math.PI / 3;
    const sign = new Vector3(24.82, -.32, 1.75).applyAxisAngle(new Vector3(0,0,1), Math.PI/8);
    const origin = scene.localToWorld(new Vector3(110, -130, 48));
    const direction = scene.localToWorld(sign).sub(origin).normalize();
    expect(pick(new Raycaster(origin, direction))).toBe(16);
  });
});
