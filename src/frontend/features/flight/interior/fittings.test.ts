import { Box3, InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import ship from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { isCommandDeck, medicalEntry } from './commandLayout';
import { Crew } from './crew';
import { createDeck } from './deck';
import { createFittings } from './fittings';

type Footprint = ReturnType<typeof createFittings>['obstacles'][number];

// Separating axes in A's local frame, then swap roles to check B's axes.
function separated(a: Footprint, b: Footprint) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const c = Math.cos(a.angle), s = Math.sin(a.angle);
  const u = Math.abs(Math.cos(b.angle - a.angle)), v = Math.abs(Math.sin(b.angle - a.angle));
  return Math.abs(c * dx + s * dy) >= a.hx + u * b.hx + v * b.hy
    || Math.abs(c * dy - s * dx) >= a.hy + v * b.hx + u * b.hy;
}

function overlaps(a: Footprint, b: Footprint) {
  return !separated(a, b) && !separated(b, a);
}

function insideBay(item: Footprint) {
  const axis = Math.round(Math.atan2(item.y, item.x) / (Math.PI / 4)) * Math.PI / 4;
  const centerX = item.x * Math.cos(axis) + item.y * Math.sin(axis);
  const c = Math.cos(item.angle), s = Math.sin(item.angle);
  for (const dx of [item.hx, -item.hx]) {
    for (const dy of [item.hy, -item.hy]) {
      // Hold every corner 40 cm inboard of the perimeter lane on all eight wall normals.
      const px = item.x + dx * c - dy * s, py = item.y + dx * s + dy * c;
      if (Math.max(Math.abs(px), Math.abs(py)) > 26 || Math.abs(px) + Math.abs(py) > 47 - 2 * Math.SQRT2) return false;
      const x = px * Math.cos(axis) + py * Math.sin(axis);
      const y = Math.abs(py * Math.cos(axis) - px * Math.sin(axis));
      const inBay = centerX < 15.175 ? x >= 6.8 && x <= 14.7 : x >= 15.6;
      if (!inBay || y < 1.25 || y > Math.tan(Math.PI / 8) * x - .3) return false;
    }
  }
  return true;
}

