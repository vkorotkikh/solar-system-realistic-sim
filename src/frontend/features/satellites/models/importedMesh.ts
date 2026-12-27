import { Group, Mesh, MeshBasicMaterial, Quaternion, Texture, Vector3, type Material, type Object3D } from 'three';
import { driveList, driveMotion } from './assembly';
import { createPlumeMeshes } from './plumeMeshes';
import type { SpacecraftMaterials, SpacecraftMesh } from './spacecraftMesh';
import { boundingRadiusM, type Axis, type SpacecraftModel } from './spacecraftModel';

/**
 * Drawing a spacecraft from a model file in place of the model built from
 * parts. The file gives shapes and pictures and nothing else: mass, areas,
 * hardware and the angle of every joint still come from the `SpacecraftModel`.
 *
 * What a file must hold: the spacecraft in its body frame (+X forward, +Z to
 * the Earth for a station), in metres, with a node of its own at each joint,
 * the node's origin on the joint's axis. A node with `detail: "fine"` among
 * its extras is drawn only close up, with everything under it.
 */

/** One joint of the file, turned by one drive of the model built from parts. */
export interface ImportedJoint {
  /** Label of the driven assembly whose angle it takes. */
  drive: string;
  /** Name of the node it turns. */
  node: string;
  /** The axis it turns about, in the node's own frame as the file has it at rest. */
  axis: Axis;
  /** -1 where the file's axis points the other way. */
  sign?: 1 | -1;
  /** Turn that takes the file's rest position to the drive's zero, about the same axis, degrees. */
  offsetDeg?: number;
}

/** Share of a material's colour that shows in Earth's shadow: what the model built from parts shows there. */
const SHADOW_BRIGHTNESS = 0.035;

/** A model file as loaded. Its shapes, materials and pictures are held once, however many spacecraft are drawn from it. */
export interface ImportedAsset {
  readonly scene: Object3D;
  /** The dimmed twin of one of its materials, for Earth's shadow. */
  shadowed(material: Material): Material;
  dispose(): void;
}

function meshesUnder(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((object) => { if (object instanceof Mesh) meshes.push(object); });
  return meshes;
}

function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

export function createImportedAsset(scene: Object3D): ImportedAsset {
  const dimmed = new Map<Material, MeshBasicMaterial>();
  let disposed = false;
  return {
    scene,
    shadowed(material) {
      let twin = dimmed.get(material);
      if (!twin) {
        const { color, map } = material as Partial<Pick<MeshBasicMaterial, 'color' | 'map'>>;
        twin = new MeshBasicMaterial({
          map: map ?? null, side: material.side, transparent: material.transparent, opacity: material.opacity,
          alphaTest: material.alphaTest, depthWrite: material.depthWrite, vertexColors: material.vertexColors
        });
        if (color) twin.color.copy(color);
        twin.color.multiplyScalar(SHADOW_BRIGHTNESS);
        twin.name = `${material.name} (in shadow)`;
        dimmed.set(material, twin);
      }
      return twin;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const materials = new Set<Material>(dimmed.values());
      for (const mesh of meshesUnder(scene)) {
        mesh.geometry.dispose();
        for (const material of materialsOf(mesh)) materials.add(material);
      }
      const pictures = new Set<Texture>();
      for (const material of materials) {
        for (const value of Object.values(material)) if (value instanceof Texture) pictures.add(value);
        material.dispose();
      }
      for (const picture of pictures) picture.dispose();
      dimmed.clear();
    }
  };
}

/** Fetch and read a glTF model file. The reader itself is only downloaded with the first file. */
export async function loadImportedAsset(url: string): Promise<ImportedAsset> {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  return createImportedAsset((await new GLTFLoader().loadAsync(url)).scene);
}

/** The place of each joint's drive in the model's drive order. */
function drivesOf(model: SpacecraftModel, joints: readonly ImportedJoint[]): number[] {
  const labels = driveList(model).map((assembly) => assembly.label);
  return joints.map(({ drive }) => {
    const index = labels.indexOf(drive);
    if (index < 0 || labels.lastIndexOf(drive) !== index) {
      throw new Error(`${model.id}: ${index < 0 ? 'no drive' : 'more than one drive'} is called "${drive}"`);
    }
    return index;
  });
}

