import {
  BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Mesh, Path,
  Shape, Vector2, Vector3,
} from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { loft, material } from './kit.mjs';

// Millimetres. Each section runs from the spine over the chine, across the
// shoulder blade, then forward under the arm. U is distance on the flat blank.
const stations = [0, 70, 84, 165, 230, 335];
const sections = [
  // z      x,y        x,y       x,y       x,y       x,y       x,y
  [1435,    0,160,    26,157,   33,155,   68,135,   93,106,  122, 43],
  [1455,    0,162,    39,158,   47,155,   88,133,  128,105,  159, 40],
  [1492,    0,172,    52,169,   62,166,  112,142,  162, 99,  184, 36],
  [1540,    0,208,    58,204,   70,199,  133,155,  173,106,  196, 34],
  [1560,    0,219,    57,215,   68,207,  137,159,  176,109,  201, 34],
  [1607,    0,225,    66,221,   76,213,  139,165,  182,112,  207, 35],
  [1688,    0,230,    72,225,   83,217,  147,171,  186,118,  209, 34],
  [1779,    0,227,    73,222,   84,214,  149,173,  178,116,  197, 33],
  [1838,    0,222,    66,218,   78,212,  145,163,  168,107,  181, 32],
  [1902,    0,166,    83,161,   94,156,  129,126,  147, 94,  156, 31],
  [1936,    0,136,    87,132,   98,128,  111,105,  125, 76,  138, 36],
];

// Interpolate the shoulders with a continuous tangent. Keep the pronounced
// break in the vertical profile where the sloping lid meets the service door.
function skin(u, z) {
  const v = Math.abs(u);
  let i = 1, j = 1;
  while (i < sections.length-1 && sections[i][0] < z) i++;
  while (j < stations.length-1 && stations[j] < v) j++;
  const a = sections[i-1], b = sections[i];
  const h = (z-a[0])/(b[0]-a[0]);
  const span = stations[j]-stations[j-1], t = (v-stations[j-1])/span;
  const coord = axis => {
    const at = k => a[2*k+axis]*(1-h) + b[2*k+axis]*h;
    const slope = k => {
      if (!k) return axis === 1 ? at(1)/stations[1] : 0;
      const l = k-1, r = Math.min(stations.length-1,k+1);
      return (at(r)-at(l))/(stations[r]-stations[l]);
    };
    const s = t*t*(3-2*t);
    return (1-s)*at(j-1) + s*at(j)
      + span*t*(1-t)*((1-t)*slope(j-1)-t*slope(j));
  };
  return new Vector3(Math.sign(u)*coord(1),coord(2),z);
}

function frame(u,z) {
  const across = skin(u+2,z).sub(skin(u-2,z)).normalize();
  const step = Math.abs(u)<73 ? Math.max(.1,Math.min(8,Math.abs(z-1838))) : 8;
  const normal = skin(u,z+step).sub(skin(u,z-step)).cross(across).normalize();
  const up = new Vector3().crossVectors(across,normal);
  return { p:skin(u,z), across, up, normal };
}

function mesh(g, finish, vertices, indices) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  g.add(new Mesh(geometry,material(finish)));
}

// The backing is also the complete lightweight rack silhouette.
function casing(g, hero) {
  const vertices = [], indices = [];
  const columns = [...stations.slice(1).reverse().map(u => -u), ...stations];
  const n = columns.length;
  for (const [z] of sections) {
    for (const u of columns) {
      const {p, normal} = frame(u,z);
      if (hero) p.addScaledVector(normal,-8);
      vertices.push(...p.multiplyScalar(.001).toArray());
    }
  }
  const end = (sections.length-1)*n;
  for (let i=0; i<end; i++) {
    const next = (i+1)%n ? i+1 : i+1-n;
    indices.push(i,i+n,next, next,i+n,next+n);
  }
  for (let i=1; i<n-1; i++) indices.push(0,i,i+1, end,end+i+1,end+i);
  mesh(g,hero ? 'rubber' : 'plate',vertices,indices);
}

export function pack(g,hero) {
  casing(g,hero);
  // Raised collar behind the neck seal. The inside stays at Y≥121 mm
  // to clear the heel of the helmet latch when the operator looks up.
  loft(g,'shadow',[
    [1.928,.088,.006,0,.128,.58], [1.937,.086,.008,0,.129,.58],
    [1.950,.052,.006,0,.127,.58], [1.954,.036,.004,0,.127,.58],
  ],hero ? 32 : 10);
  if (hero) {
    spine(g);
    mantle(g);
  }
  for (const s of [-1,1]) {
    socket(g,hero,s*165,1588,23,hero?-3:1);
    socket(g,hero,s*24,1581,16,hero?-4:1);
    if (hero) socket(g,true,s*135,1911,11,-2);
  }
}

const bend = new TessellateModifier(39,8);

