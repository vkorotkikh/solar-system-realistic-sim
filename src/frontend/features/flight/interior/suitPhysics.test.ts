import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { J2000_JD } from '../../../../constants';
import { MarsFlight } from '../marsFlight';
import { scirocco } from '../vehicles';
import { Crew } from './crew';
import { GOLIATH, SuitPhysics } from './suitPhysics';

const idle = new Vector3();
const forward = new Vector3(1, 0, 0);
const up = new Vector3(0, 0, 1);
const down = new Vector3(0, 0, -1);
const coast = () => idle;
const burn = () => new Vector3(0, 0, -9.81);

function equipped() {
  const crew = new Crew([]);
  const suit = new SuitPhysics();
  crew.wear(suit, coast);
  return { crew, suit };
}

describe('Goliath deck contact', () => {
  it('accelerates and brakes the loaded mass within the leg force limit', () => {
    const { crew, suit } = equipped();
    expect(suit.massKg).toBe(250);
    const diagonal = new Vector3(1, 1, 0);
    crew.step(.1, diagonal, burn);
    const delta = GOLIATH.legForceN * .1 / suit.massKg;
    expect(crew.velocity.length()).toBeCloseTo(delta, 10);
    expect(crew.velocity.x).toBeCloseTo(crew.velocity.y);
    crew.step(.5, diagonal, burn);
    expect(crew.velocity.length()).toBeCloseTo(GOLIATH.walkSpeed);
    crew.step(.1, idle, burn);
    expect(crew.velocity.length()).toBeCloseTo(GOLIATH.walkSpeed - delta);
    crew.step(.5, idle, burn);
    expect(crew.velocity.length()).toBeCloseTo(0);
    expect(suit.fuelKg).toBe(GOLIATH.fuelKg);
  });

  it('gets traction in free fall from the soles and loses contact above their pull rating', () => {
    const { crew, suit } = equipped();
    const pull = GOLIATH.adhesionN / suit.massKg;
    crew.step(.1, forward, coast);
    expect(crew.velocity.x).toBeCloseTo(pull * GOLIATH.friction * .1);
    crew.step(.2, idle, () => new Vector3(0, 0, pull - 1));
    expect(crew.grounded).toBe(true);
    expect(crew.position.z).toBe(GOLIATH.eyeHeight);
    crew.step(.2, idle, () => new Vector3(0, 0, pull + 1));
    expect(crew.grounded).toBe(false);
    expect(crew.velocity.z).toBeGreaterThan(0);
    const speed = crew.velocity.clone();
    crew.step(.2, idle, coast);
    expect(crew.velocity).toEqual(speed);
    expect(suit.fuelKg).toBe(GOLIATH.fuelKg);
  });

  it('uses jets with boots off even when orbital tides pull lightly toward the floor', () => {
    const { crew, suit } = equipped();
    suit.boots = false;
    crew.step(.1, forward, () => new Vector3(0, 0, -1e-4));
    expect(crew.grounded).toBe(false);
    expect(crew.velocity.x).toBeGreaterThan(1);
    expect(suit.boosting).toBe(true);
    expect(suit.fuelKg).toBeLessThan(GOLIATH.fuelKg);
  });

  it('slides in a lateral manoeuvre when deck load alone provides too little friction', () => {
    const { crew, suit } = equipped();
    suit.boots = false;
    crew.step(.5, idle, () => new Vector3(3, 0, -1));
    expect(crew.velocity.x).toBeCloseTo((3 - GOLIATH.friction) * .5, 10);
    expect(crew.grounded).toBe(true);
    crew.step(.5, idle, coast);
    expect(crew.grounded).toBe(false);
    expect(crew.velocity.x).toBeCloseTo((3 - GOLIATH.friction) * .5, 10);
  });
});

