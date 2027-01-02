import { Box3, type Group, Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Crew } from './crew';
import { commandEntryX, commandOffset, commandSpawnX, hallEnd, hallStart } from './commandLayout';
import { createDeck } from './deck';
import { createFittings } from './fittings';

// D17 adds a receiving room and a view into the command hall above.
const { root, ceiling, obstacles } = createDeck(18);
const up = new Vector3(0, 0, 1), down = new Vector3(0, 0, -1);
// Independent measurements for a 56 m square with 9 m cut off each corner.
// Moving one metre inboard shortens both ends of every flat by tan(π/8) m.
const inset = Math.tan(Math.PI / 8);
const sectors = Array.from({ length: 8 }, (_, i) => {
  const angle = i * Math.PI / 4;
  return {
    angle, lift: i % 4 === 0,
    radius: i % 2 ? 47 / Math.SQRT2 : 28,
    halfSpan: i % 2 ? 9 / Math.SQRT2 : 19,
    point: (x: number, y: number, z = 1.65) => new Vector3(x, y, z).applyAxisAngle(up, angle),
  };
});
const liftDoor = 24.5, landingX = 24.05;
const zero = new Vector3(), thrust = new Vector3(0, 0, -9.81);
const burn = () => thrust, coast = () => zero;

function walkLeg(person: Crew, direction: Vector3, length: number) {
  // Several straight runs now exceed Crew.step's ten-second catch-up limit.
  for (let t = length / 2.5; t > 0; t -= 8) person.step(Math.min(t, 8), direction, burn);
  person.step(.5, zero, burn);
}

