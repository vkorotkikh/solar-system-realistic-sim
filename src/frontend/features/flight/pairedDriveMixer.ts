import { Vector3 } from 'three';
import { driveBank, mixDriveBank, nozzleReaction, type DriveBank, type DriveLayout, type DriveMixer } from './driveMixer';

type Bound = { x: number; y: number; limit: number };

// At fixed thrust each bank can attain a convex polygon of pitch/yaw
// moments. Its edges transfer thrust between nozzles with equal projected
// arms. The combined polygon inherits the edge normals of both banks.
function directions(primary: DriveBank, counter: DriveBank) {
  const normals = [{ x: 1, y: 0 }, { x: 0, y: 1 }];
  for (const { arms } of [primary, counter]) {
    for (let i = 0; i < arms.length; i++) for (let j = 0; j < i; j++) {
      const x = arms[i].y - arms[j].y, y = arms[j].x - arms[i].x;
      const length = Math.hypot(x, y);
      if (!normals.some(n => Math.abs(n.x * y - n.y * x) <= 1e-12 * length)) {
        normals.push({ x: x / length, y: y / length });
      }
    }
  }
  return normals.flatMap(({ x, y }) => [{ x, y }, { x: -x, y: -y }]);
}

// Fill in descending order of projected moment arm. Each successive
// nozzle gives one linear segment of the maximum torque vs thrust.
function segments(bank: DriveBank, x: number, y: number) {
  const arms = bank.arms.map(a => x * a.x + y * a.y).sort((a, b) => b - a);
  const cap = bank.rating / arms.length;
  let sum = 0;
  return arms.map((arm, i) => {
    const intercept = (sum - arm * i) * cap;
    sum += arm;
    return { arm, intercept };
  });
}

function projections(primary: DriveBank, counter: DriveBank) {
  return directions(primary, counter).map(({ x, y }) => ({
    x, y, p: segments(primary, x, y), c: segments(counter, x, y),
  }));
}

function envelope(pair: DrivePair, netN: number, maxCounter: number) {
  const { primary, counter, compensation } = pair;
  // For counterthrust C the primary bank delivers netN + compensation * C.
  // Each segment bounds the torque projection by limit + slope * C, hence
  // gives a lower or upper bound on C for the desired moment.
  const lower: Bound[] = [{ x: 0, y: 0, limit: 0 }];
  const upper: Bound[] = [{ x: 0, y: 0, limit: -maxCounter }];
  const limits: Bound[] = [];
  for (const { x, y, p, c } of pair.projections()) {
    let i = Math.floor(netN / primary.rating * p.length), j = 0;
    while (i < p.length && j < c.length) {
      const limit = p[i].intercept + p[i].arm * netN + c[j].intercept;
      const slope = compensation * p[i].arm + c[j].arm;
      if (Math.abs(slope) < 1e-12) limits.push({ x, y, limit });
      else (slope > 0 ? lower : upper).push({ x: x / slope, y: y / slope, limit: limit / slope });
      const nextPrimary = ((i + 1) * primary.rating / p.length - netN) / compensation;
      const nextCounter = (j + 1) * counter.rating / c.length;
      if (Math.min(nextPrimary, nextCounter) >= maxCounter) break;
      if (nextPrimary <= nextCounter) i++;
      if (nextCounter <= nextPrimary) j++;
    }
  }
  // Feasible iff every lower bound fits under every upper bound.
  for (const lo of lower) for (const hi of upper) {
    limits.push({ x: lo.x - hi.x, y: lo.y - hi.y, limit: lo.limit - hi.limit });
  }
  return { lower, limits };
}

// At the least feasible counterthrust the requested torque sits on an
// edge. Break ties in both directions to find that edge's endpoints.
function endpoints(bank: DriveBank, thrust: number, normal: Vector3) {
  const jets = bank.arms.map((a, i) => ({
    i, along: normal.dot(a), across: normal.x * a.y - normal.y * a.x,
  }));
  const cap = bank.rating / jets.length;
  function fill(sign: number) {
    jets.sort((a, b) => Math.abs(a.along - b.along) > 1e-10
      ? b.along - a.along : sign * (b.across - a.across));
    const shares = new Array<number>(jets.length);
    let moment = 0;
    jets.forEach(({ i, across }, rank) => {
      const force = Math.min(cap, Math.max(0, thrust - rank * cap));
      shares[i] = force / thrust;
      moment += across * force;
    });
    return { shares, moment };
  }
  const low = fill(-1), high = fill(1);
  return {
    low: low.moment, span: high.moment - low.moment,
    shares: (t: number) => low.shares.map((s, i) => s + t * (high.shares[i] - s)),
  };
}