describe('Goliath sprint and slide', () => {
  const mph = .44704;

  it.each([30, 60, 144])('ramps from an 8 mph target to 12 mph over 3.5 s at %d Hz', hz => {
    const { crew, suit } = equipped();
    crew.position.x = -10;
    const diagonal = new Vector3(1, 1, 0);
    for (let frame = 1; frame <= hz * 4; frame++) {
      suit.stride(true, false);
      crew.step(1/hz, diagonal, burn);
      const t = frame / hz;
      const target = (8 + 4 * Math.min(t / 3.5, 1)) * mph;
      const attainable = GOLIATH.legForceN / suit.massKg * t;
      expect(crew.velocity.length()).toBeCloseTo(Math.min(target, attainable), 8);
    }
    expect(suit.sprint).toBeCloseTo(1);
    expect(suit.fuelKg).toBe(GOLIATH.fuelKg);
    suit.stride(false, false);
    crew.step(.6, diagonal, burn);
    expect(suit.sprint).toBe(0);
    expect(crew.velocity.length()).toBeCloseTo(GOLIATH.walkSpeed);
    suit.stride(true, false);
    crew.step(.4, diagonal, burn);
    expect(crew.velocity.length()).toBeCloseTo((8 + 4 * .4 / 3.5) * mph);
  });

  it('slides along the actual run-up even when turning, then returns control to the crouched walk', () => {
    const { crew, suit } = equipped();
    suit.stride(true, false);
    crew.step(1.5, forward, burn);
    const start = crew.position.x, speed = crew.velocity.x;
    const sideways = new Vector3(0, .86 / GOLIATH.walkSpeed, 0);
    suit.stride(false, true);
    crew.step(.2, sideways, burn);
    expect(suit.sprint).toBe(0);
    expect(suit.slide).toBe(1);
    expect(crew.velocity.x).toBeLessThan(speed);
    expect(crew.velocity.x).toBeGreaterThan(speed - GOLIATH.legForceN / suit.massKg * .2);
    expect(crew.velocity.y).toBe(0);
    suit.stride(false, true);
    crew.step(1.3, sideways, burn);
    expect(crew.position.x - start).toBeGreaterThan(2);
    expect(suit.slide).toBe(0);
    expect(crew.velocity.x).toBeCloseTo(0);
    expect(crew.velocity.y).toBeCloseTo(.86);
    expect(suit.fuelKg).toBe(GOLIATH.fuelKg);
  });

  it('keeps the collision radius on a slide and loses the slide on impact', () => {
    const wall = { x: 4, y: 0, angle: 0, hx: .02, hy: 2 };
    const crew = new Crew([wall]);
    crew.position.x = 0;
    const suit = new SuitPhysics();
    crew.wear(suit, burn);
    suit.stride(true, false);
    crew.step(1, forward, burn);
    suit.stride(false, true);
    crew.step(.1, idle, burn);
    expect(suit.slide).toBeGreaterThan(0);
    crew.step(.3, idle, burn);
    expect(crew.position.x).toBeCloseTo(wall.x - wall.hx - GOLIATH.radius);
    expect(crew.velocity.length()).toBe(0);
    expect(suit.slide).toBe(0);
  });

  it('cannot build up a sprint while pushing against a closed gate', () => {
    const gate = { x: 4.8, y: -2, angle: 0, hx: 2, hy: .1 };
    const crew = new Crew([gate]);
    const suit = new SuitPhysics();
    crew.wear(suit, burn);
    const ahead = new Vector3(Math.cos(-Math.PI / 2), -1, 0);
    suit.stride(true, false);
    crew.step(4, ahead, burn);
    expect(crew.velocity.length()).toBeCloseTo(0);
    expect(suit.sprint).toBe(0);
    crew.obstacles.length = 0;
    crew.step(1, ahead, burn);
    expect(crew.velocity.length()).toBeCloseTo((8 + 4 / 3.5) * mph, 8);
  });

  it('ignores slow crouches and clears the sprint and slide on jump or reset', () => {
    const { crew, suit } = equipped();
    crew.step(.8, forward, burn);
    suit.stride(false, true);
    crew.step(.1, idle, burn);
    expect(suit.slide).toBe(0);
    suit.stride(true, false);
    crew.step(1, forward, burn);
    expect(suit.sprint).toBeGreaterThan(0);
    suit.resetMotion();
    expect(suit.sprint).toBe(0);
    suit.stride(true, false);
    crew.step(.1, forward, burn);
    suit.stride(false, true);
    crew.step(.1, idle, burn);
    expect(suit.slide).toBeGreaterThan(0);
    const speed = crew.velocity.x;
    suit.requestJump();
    crew.step(.1, idle, burn);
    expect(crew.grounded).toBe(false);
    expect(suit.slide).toBe(0);
    expect(crew.velocity.x).toBe(speed);
    suit.stride(true, false);
    crew.step(.2, forward, burn);
    expect(crew.velocity.x).toBe(speed);
    expect(suit.sprint).toBe(0);
  });

  it('does not queue a midair crouch as a fresh slide on touchdown', () => {
    const { crew, suit } = equipped();
    suit.stride(true, false);
    crew.step(2, forward, burn);
    suit.requestJump();
    crew.step(.1, idle, burn);
    expect(crew.grounded).toBe(false);
    suit.stride(false, true);
    crew.step(.6, idle, burn);
    expect(crew.grounded).toBe(true);
    expect(crew.velocity.x).toBeGreaterThan(3);
    suit.stride(false, true);
    crew.step(.05, idle, burn);
    expect(suit.slide).toBe(0);
  });
});

