import { DAY_SECONDS } from './constants';
import { type ForceModel, type SpacecraftProperties } from './forceModel';
import { createDormandPrince, createRk4, type Derivative } from './integrators';
import { type Vec3 } from './vec';

/** Position (km) and velocity (km/s) in the equatorial J2000 frame at a JD(TDB). */
export interface CartesianState {
  jd: number;
  rKm: Vec3;
  vKmS: Vec3;
}

export interface CowellOptions {
  /** Relative tolerance of the adaptive integrator. Default 1e-12: about a centimetre a day in low orbit. */
  rtol?: number;
  /** Use fixed RK4 steps of this many seconds instead of the adaptive integrator. */
  fixedStepS?: number;
  /** Longest adaptive step, s. */
  maxStepS?: number;
  /** Call `onSample` at the start, then every this many seconds, then at the end. */
  sampleEveryS?: number;
  onSample?: (jd: number, rKm: Vec3, vKmS: Vec3) => void;
}

/**
 * Cowell's method: integrate the full acceleration in Cartesian coordinates.
 * The reference the mean-element propagator is checked against. Returns a new
 * state at `jdEnd`, earlier or later than the start.
 */
export function propagateCowell(
  forceModel: ForceModel,
  spacecraft: SpacecraftProperties,
  state: CartesianState,
  jdEnd: number,
  options: CowellOptions = {}
): CartesianState {
  const jd0 = state.jd;
  const y = Float64Array.of(state.rKm[0], state.rKm[1], state.rKm[2], state.vKmS[0], state.vKmS[1], state.vKmS[2]);
  const r: Vec3 = [0, 0, 0];
  const v: Vec3 = [0, 0, 0];
  const a: Vec3 = [0, 0, 0];
  const derivative: Derivative = (t, current, dydt) => {
    r[0] = current[0];
    r[1] = current[1];
    r[2] = current[2];
    v[0] = current[3];
    v[1] = current[4];
    v[2] = current[5];
    forceModel.acceleration(a, jd0 + t / DAY_SECONDS, r, v, spacecraft);
    dydt[0] = v[0];
    dydt[1] = v[1];
    dydt[2] = v[2];
    dydt[3] = a[0];
    dydt[4] = a[1];
    dydt[5] = a[2];
  };
  const sample = (t: number) => options.onSample?.(jd0 + t / DAY_SECONDS, [y[0], y[1], y[2]], [y[3], y[4], y[5]]);

  const totalS = (jdEnd - jd0) * DAY_SECONDS;
  const direction = Math.sign(totalS) || 1;
  const legS = options.onSample && options.sampleEveryS ? Math.abs(options.sampleEveryS) : Math.abs(totalS);
  const rtol = options.rtol ?? 1e-12;
  // Micrometres and nanometres per second: far below any model error here.
  const atol = [1e-9, 1e-9, 1e-9, 1e-12, 1e-12, 1e-12];
  const rk4 = options.fixedStepS ? createRk4(6) : null;
  const adaptive = rk4 ? null : createDormandPrince(6);
  let nextStep: number | undefined = Math.min(30, Math.abs(totalS) || 30);
  let t = 0;
  sample(0);
  while (Math.abs(totalS) - Math.abs(t) > 1e-9) {
    const target = direction * Math.min(Math.abs(totalS), Math.abs(t) + legS);
    if (rk4 && options.fixedStepS) {
      const steps = Math.max(1, Math.ceil(Math.abs(target - t) / Math.abs(options.fixedStepS) - 1e-9));
      const h = (target - t) / steps;
      for (let i = 0; i < steps; i += 1) rk4(derivative, t + i * h, y, h);
    } else if (adaptive) {
      nextStep = adaptive.integrate(derivative, t, y, target, {
        rtol, atol, initialStep: nextStep, maxStep: options.maxStepS
      }).nextStep;
    }
    t = target;
    sample(t);
  }
  return { jd: jdEnd, rKm: [y[0], y[1], y[2]], vKmS: [y[3], y[4], y[5]] };
}
