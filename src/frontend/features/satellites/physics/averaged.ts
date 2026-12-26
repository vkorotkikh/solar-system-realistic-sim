import { DAY_SECONDS, EARTH_EQUATORIAL_RADIUS_KM, EARTH_MU_KM3_S2, EARTH_ROTATION_RAD_S, EGM96_RADIUS_KM } from './constants';
import {
  EQ_A, EQ_H, EQ_K, EQ_L, EQ_P, EQ_Q,
  cartesianToEquinoctialArray,
  classicalToEquinoctial,
  equinoctialStateAtEccentricLongitude,
  equinoctialToClassical,
  solveEccentricLongitude,
  wrapToPi
} from './elements';
import { type ForceModel, type SpacecraftProperties } from './forceModel';
import { earthRotationAngleRad } from './frames';
import { zonalCoefficient } from './gravity';
import { type ReadonlyVec3, type Vec3 } from './vec';

const TWO_PI = Math.PI * 2;

/**
 * Mean orbital elements at an epoch, in the equatorial frame and with the
 * meaning PropagatedSatellite gives them in
 * ../../planetary/satellitePropagationCore.ts: the short-period wobble is
 * averaged out, and `aKm` is Brouwer's mean semi-major axis (see
 * brouwerFromKozaiMeanMotion for a TLE's mean motion).
 */
export interface MeanElements {
  epochJd: number;
  aKm: number;
  e: number;
  iRad: number;
  raanRad: number;
  argPeriapsisRad: number;
  meanAnomalyRad: number;
}

export interface AveragingOptions {
  /** Fewest quadrature nodes around the orbit. Default 16. */
  minNodes?: number;
  /** Most quadrature nodes, reached by eccentric orbits that dip into the air. Default 480. */
  maxNodes?: number;
}

export interface MeanElementPropagatorOptions extends AveragingOptions {
  /** Longest step of advanceTo, days. Default 0.5, which samples the Moon's month well. */
  maxStepDays?: number;
  /** advanceTo shortens a step so the semi-major axis moves no more than this, km. Default 1. */
  maxAxisChangeKm?: number;
  /** The orbit counts as decayed once its perigee is below this height, km. Default 120. */
  decayAltitudeKm?: number;
  /**
   * ... or once drag takes more than this off the semi-major axis in one
   * revolution, km. Default 10: a good fraction of the density scale height,
   * past which an average over a revolution no longer describes the motion.
   */
  decayAxisLossPerRevolutionKm?: number;
}

export interface AdvanceOptions {
  maxStepDays?: number;
  /** Polled before each step; return true to stop early. */
  deadline?: () => boolean;
}

const VELOCITY_PROBE_KM_S = 1e-6;
const J2 = zonalCoefficient(2);
/** How close revolutions per sidereal day must be to a whole number to count as resonant. */
const RESONANCE_BAND = 0.02;

/**
 * Whole revolutions per sidereal day, p, when the orbit repeats its ground
 * track daily (geostationary 1, GPS and Molniya 2) and the gravity model has
 * the tesseral order that resonates with it; otherwise 0. On such an orbit the
 * Earth-fixed gravity terms push the same way revolution after revolution.
 */
export function tesseralResonance(forceModel: ForceModel, aKm: number): number {
  if (!forceModel.hasTesserals) return 0;
  const revolutionsPerDay = Math.sqrt(EARTH_MU_KM3_S2 / (aKm * aKm * aKm)) / EARTH_ROTATION_RAD_S;
  const nearest = Math.round(revolutionsPerDay);
  if (nearest < 1 || nearest > forceModel.options.gravityOrder) return 0;
  return Math.abs(revolutionsPerDay - nearest) < RESONANCE_BAND ? nearest : 0;
}

/**
 * Mean rates of packed equinoctial elements [a, h, k, p, q, lambda] in km and
 * rad per second, by first-order averaging:
 *
 *   d(element)/dt = [0, 0, 0, 0, 0, n] + < (d element / d v) . a_pert >.
 *
 * The average is over the satellite's revolution with everything else held at
 * `jd`: the Sun, the Moon and the atmosphere are slow against one revolution.
 * Midpoint nodes in eccentric longitude F carry the weight r/a (dM = (r/a) dF),
 * which converges geometrically for the smooth, periodic integrand. The
 * partial derivative is a central difference of the Cartesian-to-equinoctial
 * map along a_pert.
 *
 * Gravity terms that turn with the Earth average to short- and daily-period
 * wobbles, which mean elements leave out, unless the orbit is resonant
 * (tesseralResonance). Then they are added with Greenwich at each node's own
 * time, over the p revolutions of one sidereal day, centred on `jd`.
 *
 * Returns the number of nodes used.
 */
