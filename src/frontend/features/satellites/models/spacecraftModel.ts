import type { SpacecraftProperties } from '../physics/forceModel';
import type { ReadonlyVec3, Vec3 } from '../physics/vec';

/**
 * A spacecraft as a handful of axis-aligned solids, in metres, in its body
 * frame. The same parts draw the 3D model and give the physics its numbers:
 * mass, centre of mass, inertia, and the areas the air and sunlight push on
 * (the "box-wing" picture orbit analysts use). Parts never shade each other
 * here, so areas of a cluttered spacecraft come out somewhat high.
 *
 * Body frame of a spacecraft that keeps one face to the Earth: +X along the
 * flight direction, +Z toward the Earth, +Y completing the right-handed set
 * (opposite the orbit's angular momentum).
 */
export type Axis = 'x' | 'y' | 'z';

export type Surface =
  | 'gold-foil' | 'silver-foil' | 'white-paint' | 'bare-metal' | 'solar-cell'
  | 'radiator' | 'dark' | 'truss' | 'orange-foam' | 'mirror';

interface PartCommon {
  label: string;
  surface: Surface;
  /** Centre of the solid, body frame, m. */
  centreM: ReadonlyVec3;
  /** This part's own mass, when a source gives it. */
  massKg?: number;
  /** Mass per volume relative to a filled equipment box (1). Thin panels and open truss are lighter. */
  densityFactor?: number;
}

export interface BoxPart extends PartCommon {
  shape: 'box';
  /** Full lengths along body x, y, z, m. */
  sizeM: ReadonlyVec3;
}

export interface CylinderPart extends PartCommon {
  shape: 'cylinder';
  axis: Axis;
  lengthM: number;
  radiusM: number;
  /** Radius at the +axis end, for a cone or a nozzle. Default: radiusM. */
  endRadiusM?: number;
  /** A thin-walled tank or stage, not a solid: changes the inertia only. */
  hollow?: boolean;
  /** Drawn without end caps: a nozzle or a telescope tube. */
  openEnded?: boolean;
}

export interface SpherePart extends PartCommon {
  shape: 'sphere';
  radiusM: number;
}

export interface DishPart extends PartCommon {
  shape: 'dish';
  /** The dish looks along +axis or -axis. */
  axis: Axis;
  facing: 1 | -1;
  radiusM: number;
  depthM: number;
}

export type Part = BoxPart | CylinderPart | SpherePart | DishPart;

/** Parts that turn together about one body axis: a solar array on its drive. */
export interface ArrayJoint {
  label: string;
  /** The drive axis, body frame. */
  axis: Axis;
  /** The side the cells face when the drive angle is zero. Must differ from `axis`. */
  cellNormal: Axis;
  /** A point on the drive axis, m. */
  pivotM: ReadonlyVec3;
  /** False for an array held at angle zero instead of following the Sun. Default true. */
  tracksSun?: boolean;
  parts: readonly Part[];
}

/**
 * How the spacecraft holds itself. `nadir`: one face to the Earth, +X forward.
 * `yaw-steering`: +Z to the Earth while turning about it so the array axis
 * stays square to the Sun (navigation satellites). `inertial`: fixed against
 * the stars. `spin`: turning about body +Z, held along the Earth's pole.
 * `tumbling`: uncontrolled, turning about a fixed axis.
 */
export type AttitudeMode = 'nadir' | 'yaw-steering' | 'inertial' | 'spin' | 'tumbling';

export type SpacecraftKind =
  | 'station' | 'observatory' | 'communications' | 'navigation' | 'earth-observation'
  | 'weather' | 'relay' | 'science' | 'geodesy' | 'cubesat' | 'rocket-body' | 'debris' | 'generic';

export interface SpacecraftModel {
  id: string;
  name: string;
  kind: SpacecraftKind;
  /** Mass the physics uses, kg, and what kind of figure it is. */
  massKg: number;
  massBasis: string;
  /** Pages the published mass and sizes were read from. */
  sources: readonly string[];
  /** What was chosen for the model because no source gave it. */
  assumptions: string;
  attitude: AttitudeMode;
  /** One turn of a spinning or tumbling body, s. */
  spinPeriodS?: number;
  /** Arrays are turned edge-on to the flight direction while in Earth's shadow (the ISS "night glider" mode). */
  feathersInShadow?: boolean;
  /** Drag coefficient on the projected area. */
  cd: number;
  /** Radiation pressure coefficient: 1 absorbs all light, 2 reflects it straight back. */
  cr: number;
  parts: readonly Part[];
  joints: readonly ArrayJoint[];
}

