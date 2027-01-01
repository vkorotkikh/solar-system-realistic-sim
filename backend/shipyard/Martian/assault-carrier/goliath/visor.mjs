import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import { material } from './kit.mjs';

// Soften reflected strip lights over the curved shield. Only the occupied
// suit lets a little of the helmet's interior light through.
const windowGlass = material('visor').clone();
windowGlass.color.setHex(0x161c23);
windowGlass.roughness = .18;
windowGlass.transparent = true;
windowGlass.opacity = .85;
windowGlass.depthWrite = false;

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
  const y = -220 + 14*v*v + u*u*(69 + 22*u*u - 31*v + v*v);
  return new Vector3(x,y,z);
}

function normalAt({x,z}) {
  const u = x/100, v = (z-2040)/100;
  return new Vector3(2*u*(69 + 44*u*u - 31*v + v*v),-100,28*v + u*u*(2*v-31)).normalize();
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
  const base = ring(-3,0), lip = ring(2.8,4);
  surface(g,'shadow',[base.map(p => new Vector3(p.x*1.04,p.y+22,p.z)),base]);
  const roll = hero ? ring(-1.6,4.5) : base;
  if (hero) surface(g,'shadow',[base,ring(-2.5,3.1),roll]);
  // Sink the bronze bead under the rubber at the brow and chin, leaving
  // a tapered sliver of metal visible on the cheeks.
  const bead = frame.map((at,i) => {
    const z = rim[i].z;
    const rise = Math.min(1.1,(z-1933)/17,(2100-z)/25);
    return at(5.8,Math.max(-.9,rise));
  });
  surface(g,'rubber',hero ? [lip,ring(3.4,1.6),ring(4.8,1.1),bead] : [lip,bead]);
  surface(g,'gold',[bead,ring(7.5,-1.5)]);
  // Split the enamel at the ends of the jaw, on the same rolled edge.
  const painted = i => {
    const z = (rim[i].z+rim[i+1].z)/2;
    return z>1945 && z<2050;
  };
  for (let start=0, i=1; i<rim.length; i++) {
    if (i===rim.length-1 || painted(i)!==painted(start)) {
      const enamel = hero ? 'oxide' : 'copper';
      surface(g,painted(start) ? enamel : 'shadow',[roll,lip].map(row => row.slice(start,i+1)));
      start=i;
    }
  }
}

// The chin key fits below the bottom of the glass. A recessed central facet
// and two tapered flanges follow the rake of the mandible.
function chinKey(g, hero) {
  const contour = (w,h,depth) => [
    [-.8*w,-.85*h],[0,-h],[.8*w,-.85*h],[w,h],[0,.75*h],[-w,h],[-.8*w,-.85*h],
  ].map(([x,dz]) => new Vector3(x,-204+depth-.28*dz+.004*x*x,1913+dz));
  const face = contour(20,7,0);
  surface(g,'shadow',[contour(23,9,16),contour(22,8,2),face]);
  const key = contour(10,5,0);
  surface(g,'plate',[face,key]);
  const inset = contour(9,4,1);
  if (hero) surface(g,'edge',[key,inset]);
  const [a,b,c,d,e,f] = hero ? inset : key;
  surface(g,'shadow',[[a,b,c],[f,e,d]]);
}

export function faceShield(g, hero) {
  const count = hero ? 5 : 2;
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
  const brow = span([[0,2137],[37,2137],[54,2142],[77,2119],[94.5,2114]]);
  // Fair the lower seal through the jaw and into the temple. A mirrored
  // lead-in makes the two halves tangent at the centre of the chin.
  const outline = [
    [-32,1923],[0,1913],[32,1923],[48,1941],[63,1963],[76.5,1984],
    [84,2008],[94,2050],[98,2069],brow.at(-1),
  ].map(([x,z]) => new Vector3(x,0,z));
  const jaw = new CatmullRomCurve3(outline).getPoints((outline.length-1)*count).slice(count);
  const chin = jaw.slice(0,brow.length), temple = jaw.slice(brow.length-1);
  const foot = chin.at(-1), top = temple.at(-1);
  const lens = temple.map(({x:width,z:height}) => {
    const t = (height-foot.z)/(top.z-foot.z);
    const half = chin.map(({x,z},i) => {
      const [bx,bz] = brow[i];
      return glass(width*((1-t)*x/foot.x+t*bx/top.x),z+(bz-z)*t);
    });
    return [...half.slice(1).reverse().map(p => new Vector3(-p.x,p.y,p.z)),...half];
  });
  surface(g,hero ? windowGlass : 'visor',lens,normalAt);
  const rim = [
    ...lens[0], ...lens.slice(1).map(row => row.at(-1)),
    ...lens.at(-1).slice(0,-1).reverse(), ...lens.slice(0,-1).reverse().map(row => row[0]),
  ];
  seal(g,hero,rim);
  chinKey(g,hero);
  return rim;
}