export function averagedRates(
  forceModel: ForceModel,
  spacecraft: SpacecraftProperties,
  jd: number,
  elements: ArrayLike<number>,
  out: Float64Array | number[],
  options: AveragingOptions = {}
): number {
  const a = elements[EQ_A];
  const h = elements[EQ_H];
  const k = elements[EQ_K];
  const n = Math.sqrt(EARTH_MU_KM3_S2 / (a * a * a));
  const centre = solveEccentricLongitude(elements[EQ_L], h, k);
  const centreLongitude = centre + h * Math.cos(centre) - k * Math.sin(centre);
  const resonance = tesseralResonance(forceModel, a);
  const revolutions = resonance || 1;
  const nodes = nodeCount(forceModel, a, Math.hypot(h, k), options) * revolutions;
  const greenwich = resonance ? earthRotationAngleRad(jd) : 0;
  const { drag, dragCeilingKm, gravityDegree } = forceModel.options;
  // A 30 km margin covers the offset itself and the ellipsoid's flattening.
  const coupleDrag = drag && gravityDegree >= 2
    && a * (1 - Math.hypot(h, k)) - EARTH_EQUATORIAL_RADIUS_KM < dragCeilingKm + 30;
  const lifted: Vec3 = SCRATCH.lifted;
  const r: Vec3 = SCRATCH.r;
  const v: Vec3 = SCRATCH.v;
  const probe: Vec3 = SCRATCH.probe;
  const force: Vec3 = SCRATCH.force;
  const tesseral: Vec3 = SCRATCH.tesseral;
  const plus = SCRATCH.plus;
  const minus = SCRATCH.minus;
  for (let i = 0; i < 6; i += 1) out[i] = 0;
  for (let j = 0; j < nodes; j += 1) {
    const f = centre + TWO_PI * revolutions * ((j + 0.5) / nodes - 0.5);
    const sinF = Math.sin(f);
    const cosF = Math.cos(f);
    const weight = (1 - h * sinF - k * cosF) / nodes;
    equinoctialStateAtEccentricLongitude(elements, f, r, v);
    if (coupleDrag) {
      const factor = 1 + j2RadialOffsetKm(elements, r) / Math.hypot(r[0], r[1], r[2]);
      lifted[0] = r[0] * factor;
      lifted[1] = r[1] * factor;
      lifted[2] = r[2] * factor;
      forceModel.perturbationWithoutTesserals(force, jd, r, v, spacecraft, lifted);
    } else {
      forceModel.perturbationWithoutTesserals(force, jd, r, v, spacecraft);
    }
    if (resonance) {
      const sinceCentreS = (f + h * cosF - k * sinF - centreLongitude) / n;
      forceModel.tesseralAcceleration(tesseral, r, greenwich + EARTH_ROTATION_RAD_S * sinceCentreS);
      force[0] += tesseral[0];
      force[1] += tesseral[1];
      force[2] += tesseral[2];
    }
    const magnitude = Math.hypot(force[0], force[1], force[2]);
    if (!(magnitude > 0)) continue;
    const step = VELOCITY_PROBE_KM_S / magnitude;
    probe[0] = v[0] + step * force[0];
    probe[1] = v[1] + step * force[1];
    probe[2] = v[2] + step * force[2];
    cartesianToEquinoctialArray(plus, r, probe);
    probe[0] = v[0] - step * force[0];
    probe[1] = v[1] - step * force[1];
    probe[2] = v[2] - step * force[2];
    cartesianToEquinoctialArray(minus, r, probe);
    const scale = (weight * magnitude) / (2 * VELOCITY_PROBE_KM_S);
    for (let i = 0; i < 5; i += 1) out[i] += scale * (plus[i] - minus[i]);
    out[EQ_L] += scale * wrapToPi(plus[EQ_L] - minus[EQ_L]);
  }
  out[EQ_L] += n;
  return nodes;
}

/**
 * First-order J2 short-period change of the radius, km, at a point of the mean
 * orbit (Brouwer's theory in the form SGP4 uses; Hoots & Roehrich 1980):
 *
 *   dr = -(3/4) J2 (R/p)² sqrt(1 - e²) (3 cos² i - 1) r
 *        + (1/4) J2 (R²/p) (sin² i - 2 z²/r²),        p = a (1 - e²).
 *
 * The real satellite flies this much above or below its mean orbit: 10 km
 * below over the equator at 350 km, 5 km above on a polar orbit. Drag is taken
 * there, because the air thins by 2 % per km and a mean orbit that ignores it
 * misjudges the decay by up to 20 %. This is the one second-order (J2 times
 * drag) coupling the propagator includes.
 */
