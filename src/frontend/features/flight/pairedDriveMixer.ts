import { Vector3 } from 'three';
import { driveBank, mixDriveBank, nozzleReaction, type DriveBank, type DriveLayout, type DriveMixer } from './driveMixer';

type Bound = { x: number; y: number; limit: number };

// At fixed thrust each bank can attain a convex polygon of pitch/yaw
// moments. Its edges transfer thrust between nozzles with equal projected
// arms. The combined polygon inherits the edge normals of both banks.
function directions(main: DriveBank, brakes: DriveBank) {
  const normals = [{ x: 1, y: 0 }, { x: 0, y: 1 }];
  for (const { arms } of [main, brakes]) {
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

function envelope(main: DriveBank, brakes: DriveBank, netN: number, axial: number, maxBrake: number) {
  // For brake thrust B the mains deliver netN + axial * B. Each segment
  // bounds the torque projection by limit + slope * B, hence gives a
  // lower or upper bound on B for the desired moment.
  const lower: Bound[] = [{ x: 0, y: 0, limit: 0 }];
  const upper: Bound[] = [{ x: 0, y: 0, limit: -maxBrake }];
  const limits: Bound[] = [];
  for (const { x, y } of directions(main, brakes)) {
    const m = segments(main, x, y), b = segments(brakes, x, y);
    let i = Math.floor(netN / main.rating * m.length), j = 0;
    while (i < m.length && j < b.length) {
      const limit = m[i].intercept + m[i].arm * netN + b[j].intercept;
      const slope = axial * m[i].arm + b[j].arm;
      if (Math.abs(slope) < 1e-12) limits.push({ x, y, limit });
      else (slope > 0 ? lower : upper).push({ x: x / slope, y: y / slope, limit: limit / slope });
      const nextMain = ((i + 1) * main.rating / m.length - netN) / axial;
      const nextBrake = (j + 1) * brakes.rating / b.length;
      if (Math.min(nextMain, nextBrake) >= maxBrake) break;
      if (nextMain <= nextBrake) i++;
      if (nextBrake <= nextMain) j++;
    }
  }
  // Feasible iff every lower bound fits under every upper bound.
  for (const lo of lower) for (const hi of upper) {
    limits.push({ x: lo.x - hi.x, y: lo.y - hi.y, limit: lo.limit - hi.limit });
  }
  return { lower, limits };
}

// At the least feasible brake thrust the requested torque sits on an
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

/** Positive burn with open shoulder doors. Keep net axial force fixed and
 * spend only enough counterthrust to exceed the normal main-bank split. */
export function createPairedDriveMixer(
  vehicle: DriveLayout, com: Vector3, netN: number, massKg: number, grossLimitN: number,
): DriveMixer | undefined {
  const axial = vehicle.brakes?.axialFraction;
  if (!axial || axial < 0 || axial > 1 || !(netN > 0 && grossLimitN > netN)) return;
  const main = driveBank(vehicle, com, false, massKg), brakes = driveBank(vehicle, com, true, massKg);
  if (!main || !brakes || !Number.isFinite(brakes.rating)) return;
  const baseline = mixDriveBank(main, netN);
  const maxBrake = Math.min(brakes.rating, (grossLimitN - netN) / (1 + axial), (main.rating - netN) / axial);
  if (!baseline || !(maxBrake > 0)) return;
  // With the doors closed the controller probes for an actual need to
  // deploy. Ordinary corrections never need the combined torque polygon.
  let cached: ReturnType<typeof envelope> | undefined;
  const bounds = () => cached ??= envelope(main, brakes, netN, axial, maxBrake);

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
    netN, capacity,
    allocate(request) {
      const normalBurn = baseline.allocate(request);
      if (normalBurn.torque.x === request.x && normalBurn.torque.y === request.y) return normalBurn;
      const torque = request.clone().setZ(0);
      torque.multiplyScalar(Math.min(1, capacity(torque)));
      const { lower } = bounds();
      let brakeThrustN = 0, edge = lower[0];
      for (const bound of lower) {
        const required = bound.x * torque.x + bound.y * torque.y - bound.limit;
        if (required > brakeThrustN) {
          brakeThrustN = required;
          edge = bound;
        }
      }
      // Ignore roundoff at a main-bank limit so it cannot open the doors.
      if (brakeThrustN < 1e-12 * netN) return normalBurn;
      brakeThrustN = Math.min(maxBrake, brakeThrustN);
      const normal = new Vector3(edge.x, edge.y, 0).normalize();
      const m = endpoints(main, netN + axial * brakeThrustN, normal);
      const b = endpoints(brakes, brakeThrustN, normal);
      const across = normal.x * torque.y - normal.y * torque.x;
      const span = m.span + b.span;
      const t = span > 0 ? Math.min(1, Math.max(0, (across - m.low - b.low) / span)) : 0;
      const brakeFractions = b.shares(t);
      const { lateral, roll } = nozzleReaction(brakes, brakeFractions, brakeThrustN);
      torque.z = roll;
      return { torque, lateral, fractions: m.shares(t), brakeThrustN, brakeFractions };
    },
  };
}
