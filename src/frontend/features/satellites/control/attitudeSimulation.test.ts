import { describe, expect, it } from 'vitest';
import { articulate } from '../models/assembly';
import { box, heading, truss } from '../models/partBuilders';
import { allSpacecraftModels, spacecraftModelById } from '../models/spacecraftCatalog';
import { massProperties, type SpacecraftModel } from '../models/spacecraftModel';
import { EARTH_MU_KM3_S2 } from '../physics/constants';
import { classicalToCartesian } from '../physics/elements';
import { sunPositionEciKm } from '../physics/sunMoon';
import type { Vec3 } from '../physics/vec';
import type { GeomagneticField } from './actuators';
import { AttitudeSimulation, MAX_STEPS_PER_ADVANCE, offLawAngle, type AttitudeContext } from './attitudeSimulation';
import { controlHardwareFor, type ControlHardware } from './controlHardware';
import { rotateByQuaternion } from './quaternion';
import { bodyRate, inertialMomentum, inertiaTensor, invertTensor } from './rigidBody';

const JD = 2_461_400.5;
const DEG = Math.PI / 180;

/** A near-circular orbit and the Sun, `t` seconds on. */
function orbit(aKm: number, inclinationDeg: number, driveStates: readonly number[] = [], field: GeomagneticField | null = null) {
  const n = Math.sqrt(EARTH_MU_KM3_S2 / aKm ** 3);
  return (t: number): AttitudeContext => {
    const rKm: Vec3 = [0, 0, 0];
    const vKmS: Vec3 = [0, 0, 0];
    classicalToCartesian({ aKm, e: 0.0005, iRad: inclinationDeg * DEG, raanRad: 0.5, argPeriapsisRad: 1, meanAnomalyRad: n * t }, rKm, vKmS);
    const jd = JD + t / 86_400;
    return { jd, rKm, vKmS, sunKm: sunPositionEciKm([0, 0, 0], jd), driveStates, field };
  };
}

/** Run a simulation for `seconds` in calls of `dt`, calling `each` after every one. */
function run(simulation: AttitudeSimulation, at: (t: number) => AttitudeContext, from: number, seconds: number, dt: number, each?: (t: number) => void): number {
  let t = from;
  for (let i = 0; i < Math.round(seconds / dt); i += 1) {
    t += dt;
    simulation.advance(at(t), dt);
    each?.(t);
  }
  return t;
}