export function j2RadialOffsetKm(elements: ArrayLike<number>, rKm: ReadonlyVec3): number {
  const a = elements[EQ_A];
  const eSquared = elements[EQ_H] ** 2 + elements[EQ_K] ** 2;
  const tanHalfSquared = elements[EQ_P] ** 2 + elements[EQ_Q] ** 2;
  const cosI = (1 - tanHalfSquared) / (1 + tanHalfSquared);
  const semiLatus = a * (1 - eSquared);
  const range = Math.hypot(rKm[0], rKm[1], rKm[2]);
  const scale = (J2 * EGM96_RADIUS_KM * EGM96_RADIUS_KM) / semiLatus;
  return -0.75 * (scale / semiLatus) * Math.sqrt(1 - eSquared) * (3 * cosI * cosI - 1) * range
    + 0.25 * scale * (1 - cosI * cosI - (2 * rKm[2] * rKm[2]) / (range * range));
}

const SCRATCH = {
  r: [0, 0, 0] as Vec3,
  v: [0, 0, 0] as Vec3,
  probe: [0, 0, 0] as Vec3,
  force: [0, 0, 0] as Vec3,
  tesseral: [0, 0, 0] as Vec3,
  lifted: [0, 0, 0] as Vec3,
  plus: new Float64Array(6),
  minus: new Float64Array(6)
};

/**
 * Smooth forces need few nodes on a near-circular orbit; eccentricity adds
 * harmonics. Drag on an eccentric orbit is a spike at perigee about
 * sqrt(2H / (a e)) wide in eccentric anomaly (H: density scale height, taken
 * as 50 km), and the nodes must resolve it.
 */
function nodeCount(forceModel: ForceModel, aKm: number, e: number, options: AveragingOptions): number {
  const minNodes = options.minNodes ?? 16;
  const maxNodes = options.maxNodes ?? 480;
  let nodes = minNodes + Math.ceil(72 * e);
  const { drag, dragCeilingKm } = forceModel.options;
  if (drag && e > 1e-3 && aKm * (1 - e) - EARTH_EQUATORIAL_RADIUS_KM < dragCeilingKm) {
    const spikeWidth = Math.sqrt(100 / (aKm * e));
    nodes = Math.max(nodes, Math.ceil((3 * TWO_PI) / spikeWidth));
  }
  return Math.max(minNodes, Math.min(maxNodes, nodes));
}

/**
 * Semi-analytic propagator: carries mean elements forward under the averaged
 * perturbations with RK4 steps of hours to a day, where Cowell's method needs
 * steps of seconds. First order in the perturbations: J2-squared terms are
 * left out, short-period coupling is limited to drag (j2RadialOffsetKm), and
 * the daily wobbles from the Earth's longitude-dependent gravity are left out
 * on orbits that are not resonant.
 */
export class MeanElementPropagator {
  private readonly forceModel: ForceModel;
  private readonly spacecraft: SpacecraftProperties;
  private readonly options: MeanElementPropagatorOptions;
  private readonly state = new Float64Array(6);
  private readonly stage = new Float64Array(6);
  private readonly k1 = new Float64Array(6);
  private readonly k2 = new Float64Array(6);
  private readonly k3 = new Float64Array(6);
  private readonly k4 = new Float64Array(6);
  private readonly epochJd: number;
  private elapsedS = 0;
  private hasDecayed = false;
  private readonly maxStepDays: number;
  private readonly maxAxisChangeKm: number;
  private readonly decayAltitudeKm: number;
  private readonly decayAxisLossPerRevolutionKm: number;

  constructor(
    forceModel: ForceModel,
    spacecraft: SpacecraftProperties,
    initial: MeanElements,
    options: MeanElementPropagatorOptions = {}
  ) {
    this.forceModel = forceModel;
    this.spacecraft = spacecraft;
    this.options = options;
    const equinoctial = classicalToEquinoctial(initial);
    this.state[EQ_A] = equinoctial.aKm;
    this.state[EQ_H] = equinoctial.h;
    this.state[EQ_K] = equinoctial.k;
    this.state[EQ_P] = equinoctial.p;
    this.state[EQ_Q] = equinoctial.q;
    this.state[EQ_L] = equinoctial.meanLongitudeRad;
    this.epochJd = initial.epochJd;
    this.maxStepDays = options.maxStepDays ?? 0.5;
    this.maxAxisChangeKm = options.maxAxisChangeKm ?? 1;
    this.decayAltitudeKm = options.decayAltitudeKm ?? 120;
    this.decayAxisLossPerRevolutionKm = options.decayAxisLossPerRevolutionKm ?? 10;
    this.checkDecay();
  }

