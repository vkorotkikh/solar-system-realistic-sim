import { describe, expect, it } from 'vitest';
import { floorZ, levels, pitch } from './cutter';
import { stair } from './kiteStairs';
import { KiteWalk, pilotX } from './kiteWalk';

describe('Kite crew passage', () => {
  it('holds the walker only on the D03 wash grate until the inner door reopens', () => {
    const crew = new KiteWalk(2);
    expect(crew.decontaminate()).toBe(false);
    crew.update(2.16, 1);
    expect(crew.decontaminate()).toBe(true);
    const start = [crew.x, crew.y, crew.z];
    for (let i = 0; i < 60; i++) {
      expect(crew.decontaminate()).toBe(false);
      expect(crew.travel(1)).toBe(false);
      crew.update(.1, -1, 1);
      expect(crew.decon?.outer).toBe(0);
      expect([crew.x, crew.y, crew.z]).toEqual(start);
    }
    crew.update(.1);
    expect(crew.decon).toMatchObject({ done: true, inner: 1, outer: 0 });
    crew.update(2.16, -1);
    expect(crew.decon).toBeNull();
    expect(crew.travel(1)).toBe(true);
    expect(crew.decontaminate()).toBe(false);
  });

  it('rejects a wash off the centre marks or on a different deck', () => {
    const crew = new KiteWalk(2);
    crew.update(2.16, 1);
    crew.update(.4, 0, 1);
    expect(crew.decontaminate()).toBe(false);
    const pilot = new KiteWalk(0);
    pilot.y = crew.y;
    expect(pilot.decontaminate()).toBe(false);
  });

  it('starts at the pilot seat or stairs and offers both routes from the bridge', () => {
    levels.forEach((_, index) => {
      const walk = new KiteWalk(index);
      expect([walk.x, walk.y]).toEqual([0, index === 0 ? 1.6 : -1.4]);
      expect(walk.z).toBe(floorZ(levels.length - 1 - index));
      expect(walk.nearPilot).toBe(index === 0);
      expect(walk.nearLadder).toBe(index <= 1);
      expect(walk.nearStairs).toBe(index >= 1);
      levels.forEach((_, target) => {
        const connected = index === 1 || target === 1 || (index > 1 && target > 1);
        const valid = connected && index !== target;
        expect(walk.canTravel(target)).toBe(valid);
        const trip = new KiteWalk(index);
        expect(trip.travel(target)).toBe(valid);
        trip.update(40);
        expect(trip.deck).toBe(valid ? target : index);
        expect(trip.moving).toBeNull();
      });
    });
  });

  it('rejects nonexistent starting decks before building a route', () => {
    for (const index of [-1, 1.5, 10, NaN, Infinity]) expect(() => new KiteWalk(index)).toThrow(RangeError);
  });

  it('reaches all ten decks from the chair and transfers in both directions at D02', () => {
    const walk = new KiteWalk();
    function arrive(index: number) {
      expect(walk.canTravel(index)).toBe(true);
      expect(walk.travel(index)).toBe(true);
      walk.update(40);
      expect(walk.deck).toBe(index);
      expect(walk.z).toBe(floorZ(levels.length - 1 - index));
      expect(walk.moving).toBeNull();
    }
    expect(walk.travel(9)).toBe(false);
    arrive(1);
    expect([walk.x, walk.y]).toEqual([0, -1.4]);
    arrive(9);
    expect(walk.travel(0)).toBe(false);
    for (let index = 8; index >= 0; index--) arrive(index);
    expect([walk.x, walk.y]).toEqual([pilotX, 1.54]);
    expect(walk.nearPilot).toBe(true);
  });

  it('aligns in the aisle and pauses on the stairs without accepting another destination', () => {
    const walk = new KiteWalk(1);
    for (const index of [-1, 1, 7.5, 10, NaN]) expect(walk.travel(index)).toBe(false);
    walk.update(.3, 0, 1);
    walk.update(1, -1);
    expect(walk.travel(9)).toBe(true);
    walk.update(.1);
    expect(walk.x).toBeCloseTo(.6);
    expect(walk.y).toBeGreaterThan(-1.8);
    expect(walk.y).toBeLessThan(-1.4);
    walk.update(.5);
    expect(walk.x).toBeCloseTo(1.12);
    expect(walk.y).toBeLessThan(-1.8);
    expect(walk.z).toBeCloseTo(floorZ(8));
    walk.update(1, 0, -1);
    expect(walk.stairProgress).toBeGreaterThan(0);
    const paused = [walk.x, walk.y, walk.z, walk.stairProgress];
    for (const dt of [0, -1, NaN, Infinity]) {
      walk.update(dt, 1, 1);
      expect([walk.x, walk.y, walk.z, walk.stairProgress]).toEqual(paused);
    }
    expect(walk.canTravel(5)).toBe(false);
    expect(walk.travel(5)).toBe(false);
    expect(walk.target).toBe(9);
    expect(walk.moving).toBe('stairs');
    expect(walk.nearStairs || walk.nearLadder).toBe(false);
    walk.update(40);
    expect(walk.target).toBeNull();
    expect(walk.nearStairs).toBe(true);
    expect([walk.x, walk.y, walk.z]).toEqual([0, -1.4, floorZ(0)]);
  });

  it.each([[1, 9], [9, 1]])('traverses every flight and landing from index %i to %i', (from, target) => {
    const walk = new KiteWalk(from);
    const direction = Math.sign(target - from);
    const visited = [from], crossed = new Set<number>();
    const inclines = Array<number>(8).fill(0);
    expect(walk.travel(target)).toBe(true);
    for (let i = 0; i < 1600 && walk.moving; i++) {
      const { x, y, z } = walk;
      walk.update(.02, 1, -1);
      // No discontinuity on a turn or floor change.
      expect(Math.hypot(x - walk.x, y - walk.y, z - walk.z)).toBeLessThan(.08);
      if (visited.at(-1) !== walk.deck) visited.push(walk.deck);
      if (walk.moving) {
        expect(walk.deck).not.toBe(target);
        expect(walk.canTravel(from)).toBe(false);
      }
      if (walk.stairProgress !== null) {
        const lower = direction < 0 ? 9 - walk.deck : 8 - walk.deck;
        const rise = (walk.z - floorZ(lower)) / pitch;
        expect(walk.stairProgress).toBeCloseTo(direction < 0 ? rise : 1 - rise);
        expect(walk.y).toBeCloseTo(stair.y);
        expect(walk.x).toBeCloseTo(stair.foot - .30 + (stair.lip - stair.foot) * rise);
        inclines[lower]++;
      } else if (walk.y > stair.y && walk.y < -1.4) {
        // Approach from one side of the opening and leave on the other.
        expect(walk.x).toBeCloseTo(walk.x < 0 ? -1.16 : 1.12);
      } else if (Math.abs(walk.x) < .1 && Math.abs(walk.y + 1.4) < .001) {
        crossed.add(walk.deck);
      }
    }
    expect(visited).toEqual(Array.from({ length: 9 }, (_, i) => from + direction * i));
    expect(crossed).toEqual(new Set(visited));
    expect(Math.min(...inclines)).toBeGreaterThan(60);
    expect(walk.moving).toBeNull();
    expect(walk.stairProgress).toBeNull();
    expect(walk.nearStairs).toBe(true);
    expect([walk.x, walk.y, walk.z]).toEqual([0, -1.4, floorZ(9 - target)]);
  });

  it('follows the pilot ladder in both directions', () => {
    const walk = new KiteWalk(1);
    for (const target of [0, 1]) {
      expect(walk.travel(target)).toBe(true);
      let samples = 0;
      for (let i = 0; i < 80 && walk.moving; i++) {
        expect(walk.moving).toBe('ladder');
        expect(walk.nearStairs || walk.nearLadder || walk.nearPilot).toBe(false);
        walk.update(.05, 1, 1);
        const rise = walk.z - floorZ(8);
        if (rise > 0 && rise < pitch) {
          expect(walk.x).toBe(0);
          expect(walk.y).toBeCloseTo(-.58 + 1.4 * rise / pitch);
          samples++;
        }
      }
      expect(samples).toBeGreaterThan(25);
      expect(walk.deck).toBe(target);
      expect(walk.nearLadder).toBe(true);
    }
  });

  it('walks relative to heading at a consistent pace and stops before the ladder and chairs', () => {
    const walk = new KiteWalk(1);
    const y = walk.y;
    walk.update(.2, 1, 1);
    expect(Math.hypot(walk.x, walk.y - y)).toBeCloseTo(.4);
    walk.update(5, 1);
    expect(walk.y).toBe(-.88);
    walk.update(5, 1, 0, -Math.PI / 2);
    expect(walk.x).toBeCloseTo(-1.24);
    expect(walk.nearStairs || walk.nearLadder).toBe(false);
    walk.update(5, -1);
    expect(walk.y).toBe(-1.8);
  });

  it('keeps the pilot gallery walk inside its rails and out of the chair', () => {
    const walk = new KiteWalk();
    walk.update(3, 0, 1);
    expect(walk.x).toBeLessThan(.15);
    walk.update(3, 1);
    expect(walk.y).toBeLessThan(2);
    walk.update(3, 0, 1);
    walk.update(3, 1);
    expect(walk.y).toBeGreaterThan(3);
    walk.update(3, 0, -1);
    expect(walk.x).toBeGreaterThan(.9);
    expect(walk.nearPilot || walk.nearLadder).toBe(false);
    walk.update(3, -1);
    expect(walk.y).toBeGreaterThan(1.8);
    walk.update(.5, 0, -1);
    expect(walk.nearPilot && walk.nearLadder).toBe(true);
  });

  it.each([-1, 1])('walks around the bridge on side %i without crossing rails or the table', side => {
    const walk = new KiteWalk(1);
    walk.update(.55, 0, side);
    walk.update(.7, 1);
    walk.update(3, 0, -side);
    expect(walk.x * side).toBeGreaterThan(.7);
    walk.update(3, 1);
    expect(walk.y).toBeCloseTo(1.59);
    walk.update(.4, 0, -side);
    expect(Math.abs(walk.x)).toBeLessThan(.1);
    expect(walk.nearStairs || walk.nearLadder).toBe(false);
    walk.update(3, -1);
    expect(walk.y).toBeCloseTo(1.12);
    walk.update(3, 0, side);
    walk.update(.55, 1);
    walk.update(3, 0, -side);
    expect(walk.x * side).toBeGreaterThan(1);
    walk.update(3, 1);
    expect(walk.y).toBeGreaterThan(3);
    walk.update(.51, 0, -side);
    walk.update(3, -1);
    expect(walk.y).toBeCloseTo(2.92);
    walk.update(3, 0, -side);
    walk.update(3, -1);
    walk.update(.62, 0, side);
    expect(walk.nearStairs && walk.nearLadder).toBe(true);
  });

  it.each([
    [4, 1.57], [5, 1.5], [6, 1.57], [7, .85], [8, .4], [9, 1.28], [10, 1.56],
  ])('enters D%s on foot and returns to the stairs', (deck, end) => {
    const walk = new KiteWalk(deck - 1);
    walk.update(2, 1);
    expect(walk.y).toBeCloseTo(end);
    expect(walk.travel(1)).toBe(false);
    walk.update(2, -1);
    expect(walk.y).toBe(-1.8);
    expect(walk.canTravel(1)).toBe(true);
  });

  it.each([
    [4, -4.44, .87], [4, 4.44, .34], [5, 4.58, .6], [6, -2, .8],
    [7, 2, .85], [8, -4.4, .11], [9, 4.5, 0], [10, -4.5, -.24],
  ])('reaches the D%s fittings at x=%s and returns to the landing', (deck, x, end) => {
    const walk = new KiteWalk(deck - 1);
    walk.update(.3, 1); // Clear the tapered end of the grating before turning.
    walk.update(Math.abs(x) / 2, 0, Math.sign(x));
    walk.update(2, 1);
    expect(walk.x).toBeCloseTo(x);
    expect(walk.y).toBeCloseTo(end);
    expect(walk.nearStairs).toBe(false);
    walk.update(2, -1);
    walk.update(Math.abs(x) / 2, 0, -Math.sign(x));
    expect(walk.travel(1)).toBe(true);
    walk.update(40);
    expect(walk.deck).toBe(1);
  });

  it('slides around the officer desk chair without stepping through it', () => {
    const quarters = new KiteWalk(5);
    quarters.update(1, 0, 1);
    quarters.update(2, 1);
    quarters.update(2, 0, -1);
    expect(quarters.x).toBeCloseTo(1.92);
    quarters.update(.25, -1);
    quarters.update(2, 0, -1);
    expect(quarters.x).toBeCloseTo(-2.08);
  });

  it('boards the stairs from all four corners of each lower landing', () => {
    for (let deck = 3; deck < levels.length; deck++) {
      for (const side of [-1, 1]) for (const y of [-1.8, -.64]) {
        const walk = new KiteWalk(deck);
        walk.update(.3, 0, side);
        walk.update(Math.abs(y - walk.y) / 2, Math.sign(y - walk.y));
        expect(walk.nearStairs).toBe(true);
        expect(walk.travel(deck - 1)).toBe(true);
        walk.update(5);
        expect([walk.deck, walk.x, walk.y]).toEqual([deck - 1, 0, -1.4]);
      }
    }
  });

  it('respects the offset counters in the mess and the side passage in the magazine', () => {
    const mess = new KiteWalk(4);
    mess.update(1, 0, -1);
    mess.update(2, 1);
    expect(mess.y).toBeCloseTo(-.14);
    mess.update(2, 0, 1);
    mess.update(2, 1);
    expect(mess.y).toBeCloseTo(.6);

    const magazine = new KiteWalk(7);
    magazine.update(.5, 0, -1);
    magazine.update(2, 1);
    expect(magazine.y).toBeCloseTo(1.5);
    magazine.update(2, 0, 1);
    expect(magazine.x).toBeCloseTo(-.7);
  });

  it.each([-1, 1])('crosses D03 on side %i behind the racks and returns to the stairs', side => {
    const walk = new KiteWalk(1);
    expect(walk.travel(2)).toBe(true);
    walk.update(10);
    walk.update(2, 0, side);
    expect(walk.x).toBeCloseTo(side * 3.72);
    walk.update(1, 1);
    expect(walk.y).toBeCloseTo(-1.38);
    walk.update(1, -1);
    expect(walk.y).toBeCloseTo(-1.7);
    expect(walk.travel(1)).toBe(false);
    walk.update(3.72 / 2, 0, -side);
    expect(walk.travel(1)).toBe(true);
    walk.update(10);
    expect(walk.deck).toBe(1);
  });

  it.each([-1, 1])('reaches both D03 bays on side %i and stops short of the inner door frame', side => {
    const walk = new KiteWalk(2);
    for (const y of [-.6, .34]) {
      walk.update((y - walk.y) / 2, 1);
      walk.update(1, 0, side);
      expect(walk.y).toBeCloseTo(y);
      expect(walk.x).toBeCloseTo(side * 1.1);
    }
    walk.update(4, 1);
    expect(walk.y).toBeCloseTo(.6);
    expect(walk.nearStairs).toBe(false);
  });

  it('passes through the open D03 inner door and stops at the closed outer hatch', () => {
    const lock = new KiteWalk(2);
    lock.update(.48, 0, 1);
    lock.update(4, 1);
    expect(lock.y).toBeCloseTo(4.3);
    lock.update(2, 0, -1);
    expect(lock.x).toBeCloseTo(-.96);
    expect(lock.nearStairs || lock.nearLadder).toBe(false);
    lock.update(4, -1);
    expect(lock.y).toBeCloseTo(-1.8);
    lock.update(.48, 0, 1);
    expect(lock.canTravel(3)).toBe(true);
  });

  it('walks up to the D10 cargo hatch without crossing partitions', () => {
    const cargo = new KiteWalk(9);
    cargo.update(1.5, 0, 1);
    cargo.update(1, 1);
    cargo.update(1, 0, 1);
    expect(cargo.x).toBeCloseTo(4.96);
    expect(cargo.y).toBeGreaterThan(0);
    cargo.update(1, -1);
    expect(cargo.y).toBeCloseTo(0);
    cargo.update(1, 1);
    cargo.update(5, 0, -1);
    expect(cargo.x).toBeCloseTo(-1.62);
    expect(cargo.travel(3)).toBe(false);
  });
});
