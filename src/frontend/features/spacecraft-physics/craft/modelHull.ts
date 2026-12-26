import { inertiaTensor } from '../../satellites/control/rigidBody';
import { placeParts, rotate } from '../../satellites/models/assembly';
import { partTriangles } from '../../satellites/models/partGeometry';
import { massProperties, type Part, type SpacecraftModel } from '../../satellites/models/spacecraftModel';
import { HullBuilder, type Compartment, type Hull, type ReadonlyVec3 } from '../hull/hull';
import type { Sourced } from '../hull/materials';
import type { Shield } from '../hull/shields';

/**
 * Plugs any 3D spacecraft model of the satellites feature into the impact
 * physics: its own parts are the walls, so what is drawn is what is hit.
 *
 * Body frame of those models: +X forward, +Y starboard, +Z toward the Earth.
 */
export type Facing = 'forward' | 'aft' | 'starboard' | 'port' | 'zenith' | 'nadir';

export const facingOf = (normal: ReadonlyVec3): Facing => {
  const [x, y, z] = normal.map(Math.abs);
  if (x >= y && x >= z) return normal[0] > 0 ? 'forward' : 'aft';
  if (y >= z) return normal[1] > 0 ? 'starboard' : 'port';
  return normal[2] > 0 ? 'nadir' : 'zenith';
};

/** One compartment of a model: the parts that are its walls, and the shield over each side. */
export interface ModuleRule {
  id: string;
  name: string;
  kind?: Compartment['kind'];
  /** Which parts are its walls, by label. Only round bodies at least `MIN_WALL_RADIUS_M` in radius count. */
  walls: RegExp;
  /** Its volume, m³. Left out: `volumeShare` of what its walls enclose. */
  volume?: { m3: number } & Sourced;
  shieldOf: (facing: Facing, normal: ReadonlyVec3) => Shield;
}

export interface ModelHullOptions {
  /** Free volume over enclosed volume, for a module whose volume is not published. */
  volumeShare: { share: number } & Sourced;
  /** Depth of the wall pieces shadowing is decided for, m. Default 1.5. */
  maxEdgeM?: number;
}

const MIN_WALL_RADIUS_M = 0.6;

function isWall(part: Part): boolean {
  return (part.shape === 'cylinder' || part.shape === 'sphere') && part.radiusM >= MIN_WALL_RADIUS_M;
}

/** A raised trim band round a barrel is drawing only: the barrel under it is the wall. */
const isTrim = (part: Part): boolean => / band$/.test(part.label);

/** Volume inside a wall part, m³. */
function enclosedM3(part: Part): number {
  if (part.shape === 'sphere') return (4 / 3) * Math.PI * part.radiusM ** 3;
  if (part.shape !== 'cylinder') return 0;
  const a = part.radiusM;
  const b = part.endRadiusM ?? a;
  return (Math.PI * part.lengthM * (a * a + a * b + b * b)) / 3;
}

/** Parts too thin to stop anything the walls care about: they cast no shadow. */
const letsParticlesThrough = (part: Part): boolean => (
  part.surface === 'solar-cell' || part.surface === 'array-back' || /blanket|backing|guide wire/.test(part.label)
);

export function hullFromModel(model: SpacecraftModel, modules: readonly ModuleRule[], options: ModelHullOptions): Hull {
  const builder = new HullBuilder(model.id, model.name, '+X forward, +Y starboard, +Z toward the Earth', options.maxEdgeM);
  const pieces = placeParts(model).filter((placed) => !isTrim(placed.shape)).map((placed) => {
    const local = partTriangles(placed.shape).positions;
    const triangles = new Float64Array(local.length);
    for (let k = 0; k < local.length; k += 3) {
      const turned = rotate(placed.rotation, [local[k], local[k + 1], local[k + 2]]);
      for (let axis = 0; axis < 3; axis += 1) triangles[k + axis] = turned[axis] + placed.centreM[axis];
    }
    return { part: placed.shape, triangles, rule: isWall(placed.shape) ? modules.find((rule) => rule.walls.test(placed.shape.label)) : undefined };
  });

  for (const rule of modules) {
    const own = pieces.filter((piece) => piece.rule === rule);
    if (own.length === 0) throw new Error(`${model.name} has no walls for ${rule.name}.`);
    const enclosed = own.reduce((sum, piece) => sum + enclosedM3(piece.part), 0);
    const { m3, evidence, source } = rule.volume ?? {
      m3: enclosed * options.volumeShare.share, evidence: options.volumeShare.evidence, source: options.volumeShare.source
    };
    builder.compartment({ id: rule.id, name: rule.name, kind: rule.kind ?? 'cabin', volumeM3: m3, volume: { evidence, source } });
    // A zone is one side of the module under one shield; it is made when a piece of wall first needs it.
    const made = new Set<string>();
    for (const piece of own) {
      builder.wall(piece.triangles, (normal) => {
        const facing = facingOf(normal);
        const shield = rule.shieldOf(facing, normal);
        const id = `${rule.id}/${facing}/${shield.id}`;
        if (!made.has(id)) {
          made.add(id);
          builder.shield(shield).zone({ id, name: `${rule.name}, ${facing} side`, compartmentId: rule.id, shieldId: shield.id });
        }
        return id;
      });
    }
  }
  for (const piece of pieces) {
    if (!piece.rule && !letsParticlesThrough(piece.part)) builder.blocker(piece.triangles);
  }
  const mass = massProperties(model);
  return builder.build({ massKg: model.massKg, centreOfMassM: mass.centreOfMassM, inertiaKgM2: inertiaTensor(mass) });
}
