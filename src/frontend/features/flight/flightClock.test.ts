import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { DAY_SECONDS, J2000_JD } from '../../../constants';
import { MarsFlight } from './marsFlight';

it('moves the solar epoch either way without flying the gap or rewinding either craft', () => {
  const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 4.282837362e13 };
  const flight = new MarsFlight(J2000_JD, jd => [
    mars,
    { name: 'Sun', centre: new Vector3(2e11, 0, 0), mu: 1.327e20, radius: 7e8,
      velocity: new Vector3(0, 24000 + jd - J2000_JD, 0) },
  ]);
  for (const command of ['vent', 'open', 'deploy', 'launch', 'close'] as const) {
    expect(flight.operateBay(command)).toBeNull();
    flight.advance(400);
  }
  flight.demand = .38;
  flight.advance(30.123456);
  const snapshot = () => ({
    elapsed: flight.elapsed, propellant: flight.propellant, heading: flight.heading, demand: flight.demand,
    temperature: flight.thermal.temperature, bay: flight.bay.status,
    tracks: [flight, flight.kite!].map(craft => ({
      position: craft.position.toArray(), velocity: craft.velocity.toArray(),
      orientation: craft.attitude.orientation.toArray(), trail: craft.trail.map(p => p.toArray()),
    })),
  });

  for (const jump of [J2000_JD - 200, J2000_JD + 100]) {
    const before = snapshot();
    flight.reanchor(jump);
    expect(flight.navigation.solar!.bodySpeed).toBe(24000 + jump - J2000_JD);
    flight.advanceTo(jump); // The clock can still be paused at the new date.
    expect(snapshot()).toEqual(before);

    const next = jump + 2 / DAY_SECONDS;
    flight.advanceTo(next);
    expect(flight.elapsed - before.elapsed).toBeCloseTo(2, 4);
    expect(flight.navigation.solar!.bodySpeed).toBe(24000 + next - J2000_JD);
    expect(flight.propellant).toBeLessThan(before.propellant);
    expect(flight.kite!.position.toArray()).not.toEqual(before.tracks[1].position);
  }
});

it('keeps local Earth state on Jump to now without moving the ship before departure', () => {
  const mars = { name: 'Mars', centre: new Vector3(), radius: 3_389_500, mu: 4.282837362e13 };
  const flight = new MarsFlight(J2000_JD, jd => [
    mars,
    { name: 'Earth', radius: 6_371_000, mu: 3.986e14,
      centre: new Vector3(2e11, (jd - J2000_JD) * 1e9, 0),
      velocity: new Vector3(jd - J2000_JD, 15000, 0) },
  ]);
  const original = flight.position.clone();
  flight.startNavigation('Earth');
  flight.reanchor(J2000_JD + 1);
  expect(flight.position).toEqual(original);
  expect(flight.pilot?.active).toBe(true);
  flight.stopNavigation();

  const earth = flight.navBody('Earth')!;
  const offset = new Vector3(42_164_000, 0, 0);
  const drift = new Vector3(0, 3075, 0);
  flight.position.copy(earth.centre).add(offset);
  flight.velocity.copy(earth.velocity).add(drift);
  flight.pilot!.trail.push(offset.clone());
  flight.reanchor(J2000_JD - 80);
  flight.advanceTo(J2000_JD - 80);
  const moved = flight.navBody('Earth')!;
  expect(flight.position.clone().sub(moved.centre)).toEqual(offset);
  expect(flight.velocity.clone().sub(moved.velocity)).toEqual(drift);
  expect(flight.pilot!.trail).toEqual([offset]);
  expect(flight.elapsed).toBe(0);
  expect(flight.demand).toBe(0);
});
