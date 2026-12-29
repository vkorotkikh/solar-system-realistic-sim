import { Euler, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { J2000_JD } from '../../../../constants';
import { MarsFlight } from '../marsFlight';
import { scirocco } from '../vehicles';
import { pilotReadings } from './pilotGlass';

function fixture() {
  const flight = new MarsFlight(J2000_JD, () => [
    { name:'Mars', centre:new Vector3(), radius:3389500, mu:4.2828e13 },
    { name:'Earth', centre:new Vector3(8e10,0,0), velocity:new Vector3(0,30000,0), radius:6371000, mu:3.986e14 },
  ], scirocco);
  const q = flight.attitude.orientation.setFromEuler(new Euler(.6,-1.1,.73));
  flight.bow.set(0,0,1).applyQuaternion(q);
  return flight;
}

it('maps a rolled hull to dorsal up, starboard right, and aft cues outside the 90° ring', () => {
  const f = fixture();
  const q = f.attitude.orientation;
  f.velocity.set(1,0,-1).applyQuaternion(q);
  f.position.set(0,-1,0).applyQuaternion(q);
  f.aim.copy(f.bow).negate();
  const { aim, velocity, body } = pilotReadings(f);
  expect(aim).toEqual({ x:0, y:1, offset:180, clock:null });
  expect(velocity?.x).toBeCloseTo(.75);
  expect(velocity?.y).toBeCloseTo(0);
  expect(velocity?.clock).toBeCloseTo(90);
  expect(body?.y).toBeCloseTo(-.5);
  expect(body?.offset).toBeCloseTo(90);
});

it('keeps the moving reference after disengagement and suppresses missing directions', () => {
  const f = fixture();
  f.startNavigation('Earth','brake');
  f.stopNavigation();
  const target = f.pilot!.target;
  f.velocity.copy(target.velocity);
  f.position.copy(target.centre).addScaledVector(f.bow,1e7);
  expect(pilotReadings(f).velocity).toBeNull();
  expect(pilotReadings(f).body?.offset).toBeCloseTo(180);
  expect(f.velocity).toEqual(target.velocity);
  f.position.copy(target.centre);
  f.velocity.x = NaN;
  expect(pilotReadings(f)).toMatchObject({velocity:null, body:null});
});

it('uses body angular rates once and includes manual roll in total turn error', () => {
  const f = fixture();
  f.nudge(0,0,Math.PI/3);
  f.attitude.omega.set(-1,-2,3).multiplyScalar(Math.PI/180);
  const { aim, turn, rates } = pilotReadings(f);
  expect(aim).toEqual({ x:0, y:0, offset:0, clock:null });
  expect(turn).toBeCloseTo(60);
  expect(rates).toEqual([1,-2,expect.closeTo(3)]);
});

it('keeps local level on the forward disk, tangent to the reference body at every elevation', () => {
  const f = fixture();
  for (const elevation of [-90,-65,0,35,90]) {
    const angle = elevation*Math.PI/180;
    const inward = new Vector3(.6*Math.cos(angle),.8*Math.cos(angle),-Math.sin(angle));
    f.position.copy(inward).negate().applyQuaternion(f.attitude.orientation);
    const { level } = pilotReadings(f);
    if (Math.abs(elevation) === 90) {
      expect(level).toHaveLength(0); // Entire 90° ring.
      continue;
    }
    expect(level.length).toBeGreaterThan(2);
    for (const {x,y} of level) {
      const radius = Math.hypot(x,y);
      expect(radius).toBeLessThanOrEqual(.5+1e-12);
      const direction = new Vector3(x,-y,0).setLength(Math.sin(Math.PI*radius));
      direction.z = Math.cos(Math.PI*radius);
      expect(direction.dot(inward)).toBeCloseTo(0,7);
    }
  }
});
