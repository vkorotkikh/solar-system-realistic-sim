import { Matrix4, Mesh, Raycaster, Vector3 } from 'three';

/**
 * Collect the shipyard solids after rigging and before opening the Feed view.
 * Stations and targets are in the ship's +Z-forward frame. Update the hull's
 * world matrices after slewing the rails and before checking a batch of rays.
 */
export function makeClearance(hull, rigs, spec) {
  hull.updateWorldMatrix(true, true);
  const inverse = hull.matrixWorld.clone().invert();
  const carriages = new Set(rigs.map(rig => rig.carriage));
  const stations = [], surfaces = [];
  hull.traverse(mesh => {
    // Only generated ship parts carry a group. Ignore lights, particles and
    // the visual ammunition sled that appears inside the cutaway.
    if (!mesh.isMesh || !mesh.userData.group) return;
    if (mesh.userData.group === 'defence') {
      const local = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
      // The aft pedestal is rotated into the mesh itself in arsia._defence.
      const up = mesh.userData.key === 'pdc-pink' ? new Vector3(0, 0, -1) : new Vector3(1, 0, 0);
      up.transformDirection(local);
      const pivot = new Vector3().setFromMatrixPosition(local).addScaledVector(up, spec.pivotM);
      stations.push({name: mesh.name, pivot, up, mesh});
    }
    // Keep the closed receiver and covers even in Feed. Their world matrices
    // still follow the rig, including recoil. Damage elsewhere replaces the
    // actual mesh geometry, so use those meshes directly.
    if (carriages.has(mesh.parent)) {
      const shell = new Mesh(mesh.geometry, mesh.material);
      shell.matrixWorld = mesh.matrixWorld;
      shell.userData = mesh.userData;
      mesh = shell;
    }
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    surfaces.push(mesh);
  });

  const ray = new Raycaster();
  const hits = [];
  function check(station, target) {
    const { origin, direction } = ray.ray;
    origin.copy(station.pivot).applyMatrix4(hull.matrixWorld);
    direction.copy(target).applyMatrix4(hull.matrixWorld).sub(origin);
    ray.far = direction.length();
    if (!ray.far) return null;
    direction.normalize();

    // Mesh.raycast tests each bounding sphere and box before triangles.
    // Clip at the closest hit so far and reuse the scratch array.
    let blocked = null;
    for (const mesh of surfaces) {
      if (mesh === station.mesh) continue;
      mesh.raycast(ray, hits);
      if (!hits.length) continue;
      for (const hit of hits) {
        if (hit.distance > ray.far) continue;
        ray.far = hit.distance;
        blocked = mesh.userData.group === 'battery' ? 'rail' : 'hull';
      }
      hits.length = 0;
    }
    return blocked;
  }
  return {stations, check};
}