export type DrivePair = NonNullable<ReturnType<typeof prepareDrivePair>>;

/** A forecast holds the centre of mass fixed. Reuse the sorted moment arms
 * while rebuilding the force limits as fuel and available power change. */
export function prepareDrivePair(vehicle: DriveLayout, com: Vector3, massKg: number, braking: boolean) {
  const axial = vehicle.brakes?.axialFraction;
  if (!axial || axial < 0 || axial > 1) return;
  const primary = driveBank(vehicle, com, braking, massKg), counter = driveBank(vehicle, com, !braking, massKg);
  if (!primary || !counter) return;
  let cached: ReturnType<typeof projections> | undefined;
  return {
    primary, counter, compensation: braking ? 1 / axial : axial,
    projections: () => cached ??= projections(primary, counter),
  };
}

/** Keep net axial force fixed and spend only enough counterthrust to
 * exceed the normal split on the commanded bank. Only the brakes are canted. */
export function createPairedDriveMixer(
  pair: DrivePair | undefined, netN: number, grossLimitN: number, baseline = pair && mixDriveBank(pair.primary, netN),
): DriveMixer | undefined {
  if (!pair || !baseline || !(netN > 0 && grossLimitN > netN)) return;
  const { primary, counter, compensation } = pair;
  const maxCounter = Math.min(counter.rating, (grossLimitN - netN) / (1 + compensation),
    (primary.rating - netN) / compensation);
  if (!(maxCounter > 0)) return;
  // With the doors closed the controller probes for an actual need to
  // deploy. Ordinary corrections never need the combined torque polygon.
  let cached: ReturnType<typeof envelope> | undefined;
  const bounds = () => cached ??= envelope(pair, netN, maxCounter);

  function capacity(axis: Vector3) {
    if (axis.z || !(axis.x || axis.y)) return 0;
    let result = Infinity;
    for (const { x, y, limit } of bounds().limits) {
      const projection = x * axis.x + y * axis.y;
      if (projection > 0) result = Math.min(result, limit / projection);
    }
    return Math.max(0, result);
  }

  return {
    netN, compensation, capacity,
    allocate(request) {
      const normalBurn = baseline.allocate(request);
      if (normalBurn.torque.x === request.x && normalBurn.torque.y === request.y) return normalBurn;
      const torque = request.clone().setZ(0);
      torque.multiplyScalar(Math.min(1, capacity(torque)));
      const { lower } = bounds();
      let counterThrustN = 0, edge = lower[0];
      for (const bound of lower) {
        const required = bound.x * torque.x + bound.y * torque.y - bound.limit;
        if (required > counterThrustN) {
          counterThrustN = required;
          edge = bound;
        }
      }
      // Roundoff at a primary bank limit shouldn't engage the other bank.
      if (counterThrustN < 1e-12 * netN) return normalBurn;
      counterThrustN = Math.min(maxCounter, counterThrustN);
      const normal = new Vector3(edge.x, edge.y, 0).normalize();
      const primaryN = netN + compensation * counterThrustN;
      const p = endpoints(primary, primaryN, normal);
      const c = endpoints(counter, counterThrustN, normal);
      const across = normal.x * torque.y - normal.y * torque.x;
      const span = p.span + c.span;
      const t = span > 0 ? Math.min(1, Math.max(0, (across - p.low - c.low) / span)) : 0;
      const fractions = p.shares(t), counterFractions = c.shares(t);
      const { lateral, roll } = primary.braking
        ? nozzleReaction(primary, fractions, primaryN)
        : nozzleReaction(counter, counterFractions, counterThrustN);
      torque.z = roll;
      return { torque, lateral, fractions, counterThrustN, counterFractions };
    },
  };
}
