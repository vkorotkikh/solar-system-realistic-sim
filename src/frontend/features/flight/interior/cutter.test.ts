import { Box3, Mesh, Raycaster, Triangle, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { KITE } from '../bayDynamics';
import { createCutter, createKiteDetail, createKiteWalkSection, floorZ, levels } from './cutter';
import { axialPort, bowPort, sternPort } from './kiteHull';
import { AIRLOCK, CARGO_LOCK, PAD_Z, halfWidth, type Point } from './kiteSection';
import { KiteWalk } from './kiteWalk';

// Three's raycaster also intersects meshes beneath hidden parents.
function visibleMeshes(root: Object3D) {
  root.updateMatrixWorld();
  const meshes: Mesh[] = [];
  root.traverseVisible(o => { if (o instanceof Mesh) meshes.push(o); });
  return meshes;
}

function surface(meshes: Mesh[], from: Point, direction: Point) {
  const ray = new Raycaster(new Vector3(...from), new Vector3(...direction));
  const [hit] = ray.intersectObjects(meshes);
  expect(hit, `No surface from ${from} towards ${direction}`).toBeDefined();
  return hit.point;
}

// Test narrow braces and rails against the whole body. Reject triangles outside
// the route before checking the individual positions of a climber.
function expectClear(meshes: Mesh[], ...volumes: Box3[]) {
  const face = new Triangle(), bounds = new Box3(), route = new Box3();
  for (const volume of volumes) route.union(volume);
  for (const { name, geometry, matrixWorld } of meshes) {
    const indices = geometry.index!.array;
    for (let i = 0; i < indices.length; i += 3) {
      face.setFromAttributeAndIndices(geometry.attributes.position, indices[i], indices[i + 1], indices[i + 2]);
      face.a.applyMatrix4(matrixWorld);
      face.b.applyMatrix4(matrixWorld);
      face.c.applyMatrix4(matrixWorld);
      bounds.makeEmpty().expandByPoint(face.a).expandByPoint(face.b).expandByPoint(face.c);
      if (!route.intersectsBox(bounds)) continue;
      for (const volume of volumes) {
        if (volume.intersectsBox(bounds) && volume.intersectsTriangle(face)) {
          throw new Error(`${name} obstructs the passage near ${face.getMidpoint(new Vector3()).toArray()}`);
        }
      }
    }
  }
}

describe('Kite', () => {
  it('fits its transfer envelope and meets all four capture pads', () => {
    const { root } = createCutter();
    const bounds = new Box3().setFromObject(root, true);
    expect(bounds.getCenter(new Vector3()).length()).toBeCloseTo(0);
    expect(bounds.max.z).toBe(KITE.lengthM / 2);
    expect(bounds.min.z).toBe(-KITE.lengthM / 2);
    expect(bounds.getSize(new Vector3()).x).toBeCloseTo(24.2, 5);
    expect(bounds.max.x).toBeCloseTo(KITE.radiusM, 5);
    expect(bounds.max.y).toBeLessThanOrEqual(KITE.radiusM);

    // A flat turret cheek can exceed the radial limit even at the correct beam.
    const point = new Vector3();
    let radius = 0;
    for (const mesh of visibleMeshes(root)) {
      const { position } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        radius = Math.max(radius, Math.hypot(point.x, point.y));
      }
    }
    expect(radius).toBeCloseTo(KITE.radiusM, 5);

    for (const side of [-1, 1]) {
      for (const z of PAD_Z) {
        const ray = new Raycaster(new Vector3(side * 15, 0, z), new Vector3(-side, 0, 0));
        expect(ray.intersectObject(root)[0].point.x).toBeCloseTo(side * KITE.padOffsetM, 5);
      }
    }
  });

  it('aligns all twelve pitch and departure jet exits with their exhausts', () => {
    const hull = visibleMeshes(createCutter().root);
    for (const side of [-1, 1]) {
      for (const face of [-1, 1]) {
        const pitch = (x: number, z: number) =>
          face * surface(hull, [side * x, face * 15, z], [0, -face, 0]).y;
        // The forward jets have a recessed throat inside a 0.5 m lip.
        expect(pitch(bowPort.x, bowPort.z)).toBeCloseTo(bowPort.y - .12);
        expect(pitch(bowPort.x + .25, bowPort.z)).toBeCloseTo(bowPort.y);
        expect(pitch(sternPort.x, sternPort.z)).toBeCloseTo(sternPort.y, 5);
        const axial = surface(hull, [side * axialPort.x, face * axialPort.y, -40], [0, 0, 1]);
        expect(axial.z).toBeCloseTo(axialPort.z, 5);
      }
    }
  });

  it('exposes six defence pods, two recessed shoulder tubes and the split ventral railgun', () => {
    const { root, setCutaway } = createCutter();
    const hull = visibleMeshes(root);
    for (const side of [-1, 1]) {
      const flank = (z: number) => side * surface(hull, [side * 15, 0, z], [-side, 0, 0]).x;
      expect(flank(17.55)).toBeCloseTo(8.53, 1);
      // The aft edge distinguishes a shifted shield even when it still spans the gun axis.
      expect(flank(1.4)).toBeCloseTo(KITE.radiusM, 5);
      expect(flank(2.16)).toBeCloseTo(KITE.radiusM, 5);
      for (const y of [-1.95, 1.95]) {
        const vent = surface(hull, [side * 15, y, 1], [-side, 0, 0]);
        expect(side * vent.x).toBeCloseTo(9.66, 1);
      }
      const aft = surface(hull, [0, side * 15, -13.17], [0, -side, 0]);
      expect(side * aft.y).toBeCloseTo(10.18, 1);
      const tube = (dx: number) => surface(hull, [side * 7.44 + dx, 2.12, 40], [0, 0, -1]).z;
      const bore = tube(0);
      expect(bore).toBeCloseTo(7.27, 1);
      for (const dx of [-.58, .58]) expect(tube(dx)).toBeGreaterThan(bore + .25);
    }
    setCutaway(true);
    const section = visibleMeshes(root);
    for (const dy of [-.35, 0, .35]) {
      const ray = new Raycaster(new Vector3(2.18, -6.09 + dy, 40), new Vector3(0, 0, -1));
      const tip = ray.intersectObjects(hull)[0].point.z;
      if (dy) expect(tip).toBeGreaterThan(28);
      else expect(tip).toBeCloseTo(floorZ(3) - .06, 2); // Clear channel down to D08.
      expect(ray.intersectObjects(section)).toHaveLength(0);
    }
  });

  it('holds the broadside depth through the aft taper of the shoulders', () => {
    const hull = visibleMeshes(createCutter().root);
    const profile = [
      [-6.4, 7.02], [-4, 7.99], [-2, 8.26], [-.6, 8.69], [5.65, 8.69], [6.75, 8.11], [7.7, 5.96],
    ];
    for (const side of [-1, 1]) {
      // Stay clear of turret wells, then move inboard as the chines narrow.
      for (const [z, halfBeam] of profile) {
        const skin = surface(hull, [side * 15, z < 5.2 ? -2.35 : -1.2, z], [-side, 0, 0]);
        expect(side * skin.x, `Flank at z=${z}`).toBeCloseTo(halfBeam, 1);
      }
      for (const z of [-3.4, -2, 1, 5.1]) {
        const skin = surface(hull, [0, side * 15, z], [0, -side, 0]);
        expect(side * skin.y, `Depth at z=${z}`).toBeCloseTo(7.55, 1);
      }
    }
  });

  it('steps out in plan while both faces still climb towards the missile bays', () => {
    const hull = visibleMeshes(createCutter().root);
    for (const side of [-1, 1]) {
      // The flanks are already at full width here. The roof and keel are still on the ramp.
      const z = 5.65;
      const flank = surface(hull, [side * 15, -1.2, z], [-side, 0, 0]);
      expect(side * flank.x).toBeCloseTo(8.69, 1);
      for (const face of [-1, 1]) {
        const depth = (x: number, station: number) =>
          face * surface(hull, [side * x, face * 15, station], [0, -face, 0]).y;
        expect(depth(.41, 6.77)).toBeCloseTo(5.74, 1);
        expect(depth(.41, z)).toBeCloseTo(6.96, 1);
        // Check the plating directly over the tube centreline, aft of the launch collars.
        expect(depth(7.44, 6.11)).toBeCloseTo(2.80, 1);
        expect(depth(7.44, 5.35)).toBeCloseTo(3.79, 1);
      }
    }
  });

  it('exposes both sides of each deck and restores the sealed hull', () => {
    const { root, setCutaway } = createCutter();
    for (const on of [false, true, true, false]) {
      setCutaway(on);
      const visible = visibleMeshes(root);
      expect(visible.length).toBeLessThanOrEqual(on ? 8 : 6);
      const triangles = visible.reduce((sum, mesh) => sum + mesh.geometry.index!.count / 3, 0);
      expect(triangles).toBeLessThanOrEqual(on ? 125_000 : 80_000);
      for (const side of [-1, 1]) {
        for (let deck = 0; deck < levels.length; deck++) {
          // Look through the airlock, bridge aisles and pilot gallery.
          const x = side * (deck >= 7 ? 1.05 : 3), z = floorZ(deck) + 1.5;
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
    for (const on of [false, true]) {
      setCutaway(on);
      const visible = visibleMeshes(root);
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

  it('exposes the dorsal boarding door and the circular starboard cargo lock', () => {
    const { root, setCutaway } = createCutter();
    const hull = visibleMeshes(root);
    for (const dx of [-.7, .7]) {
      const leaf = surface(hull, [AIRLOCK.x + dx, 15, AIRLOCK.floor + 1.25], [0, -1, 0]);
      expect(leaf.y).toBeCloseTo(AIRLOCK.y, 1);
    }
    const { z } = CARGO_LOCK;
    expect(z).toBeCloseTo(floorZ(0) + 1.27);
    const relief = (y: number, dz: number) =>
      surface(hull, [15, y, z + dz], [-1, 0, 0]).x - halfWidth(z);
    expect(relief(0, 0)).toBeCloseTo(.38, 1);
    // Probe between the latches to distinguish the raised ring from the door.
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 6 + i * Math.PI / 2;
      const at = (r: number) => relief(r * Math.cos(angle), r * Math.sin(angle));
      const rim = at(.91);
      expect(rim).toBeGreaterThan(at(.5) + .05);
      expect(rim).toBeGreaterThan(at(1.08) + .1);
    }
    setCutaway(true);
    const section = visibleMeshes(root);
    for (const y of [.05, .55]) {
      for (const dz of [-.5, 0, .5]) {
        const cap = surface(section, [1.9, y, z + dz], [1, 0, 0]);
        expect(cap.x).toBeCloseTo(CARGO_LOCK.x - .41);
      }
    }
  });

  it('opens the inner D03 door onto one level chamber with a sealed outer hatch', () => {
    const { root, setCutaway } = createCutter();
    setCutaway(true);
    const { x, y, floor, innerY, outerY } = AIRLOCK;
    expect(levels[2][0]).toBe('Airlock and armoury');
    expect(floor).toBe(floorZ(7));
    expect([floor, innerY, outerY, y]).toEqual([9, 1.14, 4.81, 5.85]);
    for (const section of [visibleMeshes(root), visibleMeshes(createKiteDetail(2))]) {
      expectClear(section, new Box3(new Vector3(x - 1.2, -.6, floor + .04), new Vector3(x + 1.2, 4.6, floor + 2.3)));
      for (const side of [-1, 1]) {
        const jamb = surface(section, [x, innerY, floor + 1.25], [side, 0, 0]);
        expect(jamb.x).toBeCloseTo(x + side * 1.23);
      }
      for (const offset of [-.5, 0, .5]) {
        for (const depth of [-.6, 0, .8, 2.2, 4.4, y - .01]) {
          const ground = surface(section, [x + offset, depth, floor + .2], [0, 0, -1]);
          expect(ground.z).toBeCloseTo(floor);
        }
        for (const h of [.4, 1.75]) {
          const hatch = surface(section, [x + offset, -.6, floor + h], [0, 1, 0]);
          expect(hatch.y).toBeGreaterThan(4.6);
          expect(hatch.y).toBeLessThanOrEqual(4.75);
        }
      }
    }
  });

  it('exposes the D03 deck from above while keeping the room roof in place', () => {
    const open = visibleMeshes(createKiteDetail(2));
    const room = visibleMeshes(createKiteDetail(2, true));
    for (const y of [0, 2.92]) {
      const eye: Point = [0, y, AIRLOCK.floor + 3.2];
      expect(surface(open, eye, [0, 0, -1]).z).toBeCloseTo(AIRLOCK.floor);
      expect(surface(room, eye, [0, 0, -1]).z).toBeCloseTo(AIRLOCK.floor + 3.03);
    }
  });

  it('steps from the D03 armoury into the tapered wash chamber and clears the full cross aisle', () => {
    const section = visibleMeshes(createKiteDetail(2));
    const z = floorZ(7);
    for (const side of [-1, 1]) {
      const panel = surface(section, [side * 2.6, -2.12, z + 1.56], [0, 1, 0]);
      expect(panel.y).toBeCloseTo(-1.1);
      // Sample both sides of the inner door, the taper and the outer pressure hatch.
      for (const [y, width] of [
        [0, 2.65], [1.13, 2.65], [1.15, 1.965], [4.52, 1.965], [4.67, 1.7825], [4.82, 1.60],
      ]) {
        const floor = surface(section, [side * 4, y, z - .2], [-side, 0, 0]);
        const wall = surface(section, [side * 4, y, z + 1.56], [-side, 0, 0]);
        expect(side * floor.x).toBeCloseTo(width, 3);
        expect(side * wall.x).toBeCloseTo(width, 3);
      }
      for (const y of [-.6, .34]) {
        const rack = surface(section, [0, y, z + 1.2], [side, 0, 0]);
        expect(side * rack.x).toBeGreaterThanOrEqual(1.45);
        expect(side * rack.x).toBeLessThan(2.55);
      }
    }
    // Sweep the 47 cm body across each walk lane, including the closed hatch approach.
    const lane = (width: number, start: number, end: number) => new Box3(
      new Vector3(-width - .235, start - .235, z + .08), new Vector3(width + .235, end + .235, z + 1.87));
    expectClear(visibleMeshes(createKiteWalkSection().root),
      lane(3.72, -1.7, -1.38), lane(1.1, -1.8, .6), lane(.96, -1.8, 4.3));
  });

  it('fits two officer berths on D06 and four stacked bunks on D07', () => {
    const { root, setCutaway } = createCutter();
    setCutaway(true);
    const section = visibleMeshes(root);
    for (const [deck, height] of [[4, .46], [3, .39], [3, 1.66]]) {
      const top = floorZ(deck) + height;
      // Sample the corners of a 1.9 × 0.65 m sleeping surface below the reading lights.
      for (const x of [-4.64, -2.74, 2.74, 4.64]) {
        for (const y of [.925, 1.575]) {
          const bed = surface(section, [x, y, top + .5], [0, 0, -1]);
          expect(bed.z).toBeGreaterThanOrEqual(top - .025);
          expect(bed.z).toBeLessThan(top + .2); // Pillows and bedding.
        }
      }
    }
  });

  it('keeps the descending stairs in the bridge and cuts the stair bay away in lower room views', () => {
    const bridge = visibleMeshes(createKiteDetail(1, true));
    const middle = floorZ(7) + KITE.pitchM / 2;
    expect(surface(bridge, [.04, -2.96, middle + .1], [0, 0, -1]).z).toBeCloseTo(middle);
    for (let index = 2; index < levels.length; index++) {
      const room = createKiteDetail(index, true);
      expect(new Box3().setFromObject(room, true).min.y).toBeGreaterThan(-2.3);
    }
  });

  it('shows one stair flight per deck detail with the pilot gallery open to the bridge', () => {
    levels.forEach(([name], index) => {
      const detail = createKiteDetail(index);
      expect(detail.name).toBe(name);
      const section = visibleMeshes(detail);
      // The static cabin, landing and stairs share one sheet of graphics.
      const sheets = section.filter(mesh => mesh.name === 'Cabin stencils and displays');
      expect(sheets).toHaveLength(1);
      const uv = sheets[0].geometry.attributes.uv.array;
      expect(uv.length).toBeGreaterThan(0);
      expect(uv.every(value => value > 0 && value < 1)).toBe(true);
      const bridge = index <= 1;
      const z = bridge ? floorZ(8) : floorZ(9 - index);
      const extent = new Box3().setFromObject(detail, true);
      // Both bridge views show the stairs from D03. Each lower view shows
      // one flight going up, including the guard around the upper landing.
      const lower = bridge ? floorZ(7) : z;
      expect(extent.min.z).toBeGreaterThanOrEqual(lower - .25);
      expect(extent.max.z).toBeLessThan(bridge ? floorZ(10) + .05 : z + KITE.pitchM + 1.1);
      const middle = lower + KITE.pitchM / 2;
      expect(surface(section, [.04, -2.96, middle + .1], [0, 0, -1]).z).toBeCloseTo(middle);
      // Probe both ends of the non-slip edge and the open web behind it.
      for (const side of [-1, 1]) {
        const edge = surface(section, [.04 - .069, -2.96 + side * .4, middle + .1], [0, 0, -1]);
        expect(edge.z).toBeCloseTo(middle);
      }
      const slot = new Raycaster(new Vector3(.04, -2.96 + .077, middle + .1), new Vector3(0, 0, -1), 0, .2);
      expect(slot.intersectObjects(section)).toHaveLength(0);
      const landing = surface(section, [.82, -2.96, lower + KITE.pitchM + .1], [0, 0, -1]);
      expect(landing.z).toBeCloseTo(lower + KITE.pitchM, 1);
      for (const y of [-3.61, -2.31]) {
        const rail = surface(section, [0, y, lower + KITE.pitchM + 1.2], [0, 0, -1]);
        expect(rail.z - lower - KITE.pitchM).toBeCloseTo(1.06, 1);
      }
      if (bridge) {
        const gallery = surface(section, [0, 1.6, floorZ(9) + .2], [0, 0, -1]);
        expect(gallery.z).toBeCloseTo(floorZ(9), 1);
      }
      const span = bridge ? 1.2 : 1.83;
      for (const x of [-span, 0, span]) {
        const grate = surface(section, [x, -1.6, z + .2], [0, 0, -1]);
        expect(grate.z).toBeCloseTo(z, 1);
      }
      for (const x of [-1.16, 1.12]) {
        const lane = surface(section, [x, -2.96, z + .1], [0, 0, -1]);
        expect(lane.z).toBeCloseTo(z, 1);
      }
      // Measure the four inner faces of the slab below any threshold trim.
      const from: Point = [0, -2.96, z - .1];
      if (index === 9) {
        expect(surface(section, [0, -2.96, z + .1], [0, 0, -1]).z).toBeCloseTo(z, 1);
      } else {
        expect(surface(section, from, [-1, 0, 0]).x).toBeCloseTo(-.85);
        expect(surface(section, from, [1, 0, 0]).x).toBeCloseTo(.8);
        expect(surface(section, from, [0, -1, 0]).y).toBeCloseTo(-3.56);
        expect(surface(section, from, [0, 1, 0]).y).toBeCloseTo(-2.36);
      }
    });
  });

  it('centres the D01 pilot couch behind the ladder landing', () => {
    expect(levels[0][0]).toBe('Pilot station');
    const section = visibleMeshes(createKiteDetail(0));
    const z = floorZ(9);
    const seat = surface(section, [0, 2.6, z + 1.2], [0, 0, -1]);
    const buckle = surface(section, [0, 1.5, z + .69], [0, 1, 0]);
    const headrest = surface(section, [0, 1.5, z + 1.33], [0, 1, 0]);
    expect(seat.z).toBeCloseTo(z + .63, 1);
    expect(buckle.y).toBeCloseTo(2.66, 1);
    expect(headrest.y).toBeCloseTo(3.02, 1);
    expectClear(section, new Box3(new Vector3(-.35, .75, z + .08), new Vector3(.35, 2.05, z + 1.87)));
    for (const side of [-1, 1]) {
      const lip = surface(section, [side * .6, 0, z - .1], [0, 1, 0]);
      const wing = surface(section, [side * 1.5, 0, z - .1], [0, 1, 0]);
      expect(lip.y).toBeCloseTo(1.15, 1);
      expect(wing.y).toBeCloseTo(1.49, 1);
    }
  });

  it('encloses all four stepped corners of D02 while leaving the ladder well open to D01', () => {
    const section = visibleMeshes(createKiteDetail(1, true));
    // The cutaway isolates the slab from the wider D03 aisle walls below it.
    const cutaway = visibleMeshes(createKiteDetail(1));
    const z = floorZ(8);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        // Straddle both changes of width, then check the end wall and ceiling.
        for (const [depth, width] of [[1.38, 4], [1.39, 3.75], [2.21, 3.75], [2.23, 1.93], [4.05, 1.93]]) {
          const slab = surface(cutaway, [side * 5, end * depth, z - .1], [-side, 0, 0]);
          const wall = surface(section, [side * 5, end * depth, z + 1.56], [-side, 0, 0]);
          expect(side * slab.x).toBeCloseTo(width);
          expect(side * wall.x).toBeCloseTo(width);
        }
        const endWall = surface(section, [side * 1.2, end * 5, z + 1.56], [0, -end, 0]);
        expect(end * endWall.y).toBeCloseTo(4.1);
        for (const [x, depth] of [[3, 1.8], [1.84, 2.7]]) {
          const roof = surface(section, [side * x, end * depth, z + 2.42], [0, 0, 1]);
          expect(roof.z).toBeCloseTo(floorZ(9) - .2, 1);
        }
      }
    }
    const well = surface(section, [0, 0, z + 2.42], [0, 0, 1]);
    expect(well.z).toBeGreaterThan(floorZ(9) + 2);
  });

  it('flanks the D02 tactical plot and central ladder with four outward-facing stations', () => {
    expect(levels[1][0]).toBe('Command bridge');
    const section = visibleMeshes(createKiteDetail(1));
    const z = floorZ(8);
    for (const x of [-.34, 0, .34]) {
      const table = surface(section, [x, 2.25, z + 1.16], [0, 0, -1]);
      expect(table.z).toBeCloseTo(z + 1.06);
    }
    expectClear(section, new Box3(new Vector3(-.46, 1.98, z + 1.35), new Vector3(.46, 2.52, z + 2.45)));
    const graphics = section.filter(mesh => mesh.name === 'Cabin stencils and displays');
    for (const side of [-1, 1]) {
      const aisle = side * 1.06;
      expectClear(section, new Box3(new Vector3(aisle - .28, -1.7, z + .08), new Vector3(aisle + .28, 2.5, z + 1.87)));
      for (const y of [-1.18, 1.18]) {
        const seat = surface(section, [side * 2.2, y, z + .86], [0, 0, -1]);
        expect(seat.z).toBeCloseTo(z + .6, 1);
        const back = surface(section, [aisle, y, z + 1.18], [side, 0, 0]);
        expect(side * back.x).toBeCloseTo(1.57, 1);
        const display = surface(graphics, [side * 2.84, y, z + 1.53], [side, 0, 0]);
        expect(side * display.x).toBeCloseTo(3.345, 1);
      }
    }
  });

  it('shows staggered ammunition rounds opposite the handling winch and feed cassettes on D08', () => {
    expect(levels[7][0]).toBe('Magazine and equipment');
    const section = visibleMeshes(createKiteDetail(7));
    const z = floorZ(2);
    const face = (x: number, h: number) => surface(section, [x, -10, z + h], [0, 1, 0]).y;
    // The four rear rounds sit between the five front rounds and rise 25 cm higher.
    for (let slot = -4; slot <= 4; slot++) {
      const x = -3.56 + slot * .275, rear = slot % 2 !== 0;
      const casing = face(x, 1.28);
      expect(casing).toBeCloseTo(rear ? 1.175 : .625, 1);
      expect(face(x, rear ? 2.2 : 1.95) - casing).toBeCloseTo(.12, 1);
    }
    const hub = face(4.19, 1.86);
    for (const x of [3.79, 4.59]) expect(face(x, 1.86) - hub).toBeCloseTo(.13, 1);
    for (const x of [2.63, 3.56, 4.49]) expect(face(x, .75)).toBeCloseTo(.52, 1);
  });

  it('traces the hull seam of each selected compartment and clears the outline on deselection', () => {
    const kite = createCutter();
    kite.setCutaway(true);
    const trace = kite.root.getObjectByName('Selected compartment')!;
    expect(levels[3][0]).toBe('Medbay and lab');
    expect(levels).toHaveLength(10);
    for (let i = 0; i < 10; i++) {
      kite.select(i);
      kite.root.updateMatrixWorld();
      expect(trace.visible).toBe(true);
      const outline = new Box3().setFromObject(trace, true);
      const lower = floorZ(9 - i), upper = floorZ(10 - i);
      expect(outline.min.z).toBeCloseTo(lower);
      expect(outline.max.z).toBeCloseTo(upper);
      // Raycasting respects the line's drawRange, including each bend at the shoulders.
      const seam = new Raycaster(new Vector3(), new Vector3(0, 1, 0));
      seam.params.Line.threshold = 1e-4;
      const turns = KITE.stations.filter(([h]) => h > lower && h < upper);
      for (const [h, w] of [[lower, halfWidth(lower)], ...turns, [upper, halfWidth(upper)]]) {
        const xs = h === lower || h === upper ? [-w, 0, w] : [-w, w];
        for (const x of xs) {
          seam.ray.origin.set(x, -15, h);
          expect(seam.intersectObject(trace).length, `Missing seam at x=${x}, z=${h}`).toBeGreaterThan(0);
        }
      }
    }
    kite.select(null);
    expect(trace.visible).toBe(false);
  });

  it('leaves open approaches to the furnished cabins on D03–10', () => {
    const kite = createCutter();
    kite.setCutaway(true);
    const meshes = visibleMeshes(kite.root.getObjectByName('Ten pressure decks')!);
    // Clear half-width and depth between the furnishings as seen from each landing.
    // On D03 the racks end at Y=.81, then the 2.46 m doorway sets the clearance.
    for (const [deck, width, depth] of [
      [7, 1.44, .81], [6, 1.2, 1.5], [5, .78, 1.5], [4, .7, 1.5],
      [3, 1.8, .9], [2, 1.8, .5], [1, 1.8, 1.4], [0, 1.8, 1.4],
    ]) {
      const z = floorZ(deck);
      expectClear(meshes, new Box3(new Vector3(-width, -.6, z + .08), new Vector3(width, depth, z + 1.87)));
      for (const x of [-1.28, 0, 1.28]) {
        const floor = surface(meshes, [x, 0, z + .1], [0, 0, -1]);
        expect(floor.z).toBeCloseTo(z, 1);
      }
    }
  });

  it('builds eight fixed stair flights from cargo to the bridge in cutaway and walk mode', () => {
    const kite = createCutter();
    kite.setCutaway(true);
    const walk = createKiteWalkSection();
    expect(Object.keys(walk)).toEqual(['root']);
    for (const root of [kite.root.getObjectByName('Ten pressure decks')!, walk.root]) {
      const meshes = visibleMeshes(root);
      expect(meshes.every(mesh => mesh.parent === root)).toBe(true);
      // A single vertical ray samples the same tread on all eight flights.
      const heights = (x: number) => new Raycaster(new Vector3(x, -2.96, floorZ(8) + .1), new Vector3(0, 0, -1))
        .intersectObjects(meshes).map(hit => hit.point.z);
      for (let i = 1; i < 12; i++) {
        const hits = heights(-.72 + 1.52 * i / 12);
        for (let deck = 0; deck < 8; deck++) {
          const z = floorZ(deck) + KITE.pitchM * i / 12;
          expect(hits.some(h => Math.abs(h - z) < .005), `Missing tread ${i} at z=${z}`).toBe(true);
        }
      }
      // The landing strips reach every deck. Only cargo closes the opening.
      for (const x of [-1.16, 0, 1.12]) {
        const hits = heights(x);
        for (let deck = 0; deck <= 8; deck++) {
          expect(hits.some(h => Math.abs(h - floorZ(deck)) < .025)).toBe(x !== 0 || deck === 0);
        }
      }
    }
  });

  it('clears a standing crew member on the walk up all eight flights and across each landing', () => {
    const crew = new KiteWalk(9);
    expect(crew.travel(1)).toBe(true);
    const body = () => {
      const { x, y, z } = crew;
      return new Box3(new Vector3(x - .235, y - .235, z + .08), new Vector3(x + .235, y + .235, z + 1.87));
    };
    // Short swept boxes cover the gaps between frames without cutting far
    // into the neighboring flight on the incline.
    const sweeps: Box3[] = [];
    for (let frame = 0; crew.moving && frame < 60 * 120; frame++) {
      const start = body();
      crew.update(1 / 120);
      sweeps.push(start.union(body()));
    }
    expect(crew.deck).toBe(1);
    expectClear(visibleMeshes(createKiteWalkSection().root), ...sweeps);
  });

  it('climbs from D02 to D01 on ten open treads between the two aisles', () => {
    const { root, setCutaway } = createCutter();
    setCutaway(true);
    for (const section of [visibleMeshes(root), visibleMeshes(createKiteDetail(1))]) {
      // Ten treads plus the gallery lip span a 1.40 m run and eleven equal rises.
      for (let step = 1; step <= 10; step++) {
        const y = -.25 + 1.4 * step / 11, z = floorZ(8) + KITE.pitchM * step / 11;
        for (const x of [-.35, 0, .35]) {
          const tread = surface(section, [x, y, z + .15], [0, 0, -1]);
          expect(tread.z).toBeCloseTo(z);
        }
        const gap = new Raycaster(new Vector3(0, y - .2, z - .14), new Vector3(0, 1, 0), 0, .4);
        expect(gap.intersectObjects(section)).toHaveLength(0);
      }
    }
  });

  it('builds finite indexed triangles with unit normals in every batch', () => {
    for (const root of [createCutter().root, createKiteWalkSection().root]) root.traverse(o => {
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
