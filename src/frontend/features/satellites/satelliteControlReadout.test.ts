import { describe, expect, it } from 'vitest';
import { AttitudeSimulation, type AttitudeContext } from './control/attitudeSimulation';
import { controlHardwareFor } from './control/controlHardware';
import { spacecraftModelById } from './models/spacecraftCatalog';
import { EARTH_MU_KM3_S2 } from './physics/constants';
import { classicalToCartesian } from './physics/elements';
import { sunPositionEciKm } from './physics/sunMoon';
import type { Vec3 } from './physics/vec';
import { canDeploy, controlReadout, formatAngle, hardwareSummary } from './satelliteControlReadout';

const DEG = Math.PI / 180;

function flying(id: string, aKm = 6_793) {
  const model = spacecraftModelById(id);
  const hardware = controlHardwareFor(model);
  const n = Math.sqrt(EARTH_MU_KM3_S2 / aKm ** 3);
  const at = (t: number): AttitudeContext => {
    const rKm: Vec3 = [0, 0, 0];
    const vKmS: Vec3 = [0, 0, 0];
    classicalToCartesian({ aKm, e: 0.0005, iRad: 51.6 * DEG, raanRad: 0.5, argPeriapsisRad: 1, meanAnomalyRad: n * t }, rKm, vKmS);
    return { jd: 2_461_400.5 + t / 86_400, rKm, vKmS, sunKm: sunPositionEciKm([0, 0, 0], 2_461_400.5 + t / 86_400), driveStates: [] };
  };
  const simulation = new AttitudeSimulation(model, hardware);
  simulation.start(at(0));
  let t = 0;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds; i += 1) simulation.advance(at(t += 1), 1);
  };
  return { model, hardware, simulation, run };
}

describe('the control readout', () => {
  it('names the hardware in a few words', () => {
    expect(hardwareSummary(controlHardwareFor(spacecraftModelById('iss')))).toBe('4 control moment gyros · 36 thrusters');
    expect(hardwareSummary(controlHardwareFor(spacecraftModelById('hubble')))).toBe('4 reaction wheels · magnetic torquers · no thrusters');
    expect(hardwareSummary(controlHardwareFor(spacecraftModelById('falcon-9-second-stage')))).toBe('None: it cannot steer');
    expect(hardwareSummary({ sources: [], basis: '', thrusters: [{ label: 'jet', positionM: [0, 0, 0], direction: [1, 0, 0], thrustN: 1, ispS: 200, role: 'attitude' }] }))
      .toBe('1 thruster');
  });

  it('writes angles to suit their size', () => {
    expect(formatAngle(0.0004 * DEG)).toBe('0.000°');
    expect(formatAngle(0.0123 * DEG)).toBe('0.012°');
    expect(formatAngle(-1.234 * DEG)).toBe('1.23°');
    expect(formatAngle(45.67 * DEG)).toBe('45.7°');
  });

  it('says a craft drawn as a dot is on its steering law, and offers no commands', () => {
    const hardware = controlHardwareFor(spacecraftModelById('iss'));
    const dot = controlReadout(hardware, null);
    expect(dot.mode).toBe('On its steering law: follow it to fly its control system');
    expect(dot.pointing).toBe('—');
    expect(dot.propellant).toBe('860.0 kg');
    expect([dot.flown, dot.steering, dot.canUnload, dot.canReboost, dot.turned]).toEqual([false, false, false, false, false]);
    expect(dot.basis).toMatch(/^Published: /);
    const { simulation } = flying('iss');
    expect(controlReadout(hardware, simulation, true).mode).toBe('On its steering law: the clock is too fast to follow its dynamics');
    const stage = controlReadout(null, null);
    expect([stage.hardware, stage.mode, stage.store, stage.thrusters, stage.propellant, stage.basis])
      .toEqual(['None: it cannot steer', 'Turning on its steering law', 'None', 'None fitted', 'None carried', '']);
  });

  it('reads out the station holding, knocked, unloading and reboosting', () => {
    const { hardware, simulation, run } = flying('iss');
    run(30);
    const holding = controlReadout(hardware, simulation);
    expect(holding.mode).toBe('Holding its attitude');
    expect(holding.pointing).toMatch(/^0\.0\d\d°$/);
    expect(holding.store).toMatch(/^\d % of 19,040 N·m·s$/);
    expect(holding.propellant).toBe('860.0 kg of 860 kg');
    expect(holding.thrusters).toBe('0 of 36 firing');
    expect([holding.flown, holding.steering, holding.canUnload, holding.canReboost, holding.turned, holding.controlOn])
      .toEqual([true, true, true, true, false, true]);
    expect(holding.basis).toContain('Not modelled: air and sunlight torques');
    expect(holding.basis).not.toContain('magnetic field');

    simulation.disturb([0, 2e-4, 0]);
    run(200);
    const unloading = controlReadout(hardware, simulation);
    expect(unloading.mode).toBe('Unloading momentum with thrusters');
    expect(unloading.thrusters).toMatch(/^[1-9]\d? of 36 firing$/);
    expect(unloading.propellant).toMatch(/^85\d\.\d kg of 860 kg$/);

    simulation.slew([0, 0, 1], 30 * DEG);
    simulation.reboost(0.25);
    run(5);
    const burning = controlReadout(hardware, simulation);
    expect(burning.mode).toBe('Reboost burn');
    expect(burning.turned).toBe(true);

    simulation.setControl(false);
    run(2);
    const off = controlReadout(hardware, simulation);
    expect(off.mode).toBe('Control off: turning freely');
    expect([off.flown, off.steering, off.canUnload, off.canReboost, off.controlOn]).toEqual([true, false, false, false, false]);
    expect(off.pointing).toBe('—');
  });

  it('owns up to assumed torquers, and to a body with nothing to steer with', () => {
    const hubble = flying('hubble', 6_913);
    hubble.run(10);
    const telescope = controlReadout(hubble.hardware, hubble.simulation);
    expect(telescope.basis).toContain('No model of the Earth’s magnetic field is loaded');
    expect(telescope.thrusters).toBe('None fitted');
    expect(telescope.propellant).toBe('None carried');
    expect([telescope.canUnload, telescope.canReboost]).toEqual([false, false]);
    expect(telescope.store).toMatch(/ N·m·s$/);

    const stage = flying('falcon-9-second-stage');
    stage.run(5);
    const dead = controlReadout(stage.hardware, stage.simulation);
    expect(dead.mode).toBe('Turning freely');
    expect([dead.flown, dead.steering, dead.store]).toEqual([true, false, 'None']);
  });

  it('knows which models fold', () => {
    expect(canDeploy(spacecraftModelById('iss'))).toBe(true);
    expect(canDeploy(spacecraftModelById('tiangong'))).toBe(true);
    expect(canDeploy(spacecraftModelById('hubble'))).toBe(false);
  });
});
