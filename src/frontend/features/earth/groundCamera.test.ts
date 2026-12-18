// T18's ground camera (src/groundCamera.ts): the pose and its inverse, the hand-over with the orbit camera, the
// floor, links, and the drag, in Node. The orbit camera is three's own OrbitControls, with no element.
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { describe, expect, it } from 'vitest';
import {
  FLOOR_SPACINGS, GroundCamera, MAX_TILT, NO_DATA_FLOOR_KM, TAKE_BACK_KM, TAKE_OVER_KM, floorKm, floorLine, localFrame, nextMode, poseOf,
  surfaceHeightKm, viewOf, type GroundView, type V3,
} from './groundCamera';
import { faceDirection } from './sim/cubeFaces';
import { NO_HEIGHTS, type HeightSource } from './terrain/heightSource';
import { geodetic, surfacePoint } from './terrain/shape';

const DEG = Math.PI / 180;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const length = (a: V3) => Math.hypot(a[0], a[1], a[2]);
/** A seeded generator, so a failure names the same state every run. */
function random(seed: number) { return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32; }
/** Angles compared the short way round. */
const turn = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
/** A drawn surface that is not flat: 2 km hills, 300 km across. */
const hills = (n: V3) => 2 + 1.5 * Math.sin(20 * n[0]) * Math.cos(20 * n[2]);
const flat = () => 0;
const view = (lat: number, lon: number, distanceKm: number, heading: number, tilt: number): GroundView => ({ lat, lon, distanceKm, heading, tilt, lean: 0 });

describe('the pose of a view', () => {
  // protects: T18 criterion 1: the camera is where the five numbers say, on any ground.
  // fails_when: the camera is not `distance` from the target, the target leaves the drawn surface, or heading and
  //   tilt do not read back from the pose.
  // no_claim: the drawn picture (the real GPU); a tilt past 85 degrees, which the controls never give.
  it('is its distance from a target on the drawn surface, and reads back, for 1,000 random views', () => {
    const next = random(18);
    for (let k = 0; k < 1000; k++) {
      const v = view(Math.asin(2 * next() - 1) / DEG, 360 * next() - 180, 30 * 40 ** next(), 360 * next() - 180, MAX_TILT * next());
      const pose = poseOf(v, hills);
      expect(Math.abs(length(sub(pose.position, pose.target)) - v.distanceKm), `distance, view ${k}`).toBeLessThan(1e-9);
      const ground = geodetic(pose.target);
      expect(Math.abs(ground.heightKm - hills(ground.n)), `the target's height, view ${k}`).toBeLessThan(1e-6); // geodetic's own millimetre
      const back = viewOf(pose.position, pose.forward, pose.up, hills)!;
      expect(Math.abs(back.lat - v.lat), `lat, view ${k}`).toBeLessThan(1e-9);
      expect(turn(back.lon, v.lon), `lon, view ${k}`).toBeLessThan(1e-9 / Math.cos(v.lat * DEG));
      expect(Math.abs(back.distanceKm - v.distanceKm), `distance read back, view ${k}`).toBeLessThan(1e-9);
      expect(turn(back.heading, v.heading), `heading, view ${k}`).toBeLessThan(1e-9);
      expect(Math.abs(back.tilt - v.tilt), `tilt, view ${k}`).toBeLessThan(1e-9);
      expect(Math.abs(back.lean), `lean, view ${k}`).toBeLessThan(1e-9);
    }
  });

  // protects: the camera works everywhere on Earth (T18 criterion 10, the unit half).
  // fails_when: east is taken at a pole, or longitude does not wrap across 180 degrees.
  // no_claim: paths not scripted.
  it('is defined at a pole, with heading from the 0 degree meridian, and across 180 degrees', () => {
    for (const lat of [90, -90]) {
      // At a pole the frame is the one reached along the 0 degree meridian, whatever longitude is given.
      const frame = localFrame(lat, 77);
      expect(frame.east).toEqual(localFrame(lat, 0).east);
      expect(dot(frame.east, [1, 0, 0])).toBeCloseTo(1, 12);
      for (const heading of [0, 90, -135]) {
        const v = view(lat, 77, 60, heading, 40), pose = poseOf(v, hills), back = viewOf(pose.position, pose.forward, pose.up, hills)!;
        expect(Math.abs(back.lat - lat)).toBeLessThan(1e-6); // a pole's latitude is flat to first order: 1e-9 of position is 1e-6 degrees
        expect(turn(back.heading, heading)).toBeLessThan(1e-6);
        expect(Math.abs(back.tilt - 40)).toBeLessThan(1e-9);
        // The pose itself comes back exactly, whatever numbers name it.
        const again = poseOf(back, hills);
        expect(length(sub(again.position, pose.position))).toBeLessThan(1e-9);
        expect(length(sub(again.forward, pose.forward))).toBeLessThan(1e-9);
        expect(length(sub(again.up, pose.up))).toBeLessThan(1e-9);
      }
    }
    // Either side of 180 degrees is one place apart by the step, and a longitude past 180 is the same view.
    const east = poseOf(view(10, 179.9999, 60, 30, 50), hills), west = poseOf(view(10, -179.9999, 60, 30, 50), hills);
    expect(length(sub(east.target, west.target))).toBeLessThan(0.03); // 0.0002 degrees is 22 m
    const wrapped = poseOf(view(10, 181, 60, 30, 50), hills), same = poseOf(view(10, -179, 60, 30, 50), hills);
    expect(length(sub(wrapped.position, same.position))).toBeLessThan(1e-9);
    const back = viewOf(wrapped.position, wrapped.forward, wrapped.up, hills)!;
    expect(back.lon).toBeGreaterThanOrEqual(-180);
    expect(back.lon).toBeLessThan(180);
    expect(turn(back.lon, -179)).toBeLessThan(1e-9);
  });
});

