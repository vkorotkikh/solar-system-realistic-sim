import { Box3, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Crew } from './crew';
import { createDeck } from './deck';

const { root, ceiling, obstacles } = createDeck(17);
const sectors = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4);

// Distance from the centre of a walker to the nearest rotated wall rectangle.
function clearance(radius: number, angle: number, offset = 0, head = 1.85) {
  const x = radius * Math.cos(angle) - offset * Math.sin(angle);
  const y = radius * Math.sin(angle) + offset * Math.cos(angle);
  return Math.min(...obstacles.map(w => {
    if (w.minZ !== undefined && w.minZ > head) return Infinity;
    const c = Math.cos(w.angle), s = Math.sin(w.angle);
    const dx = Math.abs((x - w.x) * c + (y - w.y) * s) - w.hx;
    const dy = Math.abs((y - w.y) * c - (x - w.x) * s) - w.hy;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  }));
}

describe('Arsia pressure deck', () => {
  it('fits the pressure vessel, with the finished floor at zero and removable overhead', () => {
    expect(ceiling.parent).toBe(root);
    expect(ceiling.visible).toBe(false);
    const { min, max } = new Box3().setFromObject(root);
    expect(max.x - min.x).toBeCloseTo(44);
    expect(max.y - min.y).toBeCloseTo(44);
    expect(min.z).toBeCloseTo(-.16);
    expect(max.z).toBeCloseTo(3.34);
  });

  it('accepts only numbered Arsia decks', () => {
    for (const n of [0, 1.5, 33]) expect(() => createDeck(n)).toThrow(RangeError);
    expect(createDeck(1).root.name).toBe('D01');
    expect(createDeck(32).root.name).toBe('D32');
  });

  it('leaves room for a walker on both ring aisles and through all sixteen doors', () => {
    for (let i = 0; i < 360; i++) {
      for (const r of [4.8, 21]) expect(clearance(r, i * Math.PI / 180)).toBeGreaterThan(.3);
    }
    for (const angle of sectors) {
      expect(clearance(6.34, angle)).toBeCloseTo(.85);
      expect(clearance(13.175, angle)).toBeCloseTo(1);
      expect(clearance(6.34, angle, 1.2)).toBe(0);
      expect(clearance(13.175, angle, 1.2)).toBe(0);
      expect(clearance(10, angle + Math.PI / 8)).toBe(0);
      expect(clearance(3, angle)).toBe(0);
      expect(clearance(21.8, angle)).toBe(0);
    }
  });

  it('lets a crew member walk from each lobby entrance to the perimeter rail', () => {
    const gravity = new Vector3(0, 0, -9.81);
    for (const [index, angle] of sectors.entries()) {
      const person = new Crew(obstacles, index);
      const forward = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      person.step(8, forward, () => gravity);
      expect(person.position.dot(forward)).toBeCloseTo(21.61 - .25);
    }
  });

  it('blocks floating crew at the lintels and their sloping corners', () => {
    for (const r of [6.34, 13.175]) {
      expect(clearance(r, 0, 0, 2.2)).toBeGreaterThan(.3);
      expect(clearance(r, 0, .69, 2.2)).toBe(0);
      expect(clearance(r, 0, 0, 2.4)).toBe(0);
    }
  });

  it('has actual openings in the visible structure all the way to the hull', () => {
    root.updateMatrixWorld();
    for (const angle of sectors) {
      const direction = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      const start = direction.clone().multiplyScalar(4.8).setZ(1.8);
      const hits = new Raycaster(start, direction).intersectObject(root);
      expect(hits[0].distance + 4.8).toBeGreaterThan(21.5);
      expect(hits[0].distance + 4.8).toBeLessThan(22);
    }
  });
});

