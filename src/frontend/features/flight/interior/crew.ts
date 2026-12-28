import { Vector3 } from 'three';

/** Solid from minZ (default floor) to maxZ (default ceiling). hx and hy are local half extents. */
export type Obstacle = { x: number; y: number; hx: number; hy: number; angle: number; minZ?: number; maxZ?: number };
type Terrace = {
  halfWidth: number; start: number; top: number; end: number;
  height: number; stairWidth: number; underside: number;
};
type Bounds = { ceiling?: number; radius?: number; terrace?: Terrace };
type Field = (position: Vector3, velocity: Vector3) => Vector3;

/**
 * Apparent acceleration in ship axes (SI). Position is relative to the ship's
 * COM and accel is its non-gravitational acceleration. Shared orbital free
 * fall cancels. The rotating terms are -α×r - ω×(ω×r + 2v).
 */
export function apparentGravity(
  position: Vector3, velocity: Vector3, accel: Vector3, omega: Vector3, alpha: Vector3,
): Vector3 {
  const a = new Vector3().crossVectors(position, alpha).sub(accel);
  const rotation = new Vector3().crossVectors(omega, position);
  return a.add(rotation.addScaledVector(velocity, 2).cross(omega));
}

const EYE_HEIGHT = 1.65;
const HEAD_CLEARANCE = .2;
const CONTACT_EPSILON = 1e-9;
const BODY_RADIUS = .25;
const DECK_LIMIT = 21.95 - BODY_RADIUS;
const HULL_NORMALS = Array.from({ length: 8 }, (_, i) =>
  new Vector3(Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4), 0));
const WALK_SPEED = 2.5;
const RAIL_SPEED = 2;
const JUMP_SPEED = 2.6;
const MIN_DECK_LOAD = .5; // Use handrails below this normal acceleration (m/s²).
const MAX_TRACTION = 10;
const MAX_STEP = 1 / 120;

/** Upright crew member. Position and the field callback use deck-local eye coordinates. */
export class Crew {
  readonly position: Vector3;
  readonly velocity = new Vector3();
  grounded = true;
  private jumpHeld = false;
  private readonly obstacles: (Obstacle & { c: number; s: number })[];
  private readonly scratch = new Vector3();

  private readonly maxEyeHeight: number;
  private readonly deckRadius?: number;

  private readonly terrace?: Terrace & { stair: Obstacle; landing: Obstacle };

  constructor(obstacles: Obstacle[], sector = 0, bounds: Bounds = {}) {
    this.maxEyeHeight = (bounds.ceiling ?? 3.34) - HEAD_CLEARANCE;
    if (bounds.radius !== undefined) this.deckRadius = bounds.radius - BODY_RADIUS;
    const angle = sector * Math.PI / 4;
    this.position = new Vector3(4.8 * Math.cos(angle), 4.8 * Math.sin(angle), EYE_HEIGHT);
    this.obstacles = obstacles.map(o => ({ ...o, c: Math.cos(o.angle), s: Math.sin(o.angle) }));
    const t = bounds.terrace;
    if (t) {
      const span = (hx: number, a: number, b: number, minZ: number) => ({
        x: 0, y: (a + b) / 2, hx, hy: (b - a) / 2, angle: 0, c: 1, s: 0, minZ, maxZ: t.height,
      });
      const stair = span(t.stairWidth / 2, t.start, t.top, 0);
      const landing = span(t.halfWidth, t.top, t.end, t.underside);
      this.terrace = { ...t, stair, landing };
      this.obstacles.push(stair, landing);
    }
  }

  // Follow the tread noses as a continuous ramp. Its height here also
  // bounds the side and back of the stairs for anyone in the lower pit.
  private floorEye(eye: number): number {
    const t = this.terrace;
    if (!t) return EYE_HEIGHT;
    const { x, y } = this.position;
    const progress = Math.max(0, Math.min(1, (y - t.start) / (t.top - t.start)));
    t.stair.maxZ = progress * t.height;
    const width = y < t.top ? t.stair.hx : t.halfWidth;
    if (Math.abs(x) > width || y < t.start || y > t.end) return EYE_HEIGHT;
    const level = EYE_HEIGHT + t.stair.maxZ;
    // One substep covers at most half a body radius. Allow the next
    // tread but never snap someone beneath the slab up to the landing.
    return level <= eye + BODY_RADIUS ? level : EYE_HEIGHT;
  }