/** Earth as the page holds it: tilted in a pole frame and turned to some hour, with the orbit camera about its centre. */
function rig(spin = 1.3) {
  const poleFrame = new Group(), earth = new Group();
  poleFrame.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(0.39, 0.05, 0.92).normalize());
  earth.rotation.y = spin;
  poleFrame.add(earth);
  poleFrame.updateWorldMatrix(true, true);
  const camera = new PerspectiveCamera(45, 16 / 9, 1, 2e10);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera);
  controls.enableDamping = true;
  return { earth, camera, controls };
}
const elements = (camera: PerspectiveCamera) => { camera.updateMatrixWorld(); return [...camera.matrixWorld.elements]; };
const worst = (a: number[], b: number[]) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));

describe('handing over between the orbit camera and the ground camera', () => {
  // protects: T18 criterion 2: neither hand-over moves the picture.
  // fails_when: the ground camera's first pose is not the orbit camera's last, or the orbit camera's first is not
  //   the ground camera's last (any entry of the camera's matrix off by 1e-9).
  // no_claim: the pixels (the real GPU); a camera over the ecliptic's pole, where the orbit camera's up is undefined.
  it('takes over and gives back with the same camera matrix, for 200 places', () => {
    const next = random(2);
    for (let k = 0; k < 200; k++) {
      const { earth, camera, controls } = rig(6.28 * next());
      const ground = new GroundCamera(hills, () => 0.46);
      // The orbit camera somewhere under 1,000 km, mid-turn (damping still has motion left in it).
      const direction = new Vector3(2 * next() - 1, 2 * next() - 1, 1.6 * next() - 0.8).normalize();
      camera.position.copy(direction.multiplyScalar(6371 + 600 + 390 * next()));
      controls.update();
      (controls as unknown as { _rotateLeft(angle: number): void })._rotateLeft(0.02 * next());
      controls.update();
      const before = elements(camera);
      ground.takeOver(camera, earth, controls);
      ground.place(camera, earth);
      expect(worst(elements(camera), before), `take-over, place ${k}`).toBeLessThan(1e-9);
      // The user tilts and turns close in, then backs out past 1,200 km.
      ground.zoom(-1200);
      ground.turn(300 * next() - 150, -200 * next());
      ground.place(camera, earth);
      while (ground.heightKm <= TAKE_BACK_KM) { ground.zoom(100); ground.place(camera, earth); }
      const last = elements(camera);
      controls.update();
      expect(worst(elements(camera), last), `take-back, place ${k}`).toBeLessThan(1e-9);
    }
  });

  // protects: T18 criterion 2's second half: no flipping between 1,000 and 1,200 km.
  // fails_when: one height gives both answers depending only on which camera asked last being ignored, or another
  //   body's focus leaves the ground camera on.
  // no_claim: heights exactly on a threshold beyond what is asserted here.
  it('changes hands below 1,000 km and above 1,200 km only, and never away from Earth', () => {
    expect([TAKE_OVER_KM, TAKE_BACK_KM]).toEqual([1000, 1200]);
    expect(nextMode('orbit', true, 1001)).toBe('orbit');
    expect(nextMode('orbit', true, 999)).toBe('ground');
    expect(nextMode('ground', true, 1100)).toBe('ground');
    expect(nextMode('orbit', true, 1100)).toBe('orbit');
    expect(nextMode('ground', true, 1201)).toBe('orbit');
    expect(nextMode('ground', false, 300)).toBe('orbit');
    expect(nextMode('orbit', false, 300)).toBe('orbit');
    // A camera wandering between the two heights changes hands once.
    let mode: 'orbit' | 'ground' = 'orbit', changes = 0;
    for (const h of [1500, 1150, 1050, 990, 1050, 1150, 1190, 1010, 1100, 1199, 1205, 1150, 1001]) {
      const now = nextMode(mode, true, h);
      if (now !== mode) changes++;
      mode = now;
    }
    expect(changes).toBe(2);
  });
});