  /** JD(TDB) of the current mean elements. */
  get jd(): number {
    return this.epochJd + this.elapsedS / DAY_SECONDS;
  }

  /** True once the perigee is in the lower thermosphere or the orbit is collapsing; the state then stays put. */
  get decayed(): boolean {
    return this.hasDecayed;
  }

  /** Mean rates at the current state: km/s for a, 1/s for h, k, p, q, rad/s for the mean longitude. */
  rates(): { aKmS: number; h: number; k: number; p: number; q: number; meanLongitudeRadS: number } {
    const rate = this.k1;
    this.derivative(this.elapsedS, this.state, rate);
    return {
      aKmS: rate[EQ_A], h: rate[EQ_H], k: rate[EQ_K],
      p: rate[EQ_P], q: rate[EQ_Q], meanLongitudeRadS: rate[EQ_L]
    };
  }

  /** One RK4 step of the given length in days, forward or backward. No step-size safeguards. */
  step(dtDays: number): void {
    if (this.hasDecayed || dtDays === 0) return;
    this.derivative(this.elapsedS, this.state, this.k1);
    this.finishStep(dtDays * DAY_SECONDS);
  }

  /**
   * Step to a JD(TDB), forward or backward, keeping each step short enough for
   * the Moon's motion and for fast decay. Returns true when it got there,
   * false when the deadline cut it short or the orbit decayed on the way.
   */
  advanceTo(jd: number, options: AdvanceOptions = {}): boolean {
    const maxStepDays = Math.abs(options.maxStepDays ?? this.maxStepDays);
    for (;;) {
      const remainingDays = jd - this.jd;
      if (Math.abs(remainingDays) < 1e-9) return true;
      if (this.hasDecayed) return false;
      if (options.deadline?.()) return false;
      let stepDays = Math.min(Math.abs(remainingDays), maxStepDays);
      this.derivative(this.elapsedS, this.state, this.k1);
      const axisRateKmDay = Math.abs(this.k1[EQ_A]) * DAY_SECONDS;
      const periodDays = TWO_PI / (Math.sqrt(EARTH_MU_KM3_S2 / this.state[EQ_A] ** 3) * DAY_SECONDS);
      if (axisRateKmDay * periodDays > this.decayAxisLossPerRevolutionKm) {
        this.hasDecayed = true;
        return false;
      }
      if (axisRateKmDay * stepDays > this.maxAxisChangeKm) stepDays = this.maxAxisChangeKm / axisRateKmDay;
      this.finishStep(Math.sign(remainingDays) * stepDays * DAY_SECONDS);
    }
  }

  /** Mean elements at the current time, angles in [0, 2 pi). */
  elements(): MeanElements {
    const classical = equinoctialToClassical({
      aKm: this.state[EQ_A], h: this.state[EQ_H], k: this.state[EQ_K],
      p: this.state[EQ_P], q: this.state[EQ_Q], meanLongitudeRad: this.state[EQ_L]
    });
    return { epochJd: this.jd, ...classical };
  }

  /** Packed equinoctial mean elements [a, h, k, p, q, lambda]; lambda is not wrapped. */
  equinoctial(): Float64Array {
    return Float64Array.from(this.state);
  }

  private derivative(elapsedS: number, y: Float64Array, dydt: Float64Array): void {
    averagedRates(this.forceModel, this.spacecraft, this.epochJd + elapsedS / DAY_SECONDS, y, dydt, this.options);
  }

  /** The rest of an RK4 step whose first slope is already in k1. */
  private finishStep(h: number): void {
    const { state, stage, k1, k2, k3, k4 } = this;
    const t = this.elapsedS;
    for (let i = 0; i < 6; i += 1) stage[i] = state[i] + 0.5 * h * k1[i];
    this.derivative(t + 0.5 * h, stage, k2);
    for (let i = 0; i < 6; i += 1) stage[i] = state[i] + 0.5 * h * k2[i];
    this.derivative(t + 0.5 * h, stage, k3);
    for (let i = 0; i < 6; i += 1) stage[i] = state[i] + h * k3[i];
    this.derivative(t + h, stage, k4);
    for (let i = 0; i < 6; i += 1) state[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    this.elapsedS += h;
    this.checkDecay();
  }

  private checkDecay(): void {
    const a = this.state[EQ_A];
    const e = Math.hypot(this.state[EQ_H], this.state[EQ_K]);
    if (!(a > 0) || !(e < 1) || a * (1 - e) - EARTH_EQUATORIAL_RADIUS_KM < this.decayAltitudeKm) {
      this.hasDecayed = true;
    }
  }
}