  step(dt: number, input: Vector3, field: Field): void {
    const { position, velocity, scratch } = this;
    // Limit each displacement to half a body radius, even after a sudden turn.
    // Bound catch-up work if the browser has been suspended.
    for (let i = 0; dt > 1e-8 && i < 1200; i++) {
      const previousZ = position.z;
      const g = field(position, velocity);
      const floating = g.z > -MIN_DECK_LOAD;
      const floor = this.floorEye(previousZ);
      const walking = !floating && position.z <= floor && velocity.z <= 0;
      if (walking && input.z > 0 && !this.jumpHeld) velocity.z = JUMP_SPEED;
      this.jumpHeld = input.z > 0;

      const maxSpeed = velocity.length() + (g.length() + MAX_TRACTION) * MAX_STEP;
      const h = Math.min(dt, MAX_STEP, .5 * BODY_RADIUS / maxSpeed);
      dt -= h;

      // Sample at mid-step since Coriolis acceleration depends on velocity.
      position.addScaledVector(velocity, h / 2);
      const a = field(position, scratch.copy(velocity).addScaledVector(g, h / 2));
      velocity.addScaledVector(a, h);
      if (walking) {
        // Available traction follows the load on the deck. A hard lateral
        // manoeuvre can overcome it and cause sliding.
        const traction = Math.min(MAX_TRACTION, Math.max(0, -a.z));
        scratch.copy(input).setZ(0).clampLength(0, 1).multiplyScalar(WALK_SPEED);
        velocity.add(scratch.sub(velocity).setZ(0).clampLength(0, traction * h));
      } else if (floating && input.lengthSq()) {
        // Pull along the handrails while commanding motion. Coast on release.
        scratch.copy(input).clampLength(0, 1).multiplyScalar(RAIL_SPEED);
        velocity.add(scratch.sub(velocity).clampLength(0, 4 * h));
      }
      position.addScaledVector(velocity, h / 2);

      const nextFloor = this.floorEye(previousZ);
      // Keep feet on a descending tread, but let jumps and freefall coast.
      const descending = walking && velocity.z <= 0 && floor > nextFloor && floor - nextFloor <= BODY_RADIUS;
      this.grounded = !floating && (position.z <= nextFloor || descending);
      if (position.z <= nextFloor || descending) {
        position.z = nextFloor;
        velocity.z = Math.max(0, velocity.z);
      } else if (position.z >= this.maxEyeHeight) {
        position.z = this.maxEyeHeight;
        velocity.z = Math.min(0, velocity.z);
      }
      this.collide(previousZ);
    }
  }

  private collide(previousZ: number) {
    const p = this.position, t = this.terrace;
    // Recheck corners where one contact can push us into another.
    for (let pass = 0; pass < 3; pass++) {
      let contact = false;
      for (const o of this.obstacles) {
        if (o.maxZ !== undefined && p.z >= o.maxZ + EYE_HEIGHT - CONTACT_EPSILON) continue;
        const clearance = (o.minZ ?? 0) - HEAD_CLEARANCE;
        if (p.z <= clearance + CONTACT_EPSILON) continue;
        const dx = p.x - o.x, dy = p.y - o.y;
        const x = dx * o.c + dy * o.s, y = dy * o.c - dx * o.s;
        if (Math.abs(x) >= o.hx + BODY_RADIUS || Math.abs(y) >= o.hy + BODY_RADIUS) continue;
        // The body overlaps the lip just before the feet reach the last tread.
        if (o === t?.landing && p.y < t.top && Math.abs(p.x) <= t.stair.hx) continue;

        // Closest point on the oriented box in its own coordinates.
        const nx = x - Math.max(-o.hx, Math.min(o.hx, x));
        const ny = y - Math.max(-o.hy, Math.min(o.hy, y));
        const d = Math.hypot(nx, ny);
        if (d >= BODY_RADIUS) continue;
        // Rising from below hits the underside. Arriving too high hits the side.
        if (previousZ <= clearance + CONTACT_EPSILON) {
          p.z = clearance;
          this.velocity.z = Math.min(0, this.velocity.z);
          continue;
        }
        if (d > 0) {
          this.push((nx * o.c - ny * o.s) / d, (nx * o.s + ny * o.c) / d, BODY_RADIUS - d);
        } else {
          // Recover an overlapping spawn through the nearest face.
          const tx = o.hx - Math.abs(x), ty = o.hy - Math.abs(y);
          const sign = Math.sign(tx < ty ? x : y) || 1;
          if (tx < ty) this.push(o.c * sign, o.s * sign, BODY_RADIUS + tx);
          else this.push(-o.s * sign, o.c * sign, BODY_RADIUS + ty);
        }
        contact = true;
      }
      if (this.deckRadius === undefined) {
        // The backup boundary follows the eight flats, including the corner aisles.
        for (const normal of HULL_NORMALS) {
          const overlap = p.dot(normal) - DECK_LIMIT;
          if (overlap > 0) {
            this.push(-normal.x, -normal.y, overlap);
            contact = true;
          }
        }
      } else {
        const r = Math.hypot(p.x, p.y);
        if (r > this.deckRadius) {
          this.push(-p.x / r, -p.y / r, r - this.deckRadius);
          contact = true;
        }
      }
      if (!contact) break;
    }
  }

  // Inelastic contact removes only inward normal speed, preserving wall slides.
  private push(nx: number, ny: number, distance: number) {
    this.position.x += distance * nx;
    this.position.y += distance * ny;
    const inward = Math.min(0, this.velocity.x * nx + this.velocity.y * ny);
    this.velocity.x -= inward * nx;
    this.velocity.y -= inward * ny;
  }
}
