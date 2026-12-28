import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { material, rod } from './kit.mjs';

// Shell sections and tooling dimensions are in millimetres. Mirror the tooling,
// including its winding, before the rig batches the helmet by finish.
function shell(g,s,finish,vertices,indices,faceted=false) {
  const positions = vertices.flatMap(([x,y,z]) => [s*x*.001,y*.001,z*.001]);
  if (s < 0) indices.reverse();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  const surfaceGeometry = faceted ? geometry.toNonIndexed() : geometry;
  surfaceGeometry.computeVertexNormals();
  g.add(new Mesh(surfaceGeometry,material(finish)));
}

function surface(g,s,finish,rows,faceted=false) {
  const indices = [], width = rows[0].length;
  for (let i=0; i<width*(rows.length-1); i++) {
    if ((i+1)%width) indices.push(i,i+1,i+1+width, i,i+1+width,i+width);
  }
  shell(g,s,finish,rows.flat(),indices,faceted);
}

function fair(rows, steps) {
  if (steps === 1) return rows;
  const columns = rows[0].map((_,i) => new CatmullRomCurve3(
    rows.map(row => new Vector3(...row[i])),
  ).getPoints(steps*(rows.length-1)));
  return columns[0].map((_,j) => columns.map(column => column[j].toArray()));
}

const transpose = rows => rows[0].map((_,i) => rows.map(row => row[i]));
const recess = ([x,y,z],d) => [x*(1-d),y-(y+44)*d,z-(z-2060)*d];

// Form each fairing as a doubly curved sheet. Return its border down into the
// pressure hull, leaving a chamfer and a narrow hard shadow under the lip.
function panel(g, s, hero, net, finish='plate', trim='shadow', steps=3) {
  const n = hero ? steps : 1;
  const rows = fair(transpose(fair(transpose(net),n)),n);
  surface(g,s,finish,rows);
  const rim = [
    ...rows[0], ...rows.slice(1).map(row => row.at(-1)),
    ...rows.at(-1).slice(0,-1).reverse(),
  ];
  // No return wall on the mandible centre line, where both halves meet.
  if (rim[0][0] !== 0) rim.push(...rows.slice(0,-1).reverse().map(row => row[0]));
  const inset = d => rim.map(p => recess(p,d));
  if (hero) surface(g,s,trim,[inset(.013),rim]);
  surface(g,s,'rubber',[inset(.26),hero ? inset(.013) : rim],true);
}

// Flush plates and fasteners share a tangent plane. Express each contour
// from the face of the fitting so it stays registered on a sloping shell.
function fitting(g,s,origin,direction) {
  const normal = new Vector3(...direction).normalize();
  const right = new Vector3(-normal.y,normal.x,0).normalize();
  const up = new Vector3().crossVectors(normal,right);
  const point = (u,v,d) => new Vector3(...origin).addScaledVector(right,u)
    .addScaledVector(up,v).addScaledVector(normal,d).toArray();
  function plate(finish,shape,d,depth,bevel=0) {
    const ring = (z,k) => [...shape,shape[0]].map(([u,v]) => point(k*u,k*v,z));
    const wall = ring(d-bevel,1);
    surface(g,s,finish,[ring(d-depth,1),wall],true);
    const top = bevel ? ring(d,1-bevel/35) : wall;
    if (bevel) surface(g,s,finish,[wall,top],true);
    // Convex outlines, wound counterclockwise when viewed from outside.
    const vertices = top.slice(0,-1);
    const indices = [];
    for (let i=2; i<vertices.length; i++) indices.push(0,i-1,i);
    shell(g,s,finish,vertices,indices);
  }
  function disc(finish,u,v,r,d,depth=2,count=16) {
    const center = h => {
      const [x,y,z] = point(u,v,h);
      return [s*x*.001,y*.001,z*.001];
    };
    rod(g,finish,center(d-depth),center(d),r*.001,count);
  }
  function bolt(u,v,d,r=4) {
    disc('rubber',u,v,r,d,7,12);
    disc('edge',u,v,r*.72,d+.55,1,12);
    disc('shadow',u,v,r*.35,d+.8,.5,6);
  }
  return {plate,disc,bolt};
}

export { panel, fitting, surface };
