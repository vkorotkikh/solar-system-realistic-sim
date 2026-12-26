import type { ReadonlyVec3, Vec3 } from '../physics/vec';
import type { ArrayJoint, Assembly, Axis, JointDrive, Part, SpacecraftModel, Turn } from './spacecraftModel';

/**
 * The moving structure of a spacecraft: a tree of assemblies under the body,
 * each with a mounting, a drive and parts. This module turns a model and the
 * state of its drives into parts placed in the body frame, which is what the
 * mass properties, the areas and the drawing all start from.
 *
 * A model's simple array drives (`joints`) are assemblies too: each becomes
 * one with a `sun` drive, or a `held` one when it does not track.
 */

/** A rotation as nine numbers, row by row: body ← local. */
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];

export const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

const AXIS_INDEX: Record<Axis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };
const DEG = Math.PI / 180;

export function multiply(a: Mat3, b: Mat3): Mat3 {
  const out = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return out as unknown as Mat3;
}

/** A right-handed turn about a coordinate axis. */
export function axisRotation(axis: Axis, angleRad: number): Mat3 {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  if (axis === 'x') return [1, 0, 0, 0, c, -s, 0, s, c];
  if (axis === 'y') return [c, 0, s, 0, 1, 0, -s, 0, c];
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

/** out = m · v. */
export function rotate(m: Mat3, v: ReadonlyVec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
  ];
}

/** out = mᵀ · v: a body-frame direction seen in the local frame. */
export function rotateBack(m: Mat3, v: ReadonlyVec3): Vec3 {
  return [
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2]
  ];
}

/** The fixed turns of a mounting as one rotation: parent ← assembly. */
export function mountRotation(mount: readonly Turn[] | undefined): Mat3 {
  let out = IDENTITY;
  for (const turn of mount ?? []) out = multiply(out, axisRotation(turn.axis, turn.deg * DEG));
  return out;
}

function jointAssembly(joint: ArrayJoint): Assembly {
  const [px, py, pz] = joint.pivotM;
  return {
    label: joint.label,
    originM: joint.pivotM,
    drive: joint.tracksSun === false
      ? { kind: 'held', axis: joint.axis }
      : { kind: 'sun', axis: joint.axis, normal: joint.cellNormal },
    parts: joint.parts.map((part) => ({ ...part, centreM: [part.centreM[0] - px, part.centreM[1] - py, part.centreM[2] - pz] }))
  };
}

const TREES = new WeakMap<SpacecraftModel, readonly Assembly[]>();

/** Every assembly directly under the body: the array drives first, in joint order, then `assemblies`. */
export function bodyAssemblies(model: SpacecraftModel): readonly Assembly[] {
  let tree = TREES.get(model);
  if (!tree) {
    tree = [...model.joints.map(jointAssembly), ...(model.assemblies ?? [])];
    TREES.set(model, tree);
  }
  return tree;
}

function walk(assemblies: readonly Assembly[], visit: (assembly: Assembly, depth: number) => void, depth = 0): void {
  for (const assembly of assemblies) {
    visit(assembly, depth);
    if (assembly.children) walk(assembly.children, visit, depth + 1);
  }
}

/** The driven assemblies in the order their states are listed: depth first, parents before children. */
export function driveList(model: SpacecraftModel): Assembly[] {
  const drives: Assembly[] = [];
  walk(bodyAssemblies(model), (assembly) => { if (assembly.drive) drives.push(assembly); });
  return drives;
}

/** Every part of the model as written, fixed parts first. */
export function everyPart(model: SpacecraftModel): Part[] {
  const parts = [...model.parts];
  walk(bodyAssemblies(model), (assembly) => { parts.push(...assembly.parts); });
  return parts;
}

/**
 * Drive angle that turns the face `normal` as far toward a direction as a turn
 * about `axis` allows. The direction is in the drive's own frame at angle zero.
 */
export function trackingAngleAbout(axis: Axis, normal: Axis, toward: ReadonlyVec3): number {
  const a = AXIS_INDEX[axis];
  const n = AXIS_INDEX[normal];
  // The third axis, signed so that (axis, normal, third) is right-handed.
  const t = 3 - a - n;
  const sign = (n - a + 3) % 3 === 1 ? 1 : -1;
  return Math.atan2(sign * toward[t], toward[n]);
}

