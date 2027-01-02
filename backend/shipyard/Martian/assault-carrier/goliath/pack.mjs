import {
  BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Mesh, Path,
  Shape, Vector2, Vector3,
} from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { loft, material } from './kit.mjs';
import { addManifold } from './manifold.mjs';

// Millimetres. Each section runs from the spine over the chine, across the
// shoulder blade, then forward under the arm. U is distance on the flat blank.
const stations = [0, 79, 95, 165, 230, 335];
const sections = [
  // z      x,y        x,y       x,y       x,y       x,y       x,y
  [1435,    0,163,    38,160,   45,158,   75,139,  102,110,  122, 43],
  [1455,    0,176,    51,173,   61,170,  103,148,  134,110,  159, 40],
  [1492,    0,195,    66,192,   78,189,  127,161,  163,111,  184, 36],
  [1540,    0,214,    74,211,   87,207,  138,172,  174,115,  196, 34],
  [1560,    0,220,    75,217,   89,212,  140,173,  177,117,  201, 34],
  [1607,    0,225,    76,222,   90,215,  143,174,  182,118,  207, 35],
  [1688,    0,230,    81,227,   94,219,  149,174,  186,118,  209, 34],
  [1779,    0,227,    82,224,   95,216,  150,173,  178,116,  197, 33],
  [1838,    0,222,    78,219,   92,213,  145,163,  168,107,  181, 32],
  [1902,    0,215,    80,212,   94,206,  136,163,  151,106,  156, 31],
  [1936,    0,211,    81,208,   96,202,  121,168,  135,126,  143, 75],
  // The neck guard returns behind the helmet. Its inner face retreats
  // aft of the rotating ear housings as it rises clear of the shoulders.
  [1950,    0,209,    81,206,   96,200,  117,175,  128,152,  134,132],
  [1962,    0,208,    81,205,   96,199,  113,181,  121,171,  124,162],
  [1998,    0,190,    78,187,   88,183,   96,176,   99,171,  100,165],
];

