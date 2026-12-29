import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Group, Vector3 } from 'three';
import layout from './layout.json' with { type: 'json' };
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

test('D07 has straight stretcher access from both lift corners to the last ward bay', () => {
  checkRoute(infirmary, layout.infirmaryDeck, [[2.6,0],[2.6,8.12],[14.55,8.12]]);
});

test('D09 boarding lanes open onto the lateral transfer beside the prep frames', () => {
  checkRoute(marinePrep, layout.bridgeDeck, [[4.85,-5],[4.85,-10.71],[0,-10.71]]);
});

test('D02 keeps both centre aisles open from the last row to the plot', () => {
  checkRoute(training, layout.briefingDeck, [[10.7,-2.8],[10.7,-9.23]]);
});

test('D10 permits a cross-deck transfer between the treadmills and presses', () => {
  checkRoute(training, 126, [[0,-8.49],[15,-8.49]]);
});