describe('the International Space Station on its gyros', () => {
  const model = spacecraftModelById('iss');
  const at = orbit(6_793, 51.64);
  const fresh = () => {
    const simulation = new AttitudeSimulation(model, controlHardwareFor(model));
    simulation.start(at(0));
    return simulation;
  };

  it('holds its balance attitude through an orbit to a hundredth of a degree, with its gyros nearly empty', () => {
    const simulation = fresh();
    // Its principal axes lean a few degrees from the body axes, mostly in pitch: it flies that far off level.
    expect(simulation.balanceAngleRad / DEG).toBeGreaterThan(2);
    expect(simulation.balanceAngleRad / DEG).toBeLessThan(15);
    let worst = 0;
    let fullest = 0;
    const end = run(simulation, at, 0, 5_560, 10, () => {
      worst = Math.max(worst, simulation.pointingErrorRad);
      fullest = Math.max(fullest, simulation.storeFill);
    });
    expect(simulation.mode).toBe('holding');
    expect(worst / DEG).toBeLessThan(0.01);
    expect(fullest).toBeLessThan(0.02);
    expect(simulation.propellantUsedKg).toBe(0);
    expect(offLawAngle(simulation, at(end))).toBeCloseTo(simulation.balanceAngleRad, 3);
  });

  it('takes a knock into its gyros: the body comes back and the gyros hold the momentum', () => {
    const simulation = fresh();
    const tensor = inertiaTensor(massProperties(model));
    // One ten-thousandth of a radian a second about the pitch axis: 8,700 N m s, under half the gyros' capacity.
    simulation.disturb([0, 1e-4, 0]);
    let worst = 0;
    run(simulation, at, 0, 240, 2, () => { worst = Math.max(worst, simulation.pointingErrorRad); });
    expect(worst / DEG).toBeGreaterThan(0.05);
    expect(worst / DEG).toBeLessThan(1);
    expect(simulation.pointingErrorRad / DEG).toBeLessThan(0.15);
    expect(simulation.propellantUsedKg).toBe(0);
    const stored = simulation.store!.stored([0, 0, 0]);
    expect(Math.hypot(...stored) / (tensor[4] * 1e-4)).toBeGreaterThan(0.85);
    expect(Math.hypot(...stored) / (tensor[4] * 1e-4)).toBeLessThan(1.15);
  });

  it('leans a degree or so for the gravity gradient to take that momentum back, with no propellant', () => {
    const simulation = fresh();
    simulation.disturb([0, 1e-4, 0]);
    run(simulation, at, 0, 240, 2);
    const taken = simulation.storeFill;
    expect(taken).toBeGreaterThan(0.4);
    let mostLean = 0;
    let worst = 0;
    const leanFrom = simulation.balanceAngleRad;
    const end = run(simulation, at, 240, 3 * 5_560, 5, (t) => {
      mostLean = Math.max(mostLean, Math.abs(offLawAngle(simulation, at(t)) - leanFrom));
      worst = Math.max(worst, simulation.pointingErrorRad);
    });
    expect(simulation.storeFill).toBeLessThan(0.1);
    expect(mostLean / DEG).toBeGreaterThan(0.3);
    expect(mostLean / DEG).toBeLessThan(3.01);
    expect(worst / DEG).toBeLessThan(0.15);
    expect(simulation.propellantUsedKg).toBe(0);
    expect(simulation.mode).toBe('holding');
    // And it has come back upright.
    expect(Math.abs(offLawAngle(simulation, at(end)) - leanFrom) / DEG).toBeLessThan(0.1);
  });

  it('fires Zvezda\'s thrusters in couples when the gyros pass four fifths full, and stops at one fifth', () => {
    const simulation = fresh();
    simulation.disturb([0, 2e-4, 0]);
    const modes = new Set<string>();
    let fullest = 0;
    let mostFiring = 0;
    run(simulation, at, 0, 2_400, 5, () => {
      modes.add(simulation.mode);
      fullest = Math.max(fullest, simulation.storeFill);
      mostFiring = Math.max(mostFiring, simulation.thrusterDuty.filter((duty) => duty > 0.001).length);
    });
    expect(modes.has('unloading')).toBe(true);
    expect(fullest).toBeGreaterThan(0.8);
    expect(simulation.storeFill).toBeLessThan(0.25);
    expect(simulation.mode).toBe('holding');
    expect(mostFiring).toBeGreaterThan(1);
    // A few kilograms of propellant, and no push on the orbit to speak of: under a millimetre a second.
    expect(simulation.propellantUsedKg).toBeGreaterThan(1);
    expect(simulation.propellantUsedKg).toBeLessThan(10);
    expect(simulation.deltaVMS).toBeLessThan(1e-3);
    expect(simulation.propellantLeftKg).toBeCloseTo(860 - simulation.propellantUsedKg, 9);
  });

  it('unloads on request', () => {
    const simulation = fresh();
    simulation.disturb([0, 1e-4, 0]);
    run(simulation, at, 0, 240, 2);
    expect(simulation.storeFill).toBeGreaterThan(0.4);
    simulation.unloadNow();
    run(simulation, at, 240, 600, 5);
    expect(simulation.storeFill).toBeLessThan(0.25);
    expect(simulation.propellantUsedKg).toBeGreaterThan(0.5);
  });

  it('reboosts as published: 0.25 m/s in about 4 minutes 48 seconds, holding its attitude', () => {
    const simulation = fresh();
    simulation.reboost(0.25);
    const gained: Vec3 = [0, 0, 0];
    let finished = -1;
    let worst = 0;
    let along = 0;
    run(simulation, at, 0, 420, 2, (t) => {
      const dv = simulation.takeDeltaV([0, 0, 0]);
      const { vKmS } = at(t - 1);
      const speed = Math.hypot(...vKmS);
      along += (dv[0] * vKmS[0] + dv[1] * vKmS[1] + dv[2] * vKmS[2]) / speed;
      for (let k = 0; k < 3; k += 1) gained[k] += dv[k];
      worst = Math.max(worst, simulation.pointingErrorRad);
      if (finished < 0 && !simulation.reboosting) finished = t;
    });
    // 419,725 kg · 0.25 m/s / 364 N = 288 s.
    expect(finished).toBeGreaterThan(280);
    expect(finished).toBeLessThan(296);
    expect(simulation.deltaVMS).toBeCloseTo(0.25, 2);
    // The push is along the body's +X, which the balance attitude tilts a few degrees from the flight direction.
    expect(along / 0.25).toBeGreaterThan(0.97);
    expect(along / 0.25).toBeLessThan(1);
    expect(worst / DEG).toBeLessThan(0.5);
    // 364 N for 288 s at 290 s specific impulse is 37 kg; the thrusters that hold the attitude add a little.
    expect(simulation.propellantUsedKg).toBeGreaterThan(36);
    expect(simulation.propellantUsedKg).toBeLessThan(50);
  });

  it('follows its arrays: the balance attitude and the inertia move as the wings turn', () => {
    const simulation = fresh();
    const before = simulation.balanceAngleRad;
    const turned = articulate([], model, { sunBody: [0, 0, 1] });
    const moving = orbit(6_793, 51.64, turned);
    run(simulation, moving, 0, 600, 5);
    expect(Math.abs(simulation.balanceAngleRad - before) / DEG).toBeGreaterThan(0.05);
    // It trails a balance attitude that is still moving: under a tenth of a degree behind.
    expect(simulation.pointingErrorRad / DEG).toBeLessThan(0.1);
  });
});