// Three's raycaster includes hidden objects. Capture the actual plan or walk view.
function visibleGeometry(view: Group) {
  const meshes: Mesh[] = [];
  view.traverseVisible(o => { if (o instanceof Mesh) meshes.push(o); });
  return (start: Vector3, direction: Vector3, far = Infinity) =>
    new Raycaster(start, direction, 0, far).intersectObjects(meshes, false)[0];
}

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
  root.updateMatrixWorld();
  const plan = visibleGeometry(root);
  const hit = (start: Vector3, direction: Vector3) => new Raycaster(start, direction).intersectObject(root)[0];

  it('fits the pressure vessel, with the finished floor at zero and removable overhead', () => {
    expect(ceiling.parent).toBe(root);
    expect(ceiling.visible).toBe(false);
    const { min, max } = new Box3().setFromObject(root);
    expect(max.x - min.x).toBeCloseTo(56);
    expect(max.y - min.y).toBeCloseTo(56);
    expect(min.z).toBeCloseTo(-.16);
    expect(max.z).toBeCloseTo(3.34);
  });

  it('accepts only numbered Hyperion decks', () => {
    for (const n of [0, 1.5, 33]) expect(() => createDeck(n)).toThrow(RangeError);
    expect(createDeck(1).root.name).toBe('D01');
    expect(createDeck(32).root.name).toBe('D32');
  });

  it('opens the two inner lift approaches and keeps the other fourteen doorways and perimeter clear', () => {
    for (const [index, { angle, radius, halfSpan, lift }] of sectors.entries()) {
      for (let i = 0; i <= 45; i++) {
        expect(clearance(3.5, angle + i * Math.PI / 180)).toBeGreaterThan(.3);
        const y = (2 * i / 45 - 1) * (halfSpan - inset);
        const landing = lift && Math.abs(y) < 2.2;
        expect(clearance(landing ? landingX : radius - 1, angle, y)).toBeGreaterThan(.3);
      }
      if (lift) {
        expect(clearance(6.34, angle)).toBeGreaterThan(2);
        for (const y of [-1.2, 1.2]) expect(clearance(6.34, angle, y)).toBeGreaterThan(.5);
      } else {
        // All six inner doorways face into two straight rows. Their centres
        // also lie on the original radial routes to the outer hatches.
        const row = index < 4 ? Math.PI / 2 : -Math.PI / 2;
        const offset = (index % 4 - 2) * 4.2;
        expect(clearance(4.2, row, offset)).toBeCloseTo(1);
        for (const s of [-1, 1]) expect(clearance(4.2, row, offset + s * 1.2)).toBe(0);
      }
      expect(clearance(15.175, angle)).toBeCloseTo(1);
      expect(clearance(15.175, angle, 1.2)).toBe(0);
      expect(clearance(10, angle + Math.PI / 8)).toBe(0);
      expect(clearance(26.19 / Math.cos(Math.PI / 8), angle + Math.PI / 8)).toBe(0);
      expect(clearance(26.25 / Math.cos(Math.PI / 8), angle + Math.PI / 8)).toBeGreaterThan(0);
      expect(clearance(3, angle)).toBeGreaterThan(.3);
      expect(clearance(radius - .2, angle)).toBe(0);
      expect(clearance(radius - .2, angle, halfSpan - .5)).toBe(0);
    }
  });

  it('mitres the floor, marked aisle, overhead and hull at all eight corners', () => {
    for (const { point, radius, halfSpan } of sectors) {
      // Probe either side of the vertex, including the adjacent face.
      expect(hit(point(radius - .01, halfSpan, -1), up).point.z).toBeCloseTo(-.16);
      expect(hit(point(radius + .01, halfSpan, -1), up)).toBeUndefined();
      expect(hit(point(radius - .01, halfSpan + .02, -1), up)).toBeUndefined();
      const y = halfSpan - 1.5;
      expect(hit(point(radius - 1.61, y), down).point.z).toBeCloseTo(0, 3);
      expect(hit(point(radius - 1.59, y), down).point.z).toBeCloseTo(.02, 3);
      expect(hit(point(radius - 1.48, y), down).point.z).toBeCloseTo(.02, 3);
      expect(hit(point(radius - 1.46, y), down).point.z).toBeCloseTo(.015, 3);
      const corner = point(radius - 1, halfSpan - inset);
      expect(hit(corner, down).point.z).toBeCloseTo(.015, 3);
      expect(hit(corner, up).point.z).toBeCloseTo(3.34);
      expect(plan(corner.clone().setZ(5), down).point.z).toBeCloseTo(.015, 3);
      expect(plan(corner, up)).toBeUndefined();
      const outward = point(1, inset, 0).normalize();
      const gap = hit(corner, outward).distance * Math.cos(Math.PI / 8);
      expect(gap).toBeGreaterThan(.5);
      expect(gap).toBeLessThanOrEqual(1);
    }
  });

  it('centres the outer hatches on the 550 mm sills in all eight sectors', () => {
    for (const { point } of sectors) {
      const level = (x: number) => hit(point(x, .4), down).point.z;
      expect(level(14.89)).toBeLessThan(.03);
      expect(level(14.91)).toBeCloseTo(.04, 3);
      expect(level(15.44)).toBeCloseTo(.04, 3);
      expect(level(15.46)).toBeLessThan(.03);
      // Above the trim the pressure wall itself spans 15.10–15.25 m.
      for (const side of [-1, 1]) {
        const start = point(15.175 + side * .5, 1.8, 3.3);
        const wall = hit(start, point(-side, 0, 0));
        expect(wall.distance).toBeCloseTo(.425, 3);
      }
    }
  });

  it('turns the aisle markings around each car and keeps both strips out of its shaft', () => {
    for (const side of [-1, 1]) for (const s of [-1, 1]) {
      const surface = (x: number, y: number) => hit(new Vector3(side * x, s * y, .1), down)?.point.z;
      expect(surface(26.47, 2.5)).toBeCloseTo(.02, 3);
      expect(surface(26.47, 2)).toBeCloseTo(.015, 3);
      expect(surface(26.47, 1)).toBeUndefined();
      expect(surface(25.2, 2.2)).toBeCloseTo(.026, 3);
      expect(surface(landingX, 1.7)).toBeCloseTo(.026, 3);
    }
  });

  it('keeps overhead panels and lamps clear of the plan along all eight extended walkways', () => {
    for (const { point, radius, lift } of sectors) {
      const x = lift ? 23 : radius - 2.65;
      for (const [y, height] of [[0, 3.25], [1.27, 3.228]]) {
        const crew = new Crew(obstacles);
        crew.position.copy(point(x, y));
        expect(plan(crew.position, up)).toBeUndefined();
        expect(hit(crew.position, up).point.z).toBeCloseTo(height);
        crew.step(2, up, coast);
        expect(crew.position.z).toBeCloseTo(height - .2, 3);
      }
    }
  });

  const regularDecks = Array.from({ length: 32 }, (_, i) => i + 1).filter(n => n < 14 || n > 16);
  it.each(regularDecks)('walks the perimeter of furnished deck %i and reaches both lift doors', n => {
    const fittings = createFittings(n), deck = createDeck(n, fittings.rooms);
    deck.root.add(fittings.root);
    deck.root.updateMatrixWorld();
    const person = new Crew([...deck.obstacles, ...fittings.obstacles]);
    person.position.set(27, -19 + inset, 1.65);
    for (const { point, radius, halfSpan, lift } of sectors) {
      function walk(x: number, y: number) {
        const target = point(x, y);
        const direction = target.clone().sub(person.position);
        const length = direction.length();
        const sightline = new Raycaster(person.position, direction.normalize(), 0, length);
        expect(sightline.intersectObject(deck.root)).toHaveLength(0);
        walkLeg(person, direction, length);
        expect(person.position.distanceTo(target), `Walking to ${target.x}, ${target.y}`).toBeLessThan(.05);
      }
      if (lift) {
        // The islands leave a cross aisle in front of each car.
        walk(27, -2.2);
        walk(landingX, -2.2);
        walk(landingX, 2.2);
        walk(27, 2.2);
      }
      walk(radius - 1, halfSpan - inset);
    }
    for (const side of [-1, 1]) {
      const start = n === 17 ? 5.55 : 0;
      person.position.set(side * start, 0, 1.65);
      const outward = new Vector3(side, 0, 0);
      // A wider load can pass either former inner hatch, even off the centre line.
      for (const y of [-1.2, 1.2]) {
        const sideLane = new Raycaster(new Vector3(side * start, y, 1.65), outward, 0, 7 - start);
        expect(sideLane.intersectObject(deck.root)).toHaveLength(0);
      }
      const door = new Raycaster(person.position, outward).intersectObject(deck.root)[0];
      expect(door.point.x * side).toBeCloseTo(liftDoor, 1);
      walkLeg(person, outward, liftDoor - start);
      expect(person.position.x * side).toBeCloseTo(liftDoor - .25);
    }
  });

  it('lets a crew member walk from the centre to each rail or lift', () => {
    for (const { angle, radius, lift } of sectors) {
      const person = new Crew(obstacles);
      person.position.set(0, 0, 1.65);
      const forward = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      walkLeg(person, forward, radius);
      expect(person.position.dot(forward)).toBeCloseTo((lift ? liftDoor : radius - .39) - .25);
    }
  });

  it('keeps both leaves of each lift closed to floating crew', () => {
    for (const side of [-1, 1]) for (const y of [-.5, .5]) {
      const person = new Crew(obstacles);
      person.position.set(side * (liftDoor - 1), y, 2.05);
      const outward = new Vector3(side, 0, 0);
      const door = hit(person.position, outward);
      expect(door.point.x * side).toBeCloseTo(liftDoor);
      person.step(1, outward, coast);
      expect(person.position.x * side).toBeCloseTo(liftDoor - .25);
    }
  });

  it('blocks floating crew at the lintels and their sloping corners', () => {
    for (const r of [4.2, 15.175]) {
      const angle = Math.PI / 2;
      expect(clearance(r, angle, 0, 2.2)).toBeGreaterThan(.3);
      expect(clearance(r, angle, .69, 2.2)).toBe(0);
      expect(clearance(r, angle, 0, 2.4)).toBe(0);
    }
  });

  it('has an unbroken central floor and open sightlines through all eight sectors', () => {
    const start = new Vector3(0, 0, 1.8);
    // Sample the old spokes, both edges of the old lift ring and its entire width.
    for (const x of [0, 2.58, 4.21, 4.9, 5.52]) {
      const floor = hit(new Vector3(x, .18, 1.8), down);
      expect(floor.point.z).toBeCloseTo(0, 4);
    }
    for (const { angle, radius, lift } of sectors) {
      const direction = new Vector3(Math.cos(angle), Math.sin(angle), 0);
      const { distance } = hit(start, direction);
      if (lift) expect(distance).toBeCloseTo(liftDoor, 1);
      else {
        expect(distance).toBeGreaterThan(radius - .5);
        expect(distance).toBeLessThan(radius);
      }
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
    const cutaway = !deck.ceiling.visible;
    const plan = visibleGeometry(deck.root);
    deck.ceiling.visible = true;
    return { ...deck, number, approach, cutaway, hull, plan, hit: visibleGeometry(deck.root) };
  }

  const cic = walkView(16, 0), gunneryAndGnc = walkView(15, 8.4), intelligence = walkView(14, -8.4);
  const decks = [
    { deck: cic, height: 0, limit: .75 },
    { deck: gunneryAndGnc, height: 3.5, limit: .7 },
    { deck: intelligence, height: 7, limit: .7 },
  ];
  const pods = [
    { room: 'Gunnery', crossing: 19.35, front: 20.3, back: 30.2, door: -5.95 },
    { room: 'GNC', crossing: 16.95, front: 17.9, back: 27.8, door: 5.95 },
  ];
  // Distances along the approach use the same datum as the hatches and gallery plans.
  const eye = (x: number, y: number) => new Vector3(x + commandOffset, y, 1.65);
  const entry = commandSpawnX - commandOffset, exit = -commandSpawnX - commandOffset;

  function crewAt(deck: typeof cic, x: number, y: number) {
    const person = new Crew(deck.obstacles);
    person.position.copy(eye(x, y));
    return person;
  }

  function walk(deck: typeof cic, route: [number, number][]) {
    const person = crewAt(deck, entry, deck.approach);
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
      walkLeg(person, forward, length);
      expect(person.position.distanceTo(target), `Walking to ${x}, ${y}`).toBeLessThan(.05);
    }
    return person;
  }

  it.each(decks)('fits D$deck.number between opposite hull flats with an open drop from vault to sump', ({ deck, height }) => {
    expect(deck.ceiling.parent).toBe(deck.root);
    expect(deck.cutaway).toBe(true);
    const { min, max } = deck.hull;
    expect(Math.max(-min.x, -min.y, max.x, max.y)).toBeLessThanOrEqual(28 + 1e-5);
    expect(min.x).toBeLessThanOrEqual(-27.69);
    expect(max.x).toBeGreaterThanOrEqual(27.69);
    for (const s of [-1, 1]) {
      for (const [x, y] of [[6, 6.5], [13, 9.9]]) {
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
      [-2, 0, 0], [2, 0, 0], [8.3, 3.5, 0], [10.7, 0, 0], [17, -5.75, 0], [17, 5.75, 0], [37.85, 0, 0],
      [9, 8.4, 3.5], [16.95, 6, 3.5], [19.35, -6, 3.5], [23, 0, 3.5], [31.15, 6, 3.5], [36.5, 8.4, 3.5],
      [9, -8.4, 7], [8.9, -5, 7], [36.5, -8.4, 7],
    ];
    for (const [x, y, z] of floors) {
      const start = eye(x, y).setZ(z + 1.65 - height);
      const floor = deck.hit(start, down).point.z;
      expect(Math.abs(floor + height - z), `Floor at ${x}, ${y}, ${z}`).toBeLessThan(.1);
    }
  });

  it('reveals only the active floor in each overhead deck plan', () => {
    const floor = (deck: typeof cic, x: number, y: number) => deck.plan(eye(x, y).setZ(12), down)?.point.z;
    for (const { deck } of decks) for (const side of [-1, 1]) {
      expect(floor(deck, side * 23.32 - commandOffset, 0)).toBeCloseTo(0, 1);
      expect(floor(deck, side * 26.1 - commandOffset, 0)).toBeCloseTo(3.33, 1);
    }
    expect(floor(cic, 17, 0)).toBeCloseTo(0, 1);
    // The sight well exposes D17 only in walk mode.
    for (const y of [-1.85, 1.85]) expect(floor(cic, 6.6, y)).toBeUndefined();
    for (const { front, door } of pods) {
      expect(floor(gunneryAndGnc, front + 1, door)).toBeCloseTo(0, 1);
      expect(floor(intelligence, front + 1, door)).toBeUndefined();
    }
    expect(floor(intelligence, 8.9, -5)).toBeCloseTo(0, 1);
  });

  it.each([-1, 1])('looks through the grating into the D17 receiving hatch on side %i', side => {
    const floor = -3.5;
    // Sight lines in ship coordinates from a standing eye, through each
    // opening to the floor inside and from the landing to the lit lintel.
    const hatch = new Vector3(-4.95, side * 1.42, floor + 1.1);
    const bridge = new Vector3(-10, .1, 1.65);
    const inside = cic.hit(bridge, hatch.clone().sub(bridge).normalize()).point;
    expect(inside.z).toBeCloseTo(floor, 1);
    expect(inside.x).toBeGreaterThan(-4.85);
    const landing = new Vector3(-8, side * 2.4, 1.65);
    const lintel = cic.hit(landing, hatch.setZ(floor + 2.25).sub(landing).normalize()).point;
    expect(lintel.x).toBeCloseTo(-4.95, 1);
    expect(lintel.z).toBeCloseTo(floor + 2.25, 1);
  });

  it('shows the D17 passage to lift B when looking back through the well', () => {
    for (const side of [-1, 1]) {
      const landing = new Vector3(-7.8, side * 1.85, 1.65);
      const direction = new Vector3(-12.53, -side * .8, -.66).sub(landing).normalize();
      const passage = cic.hit(landing, direction).point;
      // Beyond the edge of the well the ray should reach the near face
      // of the relocated outer hatch, just to one side of its opening.
      expect(Math.abs(passage.x + 15.175)).toBeLessThan(.28);
      expect(Math.abs(passage.y)).toBeGreaterThan(1);
      expect(passage.z).toBeGreaterThan(-2.5);
      expect(passage.z).toBeLessThan(-1.5);
    }
  });

  it.each(decks)('crosses the full D$deck.number hall between the two side lift landings', ({ deck }) => {
    const y = deck.approach;
    const spawn = commandEntryX(deck.number);
    expect(spawn).toBeCloseTo(deck.number === 16 ? -19.17 : -23.32);
    const route: [number, number][] = [];
    if (deck.number === 16) route.push([spawn - commandOffset, 0], [8.3, 0], [8.3, 5.75], [37.85, 5.75], [37.85, 0]);
    if (deck.number === 15) route.push([16.95, y], [16.95, 0], [31.15, 0], [31.15, y]);
    if (deck.number === 14) route.push([8, y], [16.85, y], [26, y]);
    route.push([exit, y]);
    if (y) route.push([exit, 0]);
    // Reverse the full crossing as well. Each leg tests actual handrail/eye
    // sight lines before walking through the collision geometry.
    const back: [number, number][] = [...route.slice(0, -1).reverse(), [entry, y]];
    if (y) back.push([entry, 0]);
    for (const side of [-1, 1]) {
      const person = walk(deck, side === 1 ? route : [...route, ...back]);
      const towardLift = new Vector3(side, 0, 0);
      const door = deck.hit(person.position, towardLift);
      expect(door.point.x * side).toBeCloseTo(liftDoor, 1);
      person.step(1, towardLift, burn);
      expect(person.position.x * side).toBeCloseTo(liftDoor - .25);
    }
  });

  it.each(decks)('holds crew between the D$deck.number bridge rails under thrust and in free fall', ({ deck, limit }) => {
    const bridges = [[5, deck.approach]];
    if (deck.number === 15) bridges.push([28, 0], [32.5, deck.approach]);
    if (deck.number === 14) bridges.push([28, deck.approach]);
    for (const [x, y] of bridges) for (const s of [-1, 1]) {
      const direction = new Vector3(0, s, 0);
      const rail = deck.hit(eye(x, y).setZ(1.035), direction);
      expect(rail.distance).toBeCloseTo(limit + .25, 1);
      for (const field of [burn, coast]) {
        const person = crewAt(deck, x, y);
        person.step(2, direction, field);
        expect(s * (person.position.y - y)).toBeCloseTo(limit);
      }
    }
  });

  it.each(decks)('stops rising crew at both D$deck.number pressure door lintels', ({ deck }) => {
    for (const x of [hallStart, hallEnd]) {
      const person = crewAt(deck, x, deck.approach);
      person.step(2, up, coast);
      expect(person.position.z).toBeCloseTo(2.34 - .2);
      expect(person.velocity.z).toBe(0);
    }
  });

  it.each([
    { deck: cic, name: 'CIC front', x: 11.9, y: 0 },
    { deck: cic, name: 'CIC vestibule', x: 9.55, y: 0 },
    ...pods.map(pod => ({ deck: gunneryAndGnc, name: pod.room, x: pod.front + .02, y: pod.door })),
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
    { deck: cic, x: 16.95, y: 5.75, overhead: 3 },
    { deck: cic, x: 19.35, y: -5.75, overhead: 3 },
    { deck: cic, x: 24, y: -5.75, overhead: 3.34 },
    { deck: gunneryAndGnc, x: 16.95, y: -8.4, overhead: 3 },
    { deck: intelligence, x: 9, y: -8.4, overhead: 2.78 },
  ])('stops rising crew below the D$deck.number overhead', ({ deck, x, y, overhead }) => {
    const person = crewAt(deck, x, y);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(overhead - .2);
    expect(person.velocity.z).toBe(0);
  });

  it('shows the broad B landing, narrow bridge, two crossings and side walks in the D16 plan', () => {
    const surface = (x: number, y: number) => cic.plan(eye(x, y).setZ(12), down).point.z;
    for (const x of [-4.9, -2.32, -1.4]) {
      for (const y of [-2.6, 0, 2.6]) expect(surface(x, y)).toBeCloseTo(0, 1);
      for (const y of [-3.1, 3.1]) expect(surface(x, y)).toBeLessThan(-.25);
    }
    for (const x of [-1, 2, 5]) {
      expect(surface(x, 0)).toBeCloseTo(0, 1);
      for (const y of [-3, 3]) expect(surface(x, y)).toBeLessThan(-.25);
      for (const y of [-1.2, 1.2]) {
        if (x === 5) expect(cic.plan(eye(x, y).setZ(12), down)).toBeUndefined(); // open sight well
        else expect(surface(x, y)).toBeLessThan(-.25);
      }
    }
    for (const x of [8.3, 37.85]) for (const y of [-3, 0, 3]) expect(surface(x, y)).toBeCloseTo(0, 1);
    for (const x of [22.8, 25.7, 28.7, 31.85, 35.5]) {
      for (const y of [-3, 0, 3]) expect(surface(x, y)).toBeLessThan(-.25);
      for (const y of [-5.75, 5.75]) expect(surface(x, y)).toBeCloseTo(0, 1);
    }
  });

  it('completes a full exterior circuit of the CIC from the lobby and back', () => {
    walk(cic, [[8.3, 0], [8.3, 5.75], [37.85, 5.75], [37.85, -5.75],
      [8.3, -5.75], [8.3, 0], [entry, 0]]);
    for (const side of [-1, 1]) for (const field of [burn, coast]) {
      const person = crewAt(cic, 17, side * 5.75);
      person.step(2, new Vector3(0, side, 0), field);
      expect(person.position.y * side).toBeCloseTo(6.55);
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
    const approach: [number, number][] = [[16.95, y]];
    if (door < 0) approach.push([16.95, 0], [crossing, 0]);
    approach.push([crossing, door]);
    walk(gunneryAndGnc, [...approach, [back - 1, door], ...approach.slice().reverse(), [entry, y]]);
  });

  it.each(pods)('encloses and furnishes both sides of the $room aisle', ({ front, back, door }) => {
    const x = (front + back) / 2;
    const person = crewAt(gunneryAndGnc, x, door);
    const roof = gunneryAndGnc.hit(person.position, up);
    expect(roof.point.z).toBeCloseTo(3.04);
    person.step(2, up, coast);
    expect(person.position.z).toBeCloseTo(3.04 - .2);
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

  it.each([16.95, 19.35, 31.15])('guards the sides and ends of the crossing at x=%s', crossing => {
    const ends = crossing === 19.35 ? [-1] : [-1, 1];
    for (const s of ends) for (const field of [burn, coast]) {
      const person = crewAt(gunneryAndGnc, crossing, -1);
      person.step(9, new Vector3(0, s, 0), field);
      expect(s * person.position.y).toBeCloseTo(14.4);
      for (const t of [-1, 1]) {
        const crossingCrew = crewAt(gunneryAndGnc, crossing, 13 * s);
        const start = crossingCrew.position.x;
        crossingCrew.step(2, new Vector3(t, 0, 0), field);
        expect(t * (crossingCrew.position.x - start)).toBeCloseTo(.6);
      }
    }
  });

  it('connects the D14 Intelligence balcony to the lobby and guards its open end', () => {
    const person = walk(intelligence, [[8.9, -8.4], [8.9, -4]]);
    const towardHall = new Vector3(0, 1, 0);
    expect(intelligence.hit(person.position, towardHall).distance).toBeGreaterThan(10);
    expect(intelligence.hit(person.position.clone().setZ(1.035), towardHall).distance).toBeCloseTo(.93, 1);
    person.step(2, towardHall, burn);
    expect(person.position.y).toBeCloseTo(-3.35);
  });
});