// Cut the openings through the metal before forming the skins. The negative
// U axis keeps the outer face towards +Y. All pieces share surface normals.
function panels(g, paired=false) {
  const path = points => points.map(([u,z]) => new Vector2(u,z));
  return (finish, height, bevel, outline, holes=[]) => {
    const shape = new Shape(path(outline));
    shape.holes = holes.map(loop => new Path(path(loop)));
    const thickness = Math.max(height+11, 4);
    const blank = new ExtrudeGeometry(shape, {
      depth:thickness-bevel,bevelEnabled:bevel>0,bevelThickness:bevel,
      bevelSize:bevel,bevelSegments:1,
    });
    // Omit backing faces and the inner bevel, both buried in the casing.
    const vertices = blank.attributes.position, visible = [];
    for (let i=0; i<vertices.count; i+=3) {
      if (vertices.getZ(i)>0 || vertices.getZ(i+1)>0 || vertices.getZ(i+2)>0) visible.push(i,i+1,i+2);
    }
    blank.setIndex(visible);
    const geometry = bend.modify(blank);
    const {position,normal} = geometry.attributes;
    const n = new Vector3(), directions = new Map();
    for (let i=0; i<position.count; i++) {
      const u = -position.getX(i), z = position.getY(i);
      const key = u+','+z;
      if (!directions.has(key)) directions.set(key,frame(u,z));
      const {p,across,up,normal:out} = directions.get(key);
      n.copy(p).addScaledVector(out,position.getZ(i)+height-thickness);
      position.setXYZ(i,n.x*.001,n.y*.001,n.z*.001);
      n.copy(out).multiplyScalar(normal.getZ(i))
        .addScaledVector(across,-normal.getX(i)).addScaledVector(up,normal.getY(i)).normalize();
      normal.setXYZ(i,n.x,n.y,n.z);
    }
    g.add(new Mesh(geometry,material(finish)));
    if (paired) {
      // Mirror the formed skin with matching triangulation on both shoulders.
      const twin = geometry.clone().scale(-1,1,1);
      const indices = [];
      for (let i=0; i<position.count; i+=3) indices.push(i,i+2,i+1);
      twin.setIndex(indices);
      g.add(new Mesh(twin,material(finish)));
    }
  };
}

// Axial profile of a recessed coupling, with a bronze seat and inner bore.
// The carrier sockets on the sides are larger than the pair on the spine.
function socket(g, hero, u, z, radius, depth) {
  const {p, across, up, normal} = frame(u,z);
  const count = hero ? 24 : 10;
  function ring(finish, profile, closed=false) {
    const vertices = [], indices = [];
    for (const [r,h] of profile) {
      for (let i=0; i<count; i++) {
        const a = i*2*Math.PI/count;
        const point = p.clone().addScaledVector(normal,depth+h*radius)
          .addScaledVector(across,r*radius*Math.cos(a)).addScaledVector(up,r*radius*Math.sin(a));
        vertices.push(...point.multiplyScalar(.001).toArray());
      }
    }
    for (let i=0; i<(profile.length-1)*count; i++) {
      const j = (i+1)%count ? i+1 : i+1-count;
      indices.push(i,i+count,j,j,i+count,j+count);
    }
    if (closed) {
      const start = (profile.length-1)*count;
      for (let i=1; i<count-1; i++) indices.push(start,start+i+1,start+i);
    }
    mesh(g,finish,vertices,indices);
  }
  ring('rubber', [[1,-.57-6/radius],[1,-.09],[.91,0]], !hero);
  if (!hero) return;
  ring('shadow', [[.94,-.05],[.94,.02],[.9,.06],[.86,.06]]);
  ring('copper', [[.86,.06],[.82,.045]]);
  ring('shadow', [[.82,.045],[.8,.085],[.69,.11],[.63,.05]]);
  ring('rubber', [[.63,.05],[.59,-.12],[.4,-.12]]);
  ring(radius>20 ? 'plate' : 'edge', [[.4,-.12],[.36,-.01],[.29,0],[.26,-.035]]);
  ring('rubber', [[.26,-.035],[.24,-.12]],true);
}

