import { Box3, Group, InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import ship from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { commandPressureSlice, createStack } from './stack';

const forward = new Vector3(0, 1, 0);

describe('Hyperion longitudinal section', () => {
  it('centres 29 octagonal floors outside the command hall on the 352 m station', () => {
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
    // The section goes through opposite vertices, 22.5° off the ship axes.
    expect(floors.geometry.boundingBox!.max.x).toBeCloseTo(22 / Math.cos(Math.PI/8));
    const bounds = new Box3().setFromObject(root);
    expect(bounds.min.z).toBeCloseTo(-56.04);
    expect(bounds.max.z).toBeCloseTo(56.04);
    let calls = 0;
    root.traverseVisible(o => { if (o instanceof Mesh) calls++; });
    expect(calls).toBeLessThan(12);
  });

  it('keeps the lift aperture round and carries the raised aisle around each flat and corner', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const floors = root.getObjectByName('Transverse floors') as InstancedMesh;
    const positions = floors.geometry.getAttribute('position');
    const rings = new Set<number>();
    for (let i = 0; i < positions.count; i++) {
      const {x,y} = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(floors.matrixWorld);
      const radius = Math.hypot(x,y);
      if (radius < 4) expect(radius).toBeCloseTo(3.4, 4);
      if (radius < 20) continue;
      const apothem = Math.max(Math.abs(x), Math.abs(y), (Math.abs(x)+Math.abs(y))/Math.SQRT2);
      rings.add(+apothem.toFixed(4));
    }
    expect(rings).toEqual(new Set([20.4, 20.53, 21.78, 22]));
  });

  it('seals all four retained flats and adds segmented armour only over D14–16', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const hull = root.getObjectByName('Pressure vessel')!;
    for (let i = 1; i <= 4; i++) {
      const normal = new Vector3(Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4), 0);
      const tangent = new Vector3(-normal.y, normal.x, 0);
      function outside(z: number, offset: number) {
        const origin = normal.clone().multiplyScalar(26).addScaledVector(tangent, offset).setZ(z);
        return 26 - new Raycaster(origin, normal.clone().negate()).intersectObject(hull)[0].distance;
      }
      for (const offset of [-7, -2, 2, 7]) {
        const origin = tangent.clone().multiplyScalar(offset).setZ(12);
        expect(new Raycaster(origin, normal).intersectObject(hull)[0].distance).toBeCloseTo(22);
        for (const z of [-.1, 10.6]) expect(outside(z, offset)).toBeCloseTo(22.03);
        for (const z of [.18, 10.32]) expect(outside(z, offset)).toBeCloseTo(23.16);
        for (const z of [1.75, 5.25, 8.75]) expect(outside(z, offset)).toBeCloseTo(23.1);
        for (const z of [3.5, 7]) expect(outside(z, offset)).toBeCloseTo(22.88);
      }
      expect(outside(1.75, 0)).toBeCloseTo(22.88);
    }
    for (const sign of [-1, 1]) {
      const ray = new Raycaster(new Vector3(8, 21.8, sign*60), new Vector3(0, 0, -sign));
      expect(ray.intersectObject(hull)[0].distance).toBeCloseTo(3.96);
    }
    const trunk = new Raycaster(new Vector3(0, 3.39, 12), new Vector3(0,0,-1));
    expect(trunk.intersectObject(hull)[0].point.z).toBeCloseTo(10.66);
  });

  it.each([14, 15, 16])('surrounds D%i in plan with one full course of armour in ship axes', number => {
    const hull = commandPressureSlice(number);
    const bounds = new Box3().setFromObject(hull);
    expect(bounds.min.z).toBeCloseTo(-.16);
    expect(bounds.max.z).toBeCloseTo(3.34);
    const down = (x: number, y: number) => new Raycaster(new Vector3(x,y,5), new Vector3(0,0,-1)).intersectObject(hull);
    for (const sign of [-1,1]) {
      expect(down(-4.4, sign*17)).toHaveLength(0); // open lift
      expect(down(-4.4, sign*20)[0].point.z).toBeCloseTo(0); // apron
      expect(down(8, sign*20)[0].point.z).toBeCloseTo(3.34); // web
    }
    // The command well must be clear and each flat must be closed, including -X and -Y.
    expect(new Raycaster(new Vector3(0,0,5), new Vector3(0,0,-1)).intersectObject(hull)).toHaveLength(0);
    for (let i = 0; i < 8; i++) {
      const normal = new Vector3(Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4), 0);
      const tangent = new Vector3(-normal.y, normal.x, 0);
      const inner = new Raycaster(tangent.clone().multiplyScalar(9).setZ(1), normal);
      // Diagonal rays cross a service web before the wall at this offset.
      expect(inner.intersectObject(hull).some(hit => Math.abs(hit.distance - 22) < .001)).toBe(true);
      function outer(z: number) {
        const origin = normal.clone().multiplyScalar(26).addScaledVector(tangent, 2).setZ(z);
        return 26 - new Raycaster(origin, normal.clone().negate()).intersectObject(hull)[0].distance;
      }
      expect(outer(1.5)).toBeCloseTo(23.1);
      expect(outer(-.14)).toBeCloseTo(number === 16 ? 23.16 : 22.88);
      expect(outer(3.32)).toBeCloseTo(number === 14 ? 23.16 : 22.88);
    }
  });

  it('keeps the full-height risers and struts outside the pressure shell and command plating', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const pipes = root.getObjectByName('Service lines and machinery') as InstancedMesh;
    const supports = root.getObjectByName('Bulkheads and fittings') as InstancedMesh;
    const transform = new Matrix4();
    let risers = 0;
    for (let i = 0; i < pipes.count; i++) {
      pipes.getMatrixAt(i, transform);
      if (transform.elements[10] < 112) continue;
      const {x,y} = new Vector3().setFromMatrixPosition(transform).applyMatrix4(pipes.matrixWorld);
      const outer = Math.max(Math.abs(x), Math.abs(y), (Math.abs(x)+Math.abs(y))/Math.SQRT2);
      expect(outer - new Vector3().setFromMatrixScale(transform).x/2).toBeGreaterThan(23.16);
      risers++;
    }
    expect(risers).toBeGreaterThanOrEqual(11);
    for (let i = 1; i <= 4; i++) {
      const normal = new Vector3(Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4), 0);
      const origin = new Vector3(-normal.y, normal.x, 0).multiplyScalar(2.72);
      for (const z of [-14, -.5, 14]) {
        const ray = new Raycaster(origin.clone().setZ(z), normal, 21.9, 23.2);
        expect(ray.intersectObject(supports)[0]?.distance).toBeCloseTo(22.03);
      }
      const belt = new Raycaster(origin.setZ(.1), normal, 21.9, 23.16);
      expect(belt.intersectObject(supports)).toHaveLength(0);
    }
  });

  it('shows the protected CIC jambs on both ends and the four side plates', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const structure = root.getObjectByName('Bulkheads and fittings')!;
    const section = structure.parent!;
    function clearance(x: number, y: number, dx: number, dy: number) {
      const origin = section.localToWorld(new Vector3(x-8.7, y, 1.65));
      const direction = new Vector3(dx,dy,0).transformDirection(section.matrixWorld);
      return new Raycaster(origin, direction).intersectObject(structure)[0].distance;
    }
    expect(clearance(11, 1.3, 1, 0)).toBeCloseTo(.42);
    expect(clearance(23, 1.3, -1, 0)).toBeCloseTo(.72);
    for (const x of [13, 15.5, 18, 20.5]) expect(clearance(x, 6, 0, -1)).toBeCloseTo(1.16);
    expect(clearance(16.85, 6, 0, -1)).toBeCloseTo(1.31);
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
    const sign = new Vector3(26.42, -.32, 1.75).applyAxisAngle(new Vector3(0,0,1), Math.PI/8);
    const origin = scene.localToWorld(new Vector3(110, -130, 48));
    const direction = scene.localToWorld(sign).sub(origin).normalize();
    expect(pick(new Raycaster(origin, direction))).toBe(16);
  });
});
