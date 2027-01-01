import { Box3, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Crew } from './crew';
import { createDeck } from './deck';
import { createFittings } from './fittings';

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

describe('Hyperion pressure deck', () => {
  it('fits the pressure vessel, with the finished floor at zero and removable overhead', () => {
    expect(ceiling.parent).toBe(root);
    expect(ceiling.visible).toBe(false);
    const { min, max } = new Box3().setFromObject(root);
    expect(max.x - min.x).toBeCloseTo(44);
    expect(max.y - min.y).toBeCloseTo(44);
    expect(min.z).toBeCloseTo(-.16);
    expect(max.z).toBeCloseTo(3.34);
  });

  it('accepts only numbered Hyperion decks', () => {
    for (const n of [0, 1.5, 33]) expect(() => createDeck(n)).toThrow(RangeError);
    expect(createDeck(1).root.name).toBe('D01');
    expect(createDeck(32).root.name).toBe('D32');
  });

  it('leaves room for a walker on the inner ring, all eight flats and through all sixteen doors', () => {
    for (const angle of sectors) {
      for (let i = 0; i <= 45; i++) {
        expect(clearance(4.8, angle + i * Math.PI / 180)).toBeGreaterThan(.3);
        expect(clearance(21, angle, (2 * i / 45 - 1) * 21 * Math.tan(Math.PI / 8))).toBeGreaterThan(.3);
      }
      expect(clearance(6.34, angle)).toBeCloseTo(.85);
      expect(clearance(13.175, angle)).toBeCloseTo(1);
      expect(clearance(6.34, angle, 1.2)).toBe(0);
      expect(clearance(13.175, angle, 1.2)).toBe(0);
      expect(clearance(10, angle + Math.PI / 8)).toBe(0);
      expect(clearance(20.19 / Math.cos(Math.PI / 8), angle + Math.PI / 8)).toBe(0);
      expect(clearance(3, angle)).toBe(0);
      expect(clearance(21.8, angle)).toBe(0);
      expect(clearance(21.8, angle, 8.5)).toBe(0);
    }
  });

  it('closes the floor, marked aisle, overhead and hull at each corner', () => {
    root.updateMatrixWorld();
    const up = new Vector3(0, 0, 1), down = new Vector3(0, 0, -1);
    for (const angle of sectors) {
      const point = (x: number, y: number, z = 1.65) => new Vector3(x, y, z).applyAxisAngle(up, angle);
      const hit = (start: Vector3, direction: Vector3) => new Raycaster(start, direction).intersectObject(root)[0];
      expect(hit(point(21.99, 9, -1), up).point.z).toBeCloseTo(-.16);
      expect(hit(point(22.01, 9, -1), up)).toBeUndefined();
      expect(hit(point(20.39, 8.1), down).point.z).toBeCloseTo(0, 3);
      expect(hit(point(20.41, 8.1), down).point.z).toBeCloseTo(.02, 3);
      expect(hit(point(20.52, 8.1), down).point.z).toBeCloseTo(.02, 3);
      expect(hit(point(20.54, 8.1), down).point.z).toBeCloseTo(.015, 3);
      const corner = point(21, 21 * Math.tan(Math.PI / 8));
      expect(hit(corner, down).point.z).toBeCloseTo(.015, 3);
      expect(hit(corner, up).point.z).toBeCloseTo(3.34);
      const outward = corner.clone().setZ(0).normalize();
      const hull = hit(corner, outward).point.dot(outward) * Math.cos(Math.PI / 8);
      expect(hull).toBeGreaterThan(21.5);
      expect(hull).toBeLessThanOrEqual(22);
    }
  });

  const regularDecks = Array.from({ length: 32 }, (_, i) => i + 1).filter(n => n < 14 || n > 16);
  it.each(regularDecks)('walks the full octagonal perimeter of furnished deck %i', n => {
    const gravity = new Vector3(0, 0, -9.81);
    const fittings = createFittings(n), deck = createDeck(n, fittings.rooms);
    deck.root.add(fittings.root);
    deck.root.updateMatrixWorld();
    const person = new Crew([...deck.obstacles, ...fittings.obstacles]);
    const halfSide = 21 * Math.tan(Math.PI / 8);
    person.position.set(21, -halfSide, 1.65);
    for (const angle of sectors) {
      const tangent = new Vector3(-Math.sin(angle), Math.cos(angle), 0);
      const corner = new Vector3(21, halfSide, 1.65).applyAxisAngle(new Vector3(0, 0, 1), angle);
      const sightline = new Raycaster(person.position, tangent, 0, 2 * halfSide);
      expect(sightline.intersectObject(deck.root)).toHaveLength(0);
      person.step(2 * halfSide / 2.5, tangent, () => gravity);
      person.step(.5, new Vector3(), () => gravity);
      expect(person.position.distanceTo(corner)).toBeLessThan(.05);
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

  it('keeps floating crew below the D16 sump in the D17 triage aisle', () => {
    root.updateMatrixWorld();
    const person = new Crew(obstacles);
    person.position.set(9, .2, 1.65);
    const up = new Vector3(0, 0, 1);
    const overhead = new Raycaster(person.position, up).intersectObject(ceiling)[0];
    expect(overhead.point.z).toBeCloseTo(3.5 - .5 - .16);
    person.step(2, up, () => new Vector3());
    expect(person.position.z).toBeCloseTo(overhead.point.z - .2);
    expect(person.velocity.z).toBe(0);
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

describe('Hyperion command decks', () => {
  function walkView(number: number, approach: number) {
    const fittings = createFittings(number);
    const deck = createDeck(number, fittings.rooms);
    // Furniture shadows extend past the hull and have no physical thickness.
    const hull = new Box3().setFromObject(deck.root);
    deck.root.add(fittings.root);
    deck.obstacles.push(...fittings.obstacles);
    deck.root.updateMatrixWorld();
    function visibleGeometry() {
      const meshes: Mesh[] = [];
      deck.root.traverseVisible(o => { if (o instanceof Mesh) meshes.push(o); });
      return (start: Vector3, direction: Vector3, far = Infinity) =>
        new Raycaster(start, direction, 0, far).intersectObjects(meshes, false)[0];
    }
    const cutaway = !deck.ceiling.visible;
    const plan = visibleGeometry();
    deck.ceiling.visible = true;
    return { ...deck, number, approach, cutaway, hull, plan, hit: visibleGeometry() };
  }

  const cic = walkView(16, 0), gunneryAndGnc = walkView(15, 8.4), intelligence = walkView(14, -8.4);
  const decks = [
    { deck: cic, height: 0, limit: .75 },
    { deck: gunneryAndGnc, height: 3.5, limit: .7 },
    { deck: intelligence, height: 7, limit: .7 },
  ];
  const pods = [
    { room: 'Gunnery', crossing: 11.6, front: 12.55, back: 17.55, door: -6.35 },
    { room: 'GNC', crossing: 18.7, front: 19.65, back: 23.6, door: 3.05 },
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
      // Look at both eye and handrail height. A missing opening can have
      // a passable collision map while still drawing a rail across a door.
      for (const z of [1.65, 1.035]) {
        const start = person.position.clone().setZ(z);
        expect(deck.hit(start, forward, length)?.distance, `D${deck.number} clear route to ${x}, ${y} at ${z}`).toBeUndefined();
      }
      person.step(length / 2.5, forward, burn);
      person.step(.5, zero, burn);
      expect(person.position.distanceTo(target), `Walking to ${x}, ${y}`).toBeLessThan(.05);
    }
    return person;
  }

  it.each(decks)('fits D$deck.number in the square hull with an open drop from vault to sump', ({ deck, height }) => {
    expect(deck.ceiling.parent).toBe(deck.root);
    expect(deck.cutaway).toBe(true);
    const { min, max } = deck.hull;
    expect(Math.max(-min.x, -min.y, max.x, max.y)).toBeLessThanOrEqual(15.4 + 1e-5);
    for (const s of [-1, 1]) {
      for (const [x, y] of [[9, 6.5], [16, 9.9]]) {
        const start = eye(x, s * y);
        expect(deck.hit(start, down).point.z + height).toBeCloseTo(-.5, 1);
        const roof = deck.hit(start, up).point.z + height;
        expect(roof).toBeGreaterThan(9.7);
        expect(roof).toBeLessThan(10.35);
      }
    }
  });

  it.each(decks)('shows the same three walkway levels from D$deck.number', ({ deck, height }) => {
    const floors = [
      [9, 0, 0], [10.7, 3.5, 0], [17, -5.75, 0], [17, 5.75, 0], [22.775, 0, 0],
      [9, 8.4, 3.5], [11.6, 0, 3.5], [18.7, 0, 3.5], [15, 8.4, 3.5],
      [9, -8.4, 7], [11.95, -5, 7],
    ];
    for (const [x, y, z] of floors) {
      const start = eye(x, y).setZ(z + 1.65 - height);
      const floor = deck.hit(start, down).point.z;
      expect(Math.abs(floor + height - z), `Floor at ${x}, ${y}, ${z}`).toBeLessThan(.1);
    }
  });

  it('reveals only the active floor in each overhead deck plan', () => {
    const floor = (deck: typeof cic, x: number, y: number) => deck.plan(eye(x, y).setZ(12), down)?.point.z;
    expect(floor(cic, 17, 0)).toBeCloseTo(0, 1);
    for (const { front, door } of pods) {
      expect(floor(gunneryAndGnc, front + 1, door)).toBeCloseTo(0, 1);
      expect(floor(intelligence, front + 1, door)).toBeUndefined();
    }
    expect(floor(intelligence, 11.95, -5)).toBeCloseTo(0, 1);
  });

  it.each(decks)('connects the D$deck.number hall lobby to both peripheral lifts', ({ deck }) => {
    for (const side of [-1, 1]) {
      const person = walk(deck, [[3.85, side * 14]]);
      const towardLift = new Vector3(0, side, 0);
      const door = deck.hit(person.position, towardLift);
      expect(door.point.y * side).toBeCloseTo(14.9, 1);
      person.step(1, towardLift, burn);
      expect(person.position.y * side).toBeCloseTo(14.54);
    }
  });

  it.each(decks)('holds crew between the D$deck.number approach rails under thrust and in free fall', ({ deck, limit }) => {
    for (const s of [-1, 1]) {
      const direction = new Vector3(0, s, 0);
      const rail = deck.hit(eye(9, deck.approach).setZ(1.035), direction);
      expect(rail.distance).toBeCloseTo(limit + .25, 1);
      for (const field of [burn, coast]) {
        const person = crewAt(deck, 9, deck.approach);
        person.step(2, direction, field);
        expect(s * (person.position.y - deck.approach)).toBeCloseTo(limit);
      }
    }
  });

  it.each(decks)('stops rising crew at the D$deck.number entrance lintel', ({ deck }) => {
    const person = crewAt(deck, 6.34, deck.approach);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(2.34 - .2);
    expect(person.velocity.z).toBe(0);
  });

  it.each([
    { deck: cic, name: 'CIC front', x: 11.9, y: 0 },
    { deck: cic, name: 'CIC rear', x: 21.8, y: 0 },
    ...pods.map(pod => ({ deck: gunneryAndGnc, name: pod.room, x: pod.front + .25, y: pod.door })),
  ])('matches the visible $name hatch to its lintel and jambs', ({ deck, x, y }) => {
    const person = crewAt(deck, x, y);
    expect(deck.hit(person.position, up).point.z).toBeCloseTo(2.34);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(2.34 - .2);
    for (const side of [-1, 1]) {
      const motion = new Vector3(0, side, 0);
      const crew = crewAt(deck, x, y);
      expect(deck.hit(crew.position, motion).distance).toBeCloseTo(1, 1);
      crew.step(1, motion, burn);
      expect((crew.position.y - y) * side).toBeCloseTo(1 - .25);
    }
  });

  it('keeps both upper approaches clear of the view overhead from the CIC bridge', () => {
    expect(cic.hit(eye(9, 0), up).point.z).toBeGreaterThan(9.7);
    for (const deck of [cic, gunneryAndGnc]) {
      const person = crewAt(deck, 9, deck.approach);
      person.step(2, up, coast);
      expect(person.position.z).toBeCloseTo(3.14);
      expect(person.velocity.z).toBe(0);
    }
  });

  it.each([
    { deck: cic, x: 16.8, y: 0, overhead: 3.04 },
    { deck: cic, x: 11.6, y: 5.75, overhead: 3 },
    { deck: cic, x: 18.7, y: -5.75, overhead: 3 },
    { deck: gunneryAndGnc, x: 11.6, y: -4, overhead: 3 },
    { deck: intelligence, x: 9, y: -8.4, overhead: 2.78 },
  ])('stops rising crew below the D$deck.number overhead', ({ deck, x, y, overhead }) => {
    const person = crewAt(deck, x, y);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(overhead - .2);
    expect(person.velocity.z).toBe(0);
  });

  it('connects both CIC hatches along the central aisle and guards the rear landing', () => {
    const person = walk(cic, [[22.75, 0]]);
    person.step(1, new Vector3(1, 0, 0), burn);
    expect(person.position.x).toBeCloseTo(eye(23.4, 0).x);
  });

  it('completes a full exterior circuit of the CIC from the lobby and back', () => {
    walk(cic, [[10.7, 0], [10.7, 5.75], [22.75, 5.75], [22.75, -5.75],
      [10.7, -5.75], [10.7, 0], [3.85, 0]]);
    for (const side of [-1, 1]) for (const field of [burn, coast]) {
      const person = crewAt(cic, 17, side * 5.75);
      person.step(2, new Vector3(0, side, 0), field);
      expect(person.position.y * side).toBeCloseTo(6.55);
      const landing = crewAt(cic, 10.7, side * 3.5);
      landing.step(2, new Vector3(-1, 0, 0), field);
      expect(landing.position.x).toBeCloseTo(eye(9.85, 0).x);
    }
  });

  it('encloses the CIC with side walls and its own low overhead', () => {
    const roof = cic.hit(eye(16.8, 0), up);
    expect(roof.point.z).toBeCloseTo(3.06, 1);
    for (const s of [-1, 1]) {
      const wall = cic.hit(eye(13.6, 0), new Vector3(0, s, 0));
      expect(wall.distance).toBeGreaterThan(4.3);
      expect(wall.distance).toBeLessThan(4.6);
    }
  });

  it.each([
    { end: 'front racks', x: 13.6, direction: -1, stop: 12.86 + .25 },
    { end: 'rear displays', x: 20.1, direction: 1, stop: 20.74 - .25 },
  ])('leaves a cross aisle to the CIC $end', ({ x, direction, stop }) => {
    const person = walk(cic, [[x, 0], [x, -2.97], [x, 2.97]]);
    const towardPanel = new Vector3(direction, 0, 0);
    const panel = cic.hit(person.position, towardPanel);
    expect(panel.distance).toBeGreaterThan(.5);
    expect(panel.distance).toBeLessThan(1);
    person.step(1, towardPanel, burn);
    expect(person.position.x).toBeCloseTo(eye(stop, 0).x);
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

  it.each(pods)('connects the D15 lobby to $room and back', ({ crossing, door, back }) => {
    const y = gunneryAndGnc.approach;
    walk(gunneryAndGnc, [
      [crossing, y], [crossing, door], [back - 1, door], [crossing, door], [crossing, y], [3.85, y],
    ]);
  });

  it.each(pods)('encloses and furnishes both sides of the $room aisle', ({ front, back, door }) => {
    const x = (front + back) / 2;
    const person = crewAt(gunneryAndGnc, x, door);
    const roof = gunneryAndGnc.hit(person.position, up);
    expect(roof.point.z).toBeCloseTo(2.98);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(2.98 - .2);
    const towardDisplay = new Vector3(1, 0, 0);
    const display = gunneryAndGnc.hit(eye(x, door), towardDisplay);
    expect(display.point.x).toBeCloseTo(eye(back - .36, door).x, 1);
    const visitor = crewAt(gunneryAndGnc, x, door);
    visitor.step(2, towardDisplay, burn);
    expect(visitor.position.x).toBeCloseTo(display.point.x - .25, 1);
    for (const side of [-1, 1]) {
      const consoleTop = gunneryAndGnc.hit(eye(x, door + side * 2.05), down);
      expect(consoleTop.point.z).toBeGreaterThan(.8);
      const towardSeat = new Vector3(0, side, 0);
      const backrest = gunneryAndGnc.hit(eye(x, door).setZ(1.05), towardSeat);
      expect(backrest.distance).toBeCloseTo(.95, 1);
      const crew = crewAt(gunneryAndGnc, x, door);
      crew.step(2, towardSeat, burn);
      expect((crew.position.y - door) * side).toBeCloseTo(backrest.distance - .25, 1);
    }
  });

  it.each(pods)('guards both sides and ends of the $room crossing', ({ crossing }) => {
    for (const s of [-1, 1]) for (const field of [burn, coast]) {
      const person = crewAt(gunneryAndGnc, crossing, 0);
      person.step(7, new Vector3(0, s, 0), field);
      expect(s * person.position.y).toBeCloseTo(11.05);
      for (const t of [-1, 1]) {
        const crossingCrew = crewAt(gunneryAndGnc, crossing, 10 * s);
        const start = crossingCrew.position.x;
        crossingCrew.step(2, new Vector3(t, 0, 0), field);
        expect(t * (crossingCrew.position.x - start)).toBeCloseTo(.6);
      }
    }
  });

  it('connects the D14 Intelligence balcony to the lobby and guards its open end', () => {
    const person = walk(intelligence, [[11.95, -8.4], [11.95, -4]]);
    const towardHall = new Vector3(0, 1, 0);
    expect(intelligence.hit(person.position, towardHall).distance).toBeGreaterThan(10);
    expect(intelligence.hit(person.position.clone().setZ(1.035), towardHall).distance).toBeCloseTo(.93, 1);
    person.step(2, towardHall, burn);
    expect(person.position.y).toBeCloseTo(-3.35);
  });
});
