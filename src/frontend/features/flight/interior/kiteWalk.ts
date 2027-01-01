import { MathUtils } from 'three';
import { floorZ, levels } from './cutter';
import { AIRLOCK } from './kiteSection';
import { sampleCrewWash, type CyclePose } from './kiteCycle';
import { wash } from './kiteHatches';
import { stair } from './kiteStairs';

export const pilotX = 0;

const aisleY = -1.4, pilotLandingY = 1.54;
const pace = 2, stairPace = 2.5;
const last = levels.length - 1;
const validDeck = (index: number) => Number.isInteger(index) && index >= 0 && index <= last;
const landingZ = (index: number) => floorZ(last - index);

// Rectangles mark where the centre of a 47 cm body can stand. Overlap the
// ends of the cross aisles with the spaces between individual fittings.
type Lane = [left: number, right: number, back: number, front: number];
const centre = (halfWidth: number, front: number, back = -1.8): Lane => [-halfWidth, halfWidth, back, front];
const lanes: Lane[][] = [
  // D01. Step clear of the rail returns before passing the pilot chair.
  [[-.13, .13, pilotLandingY, 1.91], [-1.24, 1.24, 1.84, 1.91],
    [-1.24, -.98, 1.84, 3.16], [.98, 1.24, 1.84, 3.16]],
  [
    // D02. Cross between the stairs and ladder, under the upper treads in
    // front of the plot, or behind it. The outer lanes pass all four seats.
    centre(1.24, -.88), [-1.24, 1.24, 1.12, 1.59], [-1.24, 1.24, 2.92, 3.43],
    [-1.24, -.77, -1.8, 1.59], [.77, 1.24, -1.8, 1.59],
    [-1.24, -1.03, -1.8, 3.43], [1.03, 1.24, -1.8, 3.43],
  ],
  // D03. Cross behind the racks, then narrow through the open inner door.
  [[-3.72, 3.72, -1.7, -1.38], centre(1.1, .6), centre(.96, AIRLOCK.outerY - .51)],
  // D04. Pass the head of the couch to port and reach the lab to starboard.
  [centre(4.2, -.30), centre(4.6, -.30, -1.1), centre(1, 1.57),
    [-4.6, -4.22, -1.1, .87], [3.24, 4.6, -1.1, .34]],
  // D05. The recessed galley leaves a continuous work aisle to the fridge.
  [centre(4.62, -.14), [-.7, 4.62, -1.8, .6], [-.7, .56, -1.8, 1.5]],
  // D06. Step between the desk chairs or approach either bunk at its foot.
  [centre(4.58, .11), centre(2.12, .34), centre(.84, .8), centre(.49, 1.57),
    [-2.12, -1.92, -1.8, .8], [1.92, 2.12, -1.8, .8]],
  // D07. The bench and both sets of bunk steps face the same open floor.
  [centre(4.58, .11), centre(2.1, .85)],
  // D08. The port passage continues behind the handling equipment.
  [centre(4.48, .11), centre(1.67, .4), [-1.67, -.7, -1.8, 1.5]],
  // D09. The aft corners taper inboard beside the pumps and workbench.
  [centre(4.36, 0), centre(4.6, 0, -1.2), centre(1.62, 1.28)],
  // D10. Follow the freight track around the last knee to the hatch sleeve.
  [centre(4.36, -.24), centre(4.66, -.24, -1.2), centre(1.62, 1.28), centre(.55, 1.56),
    [-1.62, 4.36, -1.8, .55], [-1.62, 4.66, -1.2, .55], [4.36, 4.96, 0, .55]],
];

// Carry a long step across overlapping rectangles. Stop at the first gap,
// even when a second open space lies on the far side of an obstruction.
function advance(deck: number, axis: 0 | 2, start: number, across: number, delta: number) {
  if (!Number.isFinite(delta)) return start;
  const target = start + delta, cross = 2 - axis;
  let position = start;
  while (position !== target) {
    const previous = position;
    for (const lane of lanes[deck]) {
      if (across < lane[cross] || across > lane[cross + 1]) continue;
      if (position < lane[axis] || position > lane[axis + 1]) continue;
      position = MathUtils.clamp(target, lane[axis], lane[axis + 1]);
    }
    if (position === previous) break;
  }
  return position;
}

type Route = 'stairs' | 'ladder';
type Stop = [x: number, y: number, deck: number];
type Trip = { via: Route; target: number; path: Stop[]; elapsed: number };

// Each flight rises to starboard. Return along the aisle between flights,
// keeping the climber 30 cm behind the tread centres on the incline.
function flight(lower: number): Stop[] {
  const upper = lower - 1;
  return [
    [-1.16, aisleY, lower], [-1.16, stair.y, lower],
    [stair.foot - .30, stair.y, lower], [stair.lip - .30, stair.y, upper],
    [1.12, stair.y, upper], [1.12, aisleY, upper],
  ];
}

