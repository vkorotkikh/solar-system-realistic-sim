import { Euler, Quaternion, Vector3 } from 'three';
import { Attitude } from './attitude';
import { HORIZON, type CourseBurn } from './coursePropagation';
import type { CourseForecast, CourseHazard, CoursePoint } from './courseTypes';
import type { MarsFlight } from './marsFlight';
import { driveImpulsePerKg } from './vehicles';

type Evaluation = { path: CoursePoint[]; hazard?: CourseHazard; clearance: number; unresolved: boolean };
const STEP = Math.PI / 36;

// Heading presets track a moving reference. Instead use the same 5° manual inputs
// as flightController, yaw first then pitch, and propagate the actual snapped aim.
function manualTurn(f: MarsFlight, aim: Vector3) {
  const { orientation, omega } = f.attitude;
  const local = aim.clone().normalize().applyQuaternion(orientation.clone().invert());
  const pitch = Math.round(Math.asin(Math.max(-1, Math.min(1, local.y))) / STEP);
  const yaw = Math.abs(pitch) === 18 ? 0 : Math.round(Math.atan2(local.x, local.z) / STEP);
  const keys = (yaw ? ' ' + (yaw > 0 ? 'A' : 'D') + '×' + Math.abs(yaw) : '')
    + (pitch ? ' ' + (pitch > 0 ? 'W' : 'S') + '×' + Math.abs(pitch) : '');
  const target = orientation.clone().multiply(new Quaternion().setFromEuler(new Euler(-pitch * STEP, yaw * STEP, 0, 'YXZ')));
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
  return { keys, direction, target, delay };
}

export function suggestCourse(f: MarsFlight, hazard: CourseHazard,
  evaluate: (burn: CourseBurn | null) => Evaluation): CourseForecast['alternative'] {
  if (f.impact || f.driveLocked || !(f.propellant > 0)) return;
  const clear = (trial: Evaluation) => !trial.hazard && !trial.unresolved && Number.isFinite(trial.clearance)
    && trial.clearance > hazard.clearance && trial.path.at(-1)?.time === HORIZON;
  if (f.demand) {
    const trial = evaluate(null);
    if (clear(trial)) return { action: 'Cut thrust · coast', direction: null, path: trial.path, clearance: trial.clearance };
  }
  // In Manual the next key modifies the queued target, not the current bow.
  if (f.heading === 'manual' && !f.pilot?.active && f.turnRemaining > .0001) return;

  const outward = f.position.clone().sub(hazard.body.centre);
  const velocity = f.velocity.clone().sub(hazard.body.velocity);
  const normal = outward.clone().cross(velocity);
  // Head-on encounters have no orbital normal. Try both sides of the approach.
  if (normal.lengthSq() < 1e-12) {
    const axis = Math.abs(outward.x) < .9 * outward.length() ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    normal.crossVectors(outward, axis);
  }

  const maximum = Math.floor(f.sustainedGravity * 100) / 100;
  const profiles = [[1, 120], [5, 60], [maximum, 240]];
  const tried = new Set<string>();
  for (const aim of [outward, velocity.clone().negate(), f.bow, normal, normal.clone().negate(), velocity]) {
    if (!aim.lengthSq()) continue;
    const { keys, direction, target, delay } = manualTurn(f, aim);
    if (tried.has(keys) || !(delay < hazard.time)) continue;
    tried.add(keys);
    for (const [g, seconds] of profiles) {
      if (!(g > 0 && g <= maximum)) continue;
      const acceleration = g * f.vehicle.standardGravity;
      // Upper bound on propellant flow at the initial mass, including steering.
      const flow = f.mass * acceleration / driveImpulsePerKg(f.vehicle) + f.attitude.maxFlow;
      const available = (f.propellant - delay * f.attitude.maxFlow) / flow;
      const duration = Math.floor(Math.min(seconds, HORIZON - delay, available));
      if (!(duration >= 5)) continue;
      const trial = evaluate({ direction, acceleration, delay, duration });
      if (!clear(trial)) continue;
      const turn = new Attitude(f.bow, f.vehicle);
      turn.orientation.copy(f.attitude.orientation);
      turn.omega.copy(f.attitude.omega);
      turn.step(delay, target, f.properties.inertia);
      if (turn.orientation.angleTo(target) > .001 || turn.omega.length() > .0003) break;
      const action = `Coast · Manual${keys} · +${delay}s ${g}g × ${duration}s`;
      return { action, direction, path: trial.path, clearance: trial.clearance };
    }
  }
}
