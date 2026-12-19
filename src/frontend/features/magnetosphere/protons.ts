import { Vector3 } from 'three';
import { type Boundary, insideMagnetopause } from './boundary';
import { dipoleFieldNt, EARTH_RADIUS_KM, EQUATORIAL_FIELD_NT } from './field';

export interface ProtonInput {
  startRe: Vector3;
  direction: Vector3;
  energyMeV: number; // Kinetic energy
  north: Vector3;
  boundary: Boundary;
  fieldOn: boolean;
}

export interface ProtonTrace {
  points: Vector3[];
  timesSec: number[];
  outcome: 'escaped' | 'atmosphere' | 'limit';
}

// CODATA 2022, https://physics.nist.gov/cuu/pdf/RevModPhys.97.025002.pdf#page=47
const REST_MEV = 938.27208943;
const CHARGE_PER_KG = 9.578833143e7;
const LIGHT_SPEED_RE_SEC = 299792.458 / EARTH_RADIUS_KM;

const ATMOSPHERE_RE = 1 + 100 / EARTH_RADIUS_KM;
// Keep the launch plane and outward cutoff distinct so oblique rays fit too.
export const LAUNCH_RE = 96;
export const ESCAPE_RE = 112;
export const MIN_ENERGY_MEV = 0.1;
export const MAX_ENERGY_MEV = 1000;
export const MAX_SEGMENTS = 4096;

/** v/c = pc/(K + mc²), evaluated without subtracting nearly equal terms at low K. */
export function protonSpeedReSec(energyMeV: number): number {
  if (!(energyMeV >= MIN_ENERGY_MEV && energyMeV <= MAX_ENERGY_MEV)) {
    throw new RangeError('Expected 0.1–1000 MeV');
  }
  return LIGHT_SPEED_RE_SEC * Math.sqrt(energyMeV * (energyMeV + 2 * REST_MEV)) / (energyMeV + REST_MEV);
}

/**
 * Follow one positive test charge in a static dipole truncated at the Shue
 * surface. Outside it, and everywhere for the control, motion is ballistic.
 * No electric field, energy losses, or collisions before the absorbing shell.
 * The optional step scale permits refinement for convergence checks.
 */
