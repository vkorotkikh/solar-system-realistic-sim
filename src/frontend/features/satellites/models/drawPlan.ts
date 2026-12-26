import type { ReadonlyVec3, Vec3 } from '../physics/vec';
import {
  IDENTITY, axisRotation, bodyAssemblies, driveMotion, mountRotation, multiply, rotate, stretchesAlong, type Mat3
} from './assembly';
import { partTriangles, type Triangles } from './partGeometry';
import { axisIndex, type Assembly, type JointDrive, type Part, type SpacecraftModel, type Surface } from './spacecraftModel';

/**
 * How a model is drawn: its triangles joined into as few pieces as its moving
 * structure allows. Parts that always move together and share a surface become
 * one piece, so a station of several hundred parts is drawn in a few dozen
 * calls. A piece holds everything that moves rigidly together: one for the
 * body with all that is bolted to it, one for each driven assembly. Plain
 * numbers only; `spacecraftMesh.ts` hands them to three.js.
 */

/**
 * Triangles of one surface in one frame: nine numbers a triangle, each corner
 * with its normal. Outer skin and fine detail are kept in pieces of their
 * own, so that the hull can be opened and detail left out at a distance.
 */
export interface SurfaceBatch {
  surface: Surface;
  skin: boolean;
  fine: boolean;
  positions: Float32Array;
  normals: Float32Array;
}

/** A part that rides along an `extend` drive without being drawn in itself. Its triangles are about its own centre. */
export interface LoosePiece extends SurfaceBatch {
  label: string;
  /** The centre with the mast fully out, in the assembly's frame, m. */
  centreM: Vec3;
}

/** One driven assembly with everything that moves rigidly with it. */
export interface PlanNode {
  label: string;
  /** Origin in the frame of the driven assembly above it, or of the body, m. */
  originM: ReadonlyVec3;
  /** That frame ← this assembly, before its drive moves it. */
  mount: Mat3;
  drive: JointDrive;
  /** Place of this drive's state in `driveList` order. */
  driveIndex: number;
  /** Triangles joined by surface, in the driven frame. Under an `extend` drive they are drawn in along its axis. */
  batches: SurfaceBatch[];
  /** Under an `extend` drive only. */
  loose: LoosePiece[];
  /** Driven assemblies carried by this one. An `extend` drive carries none. */
  children: PlanNode[];
}

export interface DrawPlan {
  /** Everything that never moves against the body. */
  body: SurfaceBatch[];
  nodes: PlanNode[];
  driveCount: number;
  triangleCount: number;
  /** Pieces drawn: one draw call each. */
  pieceCount: number;
}

/** Triangles gathering in one frame, by surface and by whether they are skin or fine detail. */
interface Gathered extends Triangles {
  surface: Surface;
  skin: boolean;
  fine: boolean;
}
type Gathering = Map<string, Gathered>;

/** Add a part's triangles to a gathering, placed by `frame` and `origin`; with `centred` false, about the part's own centre. */
function gather(into: Gathering, part: Part, frame: Mat3, origin: ReadonlyVec3, centred = true): void {
  const skin = Boolean(part.skin);
  const fine = Boolean(part.fine);
  const key = `${part.surface}|${skin ? 1 : 0}${fine ? 1 : 0}`;
  let triangles = into.get(key);
  if (!triangles) {
    triangles = { surface: part.surface, skin, fine, positions: [], normals: [] };
    into.set(key, triangles);
  }
  const start = triangles.positions.length;
  partTriangles(part, triangles);
  const { positions, normals } = triangles;
  const plain = frame === IDENTITY;
  for (let i = start; i < positions.length; i += 3) {
    let x = positions[i];
    let y = positions[i + 1];
    let z = positions[i + 2];
    if (centred) {
      x += part.centreM[0];
      y += part.centreM[1];
      z += part.centreM[2];
    }
    if (plain) {
      positions[i] = origin[0] + x;
      positions[i + 1] = origin[1] + y;
      positions[i + 2] = origin[2] + z;
      continue;
    }
    positions[i] = origin[0] + frame[0] * x + frame[1] * y + frame[2] * z;
    positions[i + 1] = origin[1] + frame[3] * x + frame[4] * y + frame[5] * z;
    positions[i + 2] = origin[2] + frame[6] * x + frame[7] * y + frame[8] * z;
    const nx = normals[i];
    const ny = normals[i + 1];
    const nz = normals[i + 2];
    normals[i] = frame[0] * nx + frame[1] * ny + frame[2] * nz;
    normals[i + 1] = frame[3] * nx + frame[4] * ny + frame[5] * nz;
    normals[i + 2] = frame[6] * nx + frame[7] * ny + frame[8] * nz;
  }
}

function batches(gathering: Gathering): SurfaceBatch[] {
  return [...gathering.values()].map(({ surface, skin, fine, positions, normals }) => ({
    surface, skin, fine, positions: Float32Array.from(positions), normals: Float32Array.from(normals)
  }));
}

const NO_OFFSET: ReadonlyVec3 = [0, 0, 0];
const PLANS = new WeakMap<SpacecraftModel, DrawPlan>();

