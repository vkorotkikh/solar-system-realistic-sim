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
