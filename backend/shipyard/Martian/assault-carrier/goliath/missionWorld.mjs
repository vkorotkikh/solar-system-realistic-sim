import { Group } from 'three';
import { city } from './city.mjs';
import { embassy } from './embassy.mjs';
import { earthRooms } from './earthRooms.mjs';
import { vessel } from './vessel.mjs';
import { pod } from './pod.mjs';
import { compartments } from './compartments.mjs';
import { bulkheads } from './bulkheads.mjs';
import { breach } from './breach.mjs';
import { atmosphere } from './atmosphere.mjs';

// Only the occupied deck stays resident. Releasing the scenery must not also
// release the camera, rig or weapon optics that travel with the operator.
export function missionWorld(scene,plan) {
  const root = new Group();
  root.name = plan.title;
  scene.add(root);
  const lighting = atmosphere(scene,plan);
  bulkheads(root,plan);
  if (plan.kind==='earth') {
    city(root,plan);
    embassy(root,plan);
    earthRooms(root,plan);
  } else {
    vessel(root,plan);
    pod(root,plan);
    compartments(root,plan);
  }
  const hatch = breach(root,plan);
  return {
    update(eye,dt) {
      lighting.update(eye,dt);
      return hatch.update(dt);
    },
    dispose() {
      root.removeFromParent();
      const resources = new Set();
      root.traverse(node => {
        if (node.isInstancedMesh) resources.add(node);
        if (node.geometry) resources.add(node.geometry);
        for (const material of [].concat(node.material ?? [])) {
          resources.add(material);
          for (const value of Object.values(material)) {
            if (value?.isTexture) resources.add(value);
          }
        }
      });
      for (const item of resources) item.dispose();
      lighting.dispose();
    },
  };
}