/** The draw plan of a model. Built once for each model and kept. */
export function drawPlan(model: SpacecraftModel): DrawPlan {
  const kept = PLANS.get(model);
  if (kept) return kept;

  let driveCount = 0;
  let triangleCount = 0;
  let pieceCount = 0;
  const finish = <T extends SurfaceBatch>(pieces: T[]): T[] => {
    pieceCount += pieces.length;
    for (const piece of pieces) triangleCount += piece.positions.length / 9;
    return pieces;
  };

  /**
   * Walk the assemblies under one moving frame. An assembly without a drive
   * never moves against that frame, so its triangles are set down in it;
   * each driven assembly starts a frame of its own.
   */
  const walk = (
    assemblies: readonly Assembly[], frame: Mat3, origin: ReadonlyVec3, into: Gathering, nodes: PlanNode[]
  ): void => {
    for (const assembly of assemblies) {
      const offset = rotate(frame, assembly.originM);
      const here: Vec3 = [origin[0] + offset[0], origin[1] + offset[1], origin[2] + offset[2]];
      const mounted = assembly.mount ? multiply(frame, mountRotation(assembly.mount)) : frame;
      const drive = assembly.drive;
      if (!drive) {
        for (const part of assembly.parts) gather(into, part, mounted, here);
        if (assembly.children) walk(assembly.children, mounted, here, into, nodes);
        continue;
      }
      // Depth first, parents before children: the order of `driveList`.
      const driveIndex = driveCount;
      driveCount += 1;
      const own: Gathering = new Map();
      const loose: LoosePiece[] = [];
      for (const part of assembly.parts) {
        if (drive.kind !== 'extend' || stretchesAlong(part, drive.axis)) {
          gather(own, part, IDENTITY, NO_OFFSET);
          continue;
        }
        const alone: Gathering = new Map();
        gather(alone, part, IDENTITY, NO_OFFSET, false);
        loose.push({ ...batches(alone)[0], label: part.label, centreM: [part.centreM[0], part.centreM[1], part.centreM[2]] });
      }
      const node: PlanNode = {
        label: assembly.label, originM: here, mount: mounted, drive, driveIndex, batches: [], loose, children: []
      };
      nodes.push(node);
      if (assembly.children) {
        // A mast draws in its own parts only: what hangs below it stays in the frame the mast is mounted in.
        if (drive.kind === 'extend') walk(assembly.children, mounted, here, into, nodes);
        else walk(assembly.children, IDENTITY, NO_OFFSET, own, node.children);
      }
      node.batches = finish(batches(own));
      finish(loose);
    }
  };

  const fixed: Gathering = new Map();
  for (const part of model.parts) gather(fixed, part, IDENTITY, NO_OFFSET);
  const nodes: PlanNode[] = [];
  walk(bodyAssemblies(model), IDENTITY, NO_OFFSET, fixed, nodes);
  const plan: DrawPlan = { body: finish(batches(fixed)), nodes, driveCount, triangleCount, pieceCount };
  PLANS.set(model, plan);
  return plan;
}

/**
 * Every triangle of a plan in the body frame for a state of the drives, as
 * three.js would place them. For tests and for drawing without three.js.
 */
export function posedTriangles(plan: DrawPlan, state: readonly number[] = []): Array<{ surface: Surface; positions: number[]; normals: number[] }> {
  const out: Array<{ surface: Surface; positions: number[]; normals: number[] }> = [];
  const emit = (batch: SurfaceBatch, frame: Mat3, origin: ReadonlyVec3, scale: ReadonlyVec3, shift: ReadonlyVec3) => {
    const positions: number[] = [];
    const normals: number[] = [];
    for (let i = 0; i < batch.positions.length; i += 3) {
      const p = rotate(frame, [
        batch.positions[i] * scale[0] + shift[0], batch.positions[i + 1] * scale[1] + shift[1], batch.positions[i + 2] * scale[2] + shift[2]
      ]);
      positions.push(origin[0] + p[0], origin[1] + p[1], origin[2] + p[2]);
      // A normal turns with the inverse of the stretch, then is made unit length again.
      const n = rotate(frame, [batch.normals[i] / scale[0], batch.normals[i + 1] / scale[1], batch.normals[i + 2] / scale[2]]);
      const length = Math.hypot(n[0], n[1], n[2]) || 1;
      normals.push(n[0] / length, n[1] / length, n[2] / length);
    }
    out.push({ surface: batch.surface, positions, normals });
  };
  const ONE: ReadonlyVec3 = [1, 1, 1];
  const NONE: ReadonlyVec3 = [0, 0, 0];
  for (const batch of plan.body) emit(batch, IDENTITY, NONE, ONE, NONE);
  const visit = (nodes: readonly PlanNode[], parent: Mat3, parentOrigin: ReadonlyVec3) => {
    for (const node of nodes) {
      const offset = rotate(parent, node.originM);
      const origin: Vec3 = [parentOrigin[0] + offset[0], parentOrigin[1] + offset[1], parentOrigin[2] + offset[2]];
      let frame = multiply(parent, node.mount);
      const scale: Vec3 = [1, 1, 1];
      const motion = driveMotion(node.drive, state[node.driveIndex]);
      if (node.drive.kind === 'extend') scale[axisIndex(node.drive.axis)] = motion.fraction;
      else if (motion.angleRad !== 0) frame = multiply(frame, axisRotation(node.drive.axis, motion.angleRad));
      for (const batch of node.batches) emit(batch, frame, origin, scale, NONE);
      for (const piece of node.loose) {
        emit(piece, frame, origin, ONE, [piece.centreM[0] * scale[0], piece.centreM[1] * scale[1], piece.centreM[2] * scale[2]]);
      }
      visit(node.children, frame, origin);
    }
  };
  visit(plan.nodes, IDENTITY, NONE);
  return out;
}
