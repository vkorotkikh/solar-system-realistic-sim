import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  type Material
} from 'three';
import type { Thruster } from '../control/actuators';
import { plumeDrawnLengthM, thrusterPlumes, type ThrusterPlume } from '../control/plumes';
import { driveMotion, type Mat3 } from './assembly';
import { drawPlan, type DrawPlan, type PlanNode, type SurfaceBatch } from './drawPlan';
import { axisIndex, boundingRadiusM, type JointDrive, type SpacecraftModel, type Surface } from './spacecraftModel';

/**
 * Colour, metalness and roughness of each surface. No environment map is
 * loaded, so metals are kept only mildly metallic or they would render black.
 */
const SURFACES: Record<Surface, { color: number; metalness: number; roughness: number; glow?: number }> = {
  'gold-foil': { color: 0xc8922e, metalness: 0.3, roughness: 0.5 },
  'silver-foil': { color: 0xc4c9d1, metalness: 0.35, roughness: 0.4 },
  'white-paint': { color: 0xeeeeea, metalness: 0, roughness: 0.75, glow: 0.08 },
  'bare-metal': { color: 0x9a9fa6, metalness: 0.4, roughness: 0.45 },
  // Cells glint only close to the mirror direction; elsewhere they stay a deep blue.
  'solar-cell': { color: 0x13245a, metalness: 0.4, roughness: 0.32 },
  // A radiator is kept edge-on to the Sun, so earthshine is all that lights its white faces: it gets more of it.
  radiator: { color: 0xfafcff, metalness: 0, roughness: 0.6, glow: 0.24 },
  dark: { color: 0x1c1d21, metalness: 0.1, roughness: 0.7 },
  truss: { color: 0xa3a8ae, metalness: 0.3, roughness: 0.6 },
  'orange-foam': { color: 0xb5622a, metalness: 0, roughness: 0.9 },
  mirror: { color: 0xd9dde2, metalness: 0.5, roughness: 0.2 },
  'array-back': { color: 0xa8742c, metalness: 0.15, roughness: 0.55 },
  'blanket-grey': { color: 0x5f6460, metalness: 0.05, roughness: 0.8 },
  ring: { color: 0x6e737b, metalness: 0.45, roughness: 0.4 },
  'black-box': { color: 0x2b2e35, metalness: 0.25, roughness: 0.55 },
  titanium: { color: 0x8d8f8c, metalness: 0.45, roughness: 0.38 },
  composite: { color: 0x3a3d42, metalness: 0.1, roughness: 0.65 },
  'black-blanket': { color: 0x18191c, metalness: 0.05, roughness: 0.85 },
  copper: { color: 0xa9683a, metalness: 0.45, roughness: 0.4 }
};

/** Self-light of a surface as a share of its colour, standing in for earthshine, unless the surface sets its own. */
const EARTHSHINE = 0.04;

/** Share of a surface's colour that shows in Earth's shadow, where only earthshine and starlight reach it. */
const SHADOW_BRIGHTNESS = 0.035;

export interface SpacecraftMaterials {
  sunlit(surface: Surface): MeshStandardMaterial;
  shadowed(surface: Surface): MeshBasicMaterial;
  /** The glow of a firing thruster: it adds its light to what is behind it and hides nothing. */
  plume(): MeshBasicMaterial;
  dispose(): void;
}

/** One material pair for each surface, shared by every spacecraft mesh a layer builds. */
export function createSpacecraftMaterials(): SpacecraftMaterials {
  const lit = new Map<Surface, MeshStandardMaterial>();
  const dark = new Map<Surface, MeshBasicMaterial>();
  let glow: MeshBasicMaterial | null = null;
  return {
    sunlit(surface) {
      let material = lit.get(surface);
      if (!material) {
        const { glow = EARTHSHINE, ...look } = SURFACES[surface];
        material = new MeshStandardMaterial({ ...look, side: DoubleSide });
        // A little self-light stands in for earthshine on the side away from the Sun.
        material.emissive.setHex(look.color);
        material.emissiveIntensity = glow;
        material.name = surface;
        lit.set(surface, material);
      }
      return material;
    },
    shadowed(surface) {
      let material = dark.get(surface);
      if (!material) {
        material = new MeshBasicMaterial({ side: DoubleSide });
        material.color.setHex(SURFACES[surface].color).multiplyScalar(SHADOW_BRIGHTNESS);
        material.name = `${surface} (in shadow)`;
        dark.set(surface, material);
      }
      return material;
    },
    plume() {
      if (!glow) {
        glow = new MeshBasicMaterial({
          color: 0xbcd6ff, transparent: true, opacity: 0.6, blending: AdditiveBlending, depthWrite: false, side: DoubleSide
        });
        glow.name = 'thruster plume';
      }
      return glow;
    },
    dispose() {
      for (const material of [...lit.values(), ...dark.values()]) material.dispose();
      lit.clear();
      dark.clear();
      glow?.dispose();
      glow = null;
    }
  };
}

