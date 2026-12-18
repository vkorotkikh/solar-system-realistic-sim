// Free flight uses the rotating Earth frame in km. The host sets the clearance policy.
import type { Object3D, PerspectiveCamera } from 'three';
import { along, bodyPose, cross, dot, localFrame, placeOf, placePose, unit, vertical, type V3 } from './groundCamera';
import { surfacePoint } from './terrain/shape';

/** Degrees and km. Height is above the ellipsoid; heading is clockwise from north; pitch is up from level, -90 to 90. */
export interface FreeView { lat: number; lon: number; heightKm: number; heading: number; pitch: number; roll: number }

/** The free camera stays this far above the drawn surface: the highest ground of the 25 km node below, blended with its neighbours'. */
export const CLEARANCE_KM = 0.1;
export const MAX_PITCH = 90;
const MIN_SPEED_KM_S = 0.2; // the speed is the height over the surface a second, and at least this
const FAST = 4; // with Shift
const WHEEL_SHARE = 0.2; // of the height over the surface, a notch
const LOOK_DEG_A_PIXEL = 0.15;
const ROLL_KEPT = 0.8; // of a take-over's roll, at each look
const MAX_HEIGHT_KM = 185_000; // Flight can take over an orbital view at up to 30 Earth radii.
const DEG = Math.PI / 180;

/** The camera of a free view, in Earth's frame. */
export function freePose(view: FreeView): { position: V3; forward: V3; up: V3; right: V3 } {
  const { east, north, up: vertical } = localFrame(view.lat, view.lon);
  const heading = view.heading * DEG, pitch = view.pitch * DEG, roll = view.roll * DEG;
  const level = along(north, Math.cos(heading), east, Math.sin(heading)), side = along(east, Math.cos(heading), north, -Math.sin(heading));
  const forward = along(level, Math.cos(pitch), vertical, Math.sin(pitch));
  const up = along(along(level, -Math.sin(pitch), vertical, Math.cos(pitch)), Math.cos(roll), side, Math.sin(roll));
  return { position: surfacePoint(vertical, view.heightKm) as V3, forward, up, right: cross(forward, up) };
}

/** The free view of a camera: the inverse of `freePose`. Looking straight up or down the heading is 0 and the roll holds the turn. */
export function freeViewOf(position: V3, forward: V3, up: V3): FreeView {
  const here = vertical(position), { lat, lon } = placeOf(here.n), frame = localFrame(lat, lon);
  const e = dot(forward, frame.east), n = dot(forward, frame.north), heading = Math.atan2(e, n), pitch = Math.atan2(dot(forward, frame.up), Math.hypot(e, n));
  const level = along(frame.north, Math.cos(heading), frame.east, Math.sin(heading)), side = along(frame.east, Math.cos(heading), frame.north, -Math.sin(heading));
  const flat = along(level, -Math.sin(pitch), frame.up, Math.cos(pitch)); // the screen's up with no roll
  return { lat, lon, heightKm: here.heightKm, heading: heading / DEG, pitch: pitch / DEG, roll: Math.atan2(dot(up, side), dot(up, flat)) / DEG };
}

/** Turns `v` about the unit `axis` by `angle`. */
function turned(v: V3, axis: V3, angle: number): V3 {
  const c = Math.cos(angle), s = Math.sin(angle), k = dot(axis, v) * (1 - c), x = cross(axis, v);
  return [v[0] * c + x[0] * s + axis[0] * k, v[1] * c + x[1] * s + axis[1] * k, v[2] * c + x[2] * s + axis[2] * k];
}

/** The free camera's state and its controls. */
export class FreeCamera {
  view: FreeView = { lat: 0, lon: 0, heightKm: 1000, heading: 0, pitch: -90, roll: 0 };
  /** The camera's height over the drawn surface, whether it stands at the stop, and the spacing of the data under it, km. */
  aboveKm = 1000;
  atStop = false;
  spacingKm = Infinity;