// Interpolate the shoulders with a continuous tangent. Keep the pronounced
// break in the vertical profile where the sloping lip meets the badge panel.
export function skin(u, z) {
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

export function frame(u,z) {
  const across = skin(u+2,z).sub(skin(u-2,z)).normalize();
  const step = Math.abs(u)<85 ? Math.max(.1,Math.min(8,Math.abs(z-1962))) : 8;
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
  const n = columns.length+2;
  for (const section of sections) {
    const [z] = section;
    for (const u of columns) {
      const {p, normal} = frame(u,z);
      if (hero) p.addScaledVector(normal,-8);
      vertices.push(...p.multiplyScalar(.001).toArray());
    }
    // Fold the hidden back wall around the neck seal. Closing straight
    // across between the shoulders would cut through the helmet joint.
    const inset = Math.max(section.at(-1), 123 + .31*(z-1902));
    vertices.push(.078,inset*.001,z*.001, -.078,inset*.001,z*.001);
  }
  const end = (sections.length-1)*n;
  for (let i=0; i<end; i++) {
    const next = (i+1)%n ? i+1 : i+1-n;
    indices.push(i,i+n,next, next,i+n,next+n);
  }
  // Fan both caps from the spine so the extra collinear points on
  // the inner wall never form a zero-area triangle.
  const center = stations.length-1;
  for (let i=1; i<n-1; i++) {
    const a = (center+i)%n, b = (a+1)%n;
    indices.push(center,a,b, end+center,end+b,end+a);
  }
  mesh(g,hero ? 'rubber' : 'plate',vertices,indices);
}

export function pack(g,hero) {
  casing(g,hero);
  // Rolled cap with a dark seal along the inside of the nape.
  loft(g,'shadow',[
    [1.987,.099,.013,0,.177,.45], [1.998,.098,.014,0,.178,.45],
    [2.003,.093,.012,0,.178,.45], [2.007,.081,.007,0,.178,.45],
  ],hero ? 36 : 12);
  if (hero) {
    spine(g);
    mantle(g);
    skirt(g);
  }
  addManifold(g,hero,frame,panels(g));
}

const bend = new TessellateModifier(38,10);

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

function stud(cover, z, radius, height) {
  const disc = (r, n=16) => Array.from({length:n}, (_,i) => [
    r*Math.cos(2*Math.PI*i/n), z+r*Math.sin(2*Math.PI*i/n),
  ]);
  cover('rubber',height,.3,disc(radius));
  cover('steel',height+1,.6,disc(radius*.78));
  cover('shadow',height+1.4,.2,disc(radius*.54,6));
}

function spine(g) {
  const cover = panels(g);
  const pair = panels(g,true);
  // Overhanging lip with a recessed catch at either end.
  cover('plate',1,2,[[-80,1998],[80,1998],[80,1965],[-80,1965]]);
  cover('edge',4,1.4,[
    [-70,1996],[70,1996],[70,1974],[64,1969],[53,1969],[49,1973],
    [-49,1973],[-53,1969],[-64,1969],[-70,1974],
  ]);
  pair('rubber',4.5,.55,[[55,1989],[63,1989],[63,1979],[55,1979]]);
  pair('plate',5,.45,[[56,1987],[62,1987],[62,1979],[56,1979]]);
  cover('rubber',0,1,[[-79,1963],[79,1963],[79,1957],[-79,1957]]);
  cover('oxide',1,.6,[[-76,1962],[76,1962],[76,1960],[-76,1960]]);

  // A silver badge sits in the centre of the tall, faceted guard.
  cover('plate',0,2,[[-80,1956],[80,1956],[80,1841],[-80,1841]]);
  pair('shadow',1,.8,[[69,1956],[79,1956],[79,1844],[73,1851],[69,1872]]);
  pair('edge',2,.6,[[71,1955],[76,1955],[76,1863],[71,1878]]);
  cover('rubber',1.4,1,[[-59,1933],[59,1933],[59,1867],[-59,1867]]);
  cover('steel',3.3,1,[[-57,1931],[57,1931],[57,1869],[-57,1869]]);
  pair('shadow',.8,.45,[[28,1856],[60,1856],[63,1853],[28,1853]]);
  pair('shadow',.8,.45,[[28,1946],[60,1946],[63,1943],[28,1943]]);

  // Red bezel and brushed metal identification tag.
  cover('plate',1,2,[[-80,1835],[80,1835],[80,1793],[-80,1793]]);
  cover('shadow',2.6,.9,[[-55,1833],[55,1833],[55,1797],[-55,1797]]);
  cover('oxide',5.7,.85,[[-53.5,1832],[53.5,1832],[53.5,1798],[-53.5,1798]],[
    [[-50,1830],[50,1830],[50,1800],[-50,1800]],
  ]);
  cover('steel',5,.35,[[-49.5,1829.5],[49.5,1829.5],[49.5,1800.5],[-49.5,1800.5]]);

  // The red door seal shows through the gap between the bevels.
  cover('oxide',.1,1,[
    [-80,1789],[80,1789],[84,1785],[84,1691],[82,1606],[-82,1606],
    [-84,1691],[-84,1785],
  ]);
  cover('plate',2,1.8,[
    [-76,1784],[76,1784],[78,1781],[79,1691],[76,1609],[55,1608],
    [44,1610],[-44,1610],[-55,1608],[-76,1609],[-79,1691],[-78,1781],
  ]);
  cover('shadow',2.7,.5,[[-19,1776],[-16,1779],[16,1779],[19,1776]]);
  pair('shadow',2.7,.5,[[24,1615],[41,1614],[41,1617],[24,1618]]);

  // A single captive lock folds over the bottom lip.
  cover('rubber',3.5,.9,[[-13,1644],[13,1644],[14,1610],[-14,1610]]);
  cover('steel',6,1,[[-11,1643],[11,1643],[11,1611],[7,1609],[-7,1609],[-11,1611]]);
  cover('plate',7,.7,[[-9,1642],[9,1642],[9,1630],[-9,1630]]);
  stud(cover,1636,4.4,7.4);
  stud(cover,1622,7.2,6.4);
}

function mantle(g) {
  const plate = panels(g,true);
  const inlet = [[116,1926],[164,1926],[220,1905],[221,1883],[168,1884],[115,1901]];
  const vent = [[152,1794],[234,1773],[231,1718],[154,1753]];
  plate('plate',-1,1.8,[
    [86,1996],[156,1996],[211,1993],[272,1987],[322,1975],
    [331,1650],[249,1650],[118,1680],[121,1723],[87,1789],
  ],[inlet,vent]);

  // The cap wraps into the shoulder above the inlet.
  plate('shadow',0,.65,[[86,1962],[168,1956],[263,1953],[320,1953],
    [320,1950],[263,1950],[168,1953],[86,1959]]);
  plate('oxide',.2,.45,[[89,1962],[171,1956],[227,1954],[171,1954],[89,1960]]);
  // The intake has a rolled lip. Its recessed vanes fan around the shoulder.
  plate('oxide',-.7,.7,inlet,[
    [[125,1923],[163,1923],[211,1904],[211,1887],[169,1888],[124,1902]],
  ]);
  for (let i=0; i<7; i++) {
    const x=133+10*i, z=1918-Math.max(0,i-3)*4;
    plate('shadow',-3.6,.7,[[x,z],[x+3,z],[x+9,1903-2*i],[x+5,1903-2*i]]);
  }
  plate('oxide',-.3,1,vent,[[[162,1782],[218,1767],[215,1733],[164,1756]]]);
  plate('shadow',-3,1,[[159,1785],[224,1771],[221,1729],[161,1753]],[
    [[168,1778],[211,1765],[209,1742],[170,1758]],
  ]);
  plate('rubber',0,.25,[[86,1903],[167,1876],[228,1876],[319,1878],
    [228,1874],[167,1874],[86,1901]]);
  plate('plate',-1,1.5,[
    [88,1776],[114,1722],[111,1676],[91,1643],[87,1608],
  ]);
  plate('plate',-1,2,[
    [119,1674],[248,1644],[331,1644],[331,1638],[238,1609],[95,1609],[97,1640],
  ]);
  plate('oxide',-.5,.6,[
    [85,1606],[88,1643],[108,1676],[111,1701],[111,1675],[91,1642],[88,1606],
  ]);
}

function skirt(g) {
  const cover = panels(g);
  cover('plate',-2,1,[
    [-332,1633],[-237,1604],[237,1604],[332,1633],[332,1524],[300,1492],[216,1454],[110,1437],
    [-110,1437],[-216,1454],[-300,1492],[-332,1524],
  ]);

  const edge = panels(g,true);
  edge('shadow',-.3,1,[
    [55,1439],[141,1456],[214,1486],[268,1535],[291,1548],
    [322,1553],[287,1509],[221,1467],[128,1441],
  ]);
  edge('oxide',.5,.5,[
    [60,1440],[139,1455],[211,1484],[269,1534],[275,1535],
    [213,1482],[140,1453],
  ]);
  edge('rubber',.5,.5,[[216,1476],[266,1514],[272,1527],[215,1480]]);
  edge('oxide',1,.5,[[225,1485],[263,1514],[264,1517],[225,1488]]);
}
