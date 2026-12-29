import { BufferAttribute, BufferGeometry, Group, Mesh, type Material } from 'three';
import type { Thruster } from '../control/actuators';
import { plumeDrawnLengthM, thrusterPlumes, type ThrusterPlume } from '../control/plumes';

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

export interface PlumeMeshes {
  /**
   * Draw a plume at each thruster that fires: `levels` are throttles from 0
   * to 1 in the order of `thrusters`. Null or an empty list draws none.
   */
  set(thrusters: readonly Thruster[] | null, levels?: readonly number[]): void;
  dispose(): void;
}

/**
 * The plumes of one drawn spacecraft, in its body frame under `root`, whatever
 * the spacecraft itself is drawn from. They are built the first time a
 * thruster list is given, one cone for each thruster. `material` stays owned
 * by the caller.
 */
export function createPlumeMeshes(root: Group, material: () => Material): PlumeMeshes {
  let plumesFor: readonly Thruster[] | null = null;
  let plumes: { shape: ThrusterPlume; mesh: Mesh }[] = [];
  let cone: BufferGeometry | null = null;
  const group = new Group();
  group.name = 'thruster plumes';

  return {
    set(thrusters, levels = []) {
      if (!thrusters?.length) {
        for (const { mesh } of plumes) mesh.visible = false;
        return;
      }
      if (thrusters !== plumesFor) {
        group.clear();
        cone ??= unitCone();
        const shared = cone;
        plumes = thrusterPlumes(thrusters).map((shape, index) => {
          const mesh = new Mesh<BufferGeometry, Material>(shared, material());
          mesh.name = `plume: ${thrusters[index].label}`;
          mesh.matrixAutoUpdate = false;
          mesh.visible = false;
          group.add(mesh);
          return { shape, mesh };
        });
        plumesFor = thrusters;
        if (!group.parent) root.add(group);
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
    },
    dispose() {
      cone?.dispose();
      cone = null;
    }
  };
}