/** The Earth's field as a dipole along its axis, 30,000 nT at the equator on the ground: a stand-in for tests only. */
const TEST_DIPOLE: GeomagneticField = {
  field(ecefKm, out) {
    const r = Math.hypot(ecefKm[0], ecefKm[1], ecefKm[2]);
    const scale = 30_000 * (6_371.2 / r) ** 3;
    const z = ecefKm[2] / r;
    out[0] = scale * 3 * z * (ecefKm[0] / r);
    out[1] = scale * 3 * z * (ecefKm[1] / r);
    out[2] = scale * (3 * z * z - 1);
    return out;
  }
};

describe('Hubble on its reaction wheels', () => {
  const model = spacecraftModelById('hubble');
  const hardware = controlHardwareFor(model)!;

  it('slews a quarter turn at the published six degrees a minute, in under twenty minutes, on wheels alone', () => {
    const at = orbit(6_913, 28.5);
    const simulation = new AttitudeSimulation(model, hardware);
    simulation.start(at(0));
    simulation.slew([0, 1, 0], Math.PI / 2);
    let arrived = -1;
    let fullest = 0;
    let fastest = 0;
    run(simulation, at, 0, 1_500, 5, (t) => {
      fullest = Math.max(fullest, simulation.storeFill);
      fastest = Math.max(fastest, Math.hypot(...simulation.rate));
      if (arrived < 0 && simulation.pointingErrorRad < 0.5 * DEG) arrived = t;
    });
    // Published: 90 degrees in about 15 minutes. With the published wheel torque and the model's inertia it takes about 17.
    expect(arrived / 60).toBeGreaterThan(15);
    expect(arrived / 60).toBeLessThan(18.5);
    expect(fastest / DEG).toBeGreaterThan(0.095);
    expect(fastest / DEG).toBeLessThan(0.105);
    expect(fullest).toBeLessThan(0.9);
    expect(simulation.mode).toBe('holding');
    expect(simulation.pointingErrorRad / DEG).toBeLessThan(0.02);
    expect(simulation.thrusters).toHaveLength(0);
    expect(simulation.propellantUsedKg).toBe(0);
  });

  it('sheds the momentum the gravity gradient feeds its wheels by leaning on the Earth\'s field', () => {
    // Pointed along the orbit's axis the telescope feels no gravity-gradient torque. Tilted twenty degrees
    // from it, it feels one that does not average out over an orbit.
    const withField = orbit(6_913, 28.5, [], TEST_DIPOLE);
    const simulation = new AttitudeSimulation(model, hardware);
    simulation.start(withField(0));
    simulation.slew([0, 1, 0], 20 * DEG);
    let fullest = 0;
    run(simulation, withField, 0, 4 * 5_700, 10, () => { fullest = Math.max(fullest, simulation.storeFill); });
    expect(simulation.magneticUnloading).toBe('field');
    expect(fullest).toBeLessThan(0.9);
    expect(simulation.pointingErrorRad / DEG).toBeLessThan(0.01);

    // Without torquers the same wheels fill up within a few orbits and the telescope can no longer hold still.
    const bare: ControlHardware = { ...hardware, torquerAm2: undefined };
    const helpless = new AttitudeSimulation(model, bare);
    helpless.start(withField(0));
    helpless.slew([0, 1, 0], 20 * DEG);
    const modes = new Set<string>();
    run(helpless, withField, 0, 6 * 5_700, 10, () => { modes.add(helpless.mode); });
    expect(helpless.magneticUnloading).toBe('none');
    expect(modes.has('saturated')).toBe(true);
    expect(helpless.pointingErrorRad / DEG).toBeGreaterThan(1);
  });

  it('says so when no field model is given and the torquers are taken on trust', () => {
    const at = orbit(6_913, 28.5);
    const simulation = new AttitudeSimulation(model, hardware);
    simulation.start(at(0));
    simulation.slew([0, 1, 0], 20 * DEG);
    run(simulation, at, 0, 4 * 5_700, 10);
    expect(simulation.magneticUnloading).toBe('assumed');
    expect(simulation.storeFill).toBeLessThan(0.9);
    expect(simulation.pointingErrorRad / DEG).toBeLessThan(0.01);
  });
});

