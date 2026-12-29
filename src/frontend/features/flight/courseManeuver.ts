import { Euler, Quaternion, Vector3 } from 'three';
import { HORIZON, type CourseBurn, type CourseFrame } from './coursePropagation';
import type { CourseForecast, CourseHazard, CoursePoint } from './courseTypes';
import type { MarsFlight } from './marsFlight';
import { driveImpulsePerKg } from './vehicles';

type Evaluation = { path: CoursePoint[]; hazard?: CourseHazard; clearance: number; unresolved: boolean };
const STEP = Math.PI / 36;

// Accepting a route resets manual hold to the hull's current orientation, then
// applies these two angles together. Propagate the actual 5° snapped direction.
function manualTurn(f: MarsFlight, aim: Vector3) {
  const { orientation, omega } = f.attitude;
  const local = aim.clone().normalize().applyQuaternion(orientation.clone().invert());
  const pitch = Math.round(Math.asin(Math.max(-1, Math.min(1, local.y))) / STEP) * STEP;
  const yaw = Math.abs(pitch) === Math.PI / 2 ? 0 : Math.round(Math.atan2(local.x, local.z) / STEP) * STEP;
  const target = orientation.clone().multiply(new Quaternion().setFromEuler(new Euler(-pitch, yaw, 0, 'YXZ')));
  const direction = new Vector3(0, 0, 1).applyQuaternion(target);

  // Budget a rest-to-rest turn plus damping of any previous spin. Check the
  // result against the actual steering model before offering a route.
  const angle = orientation.angleTo(target);
  const { jetN, pitchArmM, rollArmM } = f.vehicle.rcs;
  const i = f.properties.inertia.elements;
  const inverseAccel = Math.hypot(Math.max(i[0], i[4]) / pitchArmM, i[8] / rollArmM) / jetN;
  const spin = omega.length();
  const settle = spin * inverseAccel;
  const seconds = settle + 2 * Math.sqrt((angle + spin * settle / 2) * inverseAccel);
  const delay = angle < 1e-6 && spin < .0001 ? 5 : 20 + 5 * Math.ceil(seconds / 5);
  return { yaw, pitch, direction, target, delay };
}

// Aim for the tangential circular velocity at ignition. A long turn can move
// that bearing appreciably, so refine it with the shared coast samples.
function circularTurn(f: MarsFlight, body: string, frames: CourseFrame[], path: CoursePoint[], normal: Vector3) {
  const index = frames[0].sources.findIndex(b => b.name === body);
  const source = frames[0].sources[index];
  if (!source?.mu || f.position.distanceTo(source.centre) > 6 * source.radius) return;
  const r = f.position.clone().sub(source.centre);
  const v = f.velocity.clone().sub(source.velocity);
  let delay = 0;
  for (let iteration = 0; iteration < 4; iteration++) {
    const change = new Vector3().crossVectors(normal, r).setLength(Math.sqrt(source.mu / r.length())).sub(v);
    if (!change.lengthSq()) return;
    const turn = manualTurn(f, change);
    if (turn.delay === delay || iteration === 3) return { turn, deltaV: change.length() };
    delay = turn.delay;
    const i = frames.findIndex(frame => frame.time === delay);
    if (i < 1 || !path[i + 1] || path[i + 1].time !== frames[i + 1].time) return;
    const centre = frames[i].sources[index];
    r.subVectors(path[i].position, centre.centre);
    // On equal Verlet coast steps, the centred position difference gives
    // the velocity at this sample, including the gravity half-kicks.
    v.subVectors(path[i + 1].position, path[i - 1].position)
      .divideScalar(path[i + 1].time - path[i - 1].time).sub(centre.velocity);
  }
}

export function suggestCourse(f: MarsFlight, hazard: CourseHazard, frames: CourseFrame[], path: CoursePoint[],
  evaluate: (burn: CourseBurn | null) => Evaluation): CourseForecast['alternative'] {
  if (f.impact || f.driveLocked || !(f.propellant > 0)) return;
  const clear = (trial: Evaluation) => !trial.hazard && !trial.unresolved && Number.isFinite(trial.clearance)
    && trial.clearance > hazard.clearance && trial.path.at(-1)?.time === HORIZON;
  if (f.demand) {
    const trial = evaluate(null);
    if (clear(trial)) return { action: 'Cut thrust · coast', direction: null, path: trial.path, clearance: trial.clearance };
    path = trial.path;
  }

  const outward = f.position.clone().sub(hazard.body.centre);
  const velocity = f.velocity.clone().sub(hazard.body.velocity);
  const normal = outward.clone().cross(velocity);
  // Head-on encounters have no orbital normal. Try both sides of the approach.
  if (normal.lengthSq() < 1e-12) {
    const axis = Math.abs(outward.x) < .9 * outward.length() ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    normal.crossVectors(outward, axis);
  }

  const maximum = Math.floor(f.sustainedGravity * 100) / 100;
  function tryBurn(turn: ReturnType<typeof manualTurn>, gravityG: number, seconds: number) {
    const { yaw, pitch, direction, target, delay } = turn;
    if (!(gravityG > 0 && gravityG <= maximum && delay < path.at(-1)!.time)) return;
    const acceleration = gravityG * f.vehicle.standardGravity;
    // Upper bound on propellant flow at the initial mass, including steering.
    const flow = f.mass * acceleration / driveImpulsePerKg(f.vehicle) + f.attitude.maxFlow;
    const available = (f.propellant - delay * f.attitude.maxFlow) / flow;
    const duration = Math.floor(Math.min(seconds, HORIZON - delay, available));
    if (!(duration >= 5)) return;
    const trial = evaluate({ direction, acceleration, delay, duration });
    if (!clear(trial)) return;
    const steering = f.attitude.clone();
    steering.step(delay, target, f.properties.inertia);
    if (steering.orientation.angleTo(target) > .001 || steering.omega.length() > .0003) return;
    const angle = Math.round(f.bow.angleTo(direction) * 180 / Math.PI);
    const action = `Coast · ${angle ? 'turn ' + angle + '°' : 'hold'} · +${delay}s ${gravityG}g × ${duration}s`;
    const burn = { yaw, pitch, delay, duration, gravityG };
    return { action, direction, burn, path: trial.path, clearance: trial.clearance };
  }

  const circular = circularTurn(f, hazard.body.name, frames, path, normal);
  if (circular) {
    // Prefer a moderate burn. If it would descend through the guard during
    // braking, test the shorter burn at the ship's sustained limit.
    const preferred = circular.deltaV < 25 * f.vehicle.standardGravity ? 1 : 5;
    for (const g of new Set([Math.min(preferred, maximum), maximum])) {
      const duration = Math.round(circular.deltaV / (g * f.vehicle.standardGravity));
      const route = tryBurn(circular.turn, g, duration);
      if (route) return route;
    }
  }

  const profiles = [[1, 120], [5, 60], [maximum, 240]];
  const tried = new Set<string>();
  for (const aim of [outward, velocity.clone().negate(), f.bow, normal, normal.clone().negate(), velocity]) {
    if (!aim.lengthSq()) continue;
    const turn = manualTurn(f, aim);
    const key = turn.yaw + '/' + turn.pitch;
    if (tried.has(key)) continue;
    tried.add(key);
    for (const [g, seconds] of profiles) {
      const route = tryBurn(turn, g, seconds);
      if (route) return route;
    }
  }
}
