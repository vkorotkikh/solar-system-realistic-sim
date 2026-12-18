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
const ESCAPE_RE = 32;
export const MAX_SEGMENTS = 4096;

/**
 * Follow one positive test charge in a static dipole truncated at the Shue
 * surface. Outside it, and everywhere for the control, motion is ballistic.
 * No electric field, energy losses, or collisions before the absorbing shell.
 * The optional step scale permits refinement for convergence checks.
 */
export function traceProton(input: ProtonInput, stepScale = 1): ProtonTrace {
  const { startRe, direction, energyMeV, north, boundary, fieldOn } = input;
  if (!(energyMeV >= 10 && energyMeV <= 1000) || !(stepScale > 0 && stepScale <= 1)) {
    throw new RangeError('Expected 10–1000 MeV and a step scale in (0, 1]');
  }
  if (!Number.isFinite(startRe.lengthSq()) || !Number.isFinite(direction.lengthSq()) ||
      direction.lengthSq() === 0 || !(Math.abs(north.lengthSq() - 1) <= 1e-6)) {
    throw new RangeError('Expected finite proton input vectors, nonzero direction and unit north');
  }

  const gamma = 1 + energyMeV / REST_MEV;
  const speed = LIGHT_SPEED_RE_SEC * Math.sqrt(1 - 1 / (gamma * gamma));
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
  function drift(ds: number): ProtonTrace | undefined {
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
  if (!fieldOn) return drift(2 * ESCAPE_RE)!;

  const midpoint = new Vector3();
  const endpoint = new Vector3();
  const next = new Vector3();
  const t = new Vector3();
  const prime = new Vector3();
  for (let i = 1; i < MAX_SEGMENTS; i++) {
    const r = p.length();
    const inside = insideMagnetopause(boundary, p);
    // Also limit each interior step to 1% of r to resolve the field gradient.
    let ds = stepScale * (inside ? Math.min(0.01 * r, polarStep * r * r * r) : 0.25);
    let magnetic: boolean;
    for (;;) {
      midpoint.copy(p).addScaledVector(u, ds / 2);
      magnetic = insideMagnetopause(boundary, midpoint);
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
      // Resolve a discontinuous field edge before accepting the step.
      if (ds < 1e-5 || (inside === magnetic && inside === insideMagnetopause(boundary, endpoint))) break;
      ds /= 2;
    }

    const before = drift(ds / 2);
    if (before) return before;
    // Store the turns of the drift-rotate-drift polygon. Consecutive straight
    // drifts are collinear, so interpolation retains the physical flight speed.
    if (magnetic) record();
    u.copy(next);
    const after = drift(ds / 2);
    if (after) return after;
  }
  // A finite integration budget cannot establish permanent trapping.
  record();
  return { points, timesSec, outcome: 'limit' };
}
