import { Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { pods } from './cicPods';
import { commandEntryX, commandOffset, commandSpawnX } from './commandLayout';
import { Crew } from './crew';
import { createDeck } from './deck';

describe('Hyperion command rooms and armoured hall', () => {
  const deck = createDeck(16);
  deck.ceiling.visible = true;
  deck.root.updateMatrixWorld();
  const meshes: Mesh[] = [];
  deck.root.traverseVisible(o => { if (o instanceof Mesh) meshes.push(o); });
  const eye = (x: number, y: number) => new Vector3(x + commandOffset, y, 1.65);
  const hit = (start: Vector3, direction: Vector3) => new Raycaster(start, direction).intersectObjects(meshes, false)[0];
  const forward = new Vector3(1, 0, 0), back = new Vector3(-1, 0, 0);
  const up = new Vector3(0, 0, 1), down = new Vector3(0, 0, -1);
  const coast = new Vector3(), thrust = new Vector3(0, 0, -9.81);

  function expectContact(from: Vector3, toward: Vector3, distance: number) {
    for (const gravity of [coast, thrust]) {
      const crew = new Crew(deck.obstacles);
      crew.position.copy(from);
      crew.step(1, toward, () => gravity);
      expect(crew.position.distanceTo(from)).toBeCloseTo(distance - .25, 3);
    }
  }

  it.each([14, 15, 16])('keeps both armoured sides in the D%i plan and only exposes the sump on D16', n => {
    const { root } = createDeck(n);
    root.updateMatrixWorld();
    const visible: Mesh[] = [];
    root.traverseVisible(o => { if (o instanceof Mesh) visible.push(o); });
    const surface = (x: number, y: number) =>
      new Raycaster(new Vector3(x, y, 12), down).intersectObjects(visible, false)[0]?.point.z;
    for (const x of [-21, -12, 4, 12, 21]) for (const side of [-1, 1]) {
      expect(surface(x, side * 14.93)).toBeCloseTo(3.34);
      expect(surface(x, side * 15.01)).toBeUndefined();
      if (n === 16) expect(surface(x, side * 9.8)).toBeCloseTo(-.5, 1);
      else if (n === 15 && (x === 4 || (x === 12 && side < 0))) expect(surface(x, side * 9.8)).toBeCloseTo(0, 1);
      else expect(surface(x, side * 9.8)).toBeUndefined();
    }
  });

  it.each([-22.2, 22.2])('recesses the backing behind the clear jamb faces at X=%s', x => {
    for (const side of [-1, 1]) {
      const ray = new Raycaster(new Vector3(x, 0, .12), new Vector3(0, side, 0));
      const [jamb, backing] = ray.intersectObjects(meshes, false);
      expect(jamb.distance).toBeCloseTo(1);
      expect(backing.distance).toBeGreaterThan(jamb.distance + .01);
    }
  });

  it.each([
    { mode: 'under thrust', gravity: thrust },
    { mode: 'in free fall', gravity: coast },
  ])('enters from lift B, stops at the sealed rear and returns through the vestibule $mode', ({ gravity }) => {
    const crew = new Crew(deck.obstacles);
    crew.position.set(commandSpawnX, 0, 1.65);
    const rear = hit(crew.position, forward).point;
    expect(rear.x).toBeCloseTo(21.62 + commandOffset);
    expect(hit(crew.position.clone().setZ(1.035), forward).point.x).toBeCloseTo(rear.x);
    // The full length exceeds the ten-second catch-up limit.
    for (let i = 0; i < 2; i++) crew.step(8, forward, () => gravity);
    expect(crew.position.x).toBeCloseTo(rear.x - .25);
    // Aim off the seam between the lift door leaves.
    expect(hit(crew.position.clone().setY(.5), back).point.x).toBeCloseTo(-24.5);
    for (let i = 0; i < 2; i++) crew.step(8, back, () => gravity);
    expect(crew.position.x).toBeCloseTo(-24.25);
  });

  it.each([-1, 1])('reaches lift A in free fall around the outside of the CIC on side %s', side => {
    const crew = new Crew(deck.obstacles);
    crew.position.set(commandSpawnX, 0, 1.65);
    const y = side * 5.75;
    for (const target of [eye(8.3, 0), eye(8.3, y), eye(37.85, y), eye(37.85, 0), new Vector3(23.32, 0, 1.65)]) {
      const direction = target.clone().sub(crew.position);
      // Split the 29.55 m walk at 2 m/s to stay within the catch-up limit.
      // Pull backwards for half a second to brake before each turn.
      const duration = direction.length() / 2;
      direction.normalize();
      for (let i = 0; i < 2; i++) crew.step(duration / 2, direction, () => coast);
      crew.step(.5, direction.negate(), () => coast);
      expect(crew.position.distanceTo(target)).toBeLessThan(.05);
      expect(crew.velocity.length()).toBeCloseTo(0);
    }
  });

  it('crosses the new span in 4.15 s on the rails and stops at the rear after 12.095 s', () => {
    const crew = new Crew(deck.obstacles);
    crew.position.set(commandEntryX(16), 0, 1.65);
    expect(crew.position.x).toBeCloseTo(-19.17);
    // The first 1.12 m includes half a second accelerating to 2 m/s.
    crew.step(.81, forward, () => coast);
    expect(crew.position.x).toBeCloseTo(-18.05);
    crew.step(4.15, forward, () => coast);
    expect(crew.position.x).toBeCloseTo(-9.75);
    crew.step(7.13, forward, () => coast);
    expect(crew.position.x).toBeCloseTo(4.51);
    expect(crew.velocity.x).toBeCloseTo(2);
    crew.step(.01, forward, () => coast);
    expect(crew.position.x).toBeCloseTo(4.52);
    expect(crew.velocity.x).toBe(0);
  });

  it.each([-1, 1])('fits the 8.30 × 2.2 m bridge and both 2.4 m crossings on side %s', side => {
    // Measure the outside faces of the toe boards in ship coordinates.
    const edge = eye(1.5, side * 1.55).setZ(.052);
    const start = hit(edge, back).point.x;
    const near = hit(edge, forward).point.x;
    expect(start).toBeCloseTo(-18.05, 4);
    expect(near).toBeCloseTo(-9.75, 4);
    expect(near - start).toBeCloseTo(8.3, 4);
    expect((near - start) / 12.45).toBeCloseTo(2 / 3, 5);
    expect(hit(eye(10.3, edge.y).setZ(edge.z), back).point.x - near).toBeCloseTo(2.4, 4);
    expect(hit(edge, new Vector3(0, -side, 0)).point.y).toBeCloseTo(side * 1.1, 4);
    const far = hit(eye(28, edge.y).setZ(edge.z), forward).point.x;
    expect(22.2 - far).toBeCloseTo(2.4, 4);
  });

  it.each([-1, 1])('joins the solid 4.15 × 6 m lift B landing to the grating on side %s', side => {
    const inward = new Vector3(0, -side, 0);
    const edge = new Vector3(-20, side * 3.1, -.08);
    expect(hit(edge, inward).point.y).toBeCloseTo(side * 3, 4);
    expect(hit(new Vector3(-17.5, side * 2, -.08), back).point.x + 22.2).toBeCloseTo(4.15, 4);
    // Both shoulders and the centre of the landing have a continuous plate.
    for (const y of [.04, 1.45, 2.65]) {
      const p = new Vector3(-19.17, side * y, 1.65);
      expect(hit(p, down).point.z).toBeCloseTo(0, 1);
      expect(hit(p.setZ(-.25), up).point.z).toBeCloseTo(-.16);
    }
    // Probe both sides of the seams on the centre bar and edge beam.
    for (const x of [-18.051, -18.049, -9.751, -9.749]) for (const y of [0, .95]) {
      expect(hit(new Vector3(x, side * y, 1.65), down).point.z).toBeCloseTo(0, 1);
    }
  });

  it.each([-1, 1])('leaves the lift B hatch and bridge entrance clear on side %s', side => {
    // A 0.5 m body passes the jamb and inner rail with 1 cm to spare.
    const y = .74 * side;
    // The toe-height ray meets the recessed door leaf below the facing panel.
    for (const z of [.052, .545, 1.035, 1.65]) {
      const door = hit(new Vector3(-8.55, y, z), back).point.x;
      expect(Math.abs(door + 24.5)).toBeLessThan(.01);
    }
    const crew = new Crew(deck.obstacles);
    crew.position.set(-23.32, y, 1.65);
    crew.step(8, forward, () => coast);
    expect(crew.position.x).toBeCloseTo(-7.82);
    expect(crew.position.y).toBeCloseTo(y);
  });

  it('extends the D14 balcony to the new guard under the sloping vault', () => {
    // D14 crew move in local coordinates, 7 m above the active D16 view.
    const { obstacles } = createDeck(14);
    const outward = new Vector3(0, -1, 0);
    const rail = hit(eye(8.9, -8.4).setZ(7 + 1.035), outward);
    expect(rail.point.y).toBeCloseTo(-14.68);
    const walker = new Crew(obstacles);
    walker.position.copy(eye(8.9, -8.4));
    walker.step(4, outward, () => thrust);
    expect(walker.position.y).toBeCloseTo(-14.4);
    for (const [y, height] of [[-12, 2.78], [-14, 2.1]]) {
      const start = eye(8.9, y);
      const floor = hit(start.clone().setZ(7 + 1.65), down);
      expect(floor.point.z).toBeCloseTo(7, 1);
      const crew = new Crew(obstacles);
      crew.position.copy(start);
      crew.step(1, up, () => coast);
      expect(crew.position.z).toBeCloseTo(height - .2);
    }
  });

  it('keeps the three approach floors level inside both ends of the hall', () => {
    for (const x of [-21, 21]) for (const [y, floor] of [[0, 0], [8.4, 3.5], [-8.4, 7]]) {
      expect(hit(new Vector3(x, y, floor + 1.65), down).point.z).toBeCloseTo(floor, 1);
    }
  });

  it('keeps both approaches open to the vault and the upper crossing above the sump', () => {
    for (const x of [-4.8, -1, 1.25, 3.5, 5.75, 6.95, 8.3, 9, 37.85]) {
      const ceiling = hit(eye(x, 0), up);
      expect(ceiling.point.z).toBeGreaterThan(9.7);
      expect(ceiling.point.z).toBeLessThan(10.35);
      if (x < 7.1) expect(hit(eye(x, 0), down).point.z).toBeCloseTo(0);
    }
    const crossing = hit(eye(31.15, 0), up);
    expect(crossing.point.z).toBeGreaterThan(3.3);
    expect(crossing.point.z).toBeLessThanOrEqual(3.5);
  });

  it('keeps the 7.65 × 5 m sight well aligned with both D17 receiving hatches', () => {
    // Look sideways through the pressure slab, below the grate and pipework.
    const well = new Vector3(-8.7, 0, -.58);
    expect(hit(well, back).point.x).toBeCloseTo(-12.6);
    expect(hit(well, forward).point.x).toBeCloseTo(-4.95);
    for (const side of [-1, 1]) {
      expect(hit(well, new Vector3(0, side, 0)).point.y).toBeCloseTo(side * 2.5);
      expect(hit(well.clone().setY(side * 1.42), down).point.z).toBeCloseTo(-3.5, 1);
    }
  });

  it('leaves the sump exposed across the former rear bridge and closes the old doorway', () => {
    for (const x of [22.3, 23.9, 25.7, 28.7, 30.4, 31.85, 35.85, 36.5]) {
      expect(hit(eye(x, 0), down).point.z).toBeCloseTo(-.5, 1);
    }
    for (const y of [-.95, 0, .95]) {
      for (const z of [.15, 1.65, 2.32]) {
        expect(hit(eye(30.4, y).setZ(z), back).point.x).toBeCloseTo(21.8 + commandOffset, 4);
      }
    }
  });

  it('guards the former bridge entrance on the way in from lift A', () => {
    const crew = new Crew(deck.obstacles);
    crew.position.set(-commandSpawnX, 0, 1.65);
    const guard = hit(crew.position.clone().setZ(1.035), back);
    expect(guard.point.x).toBeCloseTo(36.7 + commandOffset, 1);
    crew.step(3, back, () => coast);
    expect(crew.position.x).toBeCloseTo(37 + commandOffset);
    expect(hit(crew.position.clone().setY(.5), forward).point.x).toBeCloseTo(24.5);
    crew.step(3, forward, () => coast);
    expect(crew.position.x).toBeCloseTo(24.25);
  });

  it.each([-1, 1])('guards the exposed landing and side walk edges on side %s', side => {
    const inward = new Vector3(0, -side, 0);
    const outward = new Vector3(0, side, 0);
    // Distances are to the toe boards. The rails sit on their centre lines.
    for (const [from, toward, distance] of [
      [eye(-3.5, side * 1.5), outward, 1.4],
      [eye(-2.32, side * 1.2), forward, 1.02],
      [eye(-2.32, side * 2.6), forward, 1.02],
      [eye(-1.15, 0), outward, 1],
      [eye(7.05, 0), outward, 1],
      [eye(8.3, side * 3.5), back, 1.1],
      [eye(8.3, side * 3.5), forward, 1.1],
      [eye(37.85, side * 3.5), back, 1.1],
      [eye(10.7, side * 5.75), inward, 1.05],
      [eye(26, side * 5.75), inward, 1.05],
      [eye(35, side * 5.75), inward, 1.05],
      [eye(35, side * 5.75), outward, 1.05],
    ] as const) {
      expect(hit(from.clone().setZ(1.035), toward).distance).toBeCloseTo(distance, 1);
      expectContact(from, toward, distance);
    }
  });

  it.each([
    { face: '+Y', from: eye(15, 5.75), toward: new Vector3(0, -1, 0), distance: 5.75 - 4.6 },
    { face: '−Y', from: eye(15, -5.75), toward: new Vector3(0, 1, 0), distance: 5.75 - 4.6 },
  ])('matches the visible $face wall to crew contact', ({ from, toward, distance }) => {
    expect(hit(from, toward).distance).toBeCloseTo(distance, 3);
    expectContact(from, toward, distance);
  });

  it.each([-1, 1])('keeps the side skin continuous through the flush joints at Y=%s × 4.6', side => {
    const inward = new Vector3(0, -side, 0);
    for (let i = 1; i < 16; i++) {
      const x = 11.935 + i * 9.83 / 16;
      const outside = hit(eye(x, side * 5.75), inward).point;
      const inside = hit(eye(x, side * 4.55), inward.clone().negate()).point;
      expect(outside.y * side).toBeCloseTo(4.6, 4);
      expect(inside.distanceTo(outside)).toBeCloseTo(.035, 4);
    }
  });

  it('closes every horizontal joint on the side skin', () => {
    for (const z of [.21, 2.25, 2.31]) {
      const outside = hit(eye(14, 5.75).setZ(z), new Vector3(0, -1, 0)).point;
      expect(outside.y).toBeCloseTo(4.6, 4);
    }
  });

  it.each([11.9, 21.8])('keeps the end skin thin on both sides of the aisle at X=%s', x => {
    const inward = x === 11.9 ? forward : back;
    for (const y of [-4.4, -2.8, -1.5, 1.5, 2.8, 4.4]) {
      const outside = hit(eye(x, y).addScaledVector(inward, -.5), inward).point;
      const inside = hit(eye(x, y).addScaledVector(inward, .1), inward.clone().negate()).point;
      expect(outside.x).toBeCloseTo(x === 11.9 ? -4.95 : 4.95, 4);
      expect(inside.distanceTo(outside)).toBeCloseTo(.035, 4);
    }
  });

  it.each(pods)('uses the same side skin and a closed thin rear at D15 $name', ({ front, back: rearX, y }) => {
    // Cast above the racks and displays in the assembled hall.
    const z = 3.5 + 2.58, x = (front + rearX) / 2;
    const rear = hit(eye(rearX + .5, y).setZ(z), back).point;
    const inner = hit(eye(rearX - .5, y).setZ(z), forward).point;
    expect(rear.x).toBeCloseTo(rearX + commandOffset, 4);
    expect(inner.distanceTo(rear)).toBeCloseTo(.035, 4);
    for (const side of [-1, 1]) {
      const outer = hit(eye(x, y + side * 4.8).setZ(z), new Vector3(0, -side, 0)).point;
      const inside = hit(eye(x, y + side * 4.4).setZ(z), new Vector3(0, side, 0)).point;
      expect(outer.y).toBeCloseTo(y + side * 4.6, 4);
      expect(inside.distanceTo(outer)).toBeCloseTo(.035, 4);
    }
  });

  it.each([9.5, 9.9, 10.7, 11.5, 11.9])('encloses the two-metre vestibule at X=%s', x => {
    const centre = eye(x, 0);
    const clearance = x === 9.5 || x === 11.9 ? 2.34 : 2.49;
    expect(hit(centre, down).point.z).toBeCloseTo(0, 1);
    expect(hit(centre, up).point.z).toBeCloseTo(clearance, 1);
    const crew = new Crew(deck.obstacles);
    crew.position.copy(centre);
    crew.step(1, up, () => coast);
    expect(crew.position.z).toBeCloseTo(clearance - .2);
    for (const s of [-1, 1]) {
      const motion = new Vector3(0, s, 0);
      expect(hit(centre, motion).distance).toBeCloseTo(1);
      // Probe the thin illuminated jamb from inside, clear of the padded bays.
      if (x === 11.9) expect(hit(eye(x + .5, s * 1.055), back).distance).toBeCloseTo(.458, 3);
      expectContact(centre, motion, 1);
    }
  });
});