describe('Goliath jets', () => {
  it('releases the boots, spends impulse once and falls back under the ship burn', () => {
    const { crew, suit } = equipped();
    const initial = suit.massKg;
    crew.step(.1, up, burn);
    expect(crew.grounded).toBe(false);
    expect(suit.boosting).toBe(true);
    const impulse = GOLIATH.thrustN * .1;
    expect(initial - suit.massKg).toBeCloseTo(impulse / GOLIATH.exhaustMps, 10);
    const dv = GOLIATH.exhaustMps * Math.log(initial / suit.massKg);
    expect(crew.velocity.z).toBeCloseTo(dv - 9.81 * .1, 10);
    const remaining = suit.fuelKg;
    crew.step(.5, idle, burn);
    expect(crew.grounded).toBe(true);
    expect(suit.boosting).toBe(false);
    expect(suit.fuelKg).toBe(remaining);
  });

  it('inhibits takeoff under excess load and cuts thrust against a ceiling or floor', () => {
    const { crew, suit } = equipped();
    crew.step(.5, up, () => new Vector3(0, 0, -20));
    expect(crew.grounded).toBe(true);
    expect(suit.fuelKg).toBe(GOLIATH.fuelKg);
    crew.step(.5, down, coast);
    expect(suit.fuelKg).toBe(GOLIATH.fuelKg);
    crew.step(1, up, coast);
    expect(crew.position.z).toBeCloseTo(crew.ceiling - GOLIATH.headClearance);
    const remaining = suit.fuelKg;
    crew.step(.5, up, coast);
    expect(suit.boosting).toBe(false);
    expect(suit.fuelKg).toBe(remaining);
    crew.step(1, down, coast);
    expect(crew.grounded).toBe(true);
    expect(suit.fuelKg).toBeLessThan(remaining);
  });

  it('keeps the pack off when tidal drift opens a tiny gap under the D13 deckhead', () => {
    const flight = new MarsFlight(J2000_JD, () => [
      { name: 'Mars', centre: new Vector3(), mu: 4.28284e13, radius: 3_389_500 },
    ], scirocco);
    // The D13 walking surface is 142 m ahead of the stern.
    const field = (p: Vector3, v: Vector3) => flight.localGravity(p.clone().setZ(142 + p.z), v);
    const crew = new Crew([], 0, { ceiling: 3.76 });
    const suit = new SuitPhysics();
    crew.wear(suit, field);
    expect(field(crew.position, crew.velocity).z).toBeLessThan(0);
    crew.step(1, up, field);
    const remaining = suit.fuelKg;
    expect(crew.position.z).toBeCloseTo(3.6);
    expect(remaining).toBeCloseTo(9.688, 3);
    crew.step(3, up, field);
    expect(suit.fuelKg).toBe(remaining);
    expect(suit.boosting).toBe(false);
    flight.demand = .38;
    crew.step(1, idle, field);
    expect(crew.grounded).toBe(true);
  });

  it('inhibits the downward jet just above the floor even with the magnets off', () => {
    const { crew, suit } = equipped();
    suit.boots = false;
    crew.step(2, down, () => new Vector3(0, 0, 1e-5));
    expect(crew.grounded).toBe(false);
    expect(crew.position.z).toBeGreaterThan(GOLIATH.eyeHeight);
    expect(suit.fuelKg).toBe(GOLIATH.fuelKg);
  });

  it('recaptures slow drift within a centimetre by pulling the boots down over time', () => {
    const { crew, suit } = equipped();
    const tide = () => new Vector3(0, 0, 1e-5);
    suit.boots = false;
    crew.step(3, down, tide);
    expect(crew.position.z).toBeGreaterThan(GOLIATH.eyeHeight);
    suit.boots = true;
    crew.step(.001, idle, tide);
    expect(crew.velocity.z).toBeLessThan(0);
    expect(crew.position.z).toBeGreaterThan(GOLIATH.eyeHeight);
    crew.step(.1, idle, tide);
    expect(crew.grounded).toBe(true);
    expect(crew.position.z).toBe(GOLIATH.eyeHeight);
    expect(suit.fuelKg).toBe(GOLIATH.fuelKg);
  });

  it('shares the thrust budget between axes and preserves drift on release', () => {
    const { crew, suit } = equipped();
    const input = new Vector3(1, 0, 1);
    crew.step(.1, input, coast);
    expect(crew.velocity.x).toBeCloseTo(crew.velocity.z, 10);
    expect(GOLIATH.fuelKg - suit.fuelKg).toBeCloseTo(.1 * GOLIATH.thrustN / GOLIATH.exhaustMps, 10);
    expect(input).toEqual(new Vector3(1, 0, 1));
    const v = crew.velocity.clone(), p = crew.position.clone();
    crew.step(.2, idle, coast);
    expect(crew.velocity).toEqual(v);
    expect(crew.position.distanceTo(p.addScaledVector(v, .2))).toBeCloseTo(0, 10);
  });

  it('limits commanded speed without erasing momentum or applying free counterthrust', () => {
    const { crew, suit } = equipped();
    suit.boots = false;
    crew.velocity.y = 4;
    crew.step(.5, forward, coast);
    expect(crew.velocity.x).toBeCloseTo(GOLIATH.jetSpeed);
    expect(crew.velocity.y).toBe(4);
    const used = GOLIATH.fuelKg - suit.fuelKg;
    expect(used).toBeCloseTo(250 * (1 - Math.exp(-GOLIATH.jetSpeed / GOLIATH.exhaustMps)), 10);
    crew.step(.1, new Vector3(0, -1, 0), coast);
    expect(crew.velocity.y).toBeLessThan(4);
    expect(GOLIATH.fuelKg - suit.fuelKg).toBeGreaterThan(used);
  });

  it('spends only the last partial pulse and cannot use the handrail assist on empty', () => {
    const { crew, suit } = equipped();
    suit.fuelKg = .002;
    const initial = suit.massKg;
    crew.step(.1, up, coast);
    expect(suit.fuelKg).toBe(0);
    expect(crew.velocity.z).toBeCloseTo(GOLIATH.exhaustMps * Math.log(initial / GOLIATH.dryMassKg), 10);
    const v = crew.velocity.clone();
    crew.step(.5, down, coast);
    crew.step(.5, forward, coast);
    expect(suit.boosting).toBe(false);
    expect(crew.velocity).toEqual(v);
    expect(suit.fuelKg).toBe(0);
  });
});

