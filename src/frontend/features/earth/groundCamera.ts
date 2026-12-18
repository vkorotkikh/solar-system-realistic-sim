// A camera for the ground (T18). The orbit camera turns about Earth's centre and hangs in space while the ground
// slides by under it; close up the page needs a camera that names a place on the ground, stands a distance from it
// with a heading and a tilt, rides with the turning Earth, and cannot go lower than the data under it can bear.
//
//   orbit ──(Earth in focus, height < 1,000 km)──> ground ──(height > 1,200 km)──> orbit
//     ▲                                              │
//     └──────────────("Look at" another body)────────┘
//
// Everything here is worked out in Earth's own frame (km, +Y north, as src/terrain/shape.ts), in double precision,
// and turned into the scene's frame with the Earth group's matrix when the camera is placed.
//
// Neither hand-over may move the picture, so two things go beyond the five viewing parameters:
// - `lean`. The orbit camera looks at Earth's centre, which is up to 0.19 degrees off the local vertical, with the
//   scene's north up. Its pose is a target, a distance, a heading and a tilt only with a small sideways tilt as well.
// - The pull toward the orbit camera's pose. From 600 km up the ground camera's direction is blended toward the
//   orbit camera's for the same position, and is exactly that at 1,200 km, where the orbit camera takes back.
import { Matrix4, Quaternion, Vector3, type Object3D, type PerspectiveCamera } from 'three';
import { directionToFace, faceDirection } from './sim/cubeFaces';
import type { HeightSource } from './terrain/heightSource';
import { WGS84, geodetic, surfacePoint } from './terrain/shape';

export type V3 = [number, number, number];
/** Degrees and km. Heading is clockwise from north; tilt is 0 looking straight down, up to 85. */
export interface GroundView { lat: number; lon: number; distanceKm: number; heading: number; tilt: number; lean: number }
/** A camera in Earth's frame, km: where it is, the ground point it looks at, and its axes. */
export interface Pose { position: V3; target: V3; forward: V3; up: V3; right: V3 }
export type Mode = 'orbit' | 'ground';

export const MAX_TILT = 85;
export const TAKE_OVER_KM = 1000;
export const TAKE_BACK_KM = 1200;
/** The camera stays this many data spacings above the drawn surface: one sample is then 20 pixels wide straight below on a view 1,080 high (spec choice S-15). */
export const FLOOR_SPACINGS = 65;
/** Without height data the lowest view is the one the page had before: about the ISS, where the 5 km colour map still reads. */
export const NO_DATA_FLOOR_KM = 400;
const BLEND_FROM_KM = 600;
const ZOOM_A_NOTCH = 1.1; // the distance's factor for a wheel step of 100
const TURN_DEG_A_PIXEL = 0.25;
const NODE_LEVEL = 9, NODES = 2 ** NODE_LEVEL; // the 25 km nodes whose highest points stand for the drawn surface
const DEG = Math.PI / 180;

export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a * k + b * l. */
export const along = (a: V3, k: number, b: V3, l: number): V3 => [a[0] * k + b[0] * l, a[1] * k + b[1] * l, a[2] * k + b[2] * l];
export const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };

/**
 * East, north and up at a place, in Earth's frame. At a pole east has no meaning, so the frame there is the one
 * reached along the 0 degree meridian: heading is measured from it, whatever longitude is given.
 */
export function localFrame(latDeg: number, lonDeg: number): { east: V3; north: V3; up: V3 } {
  const lat = latDeg * DEG, lon = Math.abs(latDeg) === 90 ? 0 : lonDeg * DEG;
  const cl = Math.cos(lat), sl = Math.sin(lat), co = Math.cos(lon), so = Math.sin(lon);
  return { east: [co, 0, -so], north: [-sl * so, cl, -sl * co], up: [cl * so, sl, cl * co] };
}

/** The latitude and longitude (-180 up to 180) whose vertical is `n`; at a pole the longitude is 0. */
export function placeOf(n: ArrayLike<number>) {
  const r = Math.hypot(n[0], n[2]), lon = r < 1e-12 ? 0 : Math.atan2(n[0], n[2]) / DEG;
  return { lat: Math.atan2(n[1], r) / DEG, lon: lon >= 180 ? lon - 360 : lon };
}