describe('Hyperion deck fittings', () => {
  const regularDecks = ship.decks.map(d => d.number).filter(n => !isCommandDeck(n));
  it('fits the full crew in the ten quarters decks without counting medical beds', () => {
    let berths = 0;
    for (const d of ship.decks.filter(deck => deck.kind === 'cabins')) {
      const fitted = createFittings(d.number);
      expect(fitted.berths).toBe(ship.crew.berthsPerDeck);
      berths += fitted.berths;
    }
    expect(berths).toBe(2040);
    expect(berths).toBe(ship.crew.complement);
  });

  it('gives every regular deck a distinct physical layout and every sector a name', () => {
    const layouts = new Set<string>();
    for (const n of regularDecks) {
      const { rooms, root, obstacles } = createFittings(n);
      expect(rooms).toHaveLength(8);
      expect(rooms.every(room => room.trim())).toBe(true);
      expect(new Set(rooms).size).toBe(8);
      expect(root.children.length).toBeLessThanOrEqual(8);
      expect(obstacles.length).toBeGreaterThan(0);
      layouts.add(JSON.stringify(obstacles));
      if (n === 32) expect(rooms[0]).toMatch(/EVA/);
    }
    expect(layouts.size).toBe(29);
    for (const n of [0, 1.5, 33]) expect(() => createFittings(n)).toThrow(RangeError);
  });

  it('reaches the D17 triage beds from the cross-deck aisle', () => {
    const { rooms, root, obstacles } = createFittings(17);
    expect(rooms).toEqual([
      'Triage', 'Surgery', 'Intensive care', 'Recovery', 'Diagnostics', 'Medical stores', 'Pharmacy', 'Sickbay',
    ]);
    root.updateMatrixWorld();
    const gravity = new Vector3(0, 0, -9.81);
    const solids = [...createDeck(17, rooms).obstacles, ...obstacles];
    const { x, y, yaw } = medicalEntry(0);
    for (const side of [-1, 1]) {
      const person = new Crew(solids);
      person.position.set(x, y, 1.65);
      person.step((20.45 - x) / 2.5, new Vector3(Math.cos(yaw), Math.sin(yaw), 0), () => gravity);
      person.step(.5, new Vector3(), () => gravity);
      expect(person.position.x).toBeCloseTo(20.45, 1);
      person.step(1, new Vector3(0, side, 0), () => gravity);
      expect(person.position.y * side).toBeCloseTo(1.33 - .25);
      const above = new Vector3(20.45, side * 1.865, 1.65);
      const bed = new Raycaster(above, new Vector3(0, 0, -1)).intersectObject(root)[0];
      expect(bed.point.z).toBeCloseTo(.8, 1);
    }
  });

  it.each([
    [14, /Intelligence/], [15, /Gunnery.*GNC/], [16, /CIC/],
  ] as const)('keeps D%i free of side offices and sector furniture', (deck, station) => {
    const { root, rooms, obstacles } = createFittings(deck);
    expect(rooms).toEqual([expect.stringMatching(station)]);
    expect(obstacles).toEqual([]);
    expect(root.children).toHaveLength(0);
  });

  it('furnishes the extended partitions and leaves room to pass between the corner stations', () => {
    for (const n of regularDecks) {
      const { obstacles } = createFittings(n);
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4, c = Math.cos(angle), s = Math.sin(angle);
        const occupied = (x: number, y: number, hx = 0, hy = 0) => obstacles.some(item =>
          overlaps(item, { x: x * c - y * s, y: x * s + y * c, hx, hy, angle }));
        for (const side of [-1, 1]) {
          expect(occupied(24, side * 9.2), `Deck ${n} sector ${i} partition`).toBe(true);
          expect(occupied(27, side * 3.5), `Deck ${n} sector ${i} corner`).toBe(i % 2 === 1);
        }
        // Cross in front of the lift or continue outboard down the marked aisle.
        if (i % 4 === 0) expect(occupied(24.05, 0, .4, 2.6)).toBe(false);
        if (i % 2) expect(occupied(27, 0, 4, 2.5)).toBe(false);
      }
    }
  });

  it('exposes the correct D02 instrument panel from the plan and both sides of each diagonal aisle', () => {
    const { root } = createFittings(2);
    root.updateMatrixWorld();
    const up = new Vector3(0, 0, 1);
    for (const i of [1, 3, 5, 7]) for (const side of [-1, 1]) {
      const local = (y: number, z: number) => new Vector3(27, y * side, z).applyAxisAngle(up, i * Math.PI / 4);
      const center = local(3.5 - .016, 1.091);
      for (const eye of [local(3.5, 3), local(2.15, 1.65)]) {
        const direction = center.clone().sub(eye).normalize();
        const hit = new Raycaster(eye, direction).intersectObject(root)[0];
        expect(hit.point.distanceTo(center)).toBeLessThan(.002);
        // Each sector has one cell on the shared two-column, four-row atlas.
        const column = Math.floor(hit.uv!.x * 2), row = 3 - Math.floor(hit.uv!.y * 4);
        expect(2 * row + column).toBe(i);
      }
    }
  });

  it('keeps corridors, aisles and hatches clear with no overlapping furniture', () => {
    // Exclude overhead lights and the D16 sump. Solid heights are checked below.
    const standard = createDeck(1).obstacles.filter(w => (w.minZ ?? 0) < 3.228);
    const medical = createDeck(17).obstacles.filter(w => (w.minZ ?? 0) < 2.84);
    for (const n of regularDecks) {
      const walls = n === 17 ? medical : standard;
      const { obstacles } = createFittings(n);
      expect(obstacles.filter(o => !insideBay(o)), `Deck ${n} clearances`).toEqual([]);
      expect(obstacles.filter(a => walls.some(wall => overlaps(a, wall))), `Deck ${n} wall collisions`).toEqual([]);
      // A crew member with a 25 cm body radius can pass between adjacent fixtures.
      const padded = obstacles.map(o => ({ ...o, hx: o.hx + .25, hy: o.hy + .25 }));
      const overlap = padded.some((a, i) => padded.some((b, j) => i > j && overlaps(a, b)));
      expect(overlap, `Deck ${n} fixture clearance`).toBe(false);
    }
  });

  it('keeps solid parts inside the collision shapes and below the overhead', () => {
    const matrix = new Matrix4(), point = new Vector3();
    for (const n of regularDecks) {
      const { root, obstacles } = createFittings(n);
      const { min, max } = new Box3().setFromObject(root);
      expect(min.z).toBeCloseTo(0);
      expect(max.z).toBeLessThan(n === 17 ? 2.84 : 3.228);
      const bounds = obstacles.map(o => ({
        inverse: new Matrix4().makeRotationZ(o.angle).setPosition(o.x, o.y, 0).invert(),
        hx: o.hx + 1e-5, hy: o.hy + 1e-5,
      }));
      for (const mesh of root.children) {
        if (!(mesh instanceof Mesh) || mesh.material.transparent) continue;
        const vertices = mesh.geometry.getAttribute('position');
        const count = mesh instanceof InstancedMesh ? mesh.count : vertices.count;
        for (let i = 0; i < count; i++) {
          if (mesh instanceof InstancedMesh) mesh.getMatrixAt(i, matrix);
          else matrix.makeTranslation(point.fromBufferAttribute(vertices, i));
          const shape = bounds.find(({ inverse, hx, hy }) => {
            point.setFromMatrixPosition(matrix).applyMatrix4(inverse);
            return Math.abs(point.x) < hx && Math.abs(point.y) < hy;
          });
          if (!shape) throw new Error(`Deck ${n} has a part outside its collision box`);
          if (!(mesh instanceof InstancedMesh)) continue;
          matrix.premultiply(shape.inverse);
          for (let v = 0; v < vertices.count; v++) {
            point.fromBufferAttribute(vertices, v).applyMatrix4(matrix);
            if (Math.abs(point.x) > shape.hx || Math.abs(point.y) > shape.hy) {
              throw new Error(`Deck ${n} part crosses its collision box`);
            }
          }
        }
      }
    }
  });
});
