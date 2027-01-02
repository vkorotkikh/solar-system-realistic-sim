import { type Group, Raycaster, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { createKiteDetail, createKiteWalkSection, floorZ, levels, pitch } from './cutter';
import { CARGO_LOCK, sides, type Point } from './kiteSection';

// Use the directory's deck numbers and measure heights above the local floor.
function cabin(deck: number, detail = createKiteDetail(deck - 1)) {
  detail.updateMatrixWorld();
  const floor = new Vector3(0, 0, floorZ(levels.length - deck));
  return (x: number, y: number, h: number, direction: Point = [0, 0, -1]) => {
    const ray = new Raycaster(new Vector3(x, y, h).add(floor), new Vector3(...direction));
    const [hit] = ray.intersectObject(detail);
    expect(hit, `Missing surface on D${deck} from ${[x, y, h]} towards ${direction}`).toBeDefined();
    return hit.point.sub(floor);
  };
}

describe('Kite lower decks', () => {
  let walk: Group;
  beforeAll(() => { walk = createKiteWalkSection().root; });

  it.each([4, 5, 6, 7, 8, 9, 10])('opens deck %i for inspection and retains the ceiling in room view', deck => {
    const open = cabin(deck), room = cabin(deck, createKiteDetail(deck - 1, true));
    for (const side of sides) {
      // Look through the central aisle and past the outboard work lights.
      expect(open(side * .4, .45, pitch).z).toBeCloseTo(0, 1);
      expect(open(side * 3, -.15, pitch).z).toBeCloseTo(0, 1);
      expect(room(side * .4, .45, 1.6, [0, 0, 1]).z).toBeCloseTo(2.87, 1);
    }
  });

  it('keeps a full-length D04 treatment couch opposite the exam chair and lab bench', () => {
    const medical = cabin(4);
    // The head is raised above the flat pad and heel end.
    expect(medical(-3.6, .5, 1.4).z).toBeGreaterThan(1.1);
    for (const x of [-2.72, -1.75]) expect(medical(x, .5, 1.4).z).toBeCloseTo(.86, 1);
    expect(medical(2, .79, 1.4).z).toBeCloseTo(.79, 1);
    expect(medical(3.4, .8, 1.4).z).toBeCloseTo(.96, 1);
  });

  it('separates eight D05 dining places from the prep counter, recessed sink and fridge', () => {
    const mess = cabin(5);
    for (const x of [-4.27, -3.44, -2.6, -1.77]) {
      for (const y of [.37, 1.52]) expect(mess(x, y, 1).z).toBeCloseTo(.49, 1);
      expect(mess(x, .98, 1).z).toBeCloseTo(.8, 1);
    }
    const prep = mess(3.14, 1.3, 1.2).z, basin = mess(4.01, 1.3, 1.2).z;
    expect(prep).toBeCloseTo(1, 1);
    expect(prep - basin).toBeCloseTo(.23, 1);
    expect(mess(4.76, 0, 1.3, [0, 1, 0]).y).toBeCloseTo(1, 1);
  });

  it('fits a desk and seat on each side of D06 and five steps to each D07 upper berth', () => {
    const officers = cabin(6), crew = cabin(7);
    for (const side of sides) {
      expect(officers(side * 1.39, .96, 1.2).z).toBeCloseTo(.49, 1);
      expect(officers(side * 1.39, 1.39, 1.2).z).toBeCloseTo(.8, 1);
      for (let i = 0; i < 5; i++) {
        expect(crew(side * (1.5 + i * .22), 1.5, pitch).z).toBeCloseTo((i + 1) * .28, 1);
      }
    }
  });

  it('retains all four D07 bunks and the bench when walking aboard', () => {
    const crew = cabin(7, walk);
    for (const side of sides) {
      for (const top of [.39, 1.66]) {
        const bedding = crew(side * 3.74, 1.18, top + .5).z;
        expect(bedding).toBeGreaterThanOrEqual(top - .025);
        expect(bedding).toBeLessThan(top + .2);
      }
      expect(crew(side * .32, 1.44, 1).z).toBeCloseTo(.49, 1);
    }
  });

  it('limits the D08 reserve openings to the centre of each guard', () => {
    const stores = cabin(8);
    for (const h of [.755, 1.865]) {
      const drum = stores(.8, 0, h, [0, 1, 0]).y;
      expect(drum).toBeCloseTo(.9, 1);
      for (const side of sides) {
        expect(stores(.8 + side * .3, 0, h, [0, 1, 0]).y).toBeLessThan(drum - .1);
      }
    }
  });

  it('faces the D09 pumps and drive display onto the aisle beside the workshop', () => {
    const engine = cabin(9);
    for (const x of [-4.355, -2.765]) expect(engine(x, 0, .795, [0, 1, 0]).y).toBeCloseTo(.35, 1);
    expect(engine(0, 0, 1.5, [0, 1, 0]).y).toBeCloseTo(1.57, 1);
    expect(engine(3.1, .49, 1.5).z).toBeCloseTo(1.01, 1);
  });

  it.each(['deck', 'room', 'walk'])('clears a D10 freight case up to the closed hatch in %s view', view => {
    const cargo = cabin(10, view === 'walk' ? walk : createKiteDetail(9, view === 'room'));
    // Trace the corners of the 0.72 × 1.10 m end face through the sleeve.
    const centre = CARGO_LOCK.z - floorZ(0);
    for (const y of [-.36, .36]) {
      for (const dz of [-.55, .55]) {
        expect(cargo(0, y, centre + dz, [1, 0, 0]).x).toBeCloseTo(CARGO_LOCK.x - .41, 1);
      }
    }
  });
});
