import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3,
} from 'three';

// A cut border belongs to both a retained triangle and a removed one.
// Positions agree across the hard normal and UV seams of the flight GLB.
function border({mesh, geometry, matrix, faces}, edges) {
  const remaining = mesh.geometry.userData.originalFaces;
  if (!remaining?.length) return;
  const {position} = geometry.attributes;
  const {index} = geometry;
  const count = (index ?? position).count / 3;
  const retained = new Uint8Array(count);
  for (const face of remaining) retained[face] = 1;
  const removed = new Map();
  const vertex = i => index ? index.getX(i) : i;
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  // Hash by midpoint, then verify both endpoints so two diagonals of a
  // rectangle can never turn into a false seam.
  const key = () => Math.round(128*(a.x+b.x)) +
    131072*(Math.round(128*(a.y+b.y)) + 131072*Math.round(128*(a.z+b.z)));
  for (const kept of [0,1]) {
    for (let i=0; i<(faces?.length ?? count); ++i) {
      const face = faces ? faces[i] : i;
      if (retained[face] !== kept) continue;
      for (let j=0; j<3; ++j) {
        const u = vertex(face*3+j), v = vertex(face*3+(j+1)%3);
        a.fromBufferAttribute(position,u);
        b.fromBufferAttribute(position,v);
        if (a.distanceToSquared(b) < .04) continue;
        const k = key();
        if (!kept) {
          removed.set(k,face*3+j);
          continue;
        }
        const start = removed.get(k);
        if (start === undefined) continue;
        const next = start%3 === 2 ? start-2 : start+1;
        if (!c.fromBufferAttribute(position,vertex(start)).equals(b) ||
            !c.fromBufferAttribute(position,vertex(next)).equals(a)) continue;
        c.fromBufferAttribute(position,vertex(face*3+(j+2)%3));
        a.applyMatrix4(matrix);
        b.applyMatrix4(matrix);
        c.applyMatrix4(matrix);
        edges.push({a:a.clone(), b:b.clone(), c:c.clone(), length:a.distanceTo(b)});
      }
    }
  }
}

export function tornRim(part,random) {
  const edges = [];
  for (const binding of part.meshes) border(binding,edges);
  if (!edges.length) return;
  edges.sort((a,b) => b.length-a.length);
  const positions = [], colors = [], indices = [];
  const color = new Color(), p = new Vector3();
  // Show the dark backing and an uneven lip of hot metal on the surviving
  // skin. A fixed detail budget keeps the fine fittings on a skiff cheap.
  let budget = 96;
  for (const {a,b,c,length} of edges) {
    const along = b.clone().sub(a).normalize();
    const into = c.clone().sub(a).projectOnPlane(along);
    const width = Math.min(.34,length*.14,into.length()*.5);
    if (width < .025) continue;
    into.normalize();
    const normal = along.clone().cross(into);
    const steps = Math.min(budget,Math.max(2,Math.ceil(length/.46)));
    for (let i=0; i<=steps; ++i) {
      const f = i/steps;
      const tear = random();
      const h = width*(.12+.65*tear);
      const start = positions.length/3;
      function point(u,v,tint,opacity) {
        p.lerpVectors(a,b,f).addScaledVector(into,width*u).addScaledVector(normal,v);
        positions.push(p.x,p.y,p.z);
        color.setHex(tint);
        colors.push(color.r,color.g,color.b,opacity);
      }
      point(-tear*.55,h,0x372e2b,.94);
      point(0,h*.38,tear > .8 ? 0xffaf59 : tear > .45 ? 0xe44313 : 0x542019,1);
      point(.19,.01,0x1b1114,.99);
      point(.87+random()*.4,0,0x0b0b0d,0);
      if (i) for (let j=start; j<start+3; ++j) indices.push(j-4,j-3,j,j,j-3,j+1);
    }
    budget -= steps;
    if (!budget) break;
  }
  if (!indices.length) return;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,4));
  geometry.setIndex(indices);
  const rim = new Mesh(geometry,new MeshBasicMaterial({
    transparent:true, vertexColors:true, depthWrite:false, forceSinglePass:true,
    side:DoubleSide, toneMapped:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2,
  }));
  rim.name = 'Exposed plating · ' + part.name;
  rim.raycast = () => {};
  return rim;
}