const AXIS_INDEX: Record<Axis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };
const SAMPLES_AROUND = 24;

export function axisIndex(axis: Axis): 0 | 1 | 2 {
  return AXIS_INDEX[axis];
}

function meanRadiusM(part: CylinderPart): number {
  return (part.radiusM + (part.endRadiusM ?? part.radiusM)) / 2;
}

export function partVolumeM3(part: Part): number {
  switch (part.shape) {
    case 'box':
      return part.sizeM[0] * part.sizeM[1] * part.sizeM[2];
    case 'cylinder': {
      const a = part.radiusM;
      const b = part.endRadiusM ?? part.radiusM;
      return (Math.PI * part.lengthM * (a * a + a * b + b * b)) / 3;
    }
    case 'sphere':
      return (4 / 3) * Math.PI * part.radiusM ** 3;
    case 'dish':
      // A thin shell: its face area times a nominal 2 cm.
      return Math.PI * part.radiusM * part.radiusM * 0.02;
  }
}

/** Shadow area of one part seen along a unit direction, m². */
export function partProjectedAreaM2(part: Part, direction: ReadonlyVec3): number {
  switch (part.shape) {
    case 'box': {
      const [sx, sy, sz] = part.sizeM;
      return Math.abs(direction[0]) * sy * sz + Math.abs(direction[1]) * sx * sz + Math.abs(direction[2]) * sx * sy;
    }
    case 'cylinder': {
      const along = Math.abs(direction[AXIS_INDEX[part.axis]]);
      const across = Math.sqrt(Math.max(0, 1 - along * along));
      const widest = Math.max(part.radiusM, part.endRadiusM ?? part.radiusM);
      return 2 * meanRadiusM(part) * part.lengthM * across + Math.PI * widest * widest * along;
    }
    case 'sphere':
      return Math.PI * part.radiusM * part.radiusM;
    case 'dish': {
      const along = Math.abs(direction[AXIS_INDEX[part.axis]]);
      const across = Math.sqrt(Math.max(0, 1 - along * along));
      // Face-on it is a disc; edge-on, the bowl's side profile (a parabolic segment).
      return Math.PI * part.radiusM * part.radiusM * along + (4 / 3) * part.radiusM * part.depthM * across;
    }
  }
}

function sumProjected(parts: readonly Part[], direction: ReadonlyVec3): number {
  let area = 0;
  for (const part of parts) area += partProjectedAreaM2(part, direction);
  return area;
}

/** Rotate a direction about a body axis by an angle (right-handed). */
function rotateAbout(axis: Axis, angleRad: number, v: ReadonlyVec3): Vec3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  if (axis === 'x') return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]];
  if (axis === 'y') return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]];
  return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
}

/**
 * Shadow area of the whole spacecraft along a body-frame unit direction, with
 * each array drive at the given angle (radians, in joint order; default zero).
 */
export function projectedAreaM2(model: SpacecraftModel, direction: ReadonlyVec3, jointAnglesRad: readonly number[] = []): number {
  let area = sumProjected(model.parts, direction);
  model.joints.forEach((joint, index) => {
    // Turning the array by +angle is the same as viewing it from a direction turned by -angle.
    area += sumProjected(joint.parts, rotateAbout(joint.axis, -(jointAnglesRad[index] ?? 0), direction));
  });
  return area;
}

/** Drive angle that turns a joint's cells as far toward a body-frame direction as its one axis allows. */
export function trackingAngleRad(joint: ArrayJoint, towardBody: ReadonlyVec3): number {
  const a = AXIS_INDEX[joint.axis];
  const n = AXIS_INDEX[joint.cellNormal];
  // The third axis, signed so that (axis, normal, third) is right-handed.
  const t = 3 - a - n;
  const sign = (n - a + 3) % 3 === 1 ? 1 : -1;
  return Math.atan2(sign * towardBody[t], towardBody[n]);
}

