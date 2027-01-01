import { describe, expect, it } from 'vitest';
import { BayDynamics, KITE, type BayAction } from './bayDynamics';
import { kite } from './kiteVehicle';
import { hangar } from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';

const emptyVolume = hangar.widthM * hangar.depthM * hangar.heightM;
const cycle = ['vent', 'open', 'deploy', 'recover', 'close', 'pressurize'] as const;

function start(bay: BayDynamics, action: BayAction) {
  expect(bay.can(action, true)).toBe(true);
  expect(bay.command(action, true)).toBeNull();
  expect(bay.requiresCoast).toBe(true);
}

function prepare(...actions: BayAction[]) {
  const bay = new BayDynamics();
  for (const action of actions) {
    start(bay, action);
    bay.step(1000);
  }
  return bay;
}

describe('Hyperion rear hangar', () => {
  it('conserves gas during pump-down and a closed refill, and vents only the residual on opening', () => {
    const bay = new BayDynamics();
    const volume = emptyVolume - KITE.displacementM3;
    const airKg = () => (bay.pressurePa * volume + bay.tankPressurePa * 3000) / (287.05 * 293.15);
    const initialKg = airKg();
    expect(bay.pressurePa).toBe(101_325);
    expect(bay.command('open', true)).toMatch(/air/);
    start(bay, 'vent');
    bay.step(volume / 7500);
    expect(bay.pressurePa).toBeCloseTo(101_325 / Math.E, 8);
    expect(airKg()).toBeCloseTo(initialKg, 8);
    expect(bay.can('open', true)).toBe(false);
    bay.step(320);
    expect(bay.pressurePa).toBe(10);
    expect(bay.tankPressurePa).toBeCloseTo(400_000 + (101_325 - 10) * volume / 3000, 5);
    expect(airKg()).toBeCloseTo(initialKg, 8);
    start(bay, 'pressurize');
    bay.step(60);
    expect(bay.pressurePa).toBeCloseTo(10 + 60_000 * 287.05 * 293.15 / volume);
    expect(airKg()).toBeCloseTo(initialKg, 8);
    bay.step(290);
    expect(airKg()).toBeCloseTo(initialKg, 8);

    start(bay, 'vent');
    const ventSeconds = volume / 7500 * Math.log(101_325 / 10);
    expect(bay.ventSeconds).toBeCloseTo(ventSeconds, 8);
    bay.step(ventSeconds - .001);
    expect(bay.pressurePa).toBeGreaterThan(10);
    expect(bay.can('open', true)).toBe(false);
    bay.step(.001);
    expect(bay.pressurePa).toBe(10);
    start(bay, 'open');
    bay.step(6);
    expect(bay.doors).toBe(0.5);
    expect(bay.pressurePa).toBeGreaterThan(0);
    expect(bay.pressurePa).toBeLessThan(10);
    expect(bay.can('deploy', true)).toBe(false);
    bay.step(6);
    expect(bay.doors).toBe(1);
    expect(bay.pressurePa).toBe(0);
    expect(initialKg - airKg()).toBeCloseTo(10 * volume / (287.05 * 293.15), 6);
    expect(bay.command('pressurize', true)).toMatch(/doors/);
  });

  it('interlocks commands and inhibits thrust and turns until closed and secure', () => {
    const bay = new BayDynamics();
    expect(bay.locked).toBe(true);
    expect(bay.requiresCoast).toBe(false);
    for (const action of cycle) {
      const previous = bay.status;
      expect(bay.can(action, false)).toBe(false);
      expect(bay.command(action, false)).toMatch(/thrust/);
      expect(bay.status).toBe(previous);
      start(bay, action);
      for (const other of [...cycle, 'launch'] as const) {
        expect(bay.can(other, true)).toBe(false);
        expect(bay.command(other, true)).toMatch(/Wait/);
      }
      bay.step(1000);
      expect(bay.requiresCoast).toBe(bay.doors > 0);
      if (action === 'deploy') {
        expect(bay.command('close', true)).toMatch(/secure/);
        expect(bay.command('deploy', true)).toMatch(/already/);
      }
    }
    expect(bay.pressurePa).toBe(101_325);
    expect(bay.tankPressurePa).toBe(400_000);
    expect(bay.locked).toBe(true);
    expect(bay.doors).toBe(0);
    expect(bay.release).toBe(0);
  });

  it('allows a single bow-first launch from rest and waits for the stern to clear', () => {
    const bay = new BayDynamics();
    for (const action of ['vent', 'open', 'deploy'] as const) {
      expect(bay.can('launch', true)).toBe(false);
      start(bay, action);
      bay.step(5);
      expect(bay.command('launch', true)).toMatch(/Wait/);
      bay.step(1000);
    }
    expect(bay.command('launch', false)).toMatch(/thrust/);
    expect(bay.launched).toBe(false);
    expect(bay.can('recover', true)).toBe(true);
    start(bay, 'launch');
    expect(bay.launched).toBe(true);
    expect(bay.locked).toBe(false);
    expect(bay.status).toBe('Kite departing');
    expect(bay.y).toBe(0);
    expect(bay.speed).toBe(0);
    expect(bay.acceleration * KITE.massKg).toBe(-250_000);
    for (const t of [10, 20, 13]) {
      expect(bay.can('close', true)).toBe(false);
      expect(bay.can('recover', true)).toBe(false);
      bay.step(t);
    }
    expect(bay.y).toBe(-84);
    expect(bay.speed).toBe(-3);
    expect(bay.acceleration).toBe(0);
    expect(bay.can('close', true)).toBe(false);
    bay.step(1);
    expect(bay.status).toBe('Kite launched');
    expect(-bay.y - KITE.lengthM / 2).toBeGreaterThan(48);
    expect(bay.can('close', true)).toBe(true);
    expect(bay.can('pressurize', true)).toBe(false);
    for (const action of ['recover', 'deploy', 'launch'] as const) {
      expect(bay.can(action, true)).toBe(false);
      expect(bay.command(action, true)).toMatch(/launched/);
    }
    start(bay, 'close');
    bay.step(12);
    expect(bay.status).toBe('Evacuated');
    expect(bay.requiresCoast).toBe(false);
    expect(bay.locked).toBe(false);
    expect(bay.y).toBe(-87);
  });

  it('uses stored air first, then supplies the extra volume left by Kite on future cycles', () => {
    const bay = prepare('vent', 'open', 'deploy', 'launch', 'close');
    const volume = emptyVolume;
    const airRT = 287.05 * 293.15;
    const storedKg = (101_325 - 10) * (volume - KITE.displacementM3) / airRT;
    start(bay, 'pressurize');
    bay.step(storedKg / 1000);
    expect(bay.tankPressurePa).toBeCloseTo(400_000, 8);
    expect(bay.pressurePa).toBeCloseTo(storedKg * airRT / volume, 8);
    expect(bay.requiresCoast).toBe(true);
    bay.step((101_325 * volume / airRT - storedKg) / 1000);
    expect(bay.status).toBe('Pressurized');
    expect(bay.requiresCoast).toBe(false);
    expect(bay.locked).toBe(false);

    const airKg = () => (bay.pressurePa * volume + bay.tankPressurePa * 3000) / airRT;
    const fullKg = airKg();
    start(bay, 'vent');
    expect(bay.ventSeconds).toBeCloseTo(volume / 7500 * Math.log(101_325 / 10), 8);
    bay.step(bay.ventSeconds);
    expect(bay.pressurePa).toBe(10);
    expect(airKg()).toBeCloseTo(fullKg, 8);
    start(bay, 'pressurize');
    bay.step(125);
    expect(airKg()).toBeCloseTo(fullKg, 8);
    bay.step(300);
    expect(airKg()).toBeCloseTo(fullKg, 8);
    expect(bay.launched).toBe(true);
    expect(bay.can('recover', true)).toBe(false);
  });

  it('keeps the doors open if relative drift delays clearance beyond the nominal flight time', () => {
    const bay = prepare('vent', 'open', 'deploy');
    start(bay, 'launch');
    bay.step(50, { y: -80, speed: -2.8 });
    expect(bay.can('close', true)).toBe(false);
    expect(bay.operation).toBe('launch');
    // Keep even the far corner of the 67.5 m × 24.2 m envelope a metre
    // beyond the outer skin before rotating or closing the doors.
    const distance = 48 + Math.hypot(33.75, 12.1) + 1;
    bay.step(1.7, { y: -distance + .001, speed: -3 });
    expect(bay.can('close', true)).toBe(false);
    expect(bay.operation).toBe('launch');
    bay.step(.001, { y: -distance - .002, speed: -3 });
    expect(bay.can('close', true)).toBe(true);
  });

  it('pitches about the berth only with the clamps fully retracted, then reverses and captures upright', () => {
    const bay = prepare('vent', 'open');
    start(bay, 'deploy');
    bay.step(8);
    expect(bay.release).toBe(.5);
    expect(bay.attached).toBe(true);
    expect(bay.pitch).toBe(0);
    bay.step(8);
    expect(bay.attached).toBe(false);
    expect(bay.pitchRate).toBe(0);
    function turn(direction: 1 | -1) {
      const dt = .25;
      for (let i = 0; i < 160; i++) {
        const { pitchRate, pitch } = bay;
        bay.step(dt);
        const torque = (bay.pitchRate - pitchRate) / dt * KITE.massKg * KITE.specificInertiaM2[0];
        // A 40 s quarter-turn needs 2π / 40² rad/s² about the loaded pitch axis.
        expect(Math.abs(torque)).toBeCloseTo(1_456_878.12, 2);
        expect(Math.abs(torque)).toBeLessThan(kite.rcs.jetN * kite.rcs.pitchArmM);
        expect(direction * torque * (i < 80 ? 1 : -1)).toBeGreaterThan(0);
        expect(bay.pitch - pitch).toBeCloseTo((pitchRate + bay.pitchRate) * dt / 2, 10);
        expect(bay.pitchRate * direction).toBeGreaterThanOrEqual(0);
        expect(bay.y).toBe(0);
        expect(bay.speed).toBe(0);
        expect(bay.release).toBe(1);
        expect(bay.locked).toBe(false);
        expect(bay.can('close', true)).toBe(false);
      }
      expect(bay.pitchRate).toBe(0);
      expect(bay.pitchAcceleration).toBe(0);
    }
    turn(1);
    expect(bay.pitch).toBe(Math.PI / 2);
    expect(bay.status).toBe('Kite aligned');
    bay.step(86_400);
    expect(bay.pitch).toBe(Math.PI / 2);
    start(bay, 'recover');
    turn(-1);
    expect(bay.pitch).toBe(0);
    expect(bay.attached).toBe(true);
    bay.step(8);
    expect(bay.release).toBe(.5);
    expect(bay.can('close', true)).toBe(false);
    bay.step(8);
    expect(bay.locked).toBe(true);
    expect(bay.can('close', true)).toBe(true);
  });

  it('gives the same positions, pressures and interlocks after long and short steps', () => {
    const coarse = new BayDynamics();
    const fine = new BayDynamics();
    for (const action of cycle) {
      start(coarse, action);
      start(fine, action);
      const seconds = { vent: 355, open: 12, deploy: 56, recover: 56, close: 12, pressurize: 347 }[action];
      for (const part of [seconds / 2, seconds / 2]) {
        coarse.step(part);
        for (let i = 0; i < part * 10; i++) fine.step(0.1);
        for (const key of ['pitch', 'pitchRate', 'y', 'speed', 'release', 'doors', 'pressurePa', 'tankPressurePa'] as const) {
          expect(fine[key]).toBeCloseTo(coarse[key], 6);
        }
        expect(fine.status).toBe(coarse.status);
        expect(fine.requiresCoast).toBe(coarse.requiresCoast);
      }
    }
  });

  it('switches from thrust to coast exactly at the burn cutoff with fractional steps', () => {
    const bay = prepare('vent', 'open', 'deploy');
    start(bay, 'launch');
    for (let frame = 0; frame < 30 * 60; frame++) bay.step(1 / 60);
    expect(bay.acceleration).toBe(0);
    expect(bay.speed).toBe(-3);
    expect(bay.y).toBe(-45);
    expect(bay.secondsToEvent).toBe(14);
  });

  it('does not advance while paused and rejects invalid times', () => {
    const bay = prepare('vent');
    start(bay, 'open');
    for (const dt of [NaN, Infinity, -1]) expect(() => bay.step(dt)).toThrow(RangeError);
    bay.step(0);
    expect(bay.doors).toBe(0);
    expect(bay.pressurePa).toBe(10);
  });
});