describe('Arsia command decks', () => {
  function walkView(number: number, approach: number) {
    const deck = createDeck(number);
    const cutaway = !deck.ceiling.visible;
    deck.ceiling.visible = true;
    deck.root.updateMatrixWorld();
    const meshes: Mesh[] = [];
    deck.root.traverseVisible(o => { if (o instanceof Mesh) meshes.push(o); });
    const hit = (start: Vector3, direction: Vector3, far = Infinity) =>
      new Raycaster(start, direction, 0, far).intersectObjects(meshes, false)[0];
    return { ...deck, number, approach, cutaway, hit };
  }

  const cic = walkView(16, 0), refuge = walkView(15, 8.4), triage = walkView(14, -8.4);
  const decks = [
    { deck: cic, height: 0, limit: .7925 },
    { deck: refuge, height: 3.5, limit: .7 },
    { deck: triage, height: 7, limit: .7 },
  ];
  const galleries = [
    { room: 'Refuge control', deck: refuge, crossing: 18.78, door: 3.05, inside: 22 },
    { room: 'Triage', deck: triage, crossing: 12.85, door: -6.35, inside: 17 },
  ];
  const down = new Vector3(0, 0, -1), up = new Vector3(0, 0, 1);
  const zero = new Vector3(), thrust = new Vector3(0, 0, -9.81);
  const burn = () => thrust, coast = () => zero;
  // Distances along the approach use the same datum as the hatches and gallery plans.
  const eye = (x: number, y: number) => new Vector3(x - 8.7, y, 1.65);

  function crewAt(deck: typeof cic, x: number, y: number) {
    const person = new Crew(deck.obstacles);
    person.position.copy(eye(x, y));
    return person;
  }

  function walk(deck: typeof cic, route: [number, number][]) {
    const person = crewAt(deck, 3.85, deck.approach);
    for (const [x, y] of route) {
      const target = eye(x, y);
      const leg = target.clone().sub(person.position);
      const length = leg.length();
      const forward = leg.normalize();
      expect(deck.hit(person.position, forward, length)?.distance, `Clear route to ${x}, ${y}`).toBeUndefined();
      person.step(length / 2.5, forward, burn);
      person.step(.5, zero, burn);
      expect(person.position.distanceTo(target), `Walking to ${x}, ${y}`).toBeLessThan(.05);
    }
    return person;
  }

  it.each(decks)('fits D$deck.number in the square hull with an open drop from vault to sump', ({ deck, height }) => {
    expect(deck.ceiling.parent).toBe(deck.root);
    expect(deck.cutaway).toBe(true);
    const { min, max } = new Box3().setFromObject(deck.root);
    expect(Math.max(-min.x, -min.y, max.x, max.y)).toBeLessThanOrEqual(15.4 + 1e-5);
    for (const s of [-1, 1]) {
      for (const [x, y] of [[9, 6.5], [16, 9.9]]) {
        const start = eye(x, s * y);
        expect(deck.hit(start, down).point.z + height).toBeCloseTo(-1.2, 1);
        const roof = deck.hit(start, up).point.z + height;
        expect(roof).toBeGreaterThan(9.7);
        expect(roof).toBeLessThan(10.35);
      }
    }
  });

  it.each(decks)('shows the same three walkways at the correct heights from D$deck.number', ({ deck, height }) => {
    for (const [x, y, z] of [[9, 0, 0], [9, 8.4, 3.5], [9, -8.4, 7], [18.78, 0, 3.5], [12.85, 0, 7]]) {
      const start = eye(x, y).setZ(z + 1.65 - height);
      const floor = deck.hit(start, down).point.z;
      expect(Math.abs(floor + height - z)).toBeLessThan(.1);
    }
  });

  it.each(decks)('holds crew between the D$deck.number approach rails under thrust and in free fall', ({ deck, limit }) => {
    for (const s of [-1, 1]) for (const field of [burn, coast]) {
      const person = crewAt(deck, 9, deck.approach);
      person.step(2, new Vector3(0, s, 0), field);
      expect(s * (person.position.y - deck.approach)).toBeCloseTo(limit);
    }
  });

  it.each(decks)('stops rising crew at the D$deck.number entrance lintel', ({ deck }) => {
    const person = crewAt(deck, 6.34, deck.approach);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(2.34 - .2);
    expect(person.velocity.z).toBe(0);
  });

  it('keeps both upper approaches clear of the view overhead from the CIC bridge', () => {
    expect(cic.hit(eye(9, 0), up).point.z).toBeGreaterThan(9.7);
    for (const deck of [cic, refuge]) {
      const person = crewAt(deck, 9, deck.approach);
      person.step(2, up, coast);
      expect(person.position.z).toBeCloseTo(3.14);
      expect(person.velocity.z).toBe(0);
    }
  });

  it.each([
    { deck: cic, x: 16.8, y: 0, overhead: 3.04 },
    { deck: refuge, x: 12.85, y: 8.4, overhead: 3 },
    { deck: triage, x: 9, y: -8.4, overhead: 2.78 },
  ])('stops rising crew below the D$deck.number overhead', ({ deck, x, y, overhead }) => {
    const person = crewAt(deck, x, y);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(overhead - .2);
    expect(person.velocity.z).toBe(0);
  });

  it('leaves a clear bridge and central aisle through both hatches up to the closed CIC rear wall', () => {
    const person = walk(cic, [[19, 0]]);
    const forward = new Vector3(1, 0, 0);
    const rear = cic.hit(person.position, forward);
    expect(rear.distance).toBeGreaterThan(.45);
    expect(rear.distance).toBeLessThan(.85);
    person.step(2, forward, burn);
    expect(person.position.x).toBeCloseTo(eye(19.3, 0).x);
  });

  it('encloses the CIC with side walls and its own low overhead', () => {
    const roof = cic.hit(eye(16.8, 0), up);
    expect(roof.point.z).toBeCloseTo(3.06, 1);
    for (const s of [-1, 1]) {
      const wall = cic.hit(eye(14.7, 0), new Vector3(0, s, 0));
      expect(wall.distance).toBeGreaterThan(4.3);
      expect(wall.distance).toBeLessThan(4.6);
    }
  });

  it('places a plot desk and two crash couches on each side of the CIC aisle', () => {
    for (const s of [-1, 1]) {
      const above = (x: number, y: number) => cic.hit(eye(x, s * y), down).point.z;
      expect(above(17, 1.44)).toBeGreaterThan(1);
      for (const x of [15.78, 18.22]) expect(above(x, 2.98)).toBeGreaterThan(.35);
      const person = crewAt(cic, 17, 0);
      person.step(2, new Vector3(0, s, 0), burn);
      expect(s * person.position.y).toBeCloseTo(.672);
    }
  });

  it.each(galleries)('connects the lift to $room via the transverse gallery and back', ({ deck, crossing, door, inside }) => {
    const y = deck.approach;
    walk(deck, [[crossing, y], [crossing, door], [inside, door], [crossing, door], [crossing, y], [3.85, y]]);
  });

  it.each(galleries)('guards both sides and ends of the $room gallery', ({ deck, crossing }) => {
    for (const s of [-1, 1]) for (const field of [burn, coast]) {
      const person = crewAt(deck, crossing, 0);
      person.step(7, new Vector3(0, s, 0), field);
      expect(s * person.position.y).toBeCloseTo(11.05);
      for (const t of [-1, 1]) {
        const crossingCrew = crewAt(deck, crossing, 10 * s);
        const start = crossingCrew.position.x;
        crossingCrew.step(2, new Vector3(t, 0, 0), field);
        expect(t * (crossingCrew.position.x - start)).toBeCloseTo(.6);
      }
    }
  });
});