/** Evenly spread unit directions over the sphere (a Fibonacci spiral). */
function sphereDirections(count: number): Vec3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  const directions: Vec3[] = [];
  for (let i = 0; i < count; i += 1) {
    const z = 1 - (2 * i + 1) / count;
    const ring = Math.sqrt(1 - z * z);
    directions.push([ring * Math.cos(golden * i), ring * Math.sin(golden * i), z]);
  }
  return directions;
}

const SPHERE_DIRECTIONS = sphereDirections(96);

/** Shadow area averaged over every viewing direction: what a tumbling body presents. */
export function meanProjectedAreaM2(parts: readonly Part[]): number {
  let total = 0;
  for (const direction of SPHERE_DIRECTIONS) total += sumProjected(parts, direction);
  return total / SPHERE_DIRECTIONS.length;
}

function allParts(model: SpacecraftModel): Part[] {
  return [...model.parts, ...model.joints.flatMap((joint) => joint.parts)];
}

/** Cell-side face area of a joint's parts, m². */
function faceAreaM2(joint: ArrayJoint): number {
  const normal: Vec3 = [0, 0, 0];
  normal[AXIS_INDEX[joint.cellNormal]] = 1;
  return sumProjected(joint.parts, normal);
}

/** Mean over a full turn of the drive of the joint's shadow area along a direction. */
function jointAreaAveragedOverDriveM2(joint: ArrayJoint, direction: ReadonlyVec3): number {
  let total = 0;
  for (let i = 0; i < SAMPLES_AROUND; i += 1) {
    total += sumProjected(joint.parts, rotateAbout(joint.axis, (-2 * Math.PI * i) / SAMPLES_AROUND, direction));
  }
  return total / SAMPLES_AROUND;
}

/**
 * Area the air flow sees, averaged over an orbit, m².
 *
 * `nadir`: the fixed parts seen from ahead (+X); each array averaged over a
 * full turn of its Sun-tracking drive (or over half a turn plus edge-on for
 * the other half when it feathers in shadow), and a fixed array as it sits.
 * `yaw-steering` and `spin`: the
 * flow direction also swings around body +Z. `inertial` and `tumbling`: the
 * average over all directions.
 */
export function dragAreaM2(model: SpacecraftModel): number {
  if (model.attitude === 'inertial' || model.attitude === 'tumbling') return meanProjectedAreaM2(allParts(model));
  const flows: Vec3[] = [];
  if (model.attitude === 'nadir') flows.push([1, 0, 0]);
  else for (let i = 0; i < SAMPLES_AROUND; i += 1) {
    const angle = (2 * Math.PI * i) / SAMPLES_AROUND;
    flows.push([Math.cos(angle), Math.sin(angle), 0]);
  }
  let total = 0;
  for (const flow of flows) {
    let area = sumProjected(model.parts, flow);
    for (const joint of model.joints) {
      if (joint.tracksSun === false) {
        area += sumProjected(joint.parts, flow);
        continue;
      }
      const tracking = jointAreaAveragedOverDriveM2(joint, flow);
      if (!model.feathersInShadow) area += tracking;
      else {
        // Edge-on: the smallest shadow the drive can offer this flow.
        let least = Infinity;
        for (let i = 0; i < SAMPLES_AROUND; i += 1) {
          least = Math.min(least, sumProjected(joint.parts, rotateAbout(joint.axis, (-2 * Math.PI * i) / SAMPLES_AROUND, flow)));
        }
        area += (tracking + least) / 2;
      }
    }
    total += area;
  }
  return total / flows.length;
}

/** Area sunlight falls on, m²: Sun-tracking arrays face-on, everything else averaged over all directions. */
export function sunlitAreaM2(model: SpacecraftModel): number {
  if (model.attitude === 'tumbling') return meanProjectedAreaM2(allParts(model));
  let area = meanProjectedAreaM2(model.parts);
  for (const joint of model.joints) {
    area += joint.tracksSun === false ? meanProjectedAreaM2(joint.parts) : faceAreaM2(joint);
  }
  return area;
}

export function spacecraftProperties(model: SpacecraftModel): SpacecraftProperties {
  return {
    massKg: model.massKg,
    dragAreaM2: dragAreaM2(model),
    cd: model.cd,
    srpAreaM2: sunlitAreaM2(model),
    cr: model.cr
  };
}

