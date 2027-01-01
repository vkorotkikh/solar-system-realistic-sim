/** dy/dt = f(t, y), written into `dydt`. */
export type Derivative = (t: number, y: Float64Array, dydt: Float64Array) => void;

/** One classical fourth-order Runge-Kutta step, in place. */
export function createRk4(dimension: number): (f: Derivative, t: number, y: Float64Array, h: number) => void {
  const k1 = new Float64Array(dimension);
  const k2 = new Float64Array(dimension);
  const k3 = new Float64Array(dimension);
  const k4 = new Float64Array(dimension);
  const stage = new Float64Array(dimension);
  return (f, t, y, h) => {
    f(t, y, k1);
    for (let i = 0; i < dimension; i += 1) stage[i] = y[i] + 0.5 * h * k1[i];
    f(t + 0.5 * h, stage, k2);
    for (let i = 0; i < dimension; i += 1) stage[i] = y[i] + 0.5 * h * k2[i];
    f(t + 0.5 * h, stage, k3);
    for (let i = 0; i < dimension; i += 1) stage[i] = y[i] + h * k3[i];
    f(t + h, stage, k4);
    for (let i = 0; i < dimension; i += 1) y[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  };
}

export interface AdaptiveOptions {
  /** Relative tolerance per component. */
  rtol: number;
  /** Absolute tolerance per component, in the component's own unit. */
  atol: ArrayLike<number>;
  /** First step to try; the integrator shrinks or grows it. */
  initialStep?: number;
  maxStep?: number;
  maxSteps?: number;
}

export interface AdaptiveResult {
  steps: number;
  rejected: number;
  /** The step the controller would take next: pass it back as `initialStep`. */
  nextStep: number;
}

// Dormand & Prince (1980), "A family of embedded Runge-Kutta formulae",
// J. Comput. Appl. Math. 6, 19-26: the 5(4) pair with first-same-as-last.
const A21 = 1 / 5;
const A31 = 3 / 40, A32 = 9 / 40;
const A41 = 44 / 45, A42 = -56 / 15, A43 = 32 / 9;
const A51 = 19372 / 6561, A52 = -25360 / 2187, A53 = 64448 / 6561, A54 = -212 / 729;
const A61 = 9017 / 3168, A62 = -355 / 33, A63 = 46732 / 5247, A64 = 49 / 176, A65 = -5103 / 18656;
const B1 = 35 / 384, B3 = 500 / 1113, B4 = 125 / 192, B5 = -2187 / 6784, B6 = 11 / 84;
const E1 = 71 / 57600, E3 = -71 / 16695, E4 = 71 / 1920, E5 = -17253 / 339200, E6 = 22 / 525, E7 = -1 / 40;

/**
 * Adaptive Dormand-Prince 5(4) integrator for one fixed dimension. `integrate`
 * advances y in place from t0 to t1 (either direction) and lands on t1 exactly.
 */
export function createDormandPrince(dimension: number): {
  integrate: (f: Derivative, t0: number, y: Float64Array, t1: number, options: AdaptiveOptions) => AdaptiveResult;
} {
  const k1 = new Float64Array(dimension);
  const k2 = new Float64Array(dimension);
  const k3 = new Float64Array(dimension);
  const k4 = new Float64Array(dimension);
  const k5 = new Float64Array(dimension);
  const k6 = new Float64Array(dimension);
  const k7 = new Float64Array(dimension);
  const stage = new Float64Array(dimension);
  const next = new Float64Array(dimension);

  function integrate(f: Derivative, t0: number, y: Float64Array, t1: number, options: AdaptiveOptions): AdaptiveResult {
    const span = t1 - t0;
    const result: AdaptiveResult = { steps: 0, rejected: 0, nextStep: options.initialStep ?? span };
    if (span === 0) return result;
    const direction = Math.sign(span);
    const maxStep = Math.min(Math.abs(span), options.maxStep ?? Infinity);
    const maxSteps = options.maxSteps ?? 10_000_000;
    let h = Math.min(Math.abs(options.initialStep ?? span / 100), maxStep);
    let t = t0;
    let lastFullStep = h;
    f(t, y, k1);
    while ((t1 - t) * direction > 0) {
      if (result.steps + result.rejected >= maxSteps) throw new Error('Dormand-Prince step budget exhausted');
      const remaining = Math.abs(t1 - t);
      const clipped = h >= remaining;
      const step = direction * (clipped ? remaining : h);
      for (let i = 0; i < dimension; i += 1) stage[i] = y[i] + step * A21 * k1[i];
      f(t + step / 5, stage, k2);
      for (let i = 0; i < dimension; i += 1) stage[i] = y[i] + step * (A31 * k1[i] + A32 * k2[i]);
      f(t + (3 * step) / 10, stage, k3);
      for (let i = 0; i < dimension; i += 1) stage[i] = y[i] + step * (A41 * k1[i] + A42 * k2[i] + A43 * k3[i]);
      f(t + (4 * step) / 5, stage, k4);
      for (let i = 0; i < dimension; i += 1) {
        stage[i] = y[i] + step * (A51 * k1[i] + A52 * k2[i] + A53 * k3[i] + A54 * k4[i]);
      }
      f(t + (8 * step) / 9, stage, k5);
      for (let i = 0; i < dimension; i += 1) {
        stage[i] = y[i] + step * (A61 * k1[i] + A62 * k2[i] + A63 * k3[i] + A64 * k4[i] + A65 * k5[i]);
      }
      f(t + step, stage, k6);
      for (let i = 0; i < dimension; i += 1) {
        next[i] = y[i] + step * (B1 * k1[i] + B3 * k3[i] + B4 * k4[i] + B5 * k5[i] + B6 * k6[i]);
      }
      f(t + step, next, k7);
      let sum = 0;
      for (let i = 0; i < dimension; i += 1) {
        const error = step * (E1 * k1[i] + E3 * k3[i] + E4 * k4[i] + E5 * k5[i] + E6 * k6[i] + E7 * k7[i]);
        const tolerance = options.atol[i] + options.rtol * Math.max(Math.abs(y[i]), Math.abs(next[i]));
        sum += (error / tolerance) ** 2;
      }
      const errorNorm = Math.sqrt(sum / dimension);
      const factor = errorNorm === 0 ? 5 : Math.min(5, Math.max(0.2, 0.9 * errorNorm ** -0.2));
      if (errorNorm <= 1) {
        t = clipped ? t1 : t + step;
        y.set(next);
        k1.set(k7);
        result.steps += 1;
        // A step cut short to land on t1 says nothing about the size the problem allows.
        if (!clipped) lastFullStep = Math.min(maxStep, Math.abs(step) * factor);
        h = lastFullStep;
      } else {
        result.rejected += 1;
        h = Math.abs(step) * Math.min(1, factor);
        lastFullStep = h;
      }
    }
    result.nextStep = lastFullStep;
    return result;
  }

  return { integrate };
}
