import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { pdcPairs } from './battery.mjs';
import layout from './layout.json' with { type: 'json' };
import { hullScale } from './scale.mjs';

// Stations in the exterior drawing. Keep seams between the flank hatches,
// dorsal insignia, docking cradles and other repeating assemblies. A course
// letter identifies the strip across the section, numbered from the stern.
function courses(id, label, x, y, z, kind = 'structure') {
  return {
    id, kind, planes:[x,y,z],
    name(i,j,k) {
      const offset = i - x.length / 2;
      const side = offset < 0 ? 'Port ' : offset > 0 ? 'Starboard ' : '';
      const row = String.fromCharCode(65 + Math.abs(offset) * (y.length+1) + j);
      const region = side ? side + label : label[0].toUpperCase() + label.slice(1);
      return region + ' ' + row + (k+1);
    },
  };
}
const plans = new Map([
  ['Armored troop hull', courses('armor','hull plate', [-31,-16,-7,7,16,31], [-16,-4,4,14.5],
    [59,72,87,98,108,119,130,143,153,163,174], 'armor')],
  ['Armor stringers', courses('stringer','armor stringer', [-24,-8,8,24], [-15,-3],
    [72,87,98,108,119,130,143,153,163])],
  ['Bow armor', courses('bow','bow plate', [-18,-8,8,18], [-11,-2,6], [184,193], 'armor')],
  ['Dorsal command spine', courses('spine','dorsal spine', [-7,7], [18,25.5],
    [56,66,78,91,103.5,115.5,127.5,139.5,150,160,170,181,192])],
  ['Ventral launch bay', courses('bay','launch bay', [-8.5,-3,3,8.5], [-30,-23],
    [90,102,114,126,138])],
  ['Thrust frame', courses('frame','thrust frame', [-8,8], [-8,8], [7,17,29,40])],
  ['Recessed bow launchers', {
    id:'launcher', kind:'structure', planes:[[-9.75,-3.25,3.25,9.75],[11.8],[]],
    name:(i,j) => (j ? 'Upper' : 'Lower') + ' bow launcher ' + (i+1),
  }],
]);

const podSeams = layout.podStations.slice(1).map((station,i) => (station+layout.podStations[i])/2);
for (const side of ['Starboard','Port']) {
  plans.set(side + ' breaching pods', {
    id:'pod' + side[0], kind:'structure', planes:[[],[],podSeams],
    name:(_i,_j,k) => side + ' breaching pod ' + (k+1),
  });
}
for (const [side,{positions:[a,b]}] of Object.entries(pdcPairs)) {
  plans.set(side + ' PDCs', {
    id:'pdc' + side[0], kind:'structure',
    planes:a.map((v,i) => v === b[i] ? [] : [(v+b[i])/2]),
    name:(i,j,k) => side + ' PDC ' + (i+j+k+1),
  });
}

export const tiledGroups = new Set(plans.keys());

// Material batching removes node boundaries and duplicates corners. Weld
// positions for classification only, so each bolt, lamp or hatch can stay
// whole even if its faces straddle a seam. Roots always point forward.
function solids(points, vertex, count) {
  const seen = new Map(), parent = new Uint32Array(count);
  for (let f = 0; f < count; f++) {
    parent[f] = f;
    for (let i = 3*f; i < 3*f+3; i++) {
      const {x,y,z} = points[vertex(i)];
      // A thousandth of a drawing unit is finer than any hull seam.
      // Pack the 265 m ship's extents in one safe integer per corner.
      const key = Math.round(x*1000)*1e11 + Math.round(y*1000)*1e6 + Math.round(z*1000);
      let other = seen.get(key);
      if (other !== undefined) {
        while (parent[other] !== other) other = parent[other];
        parent[other] = f;
      }
      seen.set(key,f);
    }
  }
  const pieces = new Array(count);
  for (let f = count-1; f >= 0; f--) {
    const piece = pieces[f] = pieces[parent[f]] ?? { bounds:new Box3() };
    for (let i = 3*f; i < 3*f+3; i++) piece.bounds.expandByPoint(points[vertex(i)]);
  }
  return pieces;
}