/**
 * The vertical through a point and the height along it, to rounding: `geodetic` is a millimetre off near the ground
 * and more far out, and a hand-over must not be.
 */
export function vertical(p: V3): { n: V3; heightKm: number } {
  const first = geodetic(p);
  let n: V3 = [first.n[0], first.n[1], first.n[2]], h = first.heightKm;
  for (let i = 0; i < 12; i++) {
    const q = surfacePoint(n, h), r: V3 = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], up = dot(r, n);
    if (Math.hypot(r[0], r[1], r[2]) < 1e-12) break;
    h += up;
    n = unit(along(n, 1, along(r, 1, n, -up), 1 / (WGS84.equatorialKm + h)));
  }
  return { n, heightKm: h };
}

/** Where a ray from `from` along the unit `direction` meets the drawn surface, or nothing if it misses the Earth. */
function hit(from: V3, direction: V3, surface: (n: V3) => number, approximateHeight = 0): { point: V3; n: V3 } | undefined {
  // The ellipsoid first (a sphere once each axis is divided by its radius), then the drawn height by Newton's steps.
  const a = WGS84.equatorialKm + approximateHeight, b = WGS84.polarKm + approximateHeight;
  const c: V3 = [from[0] / a, from[1] / b, from[2] / a], f: V3 = [direction[0] / a, direction[1] / b, direction[2] / a];
  const A = dot(f, f), B = dot(c, f), disc = B * B - A * (dot(c, c) - 1);
  if (disc < 0 || B >= 0) return undefined;
  let s = (-B - Math.sqrt(disc)) / A;
  for (let i = 0; i < 20; i++) {
    const ground = vertical(along(from, 1, direction, s)), slope = dot(direction, ground.n);
    if (slope > -1e-6) return undefined; // grazing the horizon
    const over = ground.heightKm - surface(ground.n);
    if (Math.abs(over) < 1e-11) return { point: surfacePoint(ground.n, surface(ground.n)) as V3, n: ground.n };
    s -= over / slope;
  }
  return undefined;
}

/** The camera of a view over a drawn surface (`surface` gives its height, km, where the vertical is `n`). */
export function poseOf(view: GroundView, surface: (n: V3) => number): Pose {
  const { east, north, up: vertical } = localFrame(view.lat, view.lon);
  const target = surfacePoint(vertical, surface(vertical)) as V3;
  const heading = view.heading * DEG, tilt = view.tilt * DEG, lean = view.lean * DEG;
  const ahead = along(north, Math.cos(heading), east, Math.sin(heading)), side = along(east, Math.cos(heading), north, -Math.sin(heading));
  const up = along(ahead, Math.cos(tilt), vertical, Math.sin(tilt));
  const forward = along(along(ahead, Math.sin(tilt), vertical, -Math.cos(tilt)), Math.cos(lean), side, Math.sin(lean));
  return { position: along(target, 1, forward, -view.distanceKm), target, forward, up, right: cross(forward, up) };
}

/** The view of a camera: the inverse of `poseOf`. Nothing if the camera does not look at the Earth. */
export function viewOf(position: V3, forward: V3, up: V3, surface: (n: V3) => number): GroundView | undefined {
  const ground = hit(position, forward, surface);
  if (!ground) return undefined;
  const { lat, lon } = placeOf(ground.n), frame = localFrame(lat, lon);
  const to: V3 = [ground.point[0] - position[0], ground.point[1] - position[1], ground.point[2] - position[2]];
  const distanceKm = Math.hypot(to[0], to[1], to[2]);
  // Heading is where the screen's up points on the ground; tilt is how far the screen's up has risen from level.
  const e = dot(up, frame.east), n = dot(up, frame.north), heading = Math.atan2(e, n);
  const side = along(frame.east, Math.cos(heading), frame.north, -Math.sin(heading));
  return { lat, lon, distanceKm, heading: heading / DEG, tilt: Math.atan2(dot(up, frame.up), Math.hypot(e, n)) / DEG,
    lean: Math.asin(Math.max(-1, Math.min(1, dot(to, side) / distanceKm))) / DEG };
}