const mars = () => new Vector3(0, 0, -.38 * 9.80665);

function range(height = 0) {
  const crew = new Crew([], 0, { ceiling: 9.6 });
  const suit = new SuitPhysics();
  crew.position.z += height;
  crew.wear(suit, mars);
  return { crew, suit };
}

describe('Goliath jump and landing', () => {
  it('pulses once from the ground, keeps momentum and discards a midair press', () => {
    const { crew, suit } = range();
    crew.velocity.x = 1;
    suit.requestJump();
    crew.step(.1, idle, mars);
    expect(crew.grounded).toBe(false);
    expect(crew.velocity.x).toBe(1);
    expect(crew.velocity.z).toBeGreaterThan(1);
    expect(suit.throttle).toBeCloseTo(1);
    expect(suit.fuelKg).toBeCloseTo(10 - .1 * GOLIATH.thrustN / GOLIATH.exhaustMps);
    crew.step(.9, idle, mars);
    expect(crew.footroom).toBeGreaterThan(1.4);
    expect(suit.throttle).toBe(0);
    const remaining = suit.fuelKg;
    suit.requestJump();
    crew.step(2, idle, mars);
    expect(crew.grounded).toBe(true);
    expect(suit.impactId).toBe(1);
    expect(suit.fuelKg).toBe(remaining);
    suit.requestJump();
    crew.step(3, idle, mars);
    expect(suit.impactId).toBe(2);
  });

  it('inhibits a jump under a lintel, under excess load or with an empty cartridge', () => {
    const lintel = { x: 4.8, y: 0, angle: 0, hx: 1, hy: 1, minZ: GOLIATH.eyeHeight + GOLIATH.headClearance };
    const crew = new Crew([lintel]);
    const suit = new SuitPhysics();
    crew.wear(suit, mars);
    suit.requestJump();
    crew.step(.1, idle, mars);
    expect(crew.grounded).toBe(true);
    crew.position.x = 0;
    crew.step(.1, idle, mars);
    expect(crew.grounded).toBe(true);
    suit.requestJump();
    crew.step(.1, idle, () => new Vector3(0, 0, -20));
    crew.step(.1, idle, mars);
    expect(suit.fuelKg).toBe(GOLIATH.fuelKg);
    suit.fuelKg = 0;
    suit.requestJump();
    crew.step(.1, idle, mars);
    expect(crew.grounded).toBe(true);
    expect(suit.throttle).toBe(0);
  });

  it('keeps a jump clear of the magnets and ends the pulse on time across uneven steps', () => {
    const { crew, suit } = range();
    suit.requestJump();
    crew.step(.0025, idle, mars);
    for (let i = 0; i < 121; i++) {
      if (i === 29) suit.requestJump(); // Near cutoff, no extension of the pulse.
      crew.step(1/121, idle, mars);
    }
    expect(crew.footroom).toBeCloseTo(1.586, 2);
    expect(suit.fuelKg).toBeCloseTo(9.59079, 4);
    expect(suit.impactId).toBe(0);
    expect(suit.boosting).toBe(false);
  });

  it('reserves room to coast under a low overhead and cancels a pulse when doffed', () => {
    const lintel = { x: 4.8, y: 0, angle: 0, hx: 1, hy: 1, minZ: 2.55 };
    const crew = new Crew([lintel]);
    const suit = new SuitPhysics();
    crew.wear(suit, mars);
    suit.requestJump();
    let peak = 0;
    for (let i = 0; i < 120; i++) {
      crew.step(1/120, idle, mars);
      peak = Math.max(peak, crew.footroom);
    }
    expect(peak).toBeGreaterThan(.18);
    expect(peak + crew.eyeHeight + GOLIATH.headClearance).toBeLessThan(lintel.minZ);
    expect(suit.impactId).toBe(1);
    suit.requestJump();
    crew.step(.05, idle, mars);
    expect(suit.boosting).toBe(true);
    const remaining = suit.fuelKg;
    crew.wear(undefined, mars);
    crew.wear(suit, mars);
    crew.step(.1, idle, mars);
    expect(suit.fuelKg).toBe(remaining);
    expect(suit.boosting).toBe(false);
  });

  it('meters sustained climb thrust against gravity and coasts after release', () => {
    const { crew, suit } = range();
    crew.step(1.8, up, mars);
    expect(crew.footroom).toBeGreaterThan(5);
    expect(crew.velocity.z).toBeCloseTo(GOLIATH.jetSpeed);
    expect(suit.throttle).toBeCloseTo(-mars().z * suit.massKg / GOLIATH.thrustN, 4);
    expect(suit.massKg).toBeCloseTo(250 * Math.exp(-(GOLIATH.jetSpeed - mars().z * 1.8) / GOLIATH.exhaustMps), 8);
    const remaining = suit.fuelKg;
    crew.step(.8, idle, mars);
    expect(suit.fuelKg).toBe(remaining);
    expect(crew.footroom).toBeGreaterThan(6);
    expect(suit.throttle).toBe(0);
  });

  it('settles under the ceiling during sustained lift across different frame rates', () => {
    const remaining = [];
    for (const fps of [60, 95, 144, 1000]) {
      const { crew, suit } = range();
      const hold = 3.75;
      for (let i = 0; i < hold * fps; i++) crew.step(Math.min(1/fps, hold - i/fps), up, mars);
      const clearance = crew.ceiling - GOLIATH.headClearance - crew.position.z;
      expect(clearance).toBeCloseTo(.06, 3);
      expect(crew.velocity.z).toBeCloseTo(0, 6);
      // From rest back to rest, the pack replaces exactly the velocity lost to gravity.
      expect(suit.massKg).toBeCloseTo(250 * Math.exp(mars().z * hold / GOLIATH.exhaustMps), 8);
      expect(suit.throttle).toBeCloseTo(-mars().z * suit.massKg / GOLIATH.thrustN, 4);
      for (let i = 0; !crew.grounded && i < 3 * fps; i++) crew.step(1/fps, idle, mars);
      expect(suit.impactId).toBe(1);
      remaining.push(suit.fuelKg);
    }
    expect(Math.max(...remaining) - Math.min(...remaining)).toBeLessThan(.01);
  });

  it.each([[.38, mars], [1, burn]] as const)('brakes a five-metre drop at %d g and retains one impact across substeps', (_, field) => {
    const { crew, suit } = range(5);
    let braking = false;
    for (let i = 0; i < 240 && !crew.grounded; i++) {
      const vz = crew.velocity.z;
      const mass = suit.massKg;
      crew.step(1/120, idle, field);
      if (!suit.boosting || crew.grounded) continue;
      expect(crew.footroom).toBeGreaterThan(0);
      // The first partial pulse can reduce the acceleration before speed peaks.
      expect(crew.velocity.z).toBeGreaterThan(vz + field().z / 120);
      expect(crew.velocity.z - vz - field().z / 120).toBeCloseTo(
        GOLIATH.exhaustMps * Math.log(mass / suit.massKg), 9);
      expect(suit.throttle).toBeGreaterThan(0);
      expect(suit.throttle).toBeLessThanOrEqual(1);
      if (crew.velocity.z > vz) braking = true;
    }
    expect(braking).toBe(true);
    expect(crew.grounded).toBe(true);
    expect(suit.impactSpeed).toBeCloseTo(2.5, 1);
    expect(suit.fuelKg).toBeLessThan(10);
    const { impactSpeed, fuelKg } = suit;
    crew.step(.4, idle, field);
    expect(suit.impactSpeed).toBe(impactSpeed);
    expect(suit.fuelKg).toBe(fuelKg);
    expect(suit.impactId).toBe(1);

    const hitch = range(5);
    hitch.crew.step(2.4, idle, field);
    expect(hitch.suit.impactId).toBe(1);
    expect(hitch.suit.impactSpeed).toBeCloseTo(impactSpeed, 8);
    expect(hitch.suit.fuelKg).toBeCloseTo(fuelKg, 8);
  });

  it('shares braking thrust with lateral steering and overrides commanded descent near contact', () => {
    for (const input of [forward, down]) {
      const { crew, suit } = range(5);
      crew.step(1.5, idle, mars);
      const before = crew.velocity.clone(), mass = suit.massKg;
      crew.step(1/120, input, mars);
      const added = crew.velocity.clone().sub(before).addScaledVector(mars(), -1/120);
      expect(added.z).toBeGreaterThan(0);
      if (input === forward) expect(added.x).toBeGreaterThan(0);
      expect(added.length()).toBeCloseTo(GOLIATH.exhaustMps * Math.log(mass / suit.massKg), 9);
      expect(suit.throttle).toBeLessThanOrEqual(1);
      crew.step(.5, input, mars);
      expect(crew.grounded).toBe(true);
      expect(suit.impactSpeed).toBeCloseTo(2.5, 1);
    }
  });

  it('exhausts the last partial braking pulse without granting free deceleration', () => {
    const { crew, suit } = range(5);
    suit.fuelKg = .01;
    crew.step(2, idle, mars);
    expect(suit.fuelKg).toBe(0);
    expect(suit.impactSpeed).toBeGreaterThan(6);
    expect(suit.impactSpeed).toBeLessThan(Math.sqrt(-2 * mars().z * 5));
  });

  it('preserves short unassisted drops and an empty pack falls ballistically', () => {
    for (const [height, fuel] of [[1.52, 10], [5, 0]]) {
      const { crew, suit } = range(height);
      suit.fuelKg = fuel;
      crew.step(2, idle, mars);
      expect(suit.impactSpeed).toBeCloseTo(Math.sqrt(-2 * mars().z * height), 8);
      expect(suit.fuelKg).toBe(fuel);
      expect(suit.impactId).toBe(1);
      expect(crew.footroom).toBe(0);
    }
  });
});