/** What the drives respond to at one instant, all in the body frame. */
export interface ArticulationInputs {
  /** Unit vector toward the Sun. */
  sunBody: ReadonlyVec3;
  /** The flight direction, for arrays that feather. Any length. */
  flowBody?: ReadonlyVec3;
  /** True while Sun-tracking arrays are turned edge-on to the flight direction instead. */
  feathered?: boolean;
  /** 0 stowed as launched, 1 fully deployed. Default 1. */
  deployment?: number;
}

function smooth(fraction: number): number {
  const t = Math.min(1, Math.max(0, fraction));
  return t * t * (3 - 2 * t);
}

function stage(drive: { from?: number; to?: number }, deployment: number): number {
  const from = drive.from ?? 0;
  const to = drive.to ?? 1;
  return to > from ? Math.min(1, Math.max(0, (deployment - from) / (to - from))) : (deployment >= to ? 1 : 0);
}

const AXIS_UNIT: Record<Axis, ReadonlyVec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/** How far from a quarter turn an edge-on drive starts to swing back, radians. */
export const REWIND_BAND_RAD = (20 * Math.PI) / 180;

/**
 * The turn of an edge-on drive for the angle a Sun-tracking drive would take.
 * Edge-on is the same to the Sun either way up, so the turn is kept within a
 * quarter turn of rest: a radiator stays on its own side of its mount and is
 * never swung through what it is mounted on. Where it would have to flip
 * over, within `REWIND_BAND_RAD` of a quarter turn, it swings back through
 * rest to the other side instead, and is off edge-on while it does.
 */
export function edgeOnAngle(trackingAngle: number): number {
  let turn = trackingAngle + Math.PI / 2;
  if (turn > Math.PI / 2) turn -= Math.PI;
  const limit = Math.PI / 2 - REWIND_BAND_RAD;
  if (Math.abs(turn) <= limit) return turn;
  return Math.sign(turn) * limit * (1 - smooth((Math.abs(turn) - limit) / REWIND_BAND_RAD));
}

function driveState(drive: JointDrive, frame: Mat3, inputs: ArticulationInputs): number {
  const deployment = inputs.deployment ?? 1;
  switch (drive.kind) {
    case 'held':
      return 0;
    case 'extend':
      return stage(drive, deployment);
    case 'hinge':
      return (drive.stowedDeg + ((drive.deployedDeg ?? 0) - drive.stowedDeg) * smooth(stage(drive, deployment))) * DEG;
    case 'sun':
    case 'edge-on': {
      if (inputs.feathered && drive.kind === 'sun' && inputs.flowBody) {
        // The face goes square to both the drive axis and the flight direction.
        const flow = rotateBack(frame, inputs.flowBody);
        const axis = AXIS_UNIT[drive.axis];
        const edge: Vec3 = [
          axis[1] * flow[2] - axis[2] * flow[1], axis[2] * flow[0] - axis[0] * flow[2], axis[0] * flow[1] - axis[1] * flow[0]
        ];
        return Math.hypot(edge[0], edge[1], edge[2]) > 1e-9 ? trackingAngleAbout(drive.axis, drive.normal, edge) : 0;
      }
      const angle = trackingAngleAbout(drive.axis, drive.normal, rotateBack(frame, inputs.sunBody));
      const tracking = drive.kind === 'sun' ? angle : edgeOnAngle(angle);
      // A drive with a `from` holds at rest while its array is folded, then swings to the Sun as the deployment ends.
      return drive.from !== undefined && deployment < 1 ? tracking * smooth((deployment - drive.from) / (1 - drive.from)) : tracking;
    }
  }
}

/**
 * The state of every drive, in `driveList` order: an angle in radians, or for
 * an `extend` drive the fraction drawn out. A drive under another sees the Sun
 * in the frame its parents have already turned.
 */
export function articulate(out: number[], model: SpacecraftModel, inputs: ArticulationInputs): number[] {
  let index = 0;
  const visit = (assemblies: readonly Assembly[], parent: Mat3): void => {
    for (const assembly of assemblies) {
      let frame = assembly.mount ? multiply(parent, mountRotation(assembly.mount)) : parent;
      if (assembly.drive) {
        const state = driveState(assembly.drive, frame, inputs);
        out[index] = state;
        index += 1;
        if (assembly.drive.kind !== 'extend' && state !== 0) frame = multiply(frame, axisRotation(assembly.drive.axis, state));
      }
      if (assembly.children) visit(assembly.children, frame);
    }
  };
  visit(bodyAssemblies(model), IDENTITY);
  out.length = index;
  return out;
}