/** Which camera holds the view next: the two heights differ so that it cannot flip back and forth between them. */
export function nextMode(mode: Mode, earthInFocus: boolean, heightKm: number): Mode {
  if (!earthInFocus) return 'orbit';
  if (mode === 'orbit') return heightKm < TAKE_OVER_KM ? 'ground' : 'orbit';
  return heightKm > TAKE_BACK_KM ? 'orbit' : 'ground';
}

/** The lowest height above the drawn surface over data whose samples are `spacingKm` apart: never higher than without any data. */
export function floorKm(spacingKm: number) {
  return spacingKm > 0 ? Math.min(NO_DATA_FLOOR_KM, FLOOR_SPACINGS * spacingKm) : NO_DATA_FLOOR_KM;
}

/** The line shown while the camera is at its floor. */
export function floorLine(floor: number, spacingKm: number) {
  const why = !Number.isFinite(spacingKm) ? 'close-up terrain is not installed'
    : FLOOR_SPACINGS * spacingKm > NO_DATA_FLOOR_KM ? 'close-up heights have not loaded here'
      : `heights are ${Math.round(spacingKm * 1000).toLocaleString('en-US')} m apart`;
  return `Lowest view here is ${Math.round(floor)} km: ${why}.`;
}

const range = [0, 0];
/**
 * The drawn surface's height, km, where the vertical is `n`: the highest point of the 25 km node below, blended with
 * its neighbours' so that it never jumps, times the exaggeration. Where a node lies under the sea the water is what
 * is drawn, at 0 (stage 1; T5 brings the sea level in force).
 *
 * That blend can lie under a peak at its node's edge, beside a lower neighbour: no matter from 30 km up, but a
 * camera 100 m above it could be inside the mountain. With `reach` 1 each node counts as high as the highest of
 * the nine around it, and the blend is then never under the ground below (T24's stop).
 */
export function surfaceHeightKm(source: HeightSource, n: ArrayLike<number>, exaggeration: number, reach = 0, seaLevelM = 0) {
  const { face, s, t } = directionToFace([n[0], n[1], n[2]]);
  const u = (s + 0.5) * NODES - 0.5, v = (t + 0.5) * NODES - 0.5, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const one = (x: number, y: number) => {
    let f = face;
    if (x < 0 || x >= NODES || y < 0 || y >= NODES) { // across a cube edge
      const there = directionToFace(faceDirection(face, (x + 0.5) / NODES - 0.5, (y + 0.5) / NODES - 0.5));
      const at = (c: number) => Math.min(NODES - 1, Math.max(0, Math.floor((c + 0.5) * NODES)));
      f = there.face; x = at(there.s); y = at(there.t);
    }
    source.bounds(f, NODE_LEVEL, x, y, range);
    const high = Math.max(0, seaLevelM / 1000, range[1]);
    // Reserve clearance in both views. Some Antarctic ice has a packed sea flag
    // and can stand several kilometres above the ordinary water proxy.
    if (!source.solidBounds) return high;
    source.solidBounds(f, NODE_LEVEL, x, y, range);
    return Math.max(high, range[1]);
  };
  const top = (x: number, y: number) => {
    let most = 0;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) most = Math.max(most, one(x + dx, y + dy));
    return most;
  };
  return exaggeration * ((top(i, j) * (1 - fu) + top(i + 1, j) * fu) * (1 - fv) + (top(i, j + 1) * (1 - fu) + top(i + 1, j + 1) * fu) * fv);
}

const rayOf = (pose: Pose, x: number, y: number, tanHalfFov: number, aspect: number) =>
  unit(along(along(pose.forward, 1, pose.right, x * tanHalfFov * aspect), 1, pose.up, y * tanHalfFov));
const matrix = new Matrix4(), inverse = new Matrix4(), turn = new Quaternion(), orbit = new Quaternion(), ground = new Quaternion();
const origin = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3();

/** The camera's pose in Earth's frame, read from the scene. */
export function bodyPose(camera: PerspectiveCamera, earth: Object3D) {
  inverse.copy(earth.matrixWorld).invert();
  return {
    position: a.copy(camera.position).applyMatrix4(inverse).toArray() as V3,
    forward: b.set(0, 0, -1).applyQuaternion(camera.quaternion).transformDirection(inverse).toArray() as V3,
    up: c.set(0, 1, 0).applyQuaternion(camera.quaternion).transformDirection(inverse).toArray() as V3,
  };
}

