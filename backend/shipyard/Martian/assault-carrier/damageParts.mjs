import { Box3, Matrix4, Triangle, Vector3 } from 'three';
import { hullScale } from './scale.mjs';
import { tiledGroups, tileMesh } from './damageTiles.mjs';
import { createTrace } from './damageTrace.mjs';

// Both the procedural model and the GLB have these assemblies. GLTFLoader
// replaces spaces with underscores. IDs are independent of mesh/material order.
function assembly(name) {
  const boat = /^Dropship (\d+)$/.exec(name);
  if (boat) return { id:'dropship'+boat[1], name, kind:'dropship' };
  const side = /^(Port|Starboard) (railgun|sensors)$/.exec(name);
  if (side) {
    const rail = side[2] === 'railgun';
    return { id:(rail ? 'railgun' : 'sensors')+side[1][0], name, kind:rail ? 'railgun' : 'structure' };
  }
}

const vertex = (p,geometry,i,matrix) => p.fromBufferAttribute(geometry.attributes.position,
  geometry.index ? geometry.index.getX(i) : i).applyMatrix4(matrix);

function expand(box,{geometry,matrix,faces}) {
  const point = new Vector3();
  if (faces) {
    for (const face of faces) {
      for (let j=0; j<3; ++j) box.expandByPoint(vertex(point,geometry,3*face+j,matrix));
    }
  } else {
    const {position} = geometry.attributes;
    for (let i=0; i<position.count; ++i) box.expandByPoint(point.fromBufferAttribute(position,i).applyMatrix4(matrix));
  }
}

export const isPartDisabled = health => health < .5;

export function bindDamageParts(ship,integrity,launched,power) {
  const records = [], byId = new Map(), boxes = new Map();
  function attach({id,name,kind,faces},record) {
    let part = byId.get(id);
    if (!part) {
      part = {
        id, name, kind, meshes:[],
        get health() { return integrity.get(id)?.health ?? 1; },
        get lastHit() { return integrity.get(id)?.lastHit; },
        get disabled() {
          // A supply failure leaves the mount intact and raycastable.
          return isPartDisabled(this.health) || (kind === 'railgun' && isPartDisabled(power(id)));
        },
        get launched() { return launched.has(id); },
      };
      byId.set(id,part);
      boxes.set(part,new Box3());
    }
    const binding = faces ? {...record,faces} : record;
    part.meshes.push(binding);
    expand(boxes.get(part),binding);
  }
  // Use transforms below the root only. Its rotation and scale in flight
  // include the GLB axis change and a conversion to astronomical units.
  function visit(node,parent,name) {
    const matrix = node.matrixAutoUpdate
      ? new Matrix4().compose(node.position,node.quaternion,node.scale) : node.matrix.clone();
    matrix.premultiply(parent);
    if (node.isMesh) {
      const record = { mesh:node, matrix, source:node.geometry, geometry:node.geometry };
      records.push(record);
      if (tiledGroups.has(name)) {
        // Long, continuous hull surfaces get local plates without changing
        // the displayed asset, shared buffers or the authored UVs.
        const { geometry, tiles } = tileMesh(name,record);
        record.geometry = geometry;
        for (const tile of tiles) attach(tile,record);
      } else {
        const part = assembly(name);
        if (part) attach(part,record);
      }
    }
    for (const child of node.children) visit(child,matrix,name);
  }
  const drawing = new Matrix4().makeScale(hullScale,hullScale,hullScale);
  for (const group of ship.children) {
    const name = group.name.replaceAll('_',' ');
    if (!/^(Navigation|Scirocco damage)/.test(name)) visit(group,drawing,name);
  }
  for (const [part,box] of boxes) {
    part.bounds = { min:box.min.toArray(), max:box.max.toArray() };
    part.center = box.getCenter(new Vector3()).toArray();
  }
  const parts = [...byId.values()];
  const trace = createTrace(ship,records,parts);

  // Broad-phase box overlap alone would damage empty space inside a gun
  // mount or a torn panel. Find the nearest *surviving triangle* once per
  // component, visiting each nearby material batch at most once.
  function nearby(center,radius) {
    const batches = new Map(), closest = new Map();
    for (const [part,box] of boxes) {
      if (part.launched || !part.health || box.distanceToPoint(center) >= radius) continue;
      closest.set(part,{ part, point:null, distance:radius });
      for (const record of part.meshes) batches.set(record.mesh,record);
    }
    const triangle = new Triangle(), point = new Vector3();
    for (const {mesh,matrix,geometry,source} of batches.values()) {
      if (!trace.active(mesh)) continue;
      const current = mesh.geometry === source ? geometry : mesh.geometry;
      const remap = current === geometry ? null : current.userData.originalFaces;
      const {start,count} = current.drawRange;
      const end = Math.min((current.index ?? current.attributes.position).count,start+count);
      for (let i=start; i<end; i+=3) {
        const candidate = closest.get(trace.owner(mesh,remap?.[i/3] ?? i/3));
        if (!candidate) continue;
        vertex(triangle.a,current,i,matrix);
        vertex(triangle.b,current,i+1,matrix);
        vertex(triangle.c,current,i+2,matrix);
        triangle.closestPointToPoint(center,point);
        const distance = point.distanceTo(center);
        if (distance < candidate.distance) {
          candidate.distance = distance;
          candidate.point ??= new Vector3();
          candidate.point.copy(point);
        }
      }
    }
    return [...closest.values()].filter(hit => hit.point).sort((a,b) => a.distance-b.distance);
  }
  return {parts,trace,nearby};
}