/** A height source whose level-9 nodes are 0.5 km high where x is even and 3.5 km where it is odd, on face 2 only. */
const steps: HeightSource = { ...NO_HEIGHTS, spacing: () => 0.46, bounds(face, _level, x, _y, out) { out[0] = -1; out[1] = face === 2 ? (x % 2 ? 3.5 : 0.5) : -4; } };

it('reserves clearance for positive ice hidden by the water proxy and the water above a trench', () => {
  const ice: HeightSource = { ...NO_HEIGHTS, bounds(_f, _l, _x, _y, out) { out[1] = 0.001; },
    solidBounds(_f, _l, _x, _y, out) { out[1] = 3.997; } };
  const trench: HeightSource = { ...ice, solidBounds(_f, _l, _x, _y, out) { out[1] = -6; } };
  for (const reach of [0, 1]) for (const up of [[0, -1, 0], [Math.SQRT1_2, -Math.SQRT1_2, 0]]) {
    expect(surfaceHeightKm(ice, up, 1, reach)).toBeCloseTo(3.997, 10);
    expect(surfaceHeightKm(trench, up, 1, reach)).toBeCloseTo(0.001, 10);
  }
});

describe('the floor', () => {
  // protects: T18 item 4 and criterion 4: the camera never goes under 65 spacings above the drawn surface, by wheel,
  //   drag or link, and the drawn surface under it changes without a jump.
  // fails_when: the factor is not 65, missing data has no floor, a view is left under its floor, sea floor counts as
  //   the drawn surface, or the surface height steps at a node's edge.
  // no_claim: that 65 spacings is the right floor (a recorded choice, shown with pictures); spacing that changes
  //   from place to place (T21).
  it('is 65 spacings over the drawn surface, 400 km without data, and holds a view up', () => {
    expect(FLOOR_SPACINGS).toBe(65);
    expect(floorKm(0.46)).toBeCloseTo(29.9, 12);
    expect(floorKm(0.09)).toBeCloseTo(5.85, 12);
    expect(floorKm(Infinity)).toBe(NO_DATA_FLOOR_KM);
    expect(floorKm(7.36)).toBe(NO_DATA_FLOOR_KM); // coarse data still loading: never higher than the page without any
    // The line on screen names the height and the spacing.
    // A tilted view far under a high floor is raised to it exactly, and is at it when looked at again (the Earth's
    // curve makes height grow faster than the distance, so a single step would overshoot by kilometres).
    const high = new GroundCamera(flat, () => Infinity);
    high.open(view(36.1, -112.1, 60, 20, 45));
    const up = geodetic(high.pose().position).heightKm;
    expect(Math.abs(up - 400)).toBeLessThan(1e-6);
    high.zoom(0);
    expect(high.atFloor).toBe(true);
    expect(floorLine(floorKm(0.46), 0.46)).toBe('Lowest view here is 30 km: heights are 460 m apart.');
    expect(floorLine(floorKm(0.09), 0.09)).toBe('Lowest view here is 6 km: heights are 90 m apart.');
    expect(floorLine(floorKm(3.68), 3.68)).toBe('Lowest view here is 239 km: heights are 3,680 m apart.');
    // Coarser than the cap, the spacing is not what stops the camera, and early in a load it is millions of metres.
    expect(floorLine(floorKm(7.36), 7.36)).toBe('Lowest view here is 400 km: close-up heights have not loaded here.');
    expect(floorLine(floorKm(30146.56), 30146.56)).toBe('Lowest view here is 400 km: close-up heights have not loaded here.');
    expect(floorLine(floorKm(Infinity), Infinity)).toBe('Lowest view here is 400 km: close-up terrain is not installed.');
    expect(NO_DATA_FLOOR_KM).toBe(400);
    const next = random(4);
    for (let k = 0; k < 100; k++) {
      const ground = new GroundCamera(hills, () => 0.46);
      // By link, far too low; then by wheel; then by tilting and dragging.
      ground.open(view(170 * next() - 85, 360 * next() - 180, 0.5 + 20 * next(), 360 * next(), MAX_TILT * next()));
      const above = () => { const p = geodetic(ground.pose().position); return p.heightKm - hills(p.n); };
      expect(above(), `link, place ${k}`).toBeGreaterThan(29.9 - 1e-6);
      expect(above(), `link, place ${k}: raised to the floor, not past it`).toBeLessThan(29.9 + 1e-6);
      expect(ground.atFloor).toBe(true);
      expect(ground.floorKm).toBeCloseTo(29.9, 12);
      expect(ground.spacingKm).toBe(0.46);
      ground.zoom(-2000);
      expect(above(), `wheel, place ${k}`).toBeGreaterThan(29.9 - 1e-6);
      ground.turn(40, -400 * next());
      expect(above(), `tilt, place ${k}`).toBeGreaterThan(29.9 - 1e-6);
      if (ground.grab(0.1, -0.2, Math.tan(22.5 * DEG), 16 / 9)) ground.dragTo(-0.3, 0.4, Math.tan(22.5 * DEG), 16 / 9);
      expect(above(), `drag, place ${k}`).toBeGreaterThan(29.9 - 1e-6);
      ground.zoom(300);
      expect(ground.atFloor).toBe(false);
    }
  });

  it('takes the drawn surface from the highest point of the 25 km node below, blended with its neighbours, never under the sea', () => {
    // On face 2 at a node's middle it is that node's highest; half way to the next node it is half way between.
    const at = (x: number, y: number) => { const f = faceDirectionOf(2, x, y); return surfaceHeightKm(steps, f, 1); };
    expect(at(100.5, 200.5)).toBeCloseTo(0.5, 12);
    expect(at(101.5, 200.5)).toBeCloseTo(3.5, 12);
    expect(at(101, 200.5)).toBeCloseTo(2, 12);
    expect(at(100.75, 200.9)).toBeCloseTo(1.25, 12);
    // No jump anywhere along a line across nodes: 2,000 steps of a hundredth of a node.
    let last = at(98, 200.3), most = 0;
    for (let i = 1; i <= 2000; i++) { const h = at(98 + i / 100, 200.3); most = Math.max(most, Math.abs(h - last)); last = h; }
    expect(most).toBeLessThan(0.031); // 3 km over a node, a hundredth at a time
    // Other faces are sea floor at -4 km: the water is what is drawn, at 0. Exaggeration multiplies the land.
    expect(surfaceHeightKm(steps, faceDirectionOf(0, 77.2, 300.6), 1)).toBe(0);
    expect(surfaceHeightKm(steps, faceDirectionOf(2, 101.5, 200.5), 3)).toBeCloseTo(10.5, 12);
    expect(surfaceHeightKm(NO_HEIGHTS, faceDirectionOf(2, 101.5, 200.5), 1)).toBe(0);
  });

  // protects: T24's stop: a camera 100 m above this surface is never inside the ground. The plain blend dips under
  //   a peak that stands at its node's edge beside a low neighbour; with a reach of one node it does not.
  // fails_when: the reaching surface is under the highest point of the node below anywhere, or jumps.
  // no_claim: the ground between the samples the bounds were built from (they are widened by a metre).
  it('with a reach of one node is never under the highest point of the node below, and still never jumps', () => {
    // One node 4 km high among nodes 0.5 km high: at its edge the plain blend is half way down.
    const peak: HeightSource = { ...NO_HEIGHTS, bounds(face, _level, x, y, out) { out[0] = 0; out[1] = face === 2 && x === 100 && y === 200 ? 4 : 0.5; } };
    const plain = (x: number, y: number) => surfaceHeightKm(peak, faceDirectionOf(2, x, y), 1);
    const reaching = (x: number, y: number) => surfaceHeightKm(peak, faceDirectionOf(2, x, y), 1, 1);
    expect(plain(100.02, 200.5)).toBeLessThan(2.4); // inside the high node, by its edge: the blend is far under its 4 km
    let last = reaching(97, 200.3), most = 0;
    for (let i = 0; i <= 600; i++) {
      const x = 97 + i / 100, h = reaching(x, 200.3), inside = x >= 100 && x < 101;
      if (inside) expect(h, `at ${x}`).toBeGreaterThanOrEqual(4);
      expect(h).toBeGreaterThanOrEqual(plain(x, 200.3) - 1e-12);
      most = Math.max(most, Math.abs(h - last));
      last = h;
    }
    expect(most).toBeLessThan(0.036); // 3.5 km over a node, a hundredth at a time
    expect(reaching(90.5, 200.5)).toBeCloseTo(0.5, 12); // far from the peak it is the ground there
    // By a face's edge, in a 0.5 km node beside a 3.5 km one: 0.3 of the way from the 3.5 km the reach gives its far corner.
    expect(surfaceHeightKm(steps, faceDirectionOf(2, 0.2, 200.5), 1, 1)).toBeCloseTo(0.5 * 0.3 + 3.5 * 0.7, 9);
    // From the neighbouring face, just past that edge, the reach crosses back: over sea there (0 km), it still
    // knows the 3.5 km node two nodes in, which the plain blend does not.
    const outside = faceDirectionOf(2, -0.3, 200.5);
    expect(surfaceHeightKm(steps, outside, 1)).toBeLessThanOrEqual(0.5);
    expect(surfaceHeightKm(steps, outside, 1, 1)).toBeGreaterThan(0.5);
  });
});

