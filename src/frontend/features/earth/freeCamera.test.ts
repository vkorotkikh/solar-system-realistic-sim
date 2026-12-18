// T24's free camera (src/freeCamera.ts): the pose and its inverse, taking the view over from the other two cameras,
// flying, the stop above the ground, the line and the link, in Node.
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { describe, expect, it } from 'vitest';
import { CLEARANCE_KM, FreeCamera, MAX_PITCH, freePose, freeViewOf, type FreeView } from './freeCamera';
import { GroundCamera, surfaceHeightKm, type V3 } from './groundCamera';
import { geodetic } from './terrain/shape';
import { NO_HEIGHTS } from './terrain/heightSource';

const DEG = Math.PI / 180;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const length = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function random(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32; }
const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
/** A drawn surface that is not flat: 2 km hills, 300 km across. */
const hills = (n: V3) => 2 + 1.5 * Math.sin(20 * n[0]) * Math.cos(20 * n[2]);
const flat = () => 0;
const at = (lat: number, lon: number, heightKm: number, heading: number, pitch: number, roll = 0): FreeView => ({ lat, lon, heightKm, heading, pitch, roll });

describe('the free camera\'s pose', () => {
  // protects: T24 criterion 1: the camera is where its numbers say and looks where they say, anywhere on Earth.
  // fails_when: the camera is not at its height over its place, or heading, pitch and roll do not read back.
  // no_claim: the drawn picture (the real GPU).
  it('is at its height over its place and reads back, for 1,000 random states, a pole and 180 degrees', () => {
    const next = random(24);
    const states = Array.from({ length: 1000 }, () => at(Math.asin(2 * next() - 1) / DEG, 360 * next() - 180, 0.2 + 2000 * next() ** 4, 360 * next() - 180, 170 * next() - 85, 4 * next() - 2));
    states.push(at(90, 0, 5, 30, -20), at(-90, 0, 5, -100, 10), at(10, 179.99999, 8, 80, -5), at(10, -180, 8, 80, -5));
    states.forEach((v, k) => {
      const pose = freePose(v), ground = geodetic(pose.position);
      expect(Math.abs(ground.heightKm - v.heightKm), `height, state ${k}`).toBeLessThan(1e-6); // geodetic's own millimetre
      expect(Math.abs(dot(pose.forward, pose.up)), `forward and up square, state ${k}`).toBeLessThan(1e-12);
      const back = freeViewOf(pose.position, pose.forward, pose.up);
      expect(Math.abs(back.lat - v.lat), `lat, state ${k}`).toBeLessThan(1e-6);
      if (Math.abs(v.lat) < 89.9) expect(turn(back.lon, v.lon), `lon, state ${k}`).toBeLessThan(1e-9 / Math.cos(v.lat * DEG));
      expect(Math.abs(back.heightKm - v.heightKm), `height read back, state ${k}`).toBeLessThan(1e-9);
      expect(turn(back.heading, v.heading), `heading, state ${k}`).toBeLessThan(1e-9);
      expect(Math.abs(back.pitch - v.pitch), `pitch, state ${k}`).toBeLessThan(1e-9);
      expect(Math.abs(back.roll - v.roll), `roll, state ${k}`).toBeLessThan(1e-9);
    });
    // Looking level north from the equator: forward is north, up is the vertical.
    const level = freePose(at(0, 0, 10, 0, 0));
    expect(length(sub(level.forward, [0, 1, 0]))).toBeLessThan(1e-12);
    expect(length(sub(level.up, [0, 0, 1]))).toBeLessThan(1e-12);
    // Heading east, pitched 30 degrees down: a third of the view's direction is into the ground.
    const down = freePose(at(0, 0, 10, 90, -30));
    expect(down.forward[0]).toBeCloseTo(Math.cos(30 * DEG), 12);
    expect(down.forward[2]).toBeCloseTo(-0.5, 12);
  });
});

/** Earth as the page holds it, with the orbit camera about its centre. */
function rig(spin = 1.3) {
  const poleFrame = new Group(), earth = new Group();
  poleFrame.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(0.39, 0.05, 0.92).normalize());
  earth.rotation.y = spin;
  poleFrame.add(earth);
  poleFrame.updateWorldMatrix(true, true);
  const camera = new PerspectiveCamera(45, 16 / 9, 1, 2e10);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  return { earth, camera, controls };
}
const elements = (camera: PerspectiveCamera) => { camera.updateMatrixWorld(); return [...camera.matrixWorld.elements]; };
const worst = (a: number[], b: number[]) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));

