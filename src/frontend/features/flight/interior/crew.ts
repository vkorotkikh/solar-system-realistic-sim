import { Vector3 } from 'three';
import { GOLIATH, MIN_DECK_LOAD, type SuitPhysics } from './suitPhysics';

/** Solid from minZ (default floor) to maxZ (default ceiling). hx and hy are local half extents. */
export type Obstacle = { x: number; y: number; hx: number; hy: number; angle: number; minZ?: number; maxZ?: number };
type Terrace = {
  halfWidth: number; start: number; top: number; end: number;
  height: number; stairWidth: number; underside: number;
};
type Bounds = { ceiling?: number; radius?: number; terrace?: Terrace; boots?: boolean };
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
const DECK_LIMIT = 21.95;
const HULL_NORMALS = Array.from({ length: 8 }, (_, i) =>
  new Vector3(Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4), 0));
const WALK_SPEED = 2.5;
const RAIL_SPEED = 2;
const RAIL_ACCELERATION = 4;
// Standard-issue soles provide an estimated 500 N for a 100 kg crewmember.
// This is contact load per unit mass (m/s²), never an ambient gravity field.
const BOOT_LOAD = 5;
const JUMP_SPEED = 2.6;
const MAX_TRACTION = 10;
const MAX_STEP = 1 / 120;

/** Upright crew member. Position and the field callback use deck-local eye coordinates. */
export class Crew {
  readonly position: Vector3;
  readonly velocity = new Vector3();
  grounded = true;
  private jumpHeld = false;
  readonly obstacles: (Obstacle & { c: number; s: number })[];
  private readonly scratch = new Vector3();

  private readonly deckCeiling: number;
  // A ladder can lead to a separate pressure compartment above this deck.
  // Keep the same local z datum for physics, the camera and the colliders.
  landing?: { floor:number; ceiling:number };
  get ceiling() { return this.landing?.ceiling ?? this.deckCeiling; }
  private armor?: SuitPhysics;
  private crewBoots: boolean;
  get suit() { return this.armor; }
  get boots() { return this.armor?.boots ?? this.crewBoots; }
  get footroom() { return Math.max(0, this.position.z - this.floorEye(this.position.z)); }
  get eyeHeight() { return this.armor ? GOLIATH.eyeHeight : EYE_HEIGHT; }
  private get headClearance() { return this.armor ? GOLIATH.headClearance : HEAD_CLEARANCE; }
  private get radius() { return this.armor ? GOLIATH.radius : BODY_RADIUS; }
  private readonly deckRadius?: number;

  private readonly terrace?: Terrace & { stair: Obstacle; landing: Obstacle };

