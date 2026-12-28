import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { box, material } from './kit.mjs';

// Work in millimetres so the seat, seal and trim share one set of dimensions.
function surface(g, finish, rows, normalAt) {
  const positions = [], normals = [], indices = [], width = rows[0].length;
  for (const row of rows) {
    for (const p of row) {
      positions.push(p.x/1000,p.y/1000,p.z/1000);
      if (normalAt) normals.push(...normalAt(p).toArray());
    }
  }
  for (let r=0; r<rows.length-1; r++) {
    for (let c=0; c<width-1; c++) {
      const a = r*width+c, b = a+width;
      indices.push(a,a+1,b+1, a,b+1,b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);
  if (normalAt) geometry.setAttribute('normal',new Float32BufferAttribute(normals,3));
  else geometry.computeVertexNormals();
  g.add(new Mesh(geometry,material(finish)));
}

// Aspheric shield. The horizontal section flattens towards the brow and
// wraps progressively tighter around the cheeks. Analytic normals keep a
// reflection continuous even where the brow cuts diagonally across the grid.
function glass(x,z) {
  const u = x/100, v = (z-2040)/100;
  const y = -215.5 + 20*v*v + u*u*(78 + 31*u*u - 44*v + v*v);
  return new Vector3(x,y,z);
}

function normalAt({x,z}) {
  const u = x/100, v = (z-2040)/100;
  return new Vector3(2*u*(78 + 62*u*u - 44*v + v*v),-100,40*v + u*u*(2*v-44)).normalize();
}

// Sweep a stepped compression seal over the cut edge. Profile coordinates
// measure distance along the glass towards its centre and height above it.
function seal(g, hero, rim) {
  const frame = rim.map(p => {
    const n = normalAt(p);
    const dx = -p.x, dz = 2040-p.z;
    const inward = new Vector3(dx,-(dx*n.x+dz*n.z)/n.y,dz).normalize();
    return (inset,height) => p.clone().addScaledVector(inward,inset).addScaledVector(n,height);
  });
  const ring = (inset,height) => frame.map(at => at(inset,height));
  const base = ring(-3,0);
  surface(g,'shadow',[base.map(p => new Vector3(p.x*1.04,p.y+20,p.z)),base]);
  if (hero) {
    const bevel = ring(-1.4,4), lip = ring(2,3.1), bead = ring(2.6,3.1);
    surface(g,'plate',[base,ring(-2,3.4),bevel]);
    surface(g,'edge',[bevel,ring(.6,4),lip]);
    surface(g,'copper',[lip,bead]);
    surface(g,'rubber',[bead,ring(3.5,1.6),ring(4.2,1.6),ring(5,2.2),
      ring(6.5,2.2),ring(7.8,.7),ring(8,-.8)]);
  } else {
    const lip = ring(2,3.5);
    surface(g,'edge',[base,lip]);
    surface(g,'rubber',[lip,ring(7,2),ring(8,-1)]);
  }
}

// Flush breathing inlet keyed into the narrow point of the chin guard.
function intake(g, hero) {
  const y = -201, z = 1928, rake = .28;
  const contour = (w,h,recess) => [
    [-w+4,-h],[w-4,-h],[w,-h+3],[w,h-2],[w-2,h],[-w+2,h],[-w,h-2],[-w,-h+3],[-w+4,-h],
  ].map(([x,dz]) => new Vector3(x,y+recess-rake*dz,z+dz));
  const mouth = contour(20,7,0), throat = contour(17,4.8,0), back = contour(22,9,20);
  surface(g,'shadow',hero ? [back,contour(22,9,3),mouth] : [back,mouth]);
  surface(g,'plate',[mouth,throat]);
  surface(g,'edge',[throat,contour(16.2,4,2)]);
  if (hero) {
    for (const dz of [-1.85,1.85]) {
      box(g,'shadow',0,(y+1.3-rake*dz)/1000,(z+dz)/1000,.0335,.0036,.001).rotation.x=-.34;
    }
  }
  box(g,'rubber',0,(y+5)/1000,z/1000,.036,.005,.011).rotation.x=Math.atan(rake);
}

export function faceShield(g, hero) {
  const count = hero ? 7 : 2;
  // Align the brow, temple and chin corners with the helmet shell. Sample
  // each span independently so both levels of detail meet the same edge.
  function span(knots) {
    const points = [knots[0]];
    for (let i=1; i<knots.length; i++) {
      const [x,z] = knots[i-1], [x1,z1] = knots[i];
      for (let j=1; j<=count; j++) points.push([x+(x1-x)*j/count,z+(z1-z)*j/count]);
    }
    return points;
  }
  const brow = span([[0,2127],[38,2127],[67,2106],[96,2106]]);
  // Fair the lower seal through the jaw and into the temple. A mirrored
  // lead-in makes the two halves tangent at the centre of the chin.
  const jaw = new CatmullRomCurve3([
    [-21,1933],[0,1927],[21,1933],[48,1951],[78,1998],[92,2055],
  ].map(([x,z]) => new Vector3(x,0,z))).getPoints(5*count).map(p => [p.x,p.z]);
  const chin = jaw.slice(count,4*count+1);
  const temple = [...jaw.slice(4*count,-1), ...span([[92,2055],[96,2072],[96,2106]])];
  const lens = temple.map(([width,height]) => {
    const t = (height-1998)/(2106-1998);
    const half = chin.map(([x,z],i) => {
      const [bx,bz] = brow[i];
      return glass(width*((1-t)*x/78+t*bx/96),z+(bz-z)*t);
    });
    return [...half.slice(1).reverse().map(p => new Vector3(-p.x,p.y,p.z)),...half];
  });
  surface(g,'visor',lens,normalAt);
  seal(g,hero,[
    ...lens[0], ...lens.slice(1).map(row => row.at(-1)),
    ...lens.at(-1).slice(0,-1).reverse(), ...lens.slice(0,-1).reverse().map(row => row[0]),
  ]);
  intake(g,hero);
}
