import { describe, expect, it } from 'vitest';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { DriveThermal } from './thermal';

describe('Hyperion reactor and nozzle circuits', () => {
  it('rejects auxiliary heat at equilibrium with the main drive off', () => {
    const drive = new DriveThermal();
    const idle = drive.temperature;
    drive.step(0, 86400);
    expect(idle).toBeCloseTo(300.64);
    expect(drive.temperature).toBe(idle);
    expect(drive.jetPower).toBe(0);
    expect(drive.reactorPower).toBe(10e6);
    expect(drive.radiatedPower).toBeCloseTo(drive.heatInput);
  });

  it('rejects invalid thrust and time without corrupting the thermal state', () => {
    const drive = new DriveThermal();
    const start = drive.temperature;
    for (const bad of [-1, NaN, Infinity]) {
      expect(() => drive.limit(bad, 1)).toThrow(RangeError);
      expect(() => drive.step(ship.thrustN, bad)).toThrow(RangeError);
    }
    expect(drive.temperature).toBe(start);
    expect(drive.jetPower).toBe(0);
  });

  it('balances stored heat in each circuit through a powered interval and cooldown', () => {
    const drive = new DriveThermal();
    const circuits = [drive.reactor, drive.nozzle];
    for (const [thrust, dt] of [[ship.thrustN, 2700], [ship.thrustN / 2, 300], [0, 86400]]) {
      const before = circuits.map(c => c.temperature);
      drive.step(thrust, dt);
      expect(drive.jetPower).toBe(thrust * ship.exhaustMps / 2);
      expect(drive.reactorPower).toBeCloseTo(drive.jetPower / .95 + 10e6, -3);
      expect(drive.reactorPower).toBeLessThan(ship.reactorPowerW);
      expect(drive.heatInput).toBeCloseTo(10e6 + 2.3e-9 * drive.jetPower / .95);
      for (const [i, c] of circuits.entries()) {
        const stored = c.capacity * (c.temperature - before[i]);
        expect(Math.abs(stored - (c.heatInput - c.radiatedPower) * dt)).toBeLessThan(1);
      }
    }
    expect(drive.temperature).toBeLessThan(370);
  });

  it('sustains the mechanical rating, and cuts power on an overheated circuit until it cools', () => {
    const drive = new DriveThermal();
    expect(drive.limit(2 * ship.thrustN, 86400)).toBe(ship.thrustN);
    expect(drive.limited).toBe(false);
    drive.step(ship.thrustN, 86400);
    expect(drive.reactor.temperature).toBeCloseTo(1187.64, 1);
    expect(drive.nozzle.temperature).toBeCloseTo(1198.44, 1);
    expect(drive.radiatedPower).toBeCloseTo(drive.heatInput - (
      drive.nozzle.capacity * (drive.nozzle.temperature - 300.64) +
      drive.reactor.capacity * (drive.reactor.temperature - 300.64)
    ) / 86400, -3);
    for (const circuit of [drive.nozzle, drive.reactor]) {
      circuit.temperature = 1251;
      expect(drive.limit(ship.thrustN, 1)).toBe(0);
      expect(drive.limited).toBe(true);
      drive.step(0, 60);
      expect(drive.limit(ship.thrustN, 5)).toBe(ship.thrustN);
      expect(drive.limited).toBe(false);
    }
  });
});