/**
 * Whether a file with these joints can show the drives as they stand. What it
 * has no joint for is drawn as the file has it, fully out, so an array or a
 * mast part way out cannot be shown. A wing without a joint only stops
 * tracking the Sun, and does not count.
 */
export function canPose(model: SpacecraftModel, joints: readonly ImportedJoint[], states: readonly number[]): boolean {
  const jointed = new Set(drivesOf(model, joints));
  return driveList(model).every(({ drive }, index) => {
    if (!drive || jointed.has(index) || (drive.kind !== 'extend' && drive.kind !== 'hinge')) return true;
    const now = driveMotion(drive, states[index]);
    const out = driveMotion(drive, undefined);
    return Math.abs(now.fraction - out.fraction) < 1e-6 && Math.abs(now.angleRad - out.angleRad) < 1e-6;
  });
}

const AXES: Record<Axis, Vector3> = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) };

/**
 * A spacecraft drawn from a model file, behind the same interface as one built
 * from parts. The asset and `materials` stay owned by the caller.
 */
export function buildImportedMesh(
  model: SpacecraftModel, asset: ImportedAsset, joints: readonly ImportedJoint[], materials: SpacecraftMaterials
): SpacecraftMesh {
  const root = new Group();
  root.name = `spacecraft:${model.id} (from file)`;
  // The copy has nodes of its own to turn and shares every shape and material.
  const craft = asset.scene.clone(true);
  root.add(craft);

  /** Nodes by name; null for a name that more than one node has. */
  const nodes = new Map<string, Object3D | null>();
  const fineNodes: Object3D[] = [];
  craft.traverse((object) => {
    // The reader rewrites names three.js reserves characters of, and keeps the file's own beside them.
    const name: unknown = object.userData.name ?? object.name;
    if (typeof name === 'string' && name) nodes.set(name, nodes.has(name) ? null : object);
    if (object.userData.detail === 'fine') fineNodes.push(object);
  });
  const drives = drivesOf(model, joints);
  const driven = joints.map((joint, index) => {
    const node = nodes.get(joint.node);
    if (!node) throw new Error(`${model.id}: the model file has no single node called "${joint.node}"`);
    return {
      node, drive: driveList(model)[drives[index]].drive!, index: drives[index], rest: node.quaternion.clone(),
      axis: AXES[joint.axis], sign: joint.sign ?? 1, offsetRad: ((joint.offsetDeg ?? 0) * Math.PI) / 180
    };
  });

  const pieces = meshesUnder(craft).map((mesh) => ({ mesh, lit: mesh.material }));
  let triangleCount = 0;
  for (const { mesh } of pieces) {
    const { index, attributes } = mesh.geometry;
    triangleCount += (index ? index.count : attributes.position.count) / 3;
  }

  const plumes = createPlumeMeshes(root, () => materials.plume());
  const turn = new Quaternion();
  let sunlit = true;
  let disposed = false;

  const setDriveStates = (states: readonly number[]): void => {
    for (const { node, drive, index, rest, axis, sign, offsetRad } of driven) {
      turn.setFromAxisAngle(axis, sign * driveMotion(drive, states[index]).angleRad + offsetRad);
      node.quaternion.copy(rest).multiply(turn);
    }
  };
  setDriveStates([]);

  return {
    root,
    model,
    boundingRadiusM: boundingRadiusM(model),
    triangleCount,
    pieceCount: pieces.length,
    setDriveStates,
    setSunlit(next) {
      if (next === sunlit) return;
      sunlit = next;
      for (const { mesh, lit } of pieces) {
        if (sunlit) mesh.material = lit;
        else mesh.material = Array.isArray(lit) ? lit.map((each) => asset.shadowed(each)) : asset.shadowed(lit);
      }
    },
    // A file has no skin to leave off: only the model built from parts can be opened.
    setDetail({ fine }) { for (const node of fineNodes) node.visible = fine; },
    setThrusters: plumes.set,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.parent?.remove(root);
      plumes.dispose();
    }
  };
}
