import { Box3, InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import ship from '../../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { commandOffset, commandSector, isCommandDeck } from './commandLayout';
import { Crew } from './crew';
import { roomSpawn } from './squareRooms';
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

function insideBay(item: Footprint, deck: number) {
  if (isCommandDeck(deck)) {
    const x = item.x - commandOffset;
    const c = Math.abs(Math.cos(item.angle)), s = Math.abs(Math.sin(item.angle));
    const dx = item.hx * c + item.hy * s, dy = item.hx * s + item.hy * c;
    const y = Math.abs(item.y);
    if (x > 6.34) return x - dx > 6.5 && x + dx < 24 && y - dy > 11.65 && y + dy < 15.3;
    return x - dx > -6.6 && x + dx < 2.15 && Math.abs(item.y - Math.round(item.y / 6.1) * 6.1) + dy < 3;
  }
  const axis = Math.round(Math.atan2(item.y, item.x) / (Math.PI / 4)) * Math.PI / 4;
  const centerX = item.x * Math.cos(axis) + item.y * Math.sin(axis);
  const centerY = item.y * Math.cos(axis) - item.x * Math.sin(axis);
  const c = Math.cos(item.angle - axis), s = Math.sin(item.angle - axis);
  for (const dx of [item.hx, -item.hx]) {
    for (const dy of [item.hy, -item.hy]) {
      const x = centerX + dx * c - dy * s;
      const y = Math.abs(centerY + dx * s + dy * c);
      const inBay = centerX < 13 ? x >= 6.8 && x <= 12.7 : x >= 13.6 && x <= 19.8;
      if (!inBay || y < 1.25 || y > .414 * x - .3 || Math.hypot(x, y) >= 20) return false;
    }
  }
  return true;
}

describe('Hyperion deck fittings', () => {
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

  it('gives every deck a distinct physical layout and every sector a name', () => {
    const layouts = new Set<string>();
    for (let n = 1; n <= 32; n++) {
      const { rooms, root, obstacles } = createFittings(n);
      expect(rooms).toHaveLength(8);
      expect(rooms.every(room => room.trim())).toBe(true);
      expect(new Set(rooms).size).toBe(8);
      expect(root.children.length).toBeLessThanOrEqual(8);
      expect(obstacles.length).toBeGreaterThan(0);
      layouts.add(JSON.stringify(obstacles));
      if (isCommandDeck(n)) expect(rooms.join(' ')).not.toMatch(/triage|medical|refuge|sickbay/i);
      if (n === 14) expect(rooms[0]).toMatch(/Intelligence/);
      if (n === 15) expect(rooms[0]).toMatch(/Gunnery.*GNC/);
      if (n === 16) expect(rooms[0]).toMatch(/CIC/);
      if (n === 32) expect(rooms[0]).toMatch(/EVA/);
    }
    expect(layouts.size).toBe(32);
    for (const n of [0, 1.5, 33]) expect(() => createFittings(n)).toThrow(RangeError);
  });

  it('reaches the D17 triage beds from the radial lobby', () => {
    const { rooms, root, obstacles } = createFittings(17);
    expect(rooms[0]).toMatch(/Triage/);
    expect(rooms.join(' ')).not.toMatch(/command|CIC/i);
    root.updateMatrixWorld();
    const gravity = new Vector3(0, 0, -9.81);
    const solids = [...createDeck(17, rooms).obstacles, ...obstacles];
    for (const side of [-1, 1]) {
      const person = new Crew(solids);
      person.step((16.45 - person.position.x) / 2.5, new Vector3(1, 0, 0), () => gravity);
      person.step(.5, new Vector3(), () => gravity);
      expect(person.position.x).toBeCloseTo(16.45, 1);
      person.step(1, new Vector3(0, side, 0), () => gravity);
      expect(person.position.y * side).toBeCloseTo(1.33 - .25);
      const above = new Vector3(16.45, side * 1.86, 1.65);
      const bed = new Raycaster(above, new Vector3(0, 0, -1)).intersectObject(root)[0];
      expect(bed.point.z).toBeCloseTo(.8, 1);
    }
  });

  it.each([14, 15, 16])('connects the lobby to all seven side rooms on deck %i', n => {
    const obstacles = [...createDeck(n).obstacles, ...createFittings(n).obstacles];
    for (let sector = 1; sector < 8; sector++) {
      const start = roomSpawn(sector);
      const person = new Crew(obstacles, sector);
      person.position.set(start.x + commandOffset, start.y, 1.65);
      person.step(1.6, new Vector3(Math.cos(start.yaw), 0, 0), () => new Vector3(0, 0, -9.81));
      // Use A as the fallback. A walker stuck in the lobby must fail this check.
      expect(commandSector(person.position.x, person.position.y, 0)).toBe(sector);
    }
  });

  it('keeps corridors, aisles and hatches clear with no overlapping furniture', () => {
    const regular = createDeck(1).obstacles;
    for (let n = 1; n <= 32; n++) {
      const walls = isCommandDeck(n) ? createDeck(n).obstacles : regular;
      const { obstacles } = createFittings(n);
      expect(obstacles.filter(o => !insideBay(o, n)), `Deck ${n} clearances`).toEqual([]);
      const overlap = obstacles.some((a, i) =>
        walls.some(wall => overlaps(a, wall)) || obstacles.some((b, j) => i > j && overlaps(a, b)));
      expect(overlap, `Deck ${n} overlapping furniture`).toBe(false);
    }
  });

  it('keeps solid parts inside the collision shapes and below the overhead', () => {
    const matrix = new Matrix4(), point = new Vector3();
    for (let n = 1; n <= 32; n++) {
      const { root, obstacles } = createFittings(n);
      const { min, max } = new Box3().setFromObject(root);
      expect(min.z).toBeCloseTo(0);
      expect(max.z).toBeLessThan(n === 17 ? 2.84 : 3.34);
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