const PLUME_SIDES = 10;

/** A cone with its tip at the origin, opening along +Z to a base of radius one at z = 1, without a cap. */
function unitCone(): BufferGeometry {
  const positions = new Float32Array(PLUME_SIDES * 9);
  for (let side = 0; side < PLUME_SIDES; side += 1) {
    const from = (side / PLUME_SIDES) * 2 * Math.PI;
    const to = ((side + 1) / PLUME_SIDES) * 2 * Math.PI;
    positions.set([0, 0, 0, Math.cos(from), Math.sin(from), 1, Math.cos(to), Math.sin(to), 1], side * 9);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  return geometry;
}

/**
 * The geometry of a model, shared by every mesh built from it: a constellation
 * of one design holds its triangles once. Freed when the last mesh is disposed.
 */
interface SharedGeometry {
  plan: DrawPlan;
  geometries: Map<SurfaceBatch, BufferGeometry>;
  users: number;
}

const SHARED = new WeakMap<SpacecraftModel, SharedGeometry>();

function geometryOf(shared: SharedGeometry, batch: SurfaceBatch): BufferGeometry {
  let geometry = shared.geometries.get(batch);
  if (!geometry) {
    geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(batch.positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(batch.normals, 3));
    shared.geometries.set(batch, geometry);
  }
  return geometry;
}

const turn = new Matrix4();

function setRotation(group: Group, m: Mat3): void {
  turn.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
  group.quaternion.setFromRotationMatrix(turn);
}

/** One driven assembly as built: what to move when its drive's state changes. */
interface Driven {
  drive: JointDrive;
  index: number;
  /** Turns about the drive axis; the scale along it draws an `extend` drive in. */
  moving: Group;
  /** Parts carried along an `extend` drive at full size, with where each sits when it is fully out. */
  carried: { mesh: Mesh; centreM: readonly [number, number, number] }[];
}

export interface SpacecraftMesh {
  /** The spacecraft in metres in its body frame; scale and place it in the scene. */
  readonly root: Group;
  readonly model: SpacecraftModel;
  readonly boundingRadiusM: number;
  /** Triangles drawn, and the pieces (draw calls) they are drawn in. */
  readonly triangleCount: number;
  readonly pieceCount: number;
  /**
   * Set every drive, in the model's drive order: an angle in radians, or for a
   * mast the share drawn out. A missing state leaves a rotary drive at zero, a
   * hinge open and a mast out.
   */
  setDriveStates(states: readonly number[]): void;
  /** Light the spacecraft as in sunlight (true) or as in Earth's shadow. */
  setSunlit(sunlit: boolean): void;
  /**
   * What to leave out: fine detail while the spacecraft is small on screen,
   * the outer skin when the hull is opened to show what is inside.
   */
  setDetail(detail: { fine: boolean; open: boolean }): void;
  /**
   * Draw a plume at each thruster that fires: `levels` are throttles from 0
   * to 1 in the order of `thrusters`. Null or an empty list draws none.
   */
  setThrusters(thrusters: readonly Thruster[] | null, levels?: readonly number[]): void;
  dispose(): void;
}

/** Build the three.js meshes of a spacecraft model. Materials stay owned by `materials`. */
export function buildSpacecraftMesh(model: SpacecraftModel, materials: SpacecraftMaterials): SpacecraftMesh {
  let shared = SHARED.get(model);
  if (!shared) {
    shared = { plan: drawPlan(model), geometries: new Map(), users: 0 };
    SHARED.set(model, shared);
  }
  shared.users += 1;
  const { plan } = shared;
  const geometry = shared;

  const root = new Group();
  root.name = `spacecraft:${model.id}`;
  const meshes: { mesh: Mesh; surface: Surface; skin: boolean; fine: boolean }[] = [];
  let showFine = true;
  let opened = false;
  const driven: Driven[] = [];
  let sunlit = true;
  let disposed = false;

  const add = (batch: SurfaceBatch, parent: Group, name: string): Mesh => {
    const mesh = new Mesh<BufferGeometry, Material>(geometryOf(geometry, batch), materials.sunlit(batch.surface));
    mesh.name = name;
    parent.add(mesh);
    meshes.push({ mesh, surface: batch.surface, skin: batch.skin, fine: batch.fine });
    return mesh;
  };

  const build = (node: PlanNode, parent: Group): void => {
    // Two frames for each driven assembly: where it is mounted, and inside that what its drive moves.
    const mounted = new Group();
    mounted.name = node.label;
    mounted.position.set(node.originM[0], node.originM[1], node.originM[2]);
    setRotation(mounted, node.mount);
    parent.add(mounted);
    const moving = new Group();
    moving.name = `${node.label} drive`;
    mounted.add(moving);
    for (const batch of node.batches) add(batch, moving, `${node.label}: ${batch.surface}`);
    const carried = node.loose.map((piece) => ({ mesh: add(piece, mounted, piece.label), centreM: piece.centreM }));
    driven.push({ drive: node.drive, index: node.driveIndex, moving, carried });
    for (const child of node.children) build(child, moving);
  };

  for (const batch of plan.body) add(batch, root, `body: ${batch.surface}`);
  for (const node of plan.nodes) build(node, root);

  const setDriveStates = (states: readonly number[]): void => {
    for (const { drive, index, moving, carried } of driven) {
      const axis = axisIndex(drive.axis);
      const { angleRad, fraction } = driveMotion(drive, states[index]);
      if (drive.kind === 'extend') {
        moving.scale.set(axis === 0 ? fraction : 1, axis === 1 ? fraction : 1, axis === 2 ? fraction : 1);
        for (const { mesh, centreM } of carried) {
          mesh.position.set(
            centreM[0] * (axis === 0 ? fraction : 1), centreM[1] * (axis === 1 ? fraction : 1), centreM[2] * (axis === 2 ? fraction : 1)
          );
        }
      } else {
        moving.rotation.set(axis === 0 ? angleRad : 0, axis === 1 ? angleRad : 0, axis === 2 ? angleRad : 0);
      }
    }
  };
  setDriveStates([]);

  // Plumes are built the first time a thruster list is given, one cone for each thruster.
  let plumesFor: readonly Thruster[] | null = null;
  let plumes: { shape: ThrusterPlume; mesh: Mesh }[] = [];
  let cone: BufferGeometry | null = null;
  const plumeGroup = new Group();
  plumeGroup.name = 'thruster plumes';

  const setThrusters = (thrusters: readonly Thruster[] | null, levels: readonly number[] = []): void => {
    if (!thrusters?.length) {
      for (const { mesh } of plumes) mesh.visible = false;
      return;
    }
    if (thrusters !== plumesFor) {
      plumeGroup.clear();
      cone ??= unitCone();
      plumes = thrusterPlumes(thrusters).map((shape, index) => {
        const mesh = new Mesh<BufferGeometry, Material>(cone!, materials.plume());
        mesh.name = `plume: ${thrusters[index].label}`;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        plumeGroup.add(mesh);
        return { shape, mesh };
      });
      plumesFor = thrusters;
      if (!plumeGroup.parent) root.add(plumeGroup);
    }
    for (let index = 0; index < plumes.length; index += 1) {
      const { shape, mesh } = plumes[index];
      const length = plumeDrawnLengthM(shape, levels[index] ?? 0);
      mesh.visible = length > 0;
      if (!mesh.visible) continue;
      const radius = (shape.radiusM * length) / shape.lengthM;
      // Columns: the base's two directions at its radius, the axis at the drawn length, the nozzle.
      mesh.matrix.set(
        shape.across[0] * radius, shape.over[0] * radius, shape.axis[0] * length, shape.apexM[0],
        shape.across[1] * radius, shape.over[1] * radius, shape.axis[1] * length, shape.apexM[1],
        shape.across[2] * radius, shape.over[2] * radius, shape.axis[2] * length, shape.apexM[2],
        0, 0, 0, 1
      );
      mesh.matrixWorldNeedsUpdate = true;
    }
  };

  return {
    root,
    model,
    boundingRadiusM: boundingRadiusM(model),
    triangleCount: plan.triangleCount,
    pieceCount: plan.pieceCount,
    setDriveStates,
    setSunlit(next) {
      if (next === sunlit) return;
      sunlit = next;
      for (const { mesh, surface } of meshes) {
        mesh.material = sunlit ? materials.sunlit(surface) : materials.shadowed(surface);
      }
    },
    setDetail(detail) {
      if (detail.fine === showFine && detail.open === opened) return;
      showFine = detail.fine;
      opened = detail.open;
      for (const { mesh, skin, fine } of meshes) mesh.visible = (showFine || !fine) && !(opened && skin);
    },
    setThrusters,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.parent?.remove(root);
      cone?.dispose();
      cone = null;
      geometry.users -= 1;
      if (geometry.users > 0) return;
      for (const built of geometry.geometries.values()) built.dispose();
      geometry.geometries.clear();
      SHARED.delete(model);
    }
  };
}