/** The direction of a point given in level-9 node units on a face (node x's middle is x + 0.5). */
function faceDirectionOf(face: number, x: number, y: number): V3 { return faceDirection(face, x / 512 - 0.5, y / 512 - 0.5); }

describe('the controls', () => {
  // protects: T18 item 3 and criterion 3's rule: a drag keeps the ground point under the pointer; the wheel changes
  //   the distance by one factor a notch; the other drag turns and tilts within 0 to 85 degrees.
  // fails_when: after a drag the grabbed point is not on the pointer's ray, a notch is not a constant factor, or
  //   the tilt leaves its range.
  // no_claim: real mouse events and relief away from the surface height used (the real GPU, criterion 3).
  it('keeps the grabbed ground under the pointer, zooms by a factor a notch, and turns within its limits', () => {
    const next = random(3), tan = Math.tan(22.5 * DEG), aspect = 16 / 9;
    for (let k = 0; k < 200; k++) {
      const ground = new GroundCamera(hills, () => 0.46);
      ground.open(view(160 * next() - 80, 360 * next() - 180, 40 + 200 * next(), 360 * next(), 70 * next()));
      const x0 = 1.2 * next() - 0.6, y0 = 0.8 * next() - 0.9, x1 = x0 + 0.5 * next() - 0.25, y1 = Math.min(0.2, y0 + 0.5 * next() - 0.25);
      if (!ground.grab(x0, y0, tan, aspect)) continue;
      const held = ground.held!;
      ground.dragTo(x1, y1, tan, aspect);
      // Where the grabbed point is now, in the camera's view: on the ray through the new pointer place.
      const pose = ground.pose(), to = sub(held, pose.position);
      const depth = dot(to, pose.forward), sx = dot(to, pose.right) / depth / (tan * aspect), sy = dot(to, pose.up) / depth / tan;
      expect(Math.hypot((sx - x1) * 960, (sy - y1) * 540), `drag ${k}, pixels on a 1920 x 1080 view`).toBeLessThan(0.01);
    }
    const ground = new GroundCamera(flat, () => 0.46);
    ground.open(view(10, 20, 200, 0, 30));
    ground.zoom(100);
    const one = ground.view.distanceKm / 200;
    ground.zoom(100);
    expect(ground.view.distanceKm / 200).toBeCloseTo(one * one, 12);
    ground.zoom(-200);
    expect(ground.view.distanceKm).toBeCloseTo(200, 9);
    expect(one).toBeGreaterThan(1);
    ground.turn(0, -1e6);
    expect(ground.view.tilt).toBe(MAX_TILT);
    ground.turn(0, 1e6);
    expect(ground.view.tilt).toBe(0);
    ground.turn(40, 0);
    expect(ground.view.heading).not.toBe(0);
    expect(surfacePoint([0, 1, 0], 0)[1]).toBeGreaterThan(6356); // the shape this file stands on
  });
});

