import { Box3, Group, InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import ship from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { createStack } from './stack';

const forward = new Vector3(0, 1, 0);

describe('Hyperion longitudinal section', () => {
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

  it('shows the three occupied aisles and keeps the CIC open from front to rear', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const pods = root.getObjectByName('Command pressure shells') as InstancedMesh;
    const section = pods.parent!;
    const structure = root.getObjectByName('Bulkheads and fittings')!;
    const transform = new Matrix4();
    pods.geometry.computeBoundingBox();
    expect(pods.count).toBe(3);
    const expected = [
      [11.9, 21.8, 0, 4.6, 0],
      [12.55, 17.55, -6.35, 2.8, 3.5],
      [19.65, 23.6, 3.05, 2.8, 3.5],
    ];
    for (const [i, [front, back, y, half, z]] of expected.entries()) {
      pods.getMatrixAt(i, transform);
      const bounds = pods.geometry.boundingBox!.clone().applyMatrix4(transform);
      expect(bounds.min.x+8.7).toBeCloseTo(front);
      expect(bounds.max.x+8.7).toBeCloseTo(back);
      expect(bounds.min.y).toBeCloseTo(y);
      expect(bounds.max.y).toBeCloseTo(y+half);
      expect(bounds.min.z).toBeCloseTo(z+.16);
      expect(bounds.max.z).toBeLessThan(z+3.5);

      // Blind rear bulkheads on D15. Through aisle to the rear landing on D16.
      const origin = section.localToWorld(new Vector3(front-9.2, y+.35, z+1.65));
      const direction = new Vector3(1,0,0).transformDirection(section.matrixWorld);
      const ray = new Raycaster(origin, direction, 0, back-front+1);
      const hits = ray.intersectObjects([structure, pods], false);
      if (z === 0) expect(hits).toHaveLength(0);
      else expect(section.worldToLocal(hits[0].point).x+8.7).toBeCloseTo(back-.24);
    }
  });

  it('leaves a common well beside the D14 balcony, two D15 crossings and D16 return walk', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const structure = root.getObjectByName('Bulkheads and fittings')!;
    const section = structure.parent!;
    // Sample the centre beams from just below the vault, in local hall metres.
    function firstFloor(x: number, y: number) {
      const origin = section.localToWorld(new Vector3(x-8.7, y, 9.5));
      const ray = new Raycaster(origin, new Vector3(0, 0, -1));
      return ray.intersectObject(structure)[0]?.point.z;
    }
    expect(firstFloor(8, 6)).toBeCloseTo(-.34);
    for (const [x,y] of [[8, .55], [9.93, 3], [17, 5.75], [22.775, 2]]) {
      const top = firstFloor(x, y);
      expect(top).toBeGreaterThanOrEqual(.09);
      expect(top).toBeLessThan(.17);
    }
    for (const [x,y] of [[8, 8.4], [11.6, 6], [16, 8.4], [18.7, 7]]) {
      const top = firstFloor(x, y);
      expect(top).toBeGreaterThanOrEqual(3.59);
      expect(top).toBeLessThan(3.67);
    }
    expect(firstFloor(11.95, -4)).toBeGreaterThan(7);
    expect(firstFloor(11.95, 1)).toBeLessThan(7);
  });

  it('interrupts the central guides at the armour and runs the local lift outside the lobby', () => {
    const {root} = createStack(ship.decks);
    const structure = root.getObjectByName('Bulkheads and fittings') as InstancedMesh;
    const transform = new Matrix4();
    const guides: number[][] = [];
    for (let i = 0; i < structure.count; i++) {
      structure.getMatrixAt(i, transform);
      const [x,y,z] = new Vector3().setFromMatrixPosition(transform).toArray();
      const height = transform.elements[10];
      if (Math.abs(x-3.16)<.01 && y === 0 && height > 4) guides.push([z-height/2, z+height/2]);
    }
    expect(guides).toEqual([[-56, -.5], [expect.closeTo(10.66), expect.closeTo(56)]]);
    const section = structure.parent!;
    root.updateMatrixWorld();
    for (const z of [1.6, 5.1, 8.6]) {
      const origin = section.localToWorld(new Vector3(-4.405+.4, 0, z));
      const direction = new Vector3(0,1,0).transformDirection(section.matrixWorld);
      const hits = new Raycaster(origin, direction).intersectObject(structure);
      expect(hits[0].distance).toBeCloseTo(14.935);
      expect(hits[1].distance).toBeCloseTo(18.5);
    }
  });

  it('keeps all three berths in the exposed wall rack inside the pressure section', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const lamps = root.getObjectByName('Work lights and signs')!;
    const hull = root.getObjectByName('Pressure vessel')!;
    const section = lamps.parent!;
    const origin = section.localToWorld(new Vector3(8, .86, -7));
    const hits = new Raycaster(origin, new Vector3(0,0,1), 0, 3.5).intersectObject(lamps);
    expect(hits.map(hit => hit.distance)).toEqual([expect.closeTo(1.1), expect.closeTo(2.08), expect.closeTo(3.06)]);
    const direction = new Vector3(0,1,0).transformDirection(section.matrixWorld);
    const wall = new Raycaster(origin, direction).intersectObject(hull)[0];
    expect(wall.distance).toBeGreaterThan(19);
  });

  it('picks the projecting Intelligence balcony and Gunnery station at oblique angles', () => {
    const {root, pick, select} = createStack(ship.decks);
    const section = root.getObjectByName('Selected deck')!.parent!;
    for (const [n,x,y,z] of [[14,11.95,-8.4,7.7], [15,15,-6.35,5]]) {
      const point = section.localToWorld(new Vector3(x-8.7, y, z));
      const origin = section.localToWorld(new Vector3(x-8.7, y-18, z+10));
      expect(pick(new Raycaster(origin, point.sub(origin).normalize()))).toBe(n);
      const above = section.localToWorld(new Vector3(x-8.7, y+.2, 14));
      expect(pick(new Raycaster(above, new Vector3(0,0,-1)))).toBe(n);
      select(n);
      let calls = 0;
      root.traverseVisible(o => { if (o instanceof Mesh) calls++; });
      expect(calls).toBeLessThan(12);
    }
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