describe('taking the view', () => {
  // protects: T24 criterion 2: turning the free camera on moves nothing, from either camera, and turning it off
  //   over ground gives the ground camera the same pose.
  // fails_when: any entry of the camera's matrix moves by 1e-9 at a hand-over.
  // no_claim: the pixels (the real GPU); what the ground camera's floor does next (it raises a low view).
  it('takes the orbit camera\'s and the ground camera\'s pose as it is, and hands a pose over ground back', () => {
    const next = random(7);
    for (let k = 0; k < 200; k++) {
      const { earth, camera, controls } = rig(6.28 * next());
      // From the orbit camera, anywhere from 500 to 40,000 km up: it looks at Earth's centre, the scene's north up.
      camera.position.copy(new Vector3(2 * next() - 1, 2 * next() - 1, 1.6 * next() - 0.8).normalize().multiplyScalar(6371 + 500 * 80 ** next()));
      controls.update();
      const free = new FreeCamera(hills, () => 0.46, () => CLEARANCE_KM);
      const before = elements(camera);
      free.take(camera, earth);
      free.place(camera, earth);
      expect(worst(elements(camera), before), `from orbit, place ${k}`).toBeLessThan(1e-9);
      // From the ground camera, tilted and turned.
      const ground = new GroundCamera(hills, () => 0.46);
      ground.open({ lat: 170 * next() - 85, lon: 360 * next() - 180, distanceKm: 40 + 300 * next(), heading: 360 * next(), tilt: 80 * next(), lean: 0 });
      ground.place(camera, earth);
      const tilted = elements(camera);
      free.take(camera, earth);
      free.place(camera, earth);
      expect(worst(elements(camera), tilted), `from the ground camera, place ${k}`).toBeLessThan(1e-9);
      // And back: the ground camera reads the same pose (its floor is the 30 km this view is above).
      const again = new GroundCamera(hills, () => 0.46);
      expect(again.takeOver(camera, earth)).toBe(true);
      again.place(camera, earth);
      expect(worst(elements(camera), tilted), `back to the ground camera, place ${k}`).toBeLessThan(1e-9);
    }
  });

  // protects: after taking over from straight above, looking up brings a level horizon: the roll a take-over
  //   leaves (the orbit camera's north is not the ground's) goes into the heading, not into a tilted horizon.
  // fails_when: the roll is kept, or dropped in one step (the picture would spin at the first touch).
  // no_claim: how it looks (the real GPU).
  it('turns what a take-over from above left as roll into heading, a little at each look', () => {
    const { earth, camera, controls } = rig(2.1);
    camera.position.copy(new Vector3(0.5, -0.6, 0.62).normalize().multiplyScalar(6371 + 900));
    controls.update();
    const free = new FreeCamera(flat, () => 0.46, () => CLEARANCE_KM);
    free.take(camera, earth);
    expect(free.view.pitch).toBeLessThan(-89.7);
    const roll = Math.abs(free.view.roll);
    expect(roll).toBeGreaterThan(1); // the scene's north is not this place's
    const up = freePose(free.view).up;
    free.look(0, 0);
    expect(Math.abs(free.view.roll)).toBeLessThan(roll);
    expect(Math.abs(free.view.roll)).toBeGreaterThan(roll / 2);
    expect(Math.acos(Math.min(1, dot(freePose(free.view).up, up))) / DEG).toBeLessThan(1); // the screen's up has barely moved
    for (let i = 0; i < 80; i++) free.look(0, 0);
    expect(Math.abs(free.view.roll)).toBeLessThan(1e-4);
    expect(Math.acos(Math.min(1, dot(freePose(free.view).up, up))) / DEG).toBeLessThan(1);
  });
});