function stairs(from: number, target: number, x: number): Stop[] {
  const path: Stop[] = [[x, aisleY, from]];
  const direction = Math.sign(target - from);
  for (let deck = from; deck !== target; deck += direction) {
    path.push(...(direction < 0 ? flight(deck) : flight(deck + 1).reverse()));
  }
  path.push([0, aisleY, target]);
  return path;
}

// The pilot ladder runs along Y with a 33 cm setback from its treads.
function ladder(from: number, y: number): Stop[] {
  const path: Stop[] = [[pilotX, -.25 - .33, 1], [pilotX, 1.15 - .33, 0]];
  if (from === 0) path.reverse();
  return [[pilotX, y, from], ...path, [pilotX, from === 0 ? aisleY : pilotLandingY, 1 - from]];
}

/** Feet in berth coordinates. The directory counts down from the nose, opposite +Z. */
export class KiteWalk {
  x = pilotX;
  y = aisleY;
  z: number;
  private trip: Trip | null = null;
  private washElapsed = 0;
  private washPose: CyclePose | null = null;

  constructor(public deck = 0) {
    if (!validDeck(deck)) throw new RangeError('Invalid starting deck for Kite');
    if (deck === 0) this.y = 1.6;
    this.z = landingZ(deck);
  }

  get moving() { return this.trip?.via ?? null; }
  get target() { return this.trip?.target ?? null; }
  get nearPilot() { return this.deck === 0 && this.nearPassage; }
  get nearLadder() { return this.deck <= 1 && this.nearPassage; }
  get nearStairs() { return this.deck >= 1 && this.nearPassage; }

  get inWashZone() {
    return this.deck === 2 && !this.trip && Math.abs(this.x) <= .60 && Math.abs(this.y - wash) <= .65;
  }

  get decon() { return this.washPose; }

  decontaminate() {
    if (!this.inWashZone || (this.washPose && !this.washPose.done)) return false;
    this.washElapsed = 0;
    this.washPose = sampleCrewWash(0);
    return true;
  }

  /** Fraction along the current incline, in the direction of travel. */
  get stairProgress() {
    if (this.trip?.via !== 'stairs') return null;
    const [from, to] = this.trip.path;
    if (from[2] === to[2]) return null;
    return (this.z - landingZ(from[2])) / (landingZ(to[2]) - landingZ(from[2]));
  }

  private get nearPassage() {
    return !this.trip && Math.abs(this.x - pilotX) <= .6 && (this.deck === 0 || this.y <= -.64);
  }

  private route(target: number): Route | null {
    if (!validDeck(target) || target === this.deck) return null;
    if (target >= 1 && this.nearStairs) return 'stairs';
    if (target <= 1 && this.nearLadder) return 'ladder';
    return null;
  }

  canTravel(target: number) { return this.route(target) !== null; }

  travel(target: number) {
    const via = this.route(target);
    if (!via) return false;
    const path = via === 'stairs' ? stairs(this.deck, target, this.x) : ladder(this.deck, this.y);
    path.unshift([this.x, this.y, this.deck]);
    this.trip = { via, target, path, elapsed: 0 };
    return true;
  }

  /** Heading zero faces +Y. Positive yaw turns to starboard. */
  update(dt: number, forward = 0, right = 0, yaw = 0) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // Stay on the marked grate until the inner door has fully reopened.
    if (this.washPose && !this.washPose.done) {
      this.washElapsed += dt;
      this.washPose = sampleCrewWash(this.washElapsed);
      return;
    }
    if (this.trip) return this.follow(this.trip, dt);
    if (!forward && !right) return;
    const step = dt * pace / Math.max(1, Math.hypot(forward, right));
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.x = advance(this.deck, 0, this.x, this.y, step * (forward * s + right * c));
    this.y = advance(this.deck, 2, this.y, this.x, step * (forward * c - right * s));
    if (!this.inWashZone) this.washPose = null;
  }

  private follow(trip: Trip, dt: number) {
    trip.elapsed += dt;
    // Consume whole segments first, including a zero-length alignment when
    // starting on the centreline. Carry unused time through every turn.
    while (trip.path.length > 1) {
      const [[x, y, deck], [nx, ny, next]] = trip.path;
      const z = landingZ(deck), nz = landingZ(next);
      const duration = Math.hypot(nx - x, ny - y, nz - z) / (trip.via === 'stairs' ? stairPace : pace);
      if (trip.elapsed < duration) {
        const t = MathUtils.smoothstep(trip.elapsed, 0, duration);
        this.x = x + (nx - x) * t;
        this.y = y + (ny - y) * t;
        this.z = z + (nz - z) * t;
        return;
      }
      trip.elapsed -= duration;
      trip.path.shift();
      // Show passing decks but only declare arrival once clear of the rails.
      if (next !== trip.target) this.deck = next;
    }
    [this.x, this.y, this.deck] = trip.path[0];
    this.z = landingZ(this.deck);
    this.trip = null;
  }
}