/** A spinning body with two masts that draw out along ±X. */
function spinner(): SpacecraftModel {
  const mast = (label: string, direction: '+x' | '-x') => ({
    label, originM: [direction === '+x' ? 0.5 : -0.5, 0, 0] as Vec3, mount: heading(direction),
    drive: { kind: 'extend' as const, axis: 'x' as const },
    parts: [truss(`${label} girder`, 'x', [4, 0, 0], 8, [0.2, 0.2], 1, { massKg: 20 }), box(`${label} tip`, 'dark', [8, 0, 0], [0.2, 0.2, 0.2], { massKg: 30 })]
  });
  return {
    id: 'spinner', name: 'spinner', kind: 'science', massKg: 400, massBasis: 'representative', sources: [], assumptions: 'a test body',
    attitude: 'spin', spinPeriodS: 20, cd: 2.2, cr: 1.3,
    parts: [box('drum', 'gold-foil', [0, 0, 0], [1, 1, 1])], joints: [], assemblies: [mast('mast A', '+x'), mast('mast B', '-x')]
  };
}

describe('a free body', () => {
  it('slows its spin as its masts go out, keeping its angular momentum', () => {
    const model = spinner();
    const simulation = new AttitudeSimulation(model, null);
    const stowed = articulate([], model, { sunBody: [1, 0, 0], deployment: 0 });
    const at = orbit(42_164, 0.05);
    simulation.start({ ...at(0), driveStates: stowed });
    expect(simulation.mode).toBe('free');
    expect(simulation.rate[2]).toBeCloseTo((2 * Math.PI) / 20, 12);
    const before = inertialMomentum([0, 0, 0], simulation.state);
    // The masts go out over 200 s.
    let t = 0;
    for (let i = 1; i <= 200; i += 1) {
      t += 1;
      simulation.advance({ ...at(t), driveStates: articulate([], model, { sunBody: [1, 0, 0], deployment: i / 200 }) }, 1);
    }
    // At rest, fully out.
    simulation.advance({ ...at(t + 1), driveStates: [1, 1] }, 1);
    const after = inertialMomentum([0, 0, 0], simulation.state);
    // So far out, the gravity gradient is under a ten-thousandth of a newton metre: the momentum is kept to a part in a thousand.
    for (let k = 0; k < 3; k += 1) expect(Math.abs(after[k] - before[k]) / Math.hypot(...before)).toBeLessThan(1e-3);
    const izzStowed = massProperties(model, stowed).inertiaKgM2[2];
    const izzOut = massProperties(model, [1, 1]).inertiaKgM2[2];
    expect(izzOut / izzStowed).toBeGreaterThan(20);
    expect(simulation.rate[2]).toBeCloseTo(((2 * Math.PI) / 20) * (izzStowed / izzOut), 4);
  });

  it('tumbles on with nothing steering it: a spent stage keeps its momentum over a quarter of an hour', () => {
    const model = spacecraftModelById('falcon-9-second-stage');
    expect(controlHardwareFor(model)).toBeNull();
    const at = orbit(6_900, 53);
    const simulation = new AttitudeSimulation(model, null, 41_000);
    simulation.start(at(0));
    const tensor = inertiaTensor(massProperties(model));
    const before = Math.hypot(...inertialMomentum([0, 0, 0], simulation.state));
    run(simulation, at, 0, 900, 5);
    expect(simulation.mode).toBe('free');
    const after = Math.hypot(...inertialMomentum([0, 0, 0], simulation.state));
    // The gravity gradient is all that acts: it changes the momentum by a few percent at most in this time.
    expect(Math.abs(after / before - 1)).toBeLessThan(0.1);
    const turning = bodyRate([0, 0, 0], invertTensor(tensor), simulation.state.momentumBody, [0, 0, 0]);
    expect(Math.hypot(...turning)).toBeGreaterThan(0.01);
    expect(rotateByQuaternion([0, 0, 0], simulation.state.q, [1, 0, 0]).every(Number.isFinite)).toBe(true);
  });
});