function spine(g) {
  const cover = panels(g);
  cover('plate',0,2, [[-67,1936],[67,1936],[67,1905],[-67,1905]]);
  cover('rubber',.7,.6, [[-41,1913],[-38,1918],[38,1918],[41,1913]]);
  cover('edge',1.2,.3, [[-36,1913],[-34,1914.5],[34,1914.5],[36,1913]]);
  cover('plate',0,2, [[-67,1899],[67,1899],[67,1840],[-67,1840]]);
  cover('plate',1,2, [[-67,1835],[67,1835],[67,1782],[-67,1782]]);
  cover('plate',1,2.5, [
    [-67,1774],[67,1774],[67,1613],[63,1604],[35,1610],
    [-35,1610],[-63,1604],[-67,1613],
  ]);
  cover('shadow',2,.6, [[-16,1768],[-13,1772],[13,1772],[16,1768]]);
  cover('copper',-.5,.4, [[-68,1777],[-65,1779],[65,1779],[68,1777]]);

  // Two latches straddle the lower lip of the maintenance panel.
  for (const s of [-1,1]) {
    cover('shadow',2,.7, [[17,1616],[43,1613],[43,1618],[19,1620]].map(([x,z]) => [s*x,z]));
    cover('edge',2.8,.4, [[20,1617],[40,1615],[40,1617],[20,1619]].map(([x,z]) => [s*x,z]));
  }

  // Recessed manifold and three progressively narrower panels over the lumbar seal.
  cover('edge',0,2, [
    [-62,1598],[-35,1604],[35,1604],[62,1598],[44,1558],[-44,1558],
  ],[[[-49,1588],[-37,1597],[37,1597],[49,1588],[36,1565],[-36,1565]]]);
  cover('plate',-2,2, [
    [-40,1551],[40,1551],[46,1537],[22,1513],[-22,1513],[-46,1537],
  ],[[[-30,1537],[-24,1545],[24,1545],[30,1537],[14,1521],[-14,1521]]]);
  cover('plate',-1,2, [
    [-73,1547],[-26,1507],[26,1507],[73,1547],[99,1553],[140,1557],
    [163,1511],[97,1452],[49,1438],[-49,1438],[-97,1452],[-163,1511],
    [-140,1557],[-99,1553],
  ],[[[-59,1475],[-35,1496],[35,1496],[59,1475],[42,1450],[-42,1450]]]);
  cover('copper',-4,.5, [[-14,1522],[14,1522],[18,1526],[-18,1526]]);
  for (const z of [1456,1466,1476,1486]) {
    const w = z===1456 || z===1486 ? 32 : 41;
    cover('shadow',-4,1, [[-w,z],[w,z],[w-4,z+4],[-w+4,z+4]]);
  }
  cover('edge',-3,.6, [[-4,1453],[4,1453],[3,1493],[-3,1493]]);
}

function mantle(g) {
  const plate = panels(g,true);
  plate('plate',-1,2.1, [
    [74,1935],[150,1935],[210,1932],[271,1924],[319,1914],
    [331,1699],[237,1702],[151,1717],[111,1722],[74,1755],
  ],[
    [[137,1810],[226,1808],[215,1743],[150,1781]],
    [[91,1926],[148,1927],[188,1915],[200,1893],[141,1895],[95,1901]],
  ]);
  plate('plate',-1,2, [
    [74,1744],[105,1718],[112,1684],[87,1649],[82,1601],[74,1603],
  ]);
  plate('plate',-1,2, [
    [117,1716],[153,1711],[237,1696],[331,1693],[331,1583],[246,1517],
    [183,1502],[157,1530],[137,1564],[114,1561],[117,1586],[89,1597],
    [94,1646],[119,1681],
  ], [Array.from({length:24},(_,i) => {
    const a = (i+.5)*Math.PI/12;
    return [165+26*Math.cos(a),1588+26*Math.sin(a)];
  })]);
  plate('plate',-2,2, [[174,1498],[244,1510],[328,1574],[320,1532],[283,1496],[108,1451]]);
  plate('shadow',-2,.9, [[74,1595],[111,1581],[103,1559],[76,1555],[48,1532],[56,1556]]);
  plate('rubber',-.8,.7, [[78,1584],[103,1576],[100,1564],[78,1561],[68,1557]]);
  for (let i=0; i<3; i++) {
    const z = 1768 + i*12;
    plate('shadow',-3,.9, [[164,z+12],[191,z+3],[198,z+8],[165,z+18]]);
  }
  plate('copper',-3,.45, [[153,1779],[214,1744],[211,1749],[156,1781]]);
  plate('rubber',.7,1, [[163,1507],[219,1525],[209,1539],[166,1521]]);
  plate('copper',1.6,.45, [[165,1509],[216,1525],[214,1527],[165,1512]]);
  // Narrow shoulder catches, shear pins and a recessed central clip.
  for (const z of [1789,1805]) {
    plate('shadow',0,1, [[242,z],[251,z],[252,z+9],[242,z+8]]);
  }
  plate('shadow',.5,1, [[91,1760],[108,1755],[108,1794],[95,1794],[95,1769]]);
  plate('edge',1.8,.8, [[95,1761],[104,1759],[104,1771],[97,1770]]);
  plate('plate',1.9,.7, [[98,1774],[104,1774],[104,1792],[98,1792]]);
  for (const [x,z] of [[102,1765],[90,1697],[130,1696],[246,1721],[204,1562],[138,1931]]) {
    const head = radius => Array.from({length:6},(_,i) => [
      x+radius*Math.cos(i*Math.PI/3), z+radius*Math.sin(i*Math.PI/3),
    ]);
    const h = z===1765 ? 2.5 : 0;
    plate('shadow',h,.35,head(2.8));
    plate('edge',h+.7,.3,head(1.7));
  }
}
