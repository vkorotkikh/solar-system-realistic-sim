import { Euler, Quaternion, Vector3 } from 'three';
import { HORIZON, type CourseBurn, type CourseFrame } from './coursePropagation';
import type { CourseForecast, CourseHazard, CoursePoint } from './courseTypes';
import type { MarsFlight } from './marsFlight';
import { driveImpulsePerKg } from './vehicles';

type Evaluation = { path: CoursePoint[]; hazard?: CourseHazard; clearance: number; unresolved: boolean };
const STEP = Math.PI / 36;

// Accepting a route resets manual hold to the hull's current orientation, then
// applies these two angles together. Propagate the actual 5° snapped direction.
function manualTurn(f: MarsFlight, aim: Vector3, urgent = false) {
  const { orientation, omega } = f.attitude;
  const local = aim.clone().normalize().applyQuaternion(orientation.clone().invert());
  const pitch = Math.round(Math.asin(Math.max(-1, Math.min(1, local.y))) / STEP) * STEP;
  const yaw = Math.abs(pitch) === Math.PI / 2 ? 0 : Math.round(Math.atan2(local.x, local.z) / STEP) * STEP;
  const target = orientation.clone().multiply(new Quaternion().setFromEuler(new Euler(-pitch, yaw, 0, 'YXZ'))).normalize();
  const direction = new Vector3(0, 0, 1).applyQuaternion(target);

  // Budget a rest-to-rest turn plus damping of any previous spin. Check the
  // result against the actual steering model before offering a route.
  const angle = orientation.angleTo(target);
  const { jetN, pitchArmM, rollArmM } = f.vehicle.rcs;
  const i = f.properties.inertia.elements;
  // For an urgent single-axis turn, budget only pitch/yaw inertia and
  // try the earlier coast sample. This leaves at least 15 s to settle
  // before ignition, which tryBurn verifies with the steering replay.
  // Combined turns still need roll torque.
  const singleAxis = urgent && (!yaw || !pitch);
  const transverse = Math.max(i[0], i[4]) / pitchArmM;
  const inverseAccel = (singleAxis ? transverse : Math.hypot(transverse, i[8] / rollArmM)) / jetN;
  const spin = omega.length();
  const settle = spin * inverseAccel;
  const seconds = settle + 2 * Math.sqrt((angle + spin * settle / 2) * inverseAccel);
  const samples = singleAxis ? Math.floor(seconds / 5) : Math.ceil(seconds / 5);
  const delay = angle < 1e-6 && spin < .0001 ? 5 : 20 + 5 * samples;
  return { yaw, pitch, direction, target, delay };
}

function coastAt(delay: number, index: number, frames: CourseFrame[], path: CoursePoint[]) {
  const i = frames.findIndex(frame => frame.time === delay);
  if (i < 1 || !path[i + 1] || path[i + 1].time !== frames[i + 1].time) return;
  const centre = frames[i].sources[index];
  const r = path[i].position.clone().sub(centre.centre);
  // On equal Verlet coast steps, the centred position difference gives
  // the velocity at this sample, including the gravity half-kicks.
  const v = path[i + 1].position.clone().sub(path[i - 1].position)
    .divideScalar(path[i + 1].time - path[i - 1].time).sub(centre.velocity);
  return { r, v };
}

// Aim for the tangential circular velocity at ignition. A long turn can move
// that bearing appreciably, so refine it with the shared coast samples.
function circularTurn(f: MarsFlight, index: number, frames: CourseFrame[], path: CoursePoint[], normal: Vector3) {
  const source = frames[0].sources[index];
  let r = f.position.clone().sub(source.centre);
  let v = f.velocity.clone().sub(source.velocity);
  let delay = 0;
  for (let iteration = 0; iteration < 4; iteration++) {
    const change = new Vector3().crossVectors(normal, r).setLength(Math.sqrt(source.mu / r.length())).sub(v);
    if (!change.lengthSq()) return;
    const turn = manualTurn(f, change);
    if (turn.delay === delay || iteration === 3) return { turn, deltaV: change.length() };
    delay = turn.delay;
    const coast = coastAt(delay, index, frames, path);
    if (!coast) return;
    ({ r, v } = coast);
  }
}

export function suggestCourse(f: MarsFlight, hazard: Pick<CourseHazard, 'body' | 'clearance'>,
  frames: CourseFrame[], path: CoursePoint[],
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
    const candidate = { direction, acceleration, delay, duration };
    if (!clear(evaluate(candidate))) return;
    const steering = f.attitude.clone();
    steering.step(delay, target, f.properties.inertia);
    if (steering.orientation.angleTo(target) > .001 || steering.omega.length() > .0003) return;
    // Only replay promising burns with full steering and engine dynamics.
    const trial = evaluate({ ...candidate, target });
    if (!clear(trial)) return;
    const angle = Math.round(f.bow.angleTo(direction) * 180 / Math.PI);
    const action = `Coast · ${angle ? 'turn ' + angle + '°' : 'hold'} · +${delay}s ${gravityG}g × ${duration}s`;
    const burn = { yaw, pitch, delay, duration, gravityG };
    return { action, direction, burn, path: trial.path, clearance: trial.clearance };
  }

  const index = frames[0].sources.findIndex(b => b.name === hazard.body.name);
  const source = frames[0].sources[index];
  const local = source?.mu > 0 && outward.length() <= 6 * source.radius;
  const circular = local && circularTurn(f, index, frames, path, normal);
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

  // A late dive may leave too little time for a circularizing turn. Tilt
  // outward thrust toward prograde to turn sooner and raise periapsis.
  // Estimate the time to arrest descent, then update the local vertical
  // at cutoff under constant acceleration. The full replay checks the result.
  if (local && maximum > 0 && outward.dot(velocity) < 0) {
    normal.normalize();
    for (const degrees of [10, 20, 25, 60]) {
      const turn = manualTurn(f, outward.clone().applyAxisAngle(normal, degrees * Math.PI / 180), true);
      const coast = coastAt(turn.delay, index, frames, path);
      if (!coast) continue;
      const { r, v } = coast;
      const a = turn.direction.clone().multiplyScalar(maximum * f.vehicle.standardGravity)
        .addScaledVector(r, -source.mu / r.length() ** 3);
      const seconds = -v.dot(r) / a.dot(r);
      if (!(seconds > 0 && seconds <= HORIZON - turn.delay)) continue;
      const cutoff = r.addScaledVector(v, seconds).addScaledVector(a, seconds ** 2 / 2);
      const route = tryBurn(turn, maximum, Math.round(-v.dot(cutoff) / a.dot(cutoff)));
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
