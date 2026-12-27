import { describe, expect, it } from 'vitest';
import { driveList } from './models/assembly';
import { spacecraftModelById } from './models/spacecraftCatalog';
import { boundingRadiusM } from './models/spacecraftModel';
import { toBodyFrame } from './physics/attitude';
import { EARTH_MU_KM3_S2 } from './physics/constants';
import type { ClassicalElements } from './physics/elements';
import type { Vec3 } from './physics/vec';
import { SatelliteSteering } from './satelliteSteering';
import { createSpacecraftPose, spacecraftPose } from './spacecraftPose';

const JD = 2_461_400.5;
const DEG = Math.PI / 180;
const A_KM = 6_793;
const RATE = Math.sqrt(EARTH_MU_KM3_S2 / A_KM ** 3);
const elementsAt = (seconds: number): ClassicalElements => ({
  aKm: A_KM, e: 0.0005, iRad: 51.64 * DEG, raanRad: 0.5, argPeriapsisRad: 1, meanAnomalyRad: RATE * seconds
});
const angleBetween = (a: readonly number[], b: readonly number[]) => Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));

/** Fly `id` for `seconds` in frames of `frame` seconds from `from`, as the model layer does. */
function flyFor(steering: SatelliteSteering, id: string, modelId: string, from: number, seconds: number, frame: number) {
  const model = spacecraftModelById(modelId);
  const pose = createSpacecraftPose();
  let flown = null;
  let t = from;
  for (let i = 0; i < Math.round(seconds / frame); i += 1) {
    t += frame;
    const jd = JD + t / 86_400;
    spacecraftPose(pose, model, elementsAt(t), jd, 7, steering.deployment(id, jd));
    flown = steering.fly(id, model, 7, pose, jd);
  }
  return { pose, flown, t, model };
}