/** Puts the camera at a pose given in Earth's frame, with Earth as it is turned now. */
export function placePose(camera: PerspectiveCamera, earth: Object3D, pose: { position: V3; right: V3; up: V3; forward: V3 }) {
  camera.position.fromArray(pose.position).applyMatrix4(earth.matrixWorld);
  matrix.makeBasis(a.fromArray(pose.right), b.fromArray(pose.up), c.fromArray(pose.forward).negate());
  camera.quaternion.setFromRotationMatrix(matrix).premultiply(turn.setFromRotationMatrix(matrix.extractRotation(earth.matrixWorld)));
}

export function flushOrbitDamping(camera: PerspectiveCamera, controls: { target: Vector3; enableDamping: boolean; update(): unknown }) {
  // Consume the orbit controller's residual damping without incorporating it into the captured image.
  const position = camera.position.clone(), rotation = camera.quaternion.clone(), target = controls.target.clone();
  const damping = controls.enableDamping;
  try {
    controls.enableDamping = false;
    controls.update();
  } finally {
    controls.enableDamping = damping;
    controls.target.copy(target);
    camera.position.copy(position);
    camera.quaternion.copy(rotation);
    camera.updateMatrixWorld();
  }
}

/** The ground camera's state and its controls. Screen places are given from the middle of the view, -1 to 1, y up. */
export class GroundCamera {
  view: GroundView = { lat: 0, lon: 0, distanceKm: TAKE_OVER_KM, heading: 0, tilt: 0, lean: 0 };
  /** The camera's height above the ellipsoid, km. */
  heightKm = TAKE_OVER_KM;
  /** Whether the camera stands at its floor, with the floor and the spacing under the camera, km. */
  atFloor = false;
  floorKm = 0;
  spacingKm = 0;
  /** The ground point a drag holds, in Earth's frame. */
  held: V3 | undefined;
  /** The orbit camera's up (the scene's north), in Earth's frame, as of the last placing. */
  private orbitUp: V3 = [0, 0, 1];
  private heldHeight: number | undefined;

  constructor(private readonly surface: (n: V3) => number, private readonly spacing: (latDeg: number, lonDeg: number) => number) {}

  /** Restores a saved body-fixed view after a workspace transition. */
  open(view: GroundView) {
    this.view = { ...view };
    this.settle();
  }

  /**
   * Takes the orbit camera's pose as it is: the target is the ground at the screen's middle. The orbit controls'
   * leftover motion is spent first, so nothing of it is waiting when they take back. False if the camera sees no ground.
   */
  takeOver(camera: PerspectiveCamera, earth: Object3D, controls?: { target: Vector3; enableDamping: boolean; update(): unknown }) {
    if (controls) flushOrbitDamping(camera, controls);
    const { position, forward, up } = bodyPose(camera, earth);
    const view = viewOf(position, forward, up, this.surface);
    if (!view) return false;
    this.view = view;
    this.heightKm = vertical(position).heightKm;
    return true;
  }

  /** Puts the camera where the view says, riding with the Earth as it is turned now. */
  place(camera: PerspectiveCamera, earth: Object3D) {
    inverse.copy(earth.matrixWorld).invert();
    this.orbitUp = a.copy(camera.up).transformDirection(inverse).toArray() as V3;
    this.settle();
    placePose(camera, earth, this.pose());
  }

  /** The camera in Earth's frame, pulled toward the orbit camera's direction from 600 km up. */
  pose(): Pose {
    const pose = poseOf(this.view, this.surface);
    this.heightKm = vertical(pose.position).heightKm;
    const k = Math.min(1, Math.max(0, (this.heightKm - BLEND_FROM_KM) / (TAKE_BACK_KM - BLEND_FROM_KM))), weight = k * k * (3 - 2 * k);
    if (weight === 0) return pose;
    // The orbit camera at this position: looking at Earth's centre, the scene's north up (three's own lookAt).
    orbit.setFromRotationMatrix(matrix.lookAt(a.fromArray(pose.position), origin, b.fromArray(this.orbitUp)));
    ground.setFromRotationMatrix(matrix.makeBasis(a.fromArray(pose.right), b.fromArray(pose.up), c.fromArray(pose.forward).negate()));
    ground.slerp(orbit, weight);
    return { ...pose, right: a.set(1, 0, 0).applyQuaternion(ground).toArray() as V3, up: a.set(0, 1, 0).applyQuaternion(ground).toArray() as V3,
      forward: a.set(0, 0, -1).applyQuaternion(ground).toArray() as V3 };
  }

