import {
  BoxGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  SphereGeometry, Vector2, type BufferGeometry, type Material
} from 'three';
import {
  axisIndex, boundingRadiusM, type ArrayJoint, type Axis, type Part, type SpacecraftModel, type Surface
} from './spacecraftModel';

/**
 * Colour, metalness and roughness of each surface. No environment map is
 * loaded, so metals are kept only mildly metallic or they would render black.
 */
const SURFACES: Record<Surface, { color: number; metalness: number; roughness: number }> = {
  'gold-foil': { color: 0xc8922e, metalness: 0.3, roughness: 0.5 },
  'silver-foil': { color: 0xc4c9d1, metalness: 0.35, roughness: 0.4 },
  'white-paint': { color: 0xeeeeea, metalness: 0, roughness: 0.75 },
  'bare-metal': { color: 0x9a9fa6, metalness: 0.4, roughness: 0.45 },
  'solar-cell': { color: 0x10214f, metalness: 0.25, roughness: 0.35 },
  radiator: { color: 0xf4f6f8, metalness: 0, roughness: 0.6 },
  dark: { color: 0x1c1d21, metalness: 0.1, roughness: 0.7 },
  truss: { color: 0x8d939b, metalness: 0.3, roughness: 0.6 },
  'orange-foam': { color: 0xb5622a, metalness: 0, roughness: 0.9 },
  mirror: { color: 0xd9dde2, metalness: 0.5, roughness: 0.2 }
};

/** Share of a surface's colour that shows in Earth's shadow, where only earthshine and starlight reach it. */
const SHADOW_BRIGHTNESS = 0.035;

export interface SpacecraftMaterials {
  sunlit(surface: Surface): MeshStandardMaterial;
  shadowed(surface: Surface): MeshBasicMaterial;
  dispose(): void;
}

/** One material pair for each surface, shared by every spacecraft mesh a layer builds. */
export function createSpacecraftMaterials(): SpacecraftMaterials {
  const lit = new Map<Surface, MeshStandardMaterial>();
  const dark = new Map<Surface, MeshBasicMaterial>();
  return {
    sunlit(surface) {
      let material = lit.get(surface);
      if (!material) {
        const look = SURFACES[surface];
        material = new MeshStandardMaterial({ ...look, side: DoubleSide });
        // A little self-light stands in for earthshine on the side away from the Sun.
        material.emissive.setHex(look.color);
        material.emissiveIntensity = 0.04;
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
    dispose() {
      for (const material of [...lit.values(), ...dark.values()]) material.dispose();
      lit.clear();
      dark.clear();
    }
  };
}

/** Turn a shape built along three.js +Y so that it runs along a body axis. */
function alignYTo(geometry: BufferGeometry, axis: Axis): void {
  if (axis === 'x') geometry.rotateZ(-Math.PI / 2);
  else if (axis === 'z') geometry.rotateX(Math.PI / 2);
}

function partGeometry(part: Part): BufferGeometry {
  switch (part.shape) {
    case 'box':
      return new BoxGeometry(part.sizeM[0], part.sizeM[1], part.sizeM[2]);
    case 'cylinder': {
      const segments = part.radiusM < 0.1 ? 8 : 28;
      // three.js: top radius is at +Y, which becomes the +axis end.
      const geometry = new CylinderGeometry(part.endRadiusM ?? part.radiusM, part.radiusM, part.lengthM, segments, 1, part.openEnded);
      alignYTo(geometry, part.axis);
      return geometry;
    }
    case 'sphere':
      return new SphereGeometry(part.radiusM, 32, 20);
    case 'dish': {
      // A paraboloid opening toward +Y, its mid-depth at the origin.
      const steps = 10;
      const profile: Vector2[] = [];
      for (let i = 0; i <= steps; i += 1) {
        const fraction = i / steps;
        profile.push(new Vector2(part.radiusM * fraction, part.depthM * (fraction * fraction - 0.5)));
      }
      const geometry = new LatheGeometry(profile, 32);
      if (part.facing === -1) geometry.rotateX(Math.PI);
      alignYTo(geometry, part.axis);
      return geometry;
    }
  }
}

export interface SpacecraftMesh {
  /** The spacecraft in metres in its body frame; scale and place it in the scene. */
  readonly root: Group;
  readonly model: SpacecraftModel;
  readonly boundingRadiusM: number;
  /** Turn each array drive to an angle, radians, in the model's joint order. */
  setJointAngles(anglesRad: readonly number[]): void;
  /** Light the spacecraft as in sunlight (true) or as in Earth's shadow. */
  setSunlit(sunlit: boolean): void;
  dispose(): void;
}

/** Build the three.js meshes of a spacecraft model. Materials stay owned by `materials`. */
export function buildSpacecraftMesh(model: SpacecraftModel, materials: SpacecraftMaterials): SpacecraftMesh {
  const root = new Group();
  root.name = `spacecraft:${model.id}`;
  const meshes: { mesh: Mesh; surface: Surface }[] = [];
  let sunlit = true;

  const add = (part: Part, parent: Group, originM: readonly [number, number, number]) => {
    const mesh = new Mesh<BufferGeometry, Material>(partGeometry(part), materials.sunlit(part.surface));
    mesh.name = part.label;
    mesh.position.set(part.centreM[0] - originM[0], part.centreM[1] - originM[1], part.centreM[2] - originM[2]);
    parent.add(mesh);
    meshes.push({ mesh, surface: part.surface });
  };

  for (const part of model.parts) add(part, root, [0, 0, 0]);
  const drives = model.joints.map((joint: ArrayJoint) => {
    const drive = new Group();
    drive.name = joint.label;
    drive.position.set(joint.pivotM[0], joint.pivotM[1], joint.pivotM[2]);
    for (const part of joint.parts) add(part, drive, joint.pivotM);
    root.add(drive);
    return { drive, axis: axisIndex(joint.axis) };
  });

  return {
    root,
    model,
    boundingRadiusM: boundingRadiusM(model),
    setJointAngles(anglesRad) {
      drives.forEach(({ drive, axis }, index) => {
        const angle = anglesRad[index] ?? 0;
        drive.rotation.set(axis === 0 ? angle : 0, axis === 1 ? angle : 0, axis === 2 ? angle : 0);
      });
    },
    setSunlit(next) {
      if (next === sunlit) return;
      sunlit = next;
      for (const { mesh, surface } of meshes) {
        mesh.material = sunlit ? materials.sunlit(surface) : materials.shadowed(surface);
      }
    },
    dispose() {
      root.parent?.remove(root);
      for (const { mesh } of meshes) mesh.geometry.dispose();
    }
  };
}