  constructor(
    private readonly surface: (n: V3) => number,
    private readonly spacing: (latDeg: number, lonDeg: number) => number,
    private readonly floor: (spacingKm: number) => number,
  ) {}

  /** Restores a saved body-fixed view after a workspace transition. */
  open(view: FreeView) {
    this.view = { ...view };
    this.settle();
  }

  /** Takes the page camera's pose as it is, from either of the other cameras. */
  take(camera: PerspectiveCamera, earth: Object3D) {
    const { position, forward, up } = bodyPose(camera, earth);
    this.view = freeViewOf(position, forward, up);
    this.settle();
  }

  /** Puts the camera where the view says, riding with the Earth as it is turned now. */
  place(camera: PerspectiveCamera, earth: Object3D) {
    this.settle();
    placePose(camera, earth, freePose(this.view));
  }

  /** The keys: -1 to 1 along the view, to the right, and up, for this many seconds. */
  move(forward: number, sideways: number, up: number, seconds: number, fast: boolean) {
    const km = Math.max(MIN_SPEED_KM_S, this.aboveKm) * (fast ? FAST : 1) * seconds;
    this.advance(km * forward, km * sideways, km * up);
  }

  /** The wheel: along the view, forward when it turns away from the user. */
  fly(deltaY: number) {
    this.advance((-deltaY / 100) * WHEEL_SHARE * Math.max(MIN_SPEED_KM_S, this.aboveKm), 0, 0);
  }

  /** A drag: the view turns the way the pointer moves. */
  look(dxPixels: number, dyPixels: number) {
    const v = this.view;
    v.heading += dxPixels * LOOK_DEG_A_PIXEL;
    v.pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, v.pitch - dyPixels * LOOK_DEG_A_PIXEL));
    // What a take-over left as roll goes a fifth a look. Looking nearly straight down or up it is a turn of the
    // heading by another name (the orbit camera's north is not the ground's), so it moves there and the picture
    // stays; otherwise it is a fraction of a degree and eases out.
    const share = v.roll * (1 - ROLL_KEPT);
    if (Math.abs(v.pitch) > 80) v.heading += v.pitch < 0 ? share : -share;
    v.roll -= share;
    this.settle();
  }

  /** Moves the camera these km along its view, to its right, and up. Level flight follows the ground round and keeps its height. */
  private advance(ahead: number, right: number, up: number) {
    const v = this.view, pitch = v.pitch * DEG, heading = v.heading * DEG, onGround = ahead * Math.cos(pitch), far = Math.hypot(onGround, right);
    if (far > 0) {
      const frame = localFrame(v.lat, v.lon);
      const level = along(frame.north, Math.cos(heading), frame.east, Math.sin(heading)), side = along(frame.east, Math.cos(heading), frame.north, -Math.sin(heading));
      const way = unit(along(level, onGround, side, right)), axis = cross(frame.up, way), from = surfacePoint(frame.up, v.heightKm);
      const angle = far / Math.hypot(from[0], from[1], from[2]);
      const place = placeOf(turned(frame.up, axis, angle)), there = localFrame(place.lat, place.lon), carried = turned(level, axis, angle);
      v.lat = place.lat; v.lon = place.lon;
      v.heading = Math.atan2(dot(carried, there.east), dot(carried, there.north)) / DEG;
    }
    v.heightKm = Math.min(MAX_HEIGHT_KM, v.heightKm + ahead * Math.sin(pitch) + up);
    this.settle();
  }

  /** Holds the camera at the stop if it is under it, and reads what is under it. */
  private settle() {
    const v = this.view, here = localFrame(v.lat, v.lon).up, ground = this.surface(here);
    this.spacingKm = this.spacing(v.lat, v.lon);
    const floor = this.floor(this.spacingKm);
    v.heightKm = Math.max(v.heightKm, ground + floor);
    this.aboveKm = v.heightKm - ground;
    this.atStop = this.aboveKm <= floor + 1e-9;
  }
}