  /** The wheel: the distance changes by one factor a notch. */
  zoom(deltaY: number) {
    this.view.distanceKm *= ZOOM_A_NOTCH ** (deltaY / 100);
    this.settle();
  }

  /** The other drag: across turns the heading, up and down tilts between straight down and 85 degrees. */
  turn(dxPixels: number, dyPixels: number) {
    this.view.heading -= dxPixels * TURN_DEG_A_PIXEL;
    this.view.tilt = Math.min(MAX_TILT, Math.max(0, this.view.tilt - dyPixels * TURN_DEG_A_PIXEL));
    this.view.lean *= 0.9; // what a take-over left eases out, unseen
    this.settle();
  }

  /** Starts a drag: holds the ground point under the pointer. False over the sky. */
  grab(x: number, y: number, tanHalfFov: number, aspect: number) {
    const pose = this.pose();
    this.heldHeight = undefined;
    this.held = hit(pose.position, rayOf(pose, x, y, tanHalfFov, aspect), this.surface)?.point;
    return this.held !== undefined;
  }

  /** An on-demand depth read supplies a point on the actual displaced mesh. Keep
   * its geodetic height throughout the gesture, even when node maxima differ. */
  grabPoint(point: V3) {
    this.held = point;
    this.heldHeight = vertical(point).heightKm;
  }

  /** Moves the target so that the held ground point is under the pointer again. */
  dragTo(x: number, y: number, tanHalfFov: number, aspect: number) {
    const height = this.heldHeight;
    const dragSurface = height === undefined ? this.surface : () => height;
    for (let i = 0; i < 8 && this.held; i++) {
      this.settle();
      const pose = this.pose(), under = hit(pose.position, rayOf(pose, x, y, tanHalfFov, aspect), dragSurface, height);
      if (!under) return; // the pointer is over the sky: the view stays
      // Turn the whole view about Earth's centre by the turn that carries the point now under the pointer onto the held one.
      const from = unit(under.point), to = unit(this.held), axis = cross(from, to), sine = Math.hypot(axis[0], axis[1], axis[2]);
      if (sine < 1e-13) return;
      turn.setFromAxisAngle(a.fromArray(axis).divideScalar(sine), Math.atan2(sine, dot(from, to)));
      const place = placeOf(vertical(b.fromArray(pose.target).applyQuaternion(turn).toArray() as V3).n), frame = localFrame(place.lat, place.lon);
      const up = c.fromArray(poseOf(this.view, this.surface).up).applyQuaternion(turn).toArray();
      this.view = { ...this.view, ...place, heading: Math.atan2(dot(up, frame.east), dot(up, frame.north)) / DEG };
    }
    this.settle();
  }

  /**
   * Slant range and clearance differ over a curved surface. Never return the last Newton
   * iterate here. At a change of sample spacing it can oscillate between two unsafe ranges.
   * Find a verified safe upper endpoint, then keep it throughout bisection.
   */
  private settle() {
    const check = (distanceKm: number) => {
      this.view.distanceKm = distanceKm;
      const eye = vertical(poseOf(this.view, this.surface).position), place = placeOf(eye.n);
      this.heightKm = eye.heightKm;
      this.spacingKm = this.spacing(place.lat, place.lon);
      this.floorKm = floorKm(this.spacingKm);
      const margin = this.heightKm - this.surface(eye.n) - this.floorKm;
      this.atFloor = margin < this.floorKm * 1e-3;
      return margin;
    };
    let low = this.view.distanceKm;
    const margin = check(low);
    if (margin >= -1e-9) return;
    let high = low + Math.max(1, -margin);
    while (check(high) < 0) high *= 2;
    for (let i = 0; i < 44 && high - low > 1e-10; ++i) {
      const mid = (low + high) / 2;
      if (check(mid) < 0) low = mid;
      else high = mid;
    }
    check(high);
    this.atFloor = true;
  }
}