describe('flying drawn spacecraft on their own hardware', () => {
  it('faces the pose the way the simulation says, a few degrees off the steering law for the station', () => {
    const steering = new SatelliteSteering();
    const { pose, flown, t, model } = flyFor(steering, 'iss', 'iss', 0, 600, 1);
    expect(flown).not.toBeNull();
    expect(flown).toBe(steering.simulationOf('iss'));
    expect(flown!.mode).toBe('holding');
    const law = spacecraftPose(createSpacecraftPose(), model, elementsAt(t), JD + t / 86_400, 7);
    // The station flies on its principal axes: its +X is the balance angle away from the law's.
    const tilt = angleBetween(pose.axes.x, law.axes.x);
    expect(tilt / DEG).toBeGreaterThan(2);
    expect(tilt).toBeLessThan(flown!.balanceAngleRad * 1.01);
    // The scene's axes are the same body axes in the ecliptic frame: still orthonormal.
    expect(Math.hypot(...pose.xEcliptic)).toBeCloseTo(1, 12);
    expect(pose.xEcliptic[0] * pose.zEcliptic[0] + pose.xEcliptic[1] * pose.zEcliptic[1] + pose.xEcliptic[2] * pose.zEcliptic[2]).toBeCloseTo(0, 12);
    // And the arrays were turned again for the tilted body: they differ from the law's.
    expect(pose.driveStates).toHaveLength(law.driveStates.length);
    expect(pose.driveStates.some((state, index) => Math.abs(state - law.driveStates[index]) > 0.01)).toBe(true);
  });

  it('takes a push from outside: it turns the craft, and saves small pushes up while they go on', () => {
    const steering = new SatelliteSteering();
    const { flown } = flyFor(steering, 'iss', 'iss', 0, 60, 1);
    const before = [...flown!.state.momentumBody];
    expect(steering.push('iss', [0.002, 0, 0], [0, 1e-6, 0], true)).toBe(true);
    expect(Math.hypot(...before.map((value, k) => flown!.state.momentumBody[k] - value))).toBeGreaterThan(0);
    const out: Vec3 = [0, 0, 0];
    // Two millimetres a second with more to come waits; once it has stopped it is handed over, turned to the inertial frame.
    expect(steering.takeDeltaV('iss', out)).toBeNull();
    expect(steering.takeDeltaV('iss', out)).not.toBeNull();
    expect(Math.hypot(...out)).toBeCloseTo(0.002, 9);
    expect(steering.push('nothing', [1, 0, 0], [0, 0, 0])).toBe(false);
  });

  it('draws the steering law for a frame when the clock jumps too far, then carries on from it', () => {
    const steering = new SatelliteSteering();
    const { model, t } = flyFor(steering, 'iss', 'iss', 0, 60, 1);
    const pose = createSpacecraftPose();
    const jump = t + 86_400;
    spacecraftPose(pose, model, elementsAt(jump), JD + jump / 86_400, 7);
    const law = [...pose.axes.x];
    expect(steering.fly('iss', model, 7, pose, JD + jump / 86_400)).toBeNull();
    expect(pose.axes.x).toEqual(law);
    // The same instant again: still the law.
    expect(steering.fly('iss', model, 7, pose, JD + jump / 86_400)).toBeNull();
    const after = flyFor(steering, 'iss', 'iss', jump, 30, 1);
    expect(after.flown).not.toBeNull();
    expect(after.flown!.pointingErrorRad / DEG).toBeLessThan(0.01);
  });

  it('starts over on the steering law when the clock runs backwards', () => {
    const steering = new SatelliteSteering();
    const { flown, model } = flyFor(steering, 'iss', 'iss', 0, 60, 1);
    steering.knock('iss');
    flyFor(steering, 'iss', 'iss', 60, 120, 1);
    expect(flown!.storeFill).toBeGreaterThan(0.1);
    const pose = createSpacecraftPose();
    spacecraftPose(pose, model, elementsAt(10), JD + 10 / 86_400, 7);
    expect(steering.fly('iss', model, 7, pose, JD + 10 / 86_400)).toBe(flown);
    expect(flown!.storeFill).toBeLessThan(0.01);
  });

  it('knocks a craft with two fifths of what its store holds', () => {
    const steering = new SatelliteSteering();
    expect(steering.knock('iss')).toBe(false);
    const { flown } = flyFor(steering, 'iss', 'iss', 0, 30, 1);
    expect(steering.knock('iss')).toBe(true);
    flyFor(steering, 'iss', 'iss', 30, 240, 2);
    expect(flown!.storeFill).toBeGreaterThan(0.3);
    expect(flown!.storeFill).toBeLessThan(0.5);
    expect(flown!.pointingErrorRad / DEG).toBeLessThan(0.15);
  });

  it('hands a reboost to the orbit in pieces of a centimetre a second, and the rest when the burn ends', () => {
    const steering = new SatelliteSteering();
    const { flown } = flyFor(steering, 'iss', 'iss', 0, 30, 1);
    flown!.reboost(0.25);
    const out: Vec3 = [0, 0, 0];
    const pieces: number[] = [];
    let total = 0;
    for (let t = 30; t < 400; t += 1) {
      const { pose } = flyFor(steering, 'iss', 'iss', t, 1, 1);
      const piece = steering.takeDeltaV('iss', out);
      if (!piece) continue;
      const size = Math.hypot(...piece);
      pieces.push(size);
      total += size;
      // A piece of the burn is along the body's +X. What is left at the end may be the attitude thrusters' crumbs.
      if (size >= 0.01) expect(toBodyFrame([0, 0, 0], pose.axes, piece)[0] / size).toBeGreaterThan(0.999);
    }
    expect(flown!.reboosting).toBe(false);
    expect(total).toBeCloseTo(0.25, 2);
    const whole = pieces.filter((size) => size >= 0.01);
    expect(whole.length).toBeGreaterThan(10);
    expect(whole.length).toBeLessThan(26);
    // While the thrusters fire nothing smaller is handed over; afterwards, only the remainder.
    expect(pieces.length - whole.length).toBeLessThan(4);
    expect(steering.takeDeltaV('nobody', out)).toBeNull();
  });

  it('keeps how far each craft has deployed, and runs a deployment over simulated time', () => {
    const steering = new SatelliteSteering();
    expect(steering.deployment('iss', JD)).toBe(1);
    steering.setDeployment('iss', 0.25);
    expect(steering.deployment('iss', JD + 5)).toBe(0.25);
    // From a quarter out, three quarters of the ten minutes remain.
    steering.deploy('iss', JD, 600);
    expect(steering.isDeploying('iss')).toBe(true);
    expect(steering.deployment('iss', JD + 225 / 86_400)).toBeCloseTo(0.625, 6);
    // The clock taken back before the start shows it as it was then.
    expect(steering.deployment('iss', JD - 1)).toBe(0.25);
    expect(steering.deployment('iss', JD + 451 / 86_400)).toBe(1);
    expect(steering.isDeploying('iss')).toBe(false);
    expect(steering.deployment('iss', JD)).toBe(1);
    steering.setDeployment('iss', -3);
    expect(steering.deployment('iss', JD)).toBe(0);
    steering.deploy('iss', JD, 600);
    steering.setDeployment('iss', 2);
    expect(steering.isDeploying('iss')).toBe(false);
    expect(steering.deployment('iss', JD)).toBe(1);
  });

  it('holds the station steady while its wings run out, and draws them part-way', () => {
    const steering = new SatelliteSteering();
    steering.setDeployment('iss', 0);
    const folded = flyFor(steering, 'iss', 'iss', 0, 60, 1);
    const model = folded.model;
    steering.deploy('iss', JD + 60 / 86_400, 600);
    const half = flyFor(steering, 'iss', 'iss', 60, 300, 1);
    // Half-way through, the first stage of each wing's masts is most of the way out and the second has not begun.
    const masts = driveList(model).map((assembly, index) => (assembly.drive?.kind === 'extend' ? half.pose.driveStates[index] : -1)).filter((state) => state >= 0);
    expect(masts).toHaveLength(16);
    expect(masts.filter((state) => state > 0.7 && state < 0.95)).toHaveLength(8);
    expect(masts.filter((state) => state === 0)).toHaveLength(8);
    const out = flyFor(steering, 'iss', 'iss', 360, 400, 1);
    expect(steering.isDeploying('iss')).toBe(false);
    expect(out.flown!.pointingErrorRad / DEG).toBeLessThan(0.1);
    expect(out.flown!.mode).toBe('holding');
    expect(boundingRadiusM(model)).toBeGreaterThan(50);
  });

  it('flies at most the number of craft it was given, dropping the one flown longest ago', () => {
    const steering = new SatelliteSteering(2);
    flyFor(steering, 'a', 'hubble', 0, 2, 1);
    flyFor(steering, 'b', 'gps-iif', 0, 2, 1);
    flyFor(steering, 'a', 'hubble', 2, 1, 1);
    flyFor(steering, 'c', 'iss', 0, 2, 1);
    expect(steering.simulationOf('a')).not.toBeNull();
    expect(steering.simulationOf('b')).toBeNull();
    expect(steering.simulationOf('c')).not.toBeNull();
    steering.release(new Set(['c']));
    expect(steering.simulationOf('a')).toBeNull();
    // A record that now stands for another model gets a new simulation.
    const before = steering.simulationOf('c');
    flyFor(steering, 'c', 'tiangong', 2, 1, 1);
    expect(steering.simulationOf('c')).not.toBe(before);
    expect(steering.simulationOf('c')!.model.id).toBe('tiangong');
    steering.clear();
    expect(steering.simulationOf('c')).toBeNull();
  });

  it('lets a dead body tumble freely', () => {
    const steering = new SatelliteSteering();
    const { flown, pose } = flyFor(steering, 'stage', 'falcon-9-second-stage', 0, 120, 0.5);
    expect(flown!.mode).toBe('free');
    expect(flown!.steering).toBe(false);
    expect(steering.knock('stage', [1, 0, 0])).toBe(true);
    expect(pose.axes.x.every(Number.isFinite)).toBe(true);
  });
});