describe('a jump too long to follow', () => {
  it('is refused: the craft is put on target and the caller told', () => {
    const model = spacecraftModelById('iss');
    const at = orbit(6_793, 51.64);
    const simulation = new AttitudeSimulation(model, controlHardwareFor(model));
    simulation.start(at(0));
    simulation.disturb([0, 5e-5, 0]);
    const limit = MAX_STEPS_PER_ADVANCE * 2;
    expect(simulation.stepsFor(limit + 100)).toBeGreaterThan(MAX_STEPS_PER_ADVANCE);
    expect(simulation.advance(at(limit + 100), limit + 100)).toBe(false);
    expect(simulation.coarse).toBe(true);
    expect(simulation.pointingErrorRad).toBe(0);
    expect(simulation.advance(at(limit + 110), 10)).toBe(true);
    expect(simulation.coarse).toBe(false);
    expect(simulation.pointingErrorRad / DEG).toBeLessThan(0.01);
  });
});

describe('a geostationary satellite opening its folded solar wings', () => {
  it('holds its attitude on its wheels while the wings unfold, with no propellant and its momentum kept', () => {
    const model = spacecraftModelById('wgs');
    const at = orbit(42_164, 0.05);
    const states = (deployment: number) => articulate([], model, { sunBody: [0.6, 0, -0.8], deployment });
    const simulation = new AttitudeSimulation(model, controlHardwareFor(model));
    simulation.start({ ...at(0), driveStates: states(0) });
    const before = inertialMomentum([0, 0, 0], simulation.state);
    let worst = 0;
    // Ten minutes to unfold, five more to settle.
    for (let t = 1; t <= 900; t += 1) {
      simulation.advance({ ...at(t), driveStates: states(Math.min(1, t / 600)) }, 1);
      worst = Math.max(worst, simulation.pointingErrorRad);
    }
    expect(simulation.mode).toBe('holding');
    expect(worst / DEG).toBeLessThan(0.01);
    expect(simulation.propellantUsedKg).toBe(0);
    // Two wings of 18.8 m swing out: more than three times the inertia about the flight axis.
    const folded = massProperties(model, states(0)).inertiaKgM2;
    const open = massProperties(model, states(1)).inertiaKgM2;
    expect(open[0] / folded[0]).toBeGreaterThan(3);
    expect(open[1] / folded[1]).toBeLessThan(1.05);
    // Nothing outside pushed on it but a gravity gradient of under a thousandth of a newton metre.
    const after = inertialMomentum([0, 0, 0], simulation.state);
    for (let k = 0; k < 3; k += 1) expect(Math.abs(after[k] - before[k])).toBeLessThan(0.05);
  });
});

describe('every steered model', () => {
  it('holds its steering law for ten minutes on its own hardware', () => {
    for (const model of allSpacecraftModels()) {
      const hardware = controlHardwareFor(model);
      if (!hardware) continue;
      const geostationary = /geo|goes|tdrs|meteosat/.test(model.id);
      const aKm = geostationary ? 42_164 : model.kind === 'navigation' ? 26_560 : 7_000;
      const n = Math.sqrt(EARTH_MU_KM3_S2 / aKm ** 3);
      const at = (t: number): AttitudeContext => {
        const rKm: Vec3 = [0, 0, 0];
        const vKmS: Vec3 = [0, 0, 0];
        classicalToCartesian({ aKm, e: 0.001, iRad: geostationary ? 0.001 : 0.9, raanRad: 0.3, argPeriapsisRad: 0.2, meanAnomalyRad: 1 + n * t }, rKm, vKmS);
        const jd = 2_461_400.5 + t / 86_400;
        return { jd, rKm, vKmS, sunKm: sunPositionEciKm([0, 0, 0], jd), driveStates: [] };
      };
      const simulation = new AttitudeSimulation(model, hardware);
      simulation.start(at(0));
      let worst = 0;
      for (let t = 5; t <= 600; t += 5) {
        simulation.advance(at(t), 5);
        worst = Math.max(worst, simulation.pointingErrorRad);
      }
      expect(`${model.id}: ${simulation.mode}`).toBe(`${model.id}: holding`);
      expect(`${model.id}: ${worst < (0.05 * Math.PI) / 180}`).toBe(`${model.id}: true`);
      expect(simulation.storeFill).toBeLessThan(0.5);
    }
  });
});
