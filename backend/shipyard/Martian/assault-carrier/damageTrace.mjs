import { DoubleSide, Matrix3, Mesh, MeshBasicMaterial, Raycaster } from 'three';

const twoSided = new MeshBasicMaterial({ side:DoubleSide });
const gone = part => part?.health <= 0 || part?.launched === true;

// A proxy's world is the hull in metres. The real scene may be in AU, rotated
// for export, hidden in map view, or clipped for inspection.
export function createTrace(ship, records, parts) {
  const surfaces = new Map();
  for (const {mesh, matrix, geometry, source = geometry} of records) {
    const proxy = new Mesh(geometry,twoSided);
    proxy.matrixWorld.copy(matrix);
    surfaces.set(mesh,{ proxy, source, geometry, normal:new Matrix3().getNormalMatrix(matrix), part:null });
  }
  // Boats can share geometry but have separate health. Conversely, a single
  // batched mesh can contain many independently removable armor plates.
  for (const part of parts) {
    for (const {mesh,faces} of part.meshes) {
      const surface = surfaces.get(mesh);
      if (faces) {
        const {geometry} = surface;
        surface.tiles ??= new Array((geometry.index ?? geometry.attributes.position).count/3);
        for (const face of faces) surface.tiles[face] = part;
      } else surface.part = part;
    }
  }

  function active(mesh) {
    const {geometry} = mesh;
    const entries = geometry.index ?? geometry.attributes.position;
    if (!geometry.drawRange.count || !entries?.count) return false;
    // Ignore visibility of the ship itself and its scene, but require a
    // continuous visible path up to it. Launched boats may be reparented.
    for (let node = mesh; node !== ship; node = node.parent) {
      if (!node?.visible) return false;
    }
    return true;
  }

  function owner(mesh,face) {
    const surface = surfaces.get(mesh);
    return surface?.tiles?.[face] ?? surface?.part ?? null;
  }

  function trace(origin,direction) {
    const ray = new Raycaster(origin,direction);
    const results = [], hits = [];
    for (const [mesh,surface] of surfaces) {
      if (gone(surface.part) || !active(mesh)) continue;
      // Use the subdivided plates until fracture replaces the source mesh.
      // The replacement's face numbers map back to those same plates.
      const intact = mesh.geometry === surface.source;
      const geometry = intact ? surface.geometry : mesh.geometry;
      // BufferGeometry.clone shares userData. Only a replacement needs a map.
      const originalFaces = intact ? null : geometry.userData.originalFaces;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      surface.proxy.geometry = geometry;
      surface.proxy.raycast(ray,hits);
      surface.proxy.geometry = surface.geometry; // Don't retain cut buffers after repair.
      for (const hit of hits) {
        const face = originalFaces?.[hit.faceIndex] ?? hit.faceIndex;
        const part = owner(mesh,face);
        if (gone(part)) continue;
        const normal = hit.face.normal.applyNormalMatrix(surface.normal);
        results.push({ distance:hit.distance, normal, part, face });
      }
      hits.length = 0;
    }
    return results.sort((a,b) => a.distance-b.distance);
  }
  trace.active = active;
  trace.owner = owner;
  return trace;
}