describe('flying', () => {
  // protects: T24 item 2 and criterion 3: level flight keeps its height and follows the ground round; pitched
  //   flight climbs and sinks by the pitch; speed is the height over the ground a second; and the camera never
  //   comes under 100 m above the drawn surface.
  // fails_when: level flight gains or loses height, covers a different distance, sideways or up moves the wrong
  //   way, Shift is not four times faster, or a flight ends under the stop.
  // no_claim: real keys (the controls' test and the real GPU); the true ground under a rim (the owner's decision).
  it('keeps its height when level, climbs by the pitch, and covers its speed times the time', () => {
    const free = new FreeCamera(flat, () => 0.46, () => CLEARANCE_KM);
    free.open(at(20, 30, 10, 45, 0));
    const start = freePose(free.view).position;
    for (let i = 0; i < 60; i++) free.move(1, 0, 0, 1 / 60, false); // a second forward at 10 km: 10 km a second
    expect(free.view.heightKm).toBe(10);
    const flown = length(sub(freePose(free.view).position, start));
    expect(flown).toBeGreaterThan(9.9);
    expect(flown).toBeLessThan(10.1);
    expect(free.view.lat).toBeGreaterThan(20.05);
    expect(free.view.lon).toBeGreaterThan(30.05); // north-east
    expect(Math.abs(free.view.pitch)).toBe(0);
    // Shift is four times faster; sideways is to the right of the heading; up is up.
    const fast = new FreeCamera(flat, () => 0.46, () => CLEARANCE_KM);
    fast.open(at(20, 30, 10, 45, 0));
    for (let i = 0; i < 60; i++) fast.move(1, 0, 0, 1 / 60, true);
    expect(length(sub(freePose(fast.view).position, start))).toBeGreaterThan(39.5);
    const side = new FreeCamera(flat, () => 0.46, () => CLEARANCE_KM);
    side.open(at(0, 0, 10, 0, 0));
    side.move(0, 1, 0, 0.1, false);
    expect(side.view.lon).toBeGreaterThan(0);
    expect(Math.abs(side.view.lat)).toBeLessThan(1e-9);
    side.move(0, 0, 1, 0.1, false);
    expect(side.view.heightKm).toBeCloseTo(11, 9);
    // Pitched 30 degrees down, a second forward from 10 km: speed follows the height, so it sinks less than 5 km.
    const dive = new FreeCamera(flat, () => 0.46, () => CLEARANCE_KM);
    dive.open(at(0, 0, 10, 0, -30));
    dive.move(1, 0, 0, 0.1, false);
    expect(dive.view.heightKm).toBeCloseTo(10 - 0.5, 9); // 1 km along the view, half of it down
    // The wheel flies along the view: a fifth of the height a notch, forward when it turns away from the user.
    dive.fly(-100);
    expect(dive.view.heightKm).toBeCloseTo(9.5 - 0.2 * 9.5 * 0.5, 9);
    // Across the pole and 180 degrees the flight goes on.
    const polar = new FreeCamera(flat, () => 0.46, () => CLEARANCE_KM);
    polar.open(at(89.99, 0, 10, 0, 0));
    for (let i = 0; i < 30; i++) polar.move(1, 0, 0, 0.1, false);
    expect(polar.view.lat).toBeLessThan(89.9);
    expect(Math.abs(Math.abs(polar.view.lon) - 180)).toBeLessThan(1e-6);
    expect(turn(polar.view.heading, 180)).toBeLessThan(1e-6); // now heading south, down the far side
    expect(polar.view.heightKm).toBe(10);
  });

  it('never comes under 100 m above the drawn surface, in 1,000 random flights, and says where it stands', () => {
    expect(CLEARANCE_KM).toBe(0.1);
    const next = random(31);
    for (let k = 0; k < 1000; k++) {
      const free = new FreeCamera(hills, () => 0.46, () => CLEARANCE_KM);
      free.open(at(170 * next() - 85, 360 * next() - 180, -5 + 30 * next(), 360 * next(), 160 * next() - 80));
      const above = () => { const p = geodetic(freePose(free.view).position); return p.heightKm - hills(p.n); };
      expect(above(), `link, flight ${k}`).toBeGreaterThan(CLEARANCE_KM - 1e-6);
      for (let i = 0; i < 20; i++) {
        free.move(2 * next() - 1, 2 * next() - 1, -next(), 0.2 * next(), next() < 0.3);
        if (next() < 0.2) free.fly(-400 * next());
        if (next() < 0.2) free.look(200 * next() - 100, 200 * next() - 100);
        expect(above(), `flight ${k}, step ${i}`).toBeGreaterThan(CLEARANCE_KM - 1e-6);
        expect(Math.abs(free.view.pitch)).toBeLessThanOrEqual(MAX_PITCH);
      }
    }
    // Diving into the ground ends at the stop, and the camera knows it.
    const free = new FreeCamera(flat, () => 0.46, () => CLEARANCE_KM);
    free.open(at(0, 0, 1, 0, -60));
    for (let i = 0; i < 200; i++) free.move(1, 0, 0, 0.1, false);
    expect(free.view.heightKm).toBeCloseTo(CLEARANCE_KM, 9);
    expect([free.atStop, free.aboveKm]).toEqual([true, CLEARANCE_KM]);
    free.move(0, 0, 1, 1, false);
    expect(free.atStop).toBe(false);
  });

});

// protects: a raised ocean cannot engulf the free camera and a drained shelf cannot lower its stop
// fails_when: clearance uses the old sea or is measured from the deep floor
// no_claim: navigation below water
it('reserves 100 m above the raised water or today’s zero, whichever is higher', () => {
  const source = { ...NO_HEIGHTS, solidBounds: NO_HEIGHTS.bounds };
  for (const level of [-150, 0, 100]) {
    const free = new FreeCamera(n => surfaceHeightKm(source, n, 1, 1, level), () => 0.46, () => CLEARANCE_KM);
    free.open(at(66, -169, -2, 0, -45));
    expect(free.view.heightKm).toBeCloseTo(Math.max(0, level / 1000) + 0.1);
    expect(free.atStop).toBe(true);
  }
});