/** Mass over drag area times drag coefficient, kg/m²: the higher, the slower the decay. */
export function ballisticCoefficientKgM2(properties: SpacecraftProperties): number {
  return properties.massKg / (properties.cd * properties.dragAreaM2);
}

export interface MassProperties {
  massKg: number;
  centreOfMassM: Vec3;
  /**
   * About the centre of mass, body axes, kg m²: the moments Ixx, Iyy, Izz, then
   * the products Σm·x·y, Σm·x·z, Σm·y·z. The inertia tensor's off-diagonal
   * entries are minus these products.
   */
  inertiaKgM2: [number, number, number, number, number, number];
}

/** Mass of every part: stated masses are kept, the rest of the total is spread by volume times density factor. */
export function partMassesKg(model: SpacecraftModel): Map<Part, number> {
  const parts = allParts(model);
  let stated = 0;
  let weight = 0;
  for (const part of parts) {
    if (part.massKg !== undefined) stated += part.massKg;
    else weight += partVolumeM3(part) * (part.densityFactor ?? 1);
  }
  const rest = model.massKg - stated;
  if (rest < 0 || (rest > 0 && weight <= 0)) {
    throw new RangeError(`${model.id}: part masses (${stated} kg) do not fit the total (${model.massKg} kg)`);
  }
  const masses = new Map<Part, number>();
  for (const part of parts) {
    masses.set(part, part.massKg ?? (rest * partVolumeM3(part) * (part.densityFactor ?? 1)) / weight);
  }
  return masses;
}

/** Principal moments of one part about its own centre, along body x, y, z, for unit mass. */
function unitInertia(part: Part): Vec3 {
  switch (part.shape) {
    case 'box': {
      const [sx, sy, sz] = part.sizeM;
      return [(sy * sy + sz * sz) / 12, (sx * sx + sz * sz) / 12, (sx * sx + sy * sy) / 12];
    }
    case 'cylinder': {
      const r = meanRadiusM(part);
      const along = part.hollow ? r * r : (r * r) / 2;
      const across = part.hollow ? (6 * r * r + part.lengthM * part.lengthM) / 12 : (3 * r * r + part.lengthM * part.lengthM) / 12;
      const out: Vec3 = [across, across, across];
      out[AXIS_INDEX[part.axis]] = along;
      return out;
    }
    case 'sphere': {
      const i = 0.4 * part.radiusM * part.radiusM;
      return [i, i, i];
    }
    case 'dish': {
      const out: Vec3 = [part.radiusM ** 2 / 4, part.radiusM ** 2 / 4, part.radiusM ** 2 / 4];
      out[AXIS_INDEX[part.axis]] = part.radiusM ** 2 / 2;
      return out;
    }
  }
}

/** Mass, centre of mass and inertia with every array drive at zero. */
export function massProperties(model: SpacecraftModel): MassProperties {
  const masses = partMassesKg(model);
  let mass = 0;
  const com: Vec3 = [0, 0, 0];
  for (const [part, m] of masses) {
    mass += m;
    for (let k = 0; k < 3; k += 1) com[k] += m * part.centreM[k];
  }
  for (let k = 0; k < 3; k += 1) com[k] /= mass;

  const inertia: MassProperties['inertiaKgM2'] = [0, 0, 0, 0, 0, 0];
  for (const [part, m] of masses) {
    const own = unitInertia(part);
    const x = part.centreM[0] - com[0];
    const y = part.centreM[1] - com[1];
    const z = part.centreM[2] - com[2];
    inertia[0] += m * (own[0] + y * y + z * z);
    inertia[1] += m * (own[1] + x * x + z * z);
    inertia[2] += m * (own[2] + x * x + y * y);
    inertia[3] += m * x * y;
    inertia[4] += m * x * z;
    inertia[5] += m * y * z;
  }
  return { massKg: mass, centreOfMassM: com, inertiaKgM2: inertia };
}

/** Half-extent of a part along each body axis, m. */
function halfExtentM(part: Part): Vec3 {
  switch (part.shape) {
    case 'box':
      return [part.sizeM[0] / 2, part.sizeM[1] / 2, part.sizeM[2] / 2];
    case 'cylinder': {
      const widest = Math.max(part.radiusM, part.endRadiusM ?? part.radiusM);
      const out: Vec3 = [widest, widest, widest];
      out[AXIS_INDEX[part.axis]] = part.lengthM / 2;
      return out;
    }
    case 'sphere':
      return [part.radiusM, part.radiusM, part.radiusM];
    case 'dish': {
      const out: Vec3 = [part.radiusM, part.radiusM, part.radiusM];
      out[AXIS_INDEX[part.axis]] = part.depthM / 2;
      return out;
    }
  }
}