// protects: S-28 includes raised water, the zero of inland water, and high flagged ice
// fails_when: a camera uses only solid or only proxy bounds, or scales sea level twice
// no_claim: interpolated node tops coincide with local relief
it('takes the maximum of sea level, zero, proxy and solid before scaling', () => {
  const source = (solid: number, proxy: number): HeightSource => ({
    ...NO_HEIGHTS,
    bounds(_f,_l,_x,_y,r) { r[1] = proxy; },
    solidBounds(_f,_l,_x,_y,r) { r[1] = solid; },
  });
  for (const reach of [0, 1]) {
    const height = (solid: number, proxy: number, levelM: number) =>
      surfaceHeightKm(source(solid, proxy), [0,0,1], 50, reach, levelM);
    expect(height(-5,0,100)).toBeCloseTo(5);
    expect(height(-0.05,0,-150)).toBe(0);
    expect(height(-2.188,0,-150)).toBe(0);
    expect(height(4.047,0,100)).toBeCloseTo(202.35);
    expect(height(-1,0.2,100)).toBeCloseTo(10);
  }
});

it('retains the safe side of a resolution boundary for a tilted camera', () => {
  const ground = new GroundCamera(flat, (_lat, lon) => lon > 0 ? 0.46 : 0.92);
  ground.open(view(0, -0.4, 1, 270, 45));
  expect(ground.heightKm).toBeGreaterThanOrEqual(ground.floorKm - 1e-9);
  expect(ground.heightKm).toBeLessThan(60);
});