  constructor(obstacles: Obstacle[], sector = 0, bounds: Bounds = {}) {
    this.deckCeiling = bounds.ceiling ?? 3.34;
    this.deckRadius = bounds.radius;
    this.crewBoots = bounds.boots ?? false;
    const angle = sector * Math.PI / 4;
    this.position = new Vector3(4.8 * Math.cos(angle), 4.8 * Math.sin(angle), EYE_HEIGHT);
    // Use one layout for deck, cabin and hatch solids in the 120 Hz loop.
    // Retain any extra mission fields (door IDs, contact types) on the copy.
    this.obstacles = obstacles.map(({ x, y, hx, hy, angle, minZ, maxZ, ...extra }) => ({
      x, y, hx, hy, angle, minZ, maxZ, ...extra, c: Math.cos(angle), s: Math.sin(angle),
    }));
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

  private canStand(g: Vector3) {
    if (this.armor) return this.armor.canStand(g);
    return this.crewBoots ? g.z < BOOT_LOAD : g.z <= -MIN_DECK_LOAD;
  }

  private checkContact(field: Field) {
    this.grounded = this.footroom <= CONTACT_EPSILON && this.velocity.z <= 0
      && this.canStand(field(this.position, this.velocity));
  }

  // The suit's magnetic soles are independent of the crew member's boots.
  // Changing the switch while paused must not move either wearer.
  setBoots(enabled: boolean, field: Field) {
    if (this.armor) this.armor.boots = enabled;
    else this.crewBoots = enabled;
    this.checkContact(field);
  }

  // Preserve foot position and momentum when changing equipment. Resolve
  // any shoulder overlap immediately, including when simulation is paused.
  wear(suit: SuitPhysics | undefined, field: Field) {
    const feet = this.position.z - this.eyeHeight;
    if (suit !== this.armor) suit?.resetMotion();
    this.armor = suit;
    this.position.z = Math.min(feet + this.eyeHeight, this.ceiling - this.headClearance);
    if (suit) {
      this.floorEye(this.position.z);
      this.collide(this.position.z);
    }
    this.checkContact(field);
  }

  // Follow the tread noses as a continuous ramp. Its height here also
  // bounds the side and back of the stairs for anyone in the lower pit.
  private floorEye(eye: number): number {
    if (this.landing) return this.landing.floor + this.eyeHeight;
    const t = this.terrace;
    if (!t) return this.eyeHeight;
    const { x, y } = this.position;
    const progress = Math.max(0, Math.min(1, (y - t.start) / (t.top - t.start)));
    t.stair.maxZ = progress * t.height;
    // Match the footprint used by collide. Dropping before the cylinder
    // clears an edge would eject the wearer sideways by a full radius.
    const onStair = y < t.top && Math.abs(x) < t.stair.hx + this.radius;
    if (!onStair) {
      const dx = Math.max(0, Math.abs(x) - t.halfWidth);
      const dy = Math.max(0, t.top - y, y - t.end);
      if (dx*dx + dy*dy >= this.radius ** 2) return this.eyeHeight;
    }
    // One substep covers at most half a body radius. Allow the next
    // tread but never snap someone beneath the slab up to the landing.
    const level = this.eyeHeight + (onStair ? t.stair.maxZ : t.height);
    return level <= eye + BODY_RADIUS ? level : this.eyeHeight;
  }

  // Cut the upward jets at a lintel as well as at the deckhead.
  private headroom(limit: number) {
    const { position: p, radius, headClearance } = this;
    for (const o of this.obstacles) {
      if (!o.minZ || o.minZ < p.z + headClearance - CONTACT_EPSILON) continue;
      const dx = p.x - o.x, dy = p.y - o.y;
      const x = Math.max(0, Math.abs(dx * o.c + dy * o.s) - o.hx);
      const y = Math.max(0, Math.abs(dy * o.c - dx * o.s) - o.hy);
      if (x*x + y*y < radius*radius) limit = Math.min(limit, o.minZ - headClearance);
    }
    return limit - p.z;
  }

  step(dt: number, input: Vector3, field: Field): void {
    const { position, velocity, scratch, suit } = this;
    const maxEyeHeight = this.ceiling - this.headClearance;
    // Limit each displacement to half a body radius, even after a sudden turn.
    // Bound catch-up work if the browser has been suspended.
    for (let i = 0; dt > 1e-8 && i < 1200; i++) {
      const previousZ = position.z;
      const g = field(position, velocity);
      const floating = g.z > -MIN_DECK_LOAD;
      const floor = this.floorEye(previousZ);
      const onFloor = previousZ <= floor + CONTACT_EPSILON && velocity.z <= 0;
      // In free fall a deliberate pull up releases the soles. Under load
      // the same control initiates a ballistic jump once per press.
      let walking = !suit && onFloor && this.canStand(g) && !(floating && input.z > 0);
      if (walking && input.z > 0 && !this.jumpHeld) velocity.z = JUMP_SPEED;
      this.jumpHeld = input.z > 0;

      const headroom = suit && (input.z > 0 || suit.jumpRemaining > 0)
        ? this.headroom(maxEyeHeight) : maxEyeHeight - previousZ;
      const previousVz = velocity.z;
      const maxSpeed = velocity.length() + (g.length() + (suit ? GOLIATH.maxAcceleration : MAX_TRACTION)) * MAX_STEP;
      // End a jump pulse exactly before advancing the unpowered arc.
      const h = Math.min(dt, MAX_STEP, suit?.jumpRemaining || Infinity, .5 * BODY_RADIUS / maxSpeed);
      dt -= h;

      // Sample at mid-step since Coriolis acceleration depends on velocity.
      position.addScaledVector(velocity, h / 2);
      const a = field(position, scratch.copy(velocity).addScaledVector(g, h / 2));
      velocity.addScaledVector(a, h);
      if (suit) {
        walking = suit.step(h, input, a, velocity, onFloor, headroom, previousZ - floor);
      } else if (walking) {
        // Magnetic pull contributes to the normal load only on contact.
        // Once overloaded the crew member can still slide or lift clear.
        const load = (this.crewBoots ? BOOT_LOAD : 0) - a.z;
        if (this.crewBoots && load > 0 && previousVz <= 0) velocity.z = 0;
        const traction = Math.min(MAX_TRACTION, Math.max(0, load));
        scratch.copy(input).setZ(0).clampLength(0, 1).multiplyScalar(WALK_SPEED);
        velocity.add(scratch.sub(velocity).setZ(0).clampLength(0, traction * h));
      } else if (floating) {
        // With boots armed, use the handrails to return to the local deck
        // after releasing Up or re-arming in free fall. Brake on approach.
        // Released crew coast freely until they command another pull.
        scratch.copy(input);
        if (this.crewBoots && !input.z && Math.abs(a.z) < MIN_DECK_LOAD) {
          const gap = Math.max(0, previousZ - floor);
          scratch.z = -Math.min(1, Math.sqrt(2 * RAIL_ACCELERATION * gap) / RAIL_SPEED);
        }
        if (scratch.lengthSq()) {
          scratch.clampLength(0, 1).multiplyScalar(RAIL_SPEED);
          velocity.add(scratch.sub(velocity).clampLength(0, RAIL_ACCELERATION * h));
        }
      }
      position.addScaledVector(velocity, h / 2);

      const nextFloor = this.floorEye(previousZ);
      // Keep feet on a descending tread, but let jumps and freefall coast.
      const descending = walking && velocity.z <= 0 && floor > nextFloor && floor - nextFloor <= BODY_RADIUS;
      this.grounded = this.canStand(a) && (position.z <= nextFloor || descending);
      if (position.z <= nextFloor || descending) {
        if (suit && !onFloor && velocity.z < 0) {
          // Interpolate to the actual surface along this substep's parabola.
          // Later grounded steps may run before the suit gets rendered.
          const az = (velocity.z - previousVz) / h;
          const drop = Math.max(0, previousZ - nextFloor);
          suit.touchDown(Math.sqrt(Math.max(0, previousVz ** 2 - 2 * az * drop)));
        }
        position.z = nextFloor;
        velocity.z = Math.max(0, velocity.z);
      } else if (position.z >= maxEyeHeight) {
        position.z = maxEyeHeight;
        velocity.z = Math.min(0, velocity.z);
      }
      this.collide(previousZ);
      // Sliding against a rail can change progress along the ramp. Re-seat
      // the feet at the resolved position before the next substep, without
      // snapping across a drop larger than a single tread.
      if (this.terrace && this.grounded) {
        const support = this.floorEye(position.z);
        if (position.z - support <= BODY_RADIUS) position.z = support;
        else this.grounded = false;
      }
    }
  }

  private collide(previousZ: number) {
    const { position: p, terrace: t, radius, eyeHeight, headClearance } = this;
    // Recheck corners where one contact can push us into another.
    for (let pass = 0; pass < 3; pass++) {
      let contact = false;
      for (const o of this.obstacles) {
        if (o.maxZ !== undefined && p.z >= o.maxZ + eyeHeight - CONTACT_EPSILON) continue;
        const clearance = (o.minZ ?? 0) - headClearance;
        if (p.z <= clearance + CONTACT_EPSILON) continue;
        const dx = p.x - o.x, dy = p.y - o.y;
        const x = dx * o.c + dy * o.s, y = dy * o.c - dx * o.s;
        if (Math.abs(x) >= o.hx + radius || Math.abs(y) >= o.hy + radius) continue;
        // The body overlaps the lip just before the feet reach the last tread.
        if (o === t?.landing && p.y < t.top && Math.abs(p.x) < t.stair.hx + radius) continue;

        // Closest point on the oriented box in its own coordinates.
        const nx = x - Math.max(-o.hx, Math.min(o.hx, x));
        const ny = y - Math.max(-o.hy, Math.min(o.hy, y));
        const d = Math.hypot(nx, ny);
        if (d >= radius) continue;
        // Rising from below hits the underside. Arriving too high hits the side.
        if (previousZ <= clearance + CONTACT_EPSILON) {
          p.z = clearance;
          this.velocity.z = Math.min(0, this.velocity.z);
          continue;
        }
        if (d > 0) {
          this.push((nx * o.c - ny * o.s) / d, (nx * o.s + ny * o.c) / d, radius - d);
        } else {
          // Recover an overlapping spawn through the nearest face.
          const tx = o.hx - Math.abs(x), ty = o.hy - Math.abs(y);
          const sign = Math.sign(tx < ty ? x : y) || 1;
          if (tx < ty) this.push(o.c * sign, o.s * sign, radius + tx);
          else this.push(-o.s * sign, o.c * sign, radius + ty);
        }
        contact = true;
      }
      if (this.deckRadius === undefined) {
        // The backup boundary follows the eight flats, including the corner aisles.
        for (const normal of HULL_NORMALS) {
          const overlap = p.dot(normal) - (DECK_LIMIT - radius);
          if (overlap > 0) {
            this.push(-normal.x, -normal.y, overlap);
            contact = true;
          }
        }
      } else {
        const r = Math.hypot(p.x, p.y);
        if (r > this.deckRadius - radius) {
          this.push(-p.x / r, -p.y / r, r - (this.deckRadius - radius));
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
