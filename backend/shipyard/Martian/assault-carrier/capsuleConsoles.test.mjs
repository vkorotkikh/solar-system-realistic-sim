import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Euler, Group, Raycaster, Vector3 } from 'three';
import { capsuleScreens, capsuleSeats } from './capsuleConsoles.mjs';
import { flightControl, flightOrigin, flightSeats, operations } from './operations.mjs';
import { watchPlatform } from './watchFloor.mjs';

// Keep the individual fittings, including shell, stairs and overhead lights.
// Work in the same floor-relative coordinates as the Walk camera.
const bridge = new Group();
operations(bridge);
flightControl(bridge);
bridge.position.z = -flightOrigin.z;
bridge.updateMatrixWorld(true);
const bounds = bridge.children.map(part => new Box3().setFromObject(part, true));

const up = new Vector3(0, 0, 1);
function seatedEye({ x, y, z, yaw = 0, role }) {
  const origin = new Vector3(x, y, z);
  const local = (side, forward, height) => new Vector3(side, forward, height).applyAxisAngle(up, yaw).add(origin);
  for (const side of [-.1, 0, .1]) {
    const head = new Raycaster(local(side, -.08, 1.37), up, 0, .32);
    assert.equal(head.intersectObject(bridge).length, 0, role + ' headroom');
  }
  for (const side of [-.18, .18]) {
    const knee = new Raycaster(local(side, .55, .32), up, 0, .42);
    assert.equal(knee.intersectObject(bridge).length, 0, role + ' knee clearance');
  }
  return local(0, -.08, 1.49);
}

function checkPanel(eye, { x, y, z, width, height, tilt, yaw = 0, role, kind }) {
  const rotation = new Euler(tilt, 0, yaw, 'ZYX');
  const inward = new Vector3(0, 0, -1).applyEuler(rotation);
  const center = new Vector3(x, y, z);
  // Include the corners and intermediate edges where the grip anchors sit.
  const grid = [-1, -2/3, -1/3, 0, 1/3, 2/3, 1];
  const targets = grid.flatMap(u => grid.map(v =>
    new Vector3(u * width / 2, v * height / 2, 0).applyEuler(rotation).add(center)));
  const view = new Box3().setFromPoints(targets).expandByPoint(eye).expandByScalar(.01);
  const parts = bridge.children.filter((_, i) => bounds[i].intersectsBox(view));
  for (const target of targets) {
    const label = `${role} ${kind} at ${target.toArray().map(n => n.toFixed(3))}`;
    const direction = target.clone().sub(eye);
    const sight = new Raycaster(eye, direction.clone().normalize(), 0, direction.length());
    const [hit] = sight.intersectObjects(parts);
    assert.ok(!hit, label + ' obstructed by ' + hit?.object.material.name);
    // A clear ray alone could allow the image to extend past the glass.
    const [back] = new Raycaster(target, inward).intersectObjects(parts);
    assert.ok(back?.distance > .0002 && back.distance < .01, label + ' backing gap ' + back?.distance);
  }
}

test('D09 capsule operators see both live instruments, including the angled wing desks', () => {
  for (const seat of capsuleSeats) {
    const eye = seatedEye(seat);
    for (const kind of ['main', 'touch']) {
      const screen = capsuleScreens.find(p => p.role === seat.role && p.kind === kind);
      assert.ok(screen, seat.role + ' missing ' + kind);
      checkPanel(eye, screen);
    }
  }
});

test('D09 pilot, navigator and director have clear displays backed to the corners', () => {
  const mounts = bridge.children.filter(p => p.userData.flightScreen);
  const roles = ['pilot', 'navigator', 'director'];
  assert.equal(mounts.length, roles.length);
  for (const [i, mount] of mounts.entries()) {
    // Mirror the two planes mounted at each flightScreen in flightDeckDisplays.
    const { x, y, z } = mount.getWorldPosition(new Vector3());
    const role = roles[i];
    const eye = seatedEye({ ...flightSeats[i], role });
    checkPanel(eye, { role, kind: 'main', x, y: y - .058, z, width: 3.13, height: .88, tilt: Math.PI / 2 });
    checkPanel(eye, { role, kind: 'touch', x, y: y - .45, z: z - .565, width: 1.47, height: .49, tilt: 0 });
  }
});

test('the three flight stations have twelve visible page keys between their screens', () => {
  for (const seat of flightSeats) {
    const eye = seatedEye(seat);
    // Each legend is batched separately from the keycaps. Sample the
    // leading zero or one and the units glyph of each two-digit label.
    const rail = bridge.children.find(part => part.material.name === 'Key lettering'
      && Math.abs(part.position.x-seat.x)<.01 && Math.abs(part.position.y-seat.y-1.31)<.01);
    assert.ok(rail, 'page-key legends missing at ' + seat.x);
    const letters = rail.geometry.getAttribute('position');
    const keys = new Set();
    for (let i = 0; i < letters.count; i++) {
      const point = new Vector3().fromBufferAttribute(letters,i);
      if (point.z < .016) continue;
      const key = Math.round((Math.abs(point.x)-.062)/.055);
      if (key<0 || key>5) continue;
      const id = [Math.sign(point.x),key,Math.sign(Math.abs(point.x)-.062-key*.055)].join();
      if (keys.has(id)) continue;
      keys.add(id);
      const direction = point.applyMatrix4(rail.matrixWorld).sub(eye);
      const ray = new Raycaster(eye,direction.clone().normalize(),0,direction.length()-.0001);
      const [hit] = ray.intersectObject(bridge);
      assert.ok(!hit, 'page key ' + id + ' hidden by ' + hit?.object.material.name);
    }
    assert.equal(keys.size,24);
  }
});

test('D09 command plot is visible from both levels and the flight chart from the central aisle', () => {
  const plot = capsuleScreens.find(p => p.kind === 'plot');
  checkPanel(new Vector3(0, 3.72, 1.65), plot);
  checkPanel(new Vector3(0, 9.96, watchPlatform.height + 1.65), plot);
  const { x, y } = flightOrigin;
  checkPanel(new Vector3(x, y + 11, 1.65), {
    role: 'flight', kind: 'chart', x, y: y + 13.25, z: 3.65, width: 7.5, height: 2.5, tilt: Math.PI / 2,
  });
});

test('D09 console fittings leave standing room along the watch and flight aisles', () => {
  // Walk ignores the first 20 cm of deck trim. Crew need 25 cm either
  // side of their path, with 20 cm headroom above standing eye height.
  function aisle(x, from, to, floor = 0) {
    const path = new Box3(new Vector3(x - .25, from, floor + .2), new Vector3(x + .25, to, floor + 1.85));
    assert.ok(!bounds.some(box => box.intersectsBox(path)), 'aisle blocked at ' + [x, from, floor]);
  }
  for (const side of [-1, 1]) {
    aisle(side * 1.82, 3.72, 6.48);
    aisle(side * 1.22, 6.48, 10.1);
  }
  aisle(0, watchPlatform.top + .1, 12.4);
  aisle(0, watchPlatform.top, 12.4, watchPlatform.height);
  aisle(flightOrigin.x, flightOrigin.y + 7.48, flightOrigin.y + 12.4);
});
