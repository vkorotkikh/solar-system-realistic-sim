import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Vector3 } from 'three';
import layout from './layout.json' with { type: 'json' };
import { marines } from './habitation.mjs';
import { infirmary } from './medical.mjs';
import { marinePrep } from './marinePrep.mjs';
import { training } from './training.mjs';

// Exercise both mirrored rooms before batching. A one-metre corridor
// clears a suited Marine, with room to turn at the end of each segment.
function checkRoute(build, floor, points) {
  const room = new Group();
  build(room);
  const boxes = room.children.map(m => new Box3().setFromObject(m, true));
  assert.ok(boxes.some(b => b.min.z < floor+1 && b.max.z > floor+1), 'missing equipment on deck');
  for (const s of [-1,1]) {
    for (let i=1; i<points.length; i++) {
      const ends = points.slice(i-1,i+1).map(([x,y]) => new Vector3(s*x,y,floor+1.25));
      const aisle = new Box3().setFromPoints(ends).expandByVector(new Vector3(.5,.5,1.04));
      for (const box of boxes) {
        if (aisle.intersectsBox(box)) assert.fail(`${build.name} passage obstructed at ${box.getCenter(new Vector3()).toArray()}`);
      }
    }
  }
}

test('D07 connects both lift landings through the crossing to the last ward bays', () => {
  checkRoute(infirmary, layout.infirmaryDeck, [[17,0],[0,0],[0,8.12],[18.2,8.12]]);
});

test('both D13 prep lanes connect to the lifts, reserve cabins and Chariot 02 approach', () => {
  function deployment(room) {
    marines(room);
    marinePrep(room);
  }
  checkRoute(deployment, layout.troopDecks[0], [
    [17,0],[0,0],[0,-4.85], // From each flank through the central crossing.
    [3.45,-4.85],[3.45,0],[3.45,-4.85], // Keep the side approaches open too.
    [11.93,-4.85],[11.93,-3.34],[11.93,-5.14], // Both Goliath checks.
    [11.93,-4.85],[0,-4.85],[0,-8.5], // Out to the lock approach.
    [13.765,-8.5],[13.765,-11.8],[13.765,-8.5], // Behind the kit lockers.
    [0,-8.5],[0,-11],
  ]);
});

test('D02 keeps both centre aisles open from the last row to the plot', () => {
  checkRoute(training, layout.briefingDeck, [[10.7,-2.8],[10.7,-9.23]]);
});

test('D10 permits a cross-deck transfer between the treadmills and presses', () => {
  checkRoute(training, 126, [[0,-8.49],[15,-8.49]]);
});