/** Radius of a sphere about the body origin that holds every part at any drive angle, m. */
export function boundingRadiusM(model: SpacecraftModel): number {
  let radius = 0;
  for (const part of allParts(model)) {
    const half = halfExtentM(part);
    radius = Math.max(radius, Math.hypot(
      Math.abs(part.centreM[0]) + half[0], Math.abs(part.centreM[1]) + half[1], Math.abs(part.centreM[2]) + half[2]
    ));
  }
  return radius;
}

/** Full extent along body x, y, z with every drive at zero, m. */
export function envelopeM(model: SpacecraftModel): Vec3 {
  const low: Vec3 = [Infinity, Infinity, Infinity];
  const high: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const part of allParts(model)) {
    const half = halfExtentM(part);
    for (let k = 0; k < 3; k += 1) {
      low[k] = Math.min(low[k], part.centreM[k] - half[k]);
      high[k] = Math.max(high[k], part.centreM[k] + half[k]);
    }
  }
  return [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
}

/**
 * Parts that hang in space: with every drive at zero, each part's bounding
 * box has to come within `toleranceM` of another part, in a chain that leads
 * back to the first fixed part. Bounding boxes are generous for round parts,
 * so this finds a part left clear of the body, not a hairline gap.
 */
export function detachedParts(model: SpacecraftModel, toleranceM = 0.02): Part[] {
  const parts = allParts(model);
  const halves = parts.map(halfExtentM);
  const reached = parts.map((_, index) => index === 0);
  const queue = [0];
  while (queue.length > 0) {
    const from = queue.pop() as number;
    for (let to = 0; to < parts.length; to += 1) {
      if (reached[to]) continue;
      let gapSquared = 0;
      for (let k = 0; k < 3; k += 1) {
        const apart = Math.abs(parts[from].centreM[k] - parts[to].centreM[k]) - halves[from][k] - halves[to][k];
        if (apart > 0) gapSquared += apart * apart;
      }
      if (gapSquared <= toleranceM * toleranceM) {
        reached[to] = true;
        queue.push(to);
      }
    }
  }
  return parts.filter((_, index) => !reached[index]);
}

/**
 * Largest gravity-gradient torque the Earth can put on the body at a
 * geocentric distance, N m: (3μ / 2r³) · (largest − smallest principal
 * moment), reached with those two axes at 45° to the local vertical.
 */
export function gravityGradientTorqueLimitNm(properties: MassProperties, radiusKm: number, muKm3S2: number): number {
  const [a, b, c] = principalMomentsKgM2(properties.inertiaKgM2);
  return ((1.5 * muKm3S2) / radiusKm ** 3) * (Math.max(a, b, c) - Math.min(a, b, c));
}

/** Eigenvalues of the symmetric inertia tensor, by Jacobi rotations. */
export function principalMomentsKgM2(inertia: MassProperties['inertiaKgM2']): Vec3 {
  // Tensor entries off the diagonal are minus the products of inertia.
  const a = [
    [inertia[0], -inertia[3], -inertia[4]],
    [-inertia[3], inertia[1], -inertia[5]],
    [-inertia[4], -inertia[5], inertia[2]]
  ];
  for (let sweep = 0; sweep < 12; sweep += 1) {
    const off = Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]);
    if (off < 1e-15 * (Math.abs(a[0][0]) + Math.abs(a[1][1]) + Math.abs(a[2][2]))) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
      if (a[p][q] === 0) continue;
      // The rotation that zeroes a[p][q].
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      const r = 3 - p - q;
      const apr = a[p][r];
      const aqr = a[q][r];
      a[p][p] -= t * a[p][q];
      a[q][q] += t * a[p][q];
      a[p][q] = a[q][p] = 0;
      a[p][r] = a[r][p] = c * apr - s * aqr;
      a[q][r] = a[r][q] = s * apr + c * aqr;
    }
  }
  return [a[0][0], a[1][1], a[2][2]];
}
