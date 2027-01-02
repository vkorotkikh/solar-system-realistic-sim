import { Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { medicalEntry } from './commandLayout';
import { Crew } from './crew';
import { createDeck } from './deck';
import { createFittings } from './fittings';

describe('Hyperion D17 medical receiving', () => {
  const fittings = createFittings(17);
  const { root, ceiling, obstacles } = createDeck(17, fittings.rooms);
  root.add(fittings.root);
  root.updateMatrixWorld();
  const plan: Mesh[] = [];
  root.traverseVisible(o => { if (o instanceof Mesh) plan.push(o); });
  ceiling.visible = true;
  const solids = [...obstacles, ...fittings.obstacles];
  const zero = new Vector3(), up = new Vector3(0, 0, 1), gravity = new Vector3(0, 0, -9.81);
  const burn = () => gravity, coast = () => zero;
  const hit = (start: Vector3, direction: Vector3) => new Raycaster(start, direction).intersectObject(root)[0];
  const planHeight = (x: number, y: number) => new Raycaster(new Vector3(x, y, 15), new Vector3(0, 0, -1))
    .intersectObjects(plan, false)[0].point.z;

  function crewAt(x: number, y: number) {
    const person = new Crew(solids);
    const start = new Vector3(x, y, 1.65);
    person.position.copy(start);
    person.step(.1, zero, burn);
    expect(person.position.distanceTo(start), `Unobstructed start at ${x}, ${y}`).toBe(0);
    return person;
  }

  function walk(person: Crew, x: number, y: number) {
    const target = new Vector3(x, y, 1.65);
    const motion = target.clone().sub(person.position);
    const length = motion.length();
    motion.normalize();
    expect(hit(person.position, motion).distance, `Sight line to ${x}, ${y}`).toBeGreaterThan(length);
    person.step(length / 2.5, motion, burn);
    person.step(.5, zero, burn);
    expect(person.position.distanceTo(target), `Walking to ${x}, ${y}`).toBeLessThan(.05);
  }

  it.each([-1, 1])('walks from lift B through hatch %i and exits by the other hatch', side => {
    const y = side * 1.42;
    const person = crewAt(-24, 0);
    walk(person, -7.3, 0);
    walk(person, -7.3, y);
    walk(person, 3.8, y);
    walk(person, 3.8, -y);
    walk(person, -7.3, -y);
    // Cross the centre diagonally to rule out a partition between aisles.
    walk(person, -3, -y);
    walk(person, 3, y);
  });

  it.each([-1, 1])('keeps the full 1.6 × 2.18 m opening on side %i and lifts the lintel away in plan', side => {
    const y = side * 1.42, x = -4.9;
    const person = crewAt(x, y);
    expect(hit(person.position, up).point.z).toBeCloseTo(2.18);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(2.18 - .2);
    expect(planHeight(x, y)).toBeCloseTo(0, 1);
    for (const s of [-1, 1]) {
      const crew = crewAt(x, y), across = new Vector3(0, s, 0);
      expect(hit(crew.position, across).distance).toBeCloseTo(.8);
      crew.step(1, across, burn);
      expect(s * (crew.position.y - y)).toBeCloseTo(.8 - .25);
    }
  });

  it('blocks passage through the central pier, side walls and rear', () => {
    function blocked(x: number, y: number, dx: number, dy: number, distance: number) {
      const crew = crewAt(x, y), toward = new Vector3(dx, dy, 0);
      expect(hit(crew.position, toward).distance).toBeCloseTo(distance, 1);
      crew.step(1, toward, burn);
      expect(crew.position.distanceTo(new Vector3(x, y, 1.65))).toBeCloseTo(distance - .25);
    }
    blocked(-5.55, 0, 1, 0, .6);
    for (const y of [-1.42, 0, 1.42]) blocked(5.55, y, -1, 0, .6);
    for (const s of [-1, 1]) for (const x of [-3, 0, 3]) blocked(x, s * 3.35, 0, -s, .85);
  });

  it('connects both lifts by either side aisle without entering receiving', () => {
    const crew = crewAt(-24, 0);
    for (const s of [1, -1]) {
      walk(crew, -5.55 * s, 0);
      walk(crew, -5.55 * s, 3.35 * s);
      walk(crew, 5.55 * s, 3.35 * s);
      walk(crew, 5.55 * s, 0);
      walk(crew, 24 * s, 0);
      const towardLift = new Vector3(s, 0, 0);
      expect(hit(crew.position, towardLift).point.x * s).toBeCloseTo(24.5);
      crew.step(1, towardLift, burn);
      expect(crew.position.x * s).toBeCloseTo(24.5 - .25);
    }
  });

  it.each(fittings.rooms.map((room, sector) => ({ room, sector })))(
    'faces the entrance to $room and walks out to the radial bay', ({ sector }) => {
      const { x, y, yaw } = medicalEntry(sector);
      const crew = crewAt(x, y), angle = sector * Math.PI / 4;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const forward = new Vector3(Math.cos(yaw), Math.sin(yaw), 0);
      if (sector % 4 === 0) {
        expect(x).toBeCloseTo(dx * 6);
        expect(y).toBe(0);
        expect(forward.x).toBeCloseTo(dx);
      } else {
        const side = Math.sign(dy);
        expect(x).toBeCloseTo(Math.round(dx) * 4.2);
        expect(y).toBeCloseTo(side * 3.35);
        expect(forward.y).toBeCloseTo(side);
        walk(crew, x, side * 4.2);
      }
      walk(crew, dx * 20.45, dy * 20.45);
    },
  );

  it.each([
    [-21, .2], [-18.15, 2.3], [-18, .2], [0, .2], [9, .2], [21, .2], [0, 14.45], [0, -14.45],
  ])('keeps floating crew below the D16 sump at %s, %s', (x, y) => {
    const person = crewAt(x, y);
    expect(hit(person.position, up).point.z).toBeCloseTo(2.84);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(2.84 - .2);
    expect(person.velocity.z).toBe(0);
  });

  it.each([-1, 1])('restores full headroom beyond the edge of the sump on side %i', side => {
    const person = crewAt(side * 22.6, 2);
    expect(hit(person.position, up).point.z).toBeCloseTo(3.34);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(3.34 - .2);
  });

  it('keeps the radial partition caps below the lip of the well', () => {
    for (const y of [-2.49, 2.49]) {
      const lip = new Vector3(-6.35, y, 2.84);
      expect(hit(lip, up).point.z).toBeGreaterThan(3.29);
    }
  });

  it('reveals the vault on both sides of the bridge and keeps floating crew on D17', () => {
    for (const y of [-1.85, 1.85]) {
      const crew = crewAt(-10.25, y);
      expect(planHeight(-10.25, y)).toBeCloseTo(0, 1);
      expect(hit(crew.position, up).point.z).toBeGreaterThan(3.5 + 9.7);
      crew.step(2, up, coast);
      expect(crew.position.z).toBeCloseTo(3.34 - .2);
    }
    const underLanding = crewAt(-8.55, .1);
    expect(planHeight(-8.55, .1)).toBeCloseTo(0, 1);
    const landing = hit(underLanding.position, up).point.z;
    expect(landing).toBeGreaterThan(3.25);
    expect(landing).toBeLessThanOrEqual(3.5);
    underLanding.step(2, up, coast);
    expect(underLanding.position.z).toBeCloseTo(3.3 - .2);
  });
});