// Clip only long runs of backing shell and trim. The input triangles can
// span most of the ship. Preserve winding and interpolate the original
// mesh-local attributes (including UVs) at every new edge.
function split(polygon, axis, plane, points, insert) {
  const eps = 1e-6;
  let below = false, above = false;
  for (const i of polygon) {
    const d = points[i].getComponent(axis) - plane;
    if (d < -eps) below = true;
    if (d > eps) above = true;
  }
  if (!below || !above) return;
  const lower = [], upper = [];
  let a = polygon.at(-1);
  for (const b of polygon) {
    const da = points[a].getComponent(axis)-plane, db = points[b].getComponent(axis)-plane;
    if ((da < -eps && db > eps) || (da > eps && db < -eps)) {
      const middle = insert(a,b,da/(da-db));
      lower.push(middle);
      upper.push(middle);
    }
    if (db <= eps) lower.push(b);
    if (db >= -eps) upper.push(b);
    a = b;
  }
  return [lower,upper];
}

export function tileMesh(groupName, { geometry, matrix }) {
  const { id, kind, planes, name } = plans.get(groupName);
  const { position } = geometry.attributes;
  const points = Array.from({ length:position.count }, (_,i) => new Vector3()
    .fromBufferAttribute(position,i).applyMatrix4(matrix).multiplyScalar(1/hullScale));
  const vertex = i => geometry.index?.getX(i) ?? i;
  const count = (geometry.index?.count ?? position.count)/3;
  const pieces = solids(points,vertex,count);
  const tiles = new Map(), indices = [];
  let attributes;
  function insert(a,b,t) {
    attributes ??= Object.entries(geometry.attributes).map(([key,attr]) =>
      ({ key, attr, data:Array.from(attr.array) }));
    for (const {attr:{itemSize},data} of attributes) {
      for (let i = 0; i < itemSize; i++) {
        const start = data[a*itemSize+i];
        data.push(start + (data[b*itemSize+i]-start)*t);
      }
    }
    return points.push(points[a].clone().lerp(points[b],t))-1;
  }
  function owner(point) {
    const cell = planes.map((cuts,axis) => {
      const at = point.getComponent(axis);
      const index = cuts.findIndex(cut => cut > at);
      return index < 0 ? cuts.length : index;
    });
    const key = id + '-' + cell.join('-');
    if (!tiles.has(key)) tiles.set(key, { id:key, name:name(...cell), kind, faces:[] });
    return tiles.get(key);
  }
  for (let f = 0; f < count; f++) {
    const piece = pieces[f];
    if (!piece.center) {
      const { min, max } = piece.bounds;
      piece.center = piece.bounds.getCenter(new Vector3());
      piece.cuts = [];
      piece.axes = [];
      planes.forEach((seams,axis) => {
        const low = min.getComponent(axis), high = max.getComponent(axis);
        // A service hatch fits within ten units. A longer rail can
        // cross several stations while staying whole across its width.
        if (high-low <= 10) return;
        const cuts = seams.filter(cut => low < cut && cut < high);
        if (cuts.length) piece.axes.push(axis);
        for (const cut of cuts) piece.cuts.push([axis,cut]);
      });
      if (!piece.cuts.length) piece.tile = owner(piece.center);
    }
    const a = vertex(3*f), b = vertex(3*f+1), c = vertex(3*f+2);
    if (piece.tile) {
      piece.tile.faces.push(indices.length/3);
      indices.push(a,b,c);
      continue;
    }
    const polygons = [[a,b,c]];
    for (const [axis,cut] of piece.cuts) {
      for (let i=polygons.length-1; i>=0; i--) {
        const halves = split(polygons[i],axis,cut,points,insert);
        if (halves) {
          polygons[i] = halves[0];
          polygons.push(halves[1]);
        }
      }
    }
    for (const polygon of polygons) {
      const center = piece.center.clone();
      for (const axis of piece.axes) {
        const sum = polygon.reduce((n,i) => n+points[i].getComponent(axis),0);
        center.setComponent(axis,sum/polygon.length);
      }
      const tile = owner(center);
      for (let i=2; i<polygon.length; i++) {
        tile.faces.push(indices.length/3);
        indices.push(polygon[0],polygon[i-1],polygon[i]);
      }
    }
  }
  if (attributes) {
    geometry = new BufferGeometry().setIndex(indices);
    for (const { key, attr, data } of attributes) {
      geometry.setAttribute(key,new BufferAttribute(new attr.array.constructor(data),attr.itemSize,attr.normalized));
    }
  }
  return { geometry, tiles:Array.from(tiles.values(), tile => ({ ...tile, faces:Uint32Array.from(tile.faces) })) };
}