/** One part where the drives have put it. */
export interface PlacedPart {
  /** The part as written in the model: the key for its mass. */
  source: Part;
  /** Its shape as placed: the same object, or a copy drawn in along an `extend` drive. `centreM` is not used. */
  shape: Part;
  /** Centre in the body frame, m. */
  centreM: Vec3;
  /** Body ← part frame. */
  rotation: Mat3;
}

/** Shortest a part is drawn while its mast is still stowed, as a share of its length. */
export const STOWED_SHARE = 0.03;

/**
 * What a drive's state does to its assembly: a turn about the drive axis, or
 * for an `extend` drive the share of full length drawn out. A missing state
 * means a rotary drive at zero, a hinge open and a mast fully out.
 */
export function driveMotion(drive: JointDrive, value: number | undefined): { angleRad: number; fraction: number } {
  if (drive.kind === 'extend') return { angleRad: 0, fraction: Math.max(STOWED_SHARE, Math.min(1, value ?? 1)) };
  return { angleRad: value ?? (drive.kind === 'hinge' ? (drive.deployedDeg ?? 0) * DEG : 0), fraction: 1 };
}

/** Whether a part is drawn in along an `extend` drive's axis, or only carried along it at full size. */
export function stretchesAlong(part: Part, axis: Axis): boolean {
  return part.shape === 'box' || ((part.shape === 'cylinder' || part.shape === 'truss') && part.axis === axis);
}

function drawnIn(part: Part, axis: Axis, fraction: number): Part {
  const k = AXIS_INDEX[axis];
  const centreM: Vec3 = [part.centreM[0], part.centreM[1], part.centreM[2]];
  centreM[k] *= fraction;
  if (part.shape === 'box') {
    const sizeM: Vec3 = [part.sizeM[0], part.sizeM[1], part.sizeM[2]];
    sizeM[k] *= fraction;
    return { ...part, centreM, sizeM };
  }
  if (part.shape === 'cylinder' && part.axis === axis) return { ...part, centreM, lengthM: part.lengthM * fraction };
  if (part.shape === 'truss' && part.axis === axis) {
    return { ...part, centreM, lengthM: part.lengthM * fraction, bayM: part.bayM * fraction };
  }
  return { ...part, centreM };
}

/**
 * Every part in the body frame for a state of the drives (`driveList` order).
 * A missing state means: rotary drives at zero, masts fully out, hinges open.
 */
export function placeParts(model: SpacecraftModel, state: readonly number[] = []): PlacedPart[] {
  const placed: PlacedPart[] = model.parts.map((part) => (
    { source: part, shape: part, centreM: [part.centreM[0], part.centreM[1], part.centreM[2]], rotation: IDENTITY }
  ));
  let index = 0;
  const visit = (assemblies: readonly Assembly[], parent: Mat3, parentOrigin: ReadonlyVec3): void => {
    for (const assembly of assemblies) {
      let frame = assembly.mount ? multiply(parent, mountRotation(assembly.mount)) : parent;
      const offset = rotate(parent, assembly.originM);
      const origin: Vec3 = [parentOrigin[0] + offset[0], parentOrigin[1] + offset[1], parentOrigin[2] + offset[2]];
      let fraction = 1;
      let extendAxis: Axis | null = null;
      if (assembly.drive) {
        const drive = assembly.drive;
        const value = state[index];
        index += 1;
        const motion = driveMotion(drive, value);
        if (drive.kind === 'extend') {
          extendAxis = drive.axis;
          fraction = motion.fraction;
        } else if (motion.angleRad !== 0) {
          frame = multiply(frame, axisRotation(drive.axis, motion.angleRad));
        }
      }
      for (const part of assembly.parts) {
        const shape = extendAxis && fraction < 1 ? drawnIn(part, extendAxis, fraction) : part;
        const local = rotate(frame, shape.centreM);
        placed.push({
          source: part, shape, rotation: frame,
          centreM: [origin[0] + local[0], origin[1] + local[1], origin[2] + local[2]]
        });
      }
      if (assembly.children) visit(assembly.children, frame, origin);
    }
  };
  visit(bodyAssemblies(model), IDENTITY, [0, 0, 0]);
  return placed;
}
