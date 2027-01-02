/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Box3, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import ship from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { commandPressureSlice, createStack } from './stack';

const forward = new Vector3(0, 1, 0);

// Ship coordinates. The 9 m corner cuts put the diagonal walls at |x| + |y| = 47.
function face(i: number) {
  const normal = new Vector3(Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4), 0);
  const tangent = new Vector3(-normal.y, normal.x, 0);
  const radius = i%2 ? 47/Math.SQRT2 : 28;
  const start = (z: number, offset: number) => tangent.clone().multiplyScalar(offset).setZ(z);
  const inside = (z: number, offset: number) => new Raycaster(start(z,offset), normal);
  const outside = (z: number, offset: number) =>
    new Raycaster(start(z,offset).addScaledVector(normal, 40), normal.clone().negate());
  return {radius, inside, outside};
}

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
    // The section follows the ship's X axis through both lift centres.
    expect(floors.geometry.boundingBox!.max.x).toBeCloseTo(28);
    expect(floors.geometry.boundingBox!.min.x).toBeCloseTo(-28);
    expect(floors.geometry.boundingBox!.max.y).toBeCloseTo(28);
    const bounds = new Box3().setFromObject(root);
    expect(bounds.min.z).toBeCloseTo(-56.04);
    expect(bounds.max.z).toBeCloseTo(56.04);
    let calls = 0;
    root.traverseVisible(o => { if (o instanceof Mesh) calls++; });
    expect(calls).toBeLessThan(12);
  });

  it('matches the exported tower, pressure hull, command belt, floors and lift landings', async () => {
    const models = new URL('../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/models/', import.meta.url);
    const file = new URL(ship.vehicleId + '.glb', models);
    const loader = new GLTFLoader().register(() => ({
      name: 'skip-images', loadMaterial: async () => new MeshBasicMaterial(),
    }));
    const {scene} = await loader.parseAsync(Uint8Array.from(readFileSync(file)).buffer, '');
    scene.rotation.x = Math.PI/2; // Restore the +Z bow axis.
    scene.updateMatrixWorld();
    const exterior = scene.getObjectByName('tower-1')!;
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const tower = root.getObjectByName('Armoured tower')!;
    for (const x of [0, 40]) {
      const direction = new Vector3(x ? -1 : 1, 0, 0);
      for (const z of [-54, -34, 1.75, 5.25, 8.75, 54]) for (const y of [1, 21, 25, 28, 32]) {
        const outside = new Raycaster(new Vector3(x, y, 352+z), direction).intersectObject(exterior)[0];
        const cut = new Raycaster(new Vector3(x, y, z), direction).intersectObject(tower)[0];
        expect(cut.point.x).toBeCloseTo(outside.point.x);
        if (z > 0 && y === 1) expect(cut.point.x).toBeCloseTo(x ? 35 : 32.833);
        if (z > 0 && y === 28 && x) expect(cut.point.x).toBeCloseTo(33);
      }
    }
    const hull = root.getObjectByName('Pressure vessel')!;
    const pressure = scene.getObjectByName('shell-1')!.parent!.children
      .filter(o => o.name === 'shell-1' || o.name.startsWith('citadel-'));
    for (let i = 0; i <= 4; i++) {
      const {radius, inside, outside} = face(i);
      const offset = i === 4 ? -3 : 3;
      for (const z of [-54, .18, 1.75, 3.5, 5.25, 8.75, 10.32, 54]) {
        for (const cast of [inside, outside]) {
          const model = cast(352+z, offset).intersectObjects(pressure)[0];
          const ray = cast(z, offset);
          // Skip the chamber walls and their transverse webs on the way to the shell.
          if (cast === inside) ray.near = radius-.01;
          const cut = ray.intersectObject(hull)[0];
          expect(cut.distance).toBeCloseTo(model.distance, 3);
        }
      }
    }
    // Compare the D01 slab and D14 apron on both sides of the open shafts,
    // behind each car and just inside the cropped corner.
    const floors = root.getObjectByName('Transverse floors')!;
    for (const [name, section, z] of [['floors-1', floors, 52.5], ['command-aprons-1', hull, 7]] as const) {
      const model = scene.getObjectByName(name)!;
      for (const side of [-1, 1]) {
        for (const [x,y] of [[26.1,1.54], [26.1,1.56], [27.71,.75], [24,22.99]]) {
          const down = (level: number) => new Raycaster(new Vector3(side*x,y,level+1), new Vector3(0,0,-1), 0, 1);
          const cut = down(z).intersectObject(section)[0];
          const exported = down(352+z).intersectObject(model)[0];
          if (y === 1.54) {
            expect(cut).toBeUndefined();
            expect(exported).toBeUndefined();
          } else {
            expect(cut.distance).toBeCloseTo(exported.distance, 3);
            expect(cut.distance).toBeCloseTo(.84);
          }
        }
      }
    }
    const structure = root.getObjectByName('Bulkheads and fittings')!;
    const landings = scene.getObjectByName('command-floors-1')!;
    for (const sign of [-1, 1]) {
      const direction = new Vector3(sign,0,0);
      const model = new Raycaster(new Vector3(0,12.5,359.08), direction).intersectObject(landings)[0];
      const cut = new Raycaster(new Vector3(0,12.5,7.08), direction).intersectObject(structure)[0];
      expect(cut.distance).toBeCloseTo(model.distance);
      expect(cut.distance).toBeCloseTo(22.2);
    }
  });

  it('keeps both lift wells open across all regular floors and the central hub continuous', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const floors = root.getObjectByName('Transverse floors') as InstancedMesh;
    const positions = floors.geometry.getAttribute('position');
    const rings = new Set<number>();
    for (let i = 0; i < positions.count; i++) {
      const {x,y} = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(floors.matrixWorld);
      if (Math.hypot(x,y) < 26 || y < 1.55) continue;
      const apothem = Math.max(Math.abs(x), y, 28 + (Math.abs(x)+y-47)/Math.SQRT2);
      rings.add(+apothem.toFixed(4));
    }
    expect(rings).toEqual(new Set([26.4, 26.53, 27.78, 28]));
    const down = (x: number, y: number) =>
      new Raycaster(new Vector3(x, y, 60), new Vector3(0,0,-1)).intersectObject(floors);
    expect(down(0, .4)).toHaveLength(29);
    for (const side of [-1, 1]) {
      for (const x of [24.51, 26.1, 26.48, 27.69]) {
        expect(down(side*x, 1.54)).toHaveLength(0);
        expect(down(side*x, 1.56).length).toBeGreaterThanOrEqual(29);
      }
      for (const x of [24.49, 27.71]) expect(down(side*x, .75)).toHaveLength(29);
      for (const x of [19.02, 24, 27.98]) {
        expect(down(side*x, 46.99-x)).toHaveLength(29);
        expect(down(side*x, 47.01-x)).toHaveLength(0);
      }
    }
  });

  it('seals the three whole flats and both half flats and adds segmented armour only over D14–16', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const hull = root.getObjectByName('Pressure vessel')!;
    for (let i = 0; i <= 4; i++) {
      const {radius, inside, outside} = face(i);
      const thickness = (z: number, offset: number) => 40 - outside(z,offset).intersectObject(hull)[0].distance - radius;
      const signs = i === 0 ? [1] : i === 4 ? [-1] : [-1,1];
      for (const sign of signs) {
        for (const d of i%2 ? [2, 6.3] : [2, 7, 12, 18.9]) {
          const offset = sign*d;
          expect(inside(12,offset).intersectObject(hull)[0].distance).toBeCloseTo(radius);
          for (const z of [-.1, 10.6]) expect(thickness(z, offset)).toBeCloseTo(.03);
          for (const z of [.18, 10.32]) expect(thickness(z, offset)).toBeCloseTo(1.16);
          for (const z of [1.75, 5.25, 8.75]) expect(thickness(z, offset)).toBeCloseTo(1.1);
          for (const z of [3.5, 7]) expect(thickness(z, offset)).toBeCloseTo(.88);
        }
        // Four panels per half of a principal flat, one per half of a short flat.
        const width = (19 + .88*(Math.SQRT2-1))/4;
        for (const seam of i%2 ? [0] : [0, width, 2*width, 3*width]) {
          expect(thickness(1.75, sign*(seam+.03))).toBeCloseTo(.88);
          expect(thickness(1.75, sign*(seam+.04))).toBeCloseTo(1.1);
        }
      }
    }
    for (const sign of [-1, 1]) {
      const ray = new Raycaster(new Vector3(18.9, 27.8, sign*60), new Vector3(0, 0, -sign));
      expect(ray.intersectObject(hull)[0].distance).toBeCloseTo(3.96);
    }
    const trunk = new Raycaster(new Vector3(0, 3.39, 12), new Vector3(0,0,-1));
    expect(trunk.intersectObject(hull)[0].point.z).toBeCloseTo(-56);
  });

  it.each([14, 15, 16])('surrounds D%i in plan with one full course of armour in ship axes', number => {
    const hull = commandPressureSlice(number);
    const bounds = new Box3().setFromObject(hull);
    expect(bounds.min.z).toBeCloseTo(-.16);
    expect(bounds.max.z).toBeCloseTo(3.34);
    const down = (x: number, y: number) => new Raycaster(new Vector3(x,y,5), new Vector3(0,0,-1)).intersectObject(hull);
    for (const sign of [-1,1]) {
      for (const y of [-1.54, 0, 1.54]) expect(down(sign*26.1, y)).toHaveLength(0);
      expect(down(sign*26.1, 1.56)[0].point.z).toBeCloseTo(0);
      expect(down(sign*27.72, 0)[0].point.z).toBeCloseTo(0);
      expect(down(sign*23.32, 8.4)).toHaveLength(0); // no web through landing
      expect(down(sign*22, 14.99)).toHaveLength(0); // command well
      expect(down(sign*22, 15.01)[0].point.z).toBeCloseTo(3.34);
      expect(down(sign*22, 15.21)[0].point.z).toBeCloseTo(0);
      expect(down(sign*24.51, 1.56)[0].point.z).toBeCloseTo(3.34);
      expect(down(sign*24.71, 1.56)[0].point.z).toBeCloseTo(0);
      expect(down(-4.4, sign*20)[0].point.z).toBeCloseTo(0); // apron
      for (const u of [-14,-8,-2,2,8,14]) {
        expect(down(u, sign*27.95)[0].point.z).toBeCloseTo(3.34);
        expect(down(sign*27.95, u)[0].point.z).toBeCloseTo(3.34);
      }
    }
    // The command well must be clear and each flat must be closed, including -X and -Y.
    expect(new Raycaster(new Vector3(0,0,5), new Vector3(0,0,-1)).intersectObject(hull)).toHaveLength(0);
    for (let i = 0; i < 8; i++) {
      const {radius, inside, outside} = face(i);
      const inner = inside(1, i%2 ? 5 : 9);
      // Diagonal rays cross a service web before the wall at this offset.
      expect(inner.intersectObject(hull).some(hit => Math.abs(hit.distance - radius) < .001)).toBe(true);
      const thickness = (z: number) => 40 - outside(z,2).intersectObject(hull)[0].distance - radius;
      expect(thickness(1.5)).toBeCloseTo(1.1);
      expect(thickness(-.14)).toBeCloseTo(number === 16 ? 1.16 : .88);
      expect(thickness(3.32)).toBeCloseTo(number === 14 ? 1.16 : .88);
    }
  });

  it('keeps the full-height risers and struts outside the pressure shell and command plating', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const pipes = root.getObjectByName('Service lines and machinery') as InstancedMesh;
    const supports = root.getObjectByName('Bulkheads and fittings') as InstancedMesh;
    const tower = root.getObjectByName('Armoured tower')!;
    const transform = new Matrix4();
    let risers = 0;
    for (let i = 0; i < pipes.count; i++) {
      pipes.getMatrixAt(i, transform);
      if (transform.elements[10] < 112) continue;
      const {x,y} = new Vector3().setFromMatrixPosition(transform).applyMatrix4(pipes.matrixWorld);
      const radius = new Vector3().setFromMatrixScale(transform).x/2;
      const clearance = Math.max(Math.abs(x)-28, Math.abs(y)-28, (Math.abs(x)+Math.abs(y)-47)/Math.SQRT2);
      expect(clearance - radius).toBeGreaterThan(1.16);
      // The narrowest bore is at D32, where the tower corners are cut back for the jets.
      const angle = Math.round(Math.atan2(y,x)/(Math.PI/4))*Math.PI/4;
      const out = new Raycaster(new Vector3(x,y,-55.999), new Vector3(Math.cos(angle),Math.sin(angle),0));
      expect(out.intersectObject(tower)[0]?.distance).toBeGreaterThan(radius);
      risers++;
    }
    expect(risers).toBeGreaterThanOrEqual(11);
    for (let i = 0; i <= 4; i++) {
      const {inside, radius} = face(i);
      const offset = i === 4 ? -2.72 : 2.72;
      for (const z of [-14, -.5, 14]) {
        const ray = inside(z, offset);
        ray.near = radius-.1;
        ray.far = radius+1.2;
        expect(ray.intersectObject(supports)[0]?.distance).toBeCloseTo(radius+.03);
      }
      const belt = inside(.1, offset);
      belt.near = radius-.1;
      belt.far = radius+1.16;
      expect(belt.intersectObject(supports)).toHaveLength(0);
    }
  });

  it('keeps the regular aisles level and routes D17 around receiving, clear of hatches and furniture', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const floors = root.getObjectByName('Transverse floors') as InstancedMesh;
    const fittings = root.getObjectByName('Bulkheads and fittings') as InstancedMesh;
    const lights = root.getObjectByName('Work lights and signs') as InstancedMesh;
    const pipes = root.getObjectByName('Service lines and machinery') as InstancedMesh;
    const positions = floors.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      if (Math.hypot(positions.getX(i),positions.getY(i)) < 26) {
        expect(positions.getZ(i)).toBeLessThanOrEqual(.16);
      }
    }

    // Collect each deck's fittings once, so we can inspect every hatch and threshold.
    const matrix = new Matrix4();
    const decks = ship.decks.filter(d => d.number < 14 || d.number > 16);
    const doors = new Map(decks.map(d => [d.floor_m-352, {inner: [] as number[], outer: 0}]));
    const bounds = new Box3(), obstructions: Vector3[] = [];
    for (const mesh of [fittings, lights, pipes]) {
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const {x,y,z} = new Vector3().setFromMatrixPosition(matrix);
        const level = Math.floor(z/3.5)*3.5, deck = doors.get(level);
        if (!deck) continue;
        const {x: width} = new Vector3().setFromMatrixScale(matrix);
        if (Math.abs(z-level-.18) < .001) {
          if (Math.abs(width-.53) < .001) {
            expect(y).toBeCloseTo(4.2);
            expect(Math.abs(matrix.elements[1])).toBeCloseTo(.53);
            expect(Math.abs(matrix.elements[4])).toBeCloseTo(2);
            deck.inner.push(x);
          } else if (Math.abs(width-.55) < .001) {
            const radial = (x*matrix.elements[0] + y*matrix.elements[1])/width;
            expect(radial).toBeCloseTo(15.175, 3);
            deck.outer++;
          }
        }
        bounds.copy(mesh.geometry.boundingBox!).applyMatrix4(matrix);
        const nearRoom = level === -3.5 && bounds.min.x < 5.3 && bounds.max.x > -5.3;
        const sill = Math.abs(Math.abs(x)-15.175) < .001 && Math.abs(z-level-.18) < .001 && Math.abs(width-.55) < .001;
        const inAisle = !sill && bounds.min.x < 24.49 && bounds.max.x > -24.49
          && (nearRoom ? bounds.min.y < 3.9 && bounds.max.y > 2.6 : bounds.min.y < .8 && bounds.max.y > 0)
          && bounds.min.z < level+2.35 && bounds.max.z > level+(level === -3.5 ? .163 : .161);
        const atLobby = Math.abs(Math.abs(x)-6.34) < .01 && Math.abs(y) < 2.7;
        if (inAisle || atLobby) obstructions.push(new Vector3(x,y,z));
      }
    }
    expect(obstructions).toEqual([]);
    for (const deck of doors.values()) {
      expect(deck.outer).toBe(5);
      expect(deck.inner.sort((a,b) => a-b)).toEqual([-4.2,0,4.2].map(x => expect.closeTo(x)));
    }
  });

  it('links the straight inner wall to four partitions and keeps all three sightlines open', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const structure = root.getObjectByName('Bulkheads and fittings')!;
    const pipes = root.getObjectByName('Service lines and machinery')!;
    const x = 6.7*Math.cos(Math.PI/8), y = 6.7*Math.sin(Math.PI/8);
    // Sample the four wall panels from the cut and the backs of both pairs of returns.
    for (const sign of [-1,1]) {
      for (const offset of [1.02, 3.18, 5.22, 6.05]) {
        const origin = new Vector3(offset*sign, 2.8, -1.85);
        expect(new Raycaster(origin,forward).intersectObject(structure)[0].point.y).toBeCloseTo(4.11);
        const back = new Raycaster(origin.setY(4.8), forward.clone().negate());
        expect(back.intersectObject(structure)[0].point.y).toBeCloseTo(4.29);
      }
      for (const [wall, offset] of [[x,y+.02], [x,4.07], [y,4.3], [y,x-.02]]) {
        const ray = new Raycaster(new Vector3(0,offset,-1.85), new Vector3(sign,0,0));
        expect(ray.intersectObject(structure)[0].distance).toBeCloseTo(wall-.08);
      }
    }
    for (const deck of ship.decks) {
      if (deck.number >= 14 && deck.number <= 16) continue;
      for (const sign of [-1,0,1]) {
        // On D17 the radial sightlines start in the aisle outside receiving.
        const start = deck.number === 17 ? 3.35 : 0;
        const origin = new Vector3(start*sign,start,deck.floor_m-352+1.65);
        const ray = new Raycaster(origin, new Vector3(sign,1,0).normalize(), 0, 15.45-Math.hypot(origin.x,origin.y));
        expect(ray.intersectObjects([structure,pipes])).toHaveLength(0);
      }
    }
  });

  it('cuts the CIC and deeper Gunnery down their aisles, with three sealed backs and GNC intact', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const pods = root.getObjectByName('Command pressure shells')!;
    const structure = root.getObjectByName('Bulkheads and fittings')!;
    const lights = root.getObjectByName('Work lights and signs')!;
    for (const [x,y,z] of [[0,0,0], [8.4,-5.95,3.5], [6,5.95,3.5]]) {
      const along = (offset: number) =>
        new Raycaster(new Vector3(x-6, y+offset, z+1.65), new Vector3(1,0,0), 0, 12);
      const across = (offset: number, sign: number) =>
        new Raycaster(new Vector3(x+.1, y+offset, z+1.65), new Vector3(0,sign,0), 0, 5);
      for (const side of y > 0 ? [-1,1] : [1]) {
        const ends = along(2*side).intersectObject(pods);
        expect(ends.map(hit => hit.point.x)).toEqual([expect.closeTo(x-4.95), expect.closeTo(x+4.915)]);
        const inside = across(0,side).intersectObject(pods)[0];
        const outside = across(5*side,-side).intersectObjects([pods,structure])[0];
        expect(inside.distance).toBeCloseTo(4.565);
        expect(outside.distance).toBeCloseTo(.4);
        const roof = new Raycaster(new Vector3(x+.1,y+side*2,z+3.49), new Vector3(0,0,-1));
        expect(roof.intersectObject(pods)[0].point.z).toBeCloseTo(z+3.41);
        roof.ray.origin.y = y+side*4.45;
        expect(roof.intersectObject(structure)[0].point.z).toBeCloseTo(z+3.46);
        const up = (offset: number) => new Raycaster(new Vector3(x+.1,y+side*offset,z+2.5), new Vector3(0,0,1))
          .intersectObjects([pods,structure,lights])[0].point.z;
        expect(up(.35)).toBeCloseTo(z+.16+3.04);
        expect(up(2.11)).toBeCloseTo(z+.16+(z === 0 ? 3.04 : 2.85));
        const hatch = along(.35*side).intersectObjects([pods,structure,lights]);
        expect(hatch[0].object).toBe(z === 0 ? structure : lights);
        expect(hatch[0].point.x).toBeGreaterThan(x+4.6);
        expect(hatch.at(-1)?.point.x).toBeCloseTo(x+4.915);
      }
      if (y <= 0) expect(across(0,-1).intersectObject(pods)).toHaveLength(0);
    }
    // Both upper GNC brackets must still reach the inner wall in the wider hall.
    for (const x of [2.7, 9.3]) {
      const down = new Raycaster(new Vector3(x,14.84,6.5), new Vector3(0,0,-1));
      expect(down.intersectObject(structure)[0].point.z).toBeCloseTo(6.07);
    }
  });

  it('encloses the three vestibule bays and exposes both lower hatches through the sump opening', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const parts = ['Bulkheads and fittings', 'Command pressure shells', 'Work lights and signs', 'Transverse floors']
      .map(name => root.getObjectByName(name)!);
    const down = new Vector3(0,0,-1), right = new Vector3(1,0,0);
    for (const x of [-6.95,-6.15,-5.35]) {
      const mid = new Vector3(x,0,1.81);
      const side = new Raycaster(mid,forward).intersectObjects(parts)[0];
      expect(side.distance).toBeCloseTo(1.01);
      const ceiling = new Raycaster(mid,new Vector3(0,0,1)).intersectObjects(parts)[0];
      expect(ceiling.point.z).toBeCloseTo(2.7);
      const grating = new Raycaster(new Vector3(x+.1,.4,1.81),down).intersectObjects(parts)[0];
      expect(grating.point.z).toBeCloseTo(.16);
    }
    const entry = new Raycaster(new Vector3(-8.55,.35,1.81),right).intersectObjects(parts)[0];
    expect(entry.point.x).toBeCloseTo(4.795);

    const floor = -3.5+.16;
    for (const y of [-1.42,1.42]) {
      const start = new Vector3(-7.3,y,floor+1.65);
      const rear = new Raycaster(start,right).intersectObjects(parts)[0];
      expect(rear.point.x).toBeCloseTo(4.85);
      const lintel = new Raycaster(new Vector3(-4.9,y,floor+1.65),new Vector3(0,0,1)).intersectObjects(parts)[0];
      expect(lintel.point.z).toBeCloseTo(floor+2.18);
      for (const x of [-12.55,-7.3,-5.1]) {
        const well = new Raycaster(new Vector3(x,y,-.01),down).intersectObjects(parts)[0];
        expect(well.point.z).toBeCloseTo(floor+.002);
      }
    }
    const centre = new Raycaster(new Vector3(-7.3,0,floor+1.65),right).intersectObjects(parts)[0];
    expect(centre.point.x).toBeCloseTo(-4.95);
    for (const x of [-4,0,4]) {
      const across = new Raycaster(new Vector3(x,-1.42,floor+1.65),forward,0,2.84);
      expect(across.intersectObjects(parts)).toHaveLength(0);
    }
    for (const [x,y] of [[-12.65,1.42],[-7,2.54],[-4.8,1.42]]) {
      const sill = new Raycaster(new Vector3(x,y,-.01),down).intersectObjects(parts)[0];
      expect(sill.point.z).toBeCloseTo(-.34);
    }
  });

  it('cuts through the solid D16 lift B landing, its supports and the 8.30 m span', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const structure = root.getObjectByName('Bulkheads and fittings')!;
    // The section retains the positive-Y half. Probe the shoulder outside
    // the bridge so the grating cannot mask a missing slab or guard.
    const edge = (sign: number, z: number) => new Raycaster(new Vector3(-14, 2, z), new Vector3(sign, 0, 0))
      .intersectObject(structure)[0].point.x;
    for (const z of [.08, 1.2]) {
      expect(edge(-1, z)).toBeCloseTo(-18.05, 4);
      expect(edge(1, z) - edge(-1, z)).toBeCloseTo(8.3, 4);
    }
    const across = new Raycaster(new Vector3(-19.17, 4, .08), new Vector3(0, -1, 0));
    expect(across.intersectObject(structure)[0].point.y).toBeCloseTo(3);
    // Probe the wall joint and both sides of each turn in the guard.
    for (const z of [.7, 1.2]) for (const x of [-22.075, -18.155, -18.145, -18.055, -18.045]) {
      const guard = new Raycaster(new Vector3(x, 4, z), new Vector3(0, -1, 0));
      expect(guard.intersectObject(structure)[0].point.y).toBeCloseTo(x < -18.05 ? 3 : 1.1, 4);
    }
    const up = new Vector3(0, 0, 1);
    for (const [x,y] of [[-22.15, 2], [-18.15, 2], [-18, .45]]) {
      const foot = new Raycaster(new Vector3(x, y, -.6), up).intersectObject(structure);
      // The liner starts at -.5 and the supports meet its top at -.34.
      expect(foot[0].point.z).toBeCloseTo(-.5);
      expect(foot[1].point.z).toBeCloseTo(-.34);
    }
  });

  it('supports the D15 spur and D16 side walk while leaving the former rear bridge open', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const structure = root.getObjectByName('Bulkheads and fittings')!;
    const section = structure.parent!;
    // Probe each walk from its own deck so a higher crossing cannot hide gaps.
    function firstFloor(x: number, y: number, level = 0) {
      const origin = section.localToWorld(new Vector3(x-16.85, y, level+1.65));
      const ray = new Raycaster(origin, new Vector3(0, 0, -1));
      return ray.intersectObject(structure)[0]?.point.z;
    }
    for (const x of [22.1,24,26,28,30,31.85,36.4]) expect(firstFloor(x,.55)).toBeCloseTo(-.34);
    for (const [x,y] of [[-4, .55], [2, .55], [8.3, .55], [8.3, 3], [9.9, 5.75],
      [23.8, 5.75], [30, 5.75], [36,5.75], [37.85,.55]]) {
      const top = firstFloor(x, y);
      expect(top).toBeGreaterThanOrEqual(.09);
      expect(top).toBeLessThan(.17);
    }
    for (const [x,y] of [[-4,8.4], [8,8.4], [16.95,-5], [16.95,6], [16.95,14.4], [19.35,-5],
      [24,0], [31.15,-5], [31.15,2], [31.15,14.4], [32.66,8.4], [38,8.4]]) {
      const top = firstFloor(x, y, 3.5);
      expect(top).toBeGreaterThanOrEqual(3.59);
      expect(top).toBeLessThan(3.67);
    }
    expect(firstFloor(8.9, -4, 7)).toBeGreaterThan(7);
    expect(firstFloor(8.9, 1, 7)).toBeLessThan(7);
  });

  it('runs both guides uninterrupted and faces every lift door into the deck', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const structure = root.getObjectByName('Bulkheads and fittings') as InstancedMesh;
    const matrix = new Matrix4();
    const guides: number[] = [];
    for (let i = 0; i < structure.count; i++) {
      structure.getMatrixAt(i, matrix);
      const [x,y,z] = new Vector3().setFromMatrixPosition(matrix).toArray();
      if (Math.hypot(x,y) > 28 || matrix.elements[10] < 112) continue;
      expect(Math.abs(x)).toBeGreaterThan(24.5);
      if (Math.abs(y-1.24) < .01 && z === 0) guides.push(x);
    }
    expect(guides.sort((a,b) => a-b)).toEqual([-27.08, -25.12, 25.12, 27.08].map(x => expect.closeTo(x)));
    for (const deck of ship.decks) {
      const origin = new Vector3(0, .42, deck.floor_m-352+1.65);
      for (const side of [-1, 1]) {
        const ray = new Raycaster(origin, new Vector3(side, 0, 0), 23, 25);
        expect(ray.intersectObject(structure)[0].distance).toBeCloseTo(24.5);
      }
    }
  });

  it('keeps both lift approaches clear via the side walks on D16 and D17, and the upper crossings', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const structure = root.getObjectByName('Bulkheads and fittings')!;
    const pods = root.getObjectByName('Command pressure shells')!;
    const floors = root.getObjectByName('Transverse floors')!;
    for (const [z, y, turnX, lane, returnX] of [
      [-3.5, .35, -6, 3.35, 6], [0, .35, -8.55, 5.75, 21], [3.5, 8.75, .1, .35, 14.3], [7, -8.05],
    ]) {
      const turns = z === 7 ? [] : [[turnX,y], [turnX,lane], [returnX,lane], [returnX,y]];
      const legs = [[-24.48,y], ...turns, [24.3,y]];
      for (let i = 1; i < legs.length; i++) {
        const [x0,y0] = legs[i-1], [x1,y1] = legs[i];
        const dir = new Vector3(x1-x0,y1-y0,0);
        for (const height of [1.2, 2.2]) {
          const ray = new Raycaster(new Vector3(x0,y0,z+height), dir.clone().normalize(), 0, dir.length());
          expect(ray.intersectObjects([structure,pods])).toHaveLength(0);
        }
      }
      for (const side of [-1, 1]) {
        for (const offset of [.3, y]) {
          const down = new Raycaster(new Vector3(23.32*side,offset,z+1.65), new Vector3(0,0,-1));
          expect(down.intersectObjects([structure,floors])[0].point.z).toBeCloseTo(z+.16);
        }
      }
    }
  });

  it('keeps all three berths in the exposed wall rack inside the pressure section', () => {
    const {root} = createStack(ship.decks);
    root.updateMatrixWorld();
    const lamps = root.getObjectByName('Work lights and signs')!;
    const hull = root.getObjectByName('Pressure vessel')!;
    const section = lamps.parent!;
    const axis = new Vector3(0,0,1);
    // Leave room between the innermost rack and the new return at the end of the row.
    const corner = 6.7*Math.cos(Math.PI/8)+.08;
    const clearance = new Raycaster(new Vector3(corner+.001,4.16,-7+1.65), new Vector3(1,0,0));
    const post = clearance.intersectObject(root.getObjectByName('Bulkheads and fittings')!)[0];
    expect(post.distance).toBeGreaterThan(.12);
    expect(post.distance).toBeLessThan(.17);
    const origin = section.localToWorld(new Vector3(8.65-.52, -.86, -7).applyAxisAngle(axis, Math.PI/8));
    const hits = new Raycaster(origin, new Vector3(0,0,1), 0, 3.5).intersectObject(lamps);
    expect(hits.map(hit => hit.distance)).toEqual([expect.closeTo(1.1), expect.closeTo(2.08), expect.closeTo(3.06)]);
    const direction = new Vector3(0,1,0).applyAxisAngle(axis, Math.PI/8).transformDirection(section.matrixWorld);
    const wall = new Raycaster(origin, direction).intersectObject(hull)[0];
    expect(wall.point.y).toBeCloseTo(28);
  });

  it('picks the projecting Intelligence balcony, Gunnery and receiving hatches at oblique angles', () => {
    const {root, pick, select} = createStack(ship.decks);
    const marker = root.getObjectByName('Selected deck')!;
    const section = marker.parent!;
    for (const [n,x,y,z] of [[14,-6,-8.4,7.7], [14,8.9,-8.4,7.7], [14,30,-8.4,7.7], [14,40,-8.4,7.7], [15,16.95,-5.95,5],
      [15,19.35,-5.95,5], [15,25.25,-5.95,5], [15,31.15,-5.95,5], [17,11.9,-2.5,-1.7]]) {
      const point = section.localToWorld(new Vector3(x-16.85, y, z));
      const origin = section.localToWorld(new Vector3(x-16.85, y-18, z+10));
      expect(pick(new Raycaster(origin, point.sub(origin).normalize()))).toBe(n);
      const above = section.localToWorld(new Vector3(x-16.85, y+.2, 14));
      const down = new Raycaster(above, new Vector3(0,0,-1));
      expect(pick(down)).toBe(n);
      select(n);
      root.updateMatrixWorld();
      expect(down.intersectObject(marker)[0].point.z).toBeCloseTo((17-n)*3.5);
      let calls = 0;
      root.traverseVisible(o => { if (o instanceof Mesh) calls++; });
      expect(calls).toBeLessThan(12);
    }
  });

  it('picks every level across the cut face and moves one highlight between floors', () => {
    const {root, pick, select} = createStack([...ship.decks].reverse());
    const marker = root.getObjectByName('Selected deck')!;
    for (const deck of ship.decks) {
      const z = deck.floor_m - 352;
      // Pick the centre, both lift axes and both outer rails of the widened cut.
      for (const x of [-36.13, -26.1, 0, 26.1, 36.13]) {
        expect(pick(new Raycaster(new Vector3(x, -90, z+1.75), forward))).toBe(deck.number);
      }
      select(deck.number);
      expect(marker.visible).toBe(true);
      expect(marker.position.z).toBe(z);
    }
    expect(new Box3().setFromObject(marker).max.x).toBeCloseTo(37.4);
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

  it('tapers the selection band and picking surface with the aft corners', () => {
    const {root, pick, select} = createStack(ship.decks);
    const marker = root.getObjectByName('Selected deck')!;
    for (const [deck,z,y] of [[16,1,31.91], [32,-54,24.879], [16,1,31.91]]) {
      select(deck);
      root.updateMatrixWorld();
      const ray = new Raycaster(new Vector3(33,60,z),forward.clone().negate());
      expect(ray.intersectObject(marker)[0].point.y).toBeCloseTo(y);
      const inside = new Raycaster(new Vector3(33,y-.1,z),forward);
      expect(pick(inside)).toBe(deck);
      const outside = new Raycaster(new Vector3(33,y+.1,z),forward);
      expect(pick(outside)).toBeNull();
    }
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
    // Centre segment of the '6' on the illuminated D16 directory.
    const sign = new Vector3(34.06, -.32, 1.75);
    const lamps = root.getObjectByName('Work lights and signs')!;
    const face = new Raycaster(sign.clone().setY(-2), forward).intersectObject(lamps)[0];
    expect(face.point.y).toBeCloseTo(-.35);
    const origin = scene.localToWorld(new Vector3(110, -130, 48));
    const direction = scene.localToWorld(sign).sub(origin).normalize();
    expect(pick(new Raycaster(origin, direction))).toBe(16);
  });
});