export function traceProton(input: ProtonInput, stepScale = 1): ProtonTrace {
  const { startRe, direction, energyMeV, north, boundary, fieldOn } = input;
  if (!(stepScale > 0 && stepScale <= 1)) {
    throw new RangeError('Expected a step scale in (0, 1]');
  }
  if (!Number.isFinite(startRe.lengthSq()) || !Number.isFinite(direction.lengthSq()) ||
      direction.lengthSq() === 0 || !(Math.abs(north.lengthSq() - 1) <= 1e-6)) {
    throw new RangeError('Expected finite proton input vectors, nonzero direction and unit north');
  }

  const gamma = 1 + energyMeV / REST_MEV;
  const speed = protonSpeedReSec(energyMeV);
  // du/ds = q/(γ m v) u × B with u a unit direction and arc length s in Re.
  const rotationPerNtRe = CHARGE_PER_KG * 1e-9 / (gamma * speed);
  // At most 0.12 rad using the polar field strength at the initial radius.
  const polarStep = 0.12 / (rotationPerNtRe * 2 * EQUATORIAL_FIELD_NT);
  const p = startRe.clone();
  const u = direction.clone().normalize();
  const points = [p.clone()];
  const timesSec = [0];
  let distance = 0;

  function record() {
    points.push(p.clone());
    timesSec.push(distance / speed);
  }

  // Exact ray/sphere intersections on each drift, including grazing impacts
  // where both ends of a chord could be outside the absorbing shell.
  const transverse = new Vector3();
  function drift(ds: number, clearEnd?: Vector3): ProtonTrace | undefined {
    if (clearEnd) {
      p.copy(clearEnd);
      distance += ds;
      return;
    }
    const projection = -p.dot(u);
    // |p × u| avoids cancellation of two large squares at tangency.
    const offset2 = transverse.crossVectors(p, u).lengthSq();
    const discriminant = ATMOSPHERE_RE ** 2 - offset2;
    const impact = projection > 0 && discriminant >= 0;
    const end = impact
      ? projection - Math.sqrt(discriminant)
      : projection + Math.sqrt(ESCAPE_RE ** 2 - offset2);
    const travel = Math.min(ds, end);
    p.addScaledVector(u, travel);
    distance += travel;
    if (end <= ds) {
      record();
      return { points, timesSec, outcome: impact ? 'atmosphere' : 'escaped' };
    }
  }

  if (p.length() <= ATMOSPHERE_RE) return { points, timesSec, outcome: 'atmosphere' };
  if (p.length() >= ESCAPE_RE) return { points, timesSec, outcome: 'escaped' };
  // There is no Lorentz force on a ray exactly along the dipole axis.
  const axial = transverse.crossVectors(p, north).lengthSq() === 0
    && transverse.crossVectors(u, north).lengthSq() === 0;
  if (!fieldOn || axial) return drift(2 * ESCAPE_RE)!;

  // For the supported Shue exponents (0 < α < 1), x never exceeds the
  // subsolar nose on the surface. Skip the entire upstream vacuum in one
  // straight drift without using up magnetic steps, even during refinement.
  if (p.x > boundary.noseRe) {
    const toNose = u.x < 0 ? (boundary.noseRe - p.x) / u.x : Infinity;
    const end = drift(toNose);
    if (end) return end;
  }

  const midpoint = new Vector3();
  const endpoint = new Vector3();
  const next = new Vector3();
  const t = new Vector3();
  const prime = new Vector3();
  for (let i = 1; i < MAX_SEGMENTS; i++) {
    const r = p.length();
    const inside = insideMagnetopause(boundary, p);
    // Outside, r + x > 2 r₀ (r₀/r)^(1/α − 1). Along a straight ray
    // dr/ds never decreases. Once both r and r + x are nondecreasing,
    // this inequality holds for the rest of the flight.
    if (!inside) {
      const radial = p.dot(u) / r;
      if (radial >= 0 && radial + u.x >= 0) return drift(2 * ESCAPE_RE)!;
    }
    // Resolve the field gradient within 0.8% of r. Outside the field,
    // follow the straight ray in growing steps while checking for reentry.
    let ds = stepScale * (inside ? Math.min(0.008 * r, polarStep * r * r * r) : 0.01 * r);
    let magnetic: boolean;
    for (;;) {
      midpoint.copy(p).addScaledVector(u, ds / 2);
      magnetic = insideMagnetopause(boundary, midpoint);
      // Resolve a discontinuous field edge before accepting the step. Reject
      // a long vacuum step into the field before computing its rotation.
      const resolved = ds <= 1e-6 * stepScale;
      if (inside !== magnetic && !resolved) {
        ds /= 2;
        continue;
      }
      if (magnetic) {
        // Boris-A preserves |u| and uses the exact rotation angle for the
        // sampled field. Zenitani & Umeda, https://arxiv.org/pdf/1809.04378#page=2
        dipoleFieldNt(midpoint, north, t);
        const magnitude = t.length();
        t.multiplyScalar(Math.tan(rotationPerNtRe * magnitude * ds / 2) / magnitude);
        prime.crossVectors(u, t).add(u);
        next.crossVectors(prime, t).multiplyScalar(2 / (1 + t.lengthSq())).add(u);
      } else {
        next.copy(u);
      }
      endpoint.copy(midpoint).addScaledVector(next, ds / 2);
      if (resolved || inside === insideMagnetopause(boundary, endpoint)) break;
      ds /= 2;
    }

    // Reuse the tested positions when neither sphere is within reach.
    const clear = r - ds > ATMOSPHERE_RE && r + ds < ESCAPE_RE;
    const before = drift(ds / 2, clear ? midpoint : undefined);
    if (before) return before;
    // Store the turns of the drift-rotate-drift polygon. Consecutive straight
    // drifts are collinear, so interpolation retains the physical flight speed.
    if (magnetic) record();
    u.copy(next);
    const after = drift(ds / 2, clear ? endpoint : undefined);
    if (after) return after;
  }
  // A finite integration budget cannot establish permanent trapping.
  record();
  return { points, timesSec, outcome: 'limit' };
}
