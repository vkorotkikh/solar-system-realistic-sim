import {
  BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Mesh, Shape, Vector2, Vector3,
} from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { loft, material } from './kit.mjs';
import { midriff } from './midriff.mjs';
import { pack } from './pack.mjs';

const sides = [-1, 1];

// All patterns are in millimetres. The plate rolls around the ribs, kicks
// inwards over the diaphragm and sweeps back to meet the neck ring. The
// shoulder ridge runs diagonally from the collar to the sternum.
function chest(x,z) {
  const x2 = x*x;
  const high = Math.max(0,Math.min(1,(z-1690)/170));
  const ridge = z - 1779 - .0008*x2;
  const hollow = 9*Math.exp(-((z-1713)**2)/7550);
  const rib = 5*Math.exp(-((z-1524)**2)/1450);
  return 241 - .00111*(z-1614)**2 - hollow + rib
    - .195*(ridge + Math.sqrt(ridge*ridge+225))
    - x2*(.00161+.000000044*x2)*(1-.28*high*high*(3-2*high));
}

const fine = new TessellateModifier(27,11);
const coarse = new TessellateModifier(91,8);

// Cut, bevel and bend the blanks together. Apply the inverse transpose of
// the bend to the face normals so machining edges remain sharp while the
// finish highlights flow across the seams.
function plates(g,hero,side=1) {
  return (finish,height,thickness,outline,bevel=1.6) => {
    const shape = new Shape(outline.map(([x,z]) => new Vector2(side*x,z)));
    const b = hero ? Math.min(bevel,thickness*.45) : 0;
    const blank = new ExtrudeGeometry(shape,{
      depth:thickness-2*b,bevelEnabled:b>0,bevelThickness:b,bevelSize:b,bevelSegments:1,
    });
    const geometry = (hero ? fine : coarse).modify(blank);
    const {position,normal} = geometry.attributes;
    const n = new Vector3();
    for (let i=0; i<position.count; i++) {
      const x = position.getX(i), z = position.getY(i);
      const depth = position.getZ(i) + chest(x,z) + height-thickness+b;
      position.setXYZ(i,.001*x,-.001*depth,.001*z);
      n.fromBufferAttribute(normal,i);
      n.x -= n.z*(chest(x+1,z)-chest(x-1,z))/2;
      n.y -= n.z*(chest(x,z+1)-chest(x,z-1))/2;
      n.normalize();
      normal.setXYZ(i,n.x,-n.z,n.y);
    }
    g.add(new Mesh(geometry,material(finish)));
  };
}

function mirrored(half) {
  return half.concat(half.filter(([x])=>x).reverse().map(([x,z])=>[-x,z]));
}

// Sweep a profile around the neck or down the armhole. A new grid per
// surface leaves a hard break in the normals at the folded edge.
function sweep(g,finish,rows,side=1) {
  const positions = [], indices = [];
  const cols = rows[0].length;
  for (const row of rows) {
    for (const [x,y,z] of row) positions.push(side*x*.001,y*.001,z*.001);
  }
  for (let i=0; i<(rows.length-1)*cols; i++) {
    if ((i+1)%cols) indices.push(i,i+1,i+cols, i+1,i+cols+1,i+cols);
  }
  if (side<0) indices.reverse();
  const geometry = new BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  // Blend across the mirrored yoke halves and the neck ring closure.
  const normal = geometry.attributes.normal;
  for (let i=0; i<normal.count; i++) {
    if (Math.abs(positions[3*i])<1e-8) normal.setX(i,0);
  }
  geometry.normalizeNormals();
  g.add(new Mesh(geometry,material(finish)));
}

function collar(g,hero) {
  loft(g,'weave',[
    [1.43,.175,.139], [1.54,.199,.147], [1.67,.19,.15],
    [1.78,.184,.13], [1.84,.138,.114], [1.874,.105,.101],
  ],hero ? 32 : 12);

  // The tilted ring makes room for the helmet's chin and rises behind
  // the ears. The last two stations fold down inside the neck seal.
  const n = hero ? 52 : 14;
  function ring(finish,profile) {
    const sections = profile.map(([rx,ry,dz]) => Array.from({length:n+1},(_,i)=>{
      const a = i*2*Math.PI/n, c = Math.cos(a);
      return [rx*Math.sin(a),-6-(ry+4)*c,1920-33*c-9*c*c+dz];
    }));
    sweep(g,finish,sections);
  }
  ring('plate',[[131,131,-38],[136,134,-20],[137,134,-7],[133,132,-3]]);
  ring('rubber',[[133,132,-3],[96,97,-6],[89,90,-32]]);
  if (hero) {
    ring('edge',[[139,138,-16],[139,138,-12],[137,136,-10]]);
    ring('copper',[[138,135,-7],[136,134,-5]]);
    ring('shadow',[[123,120,-5],[121,120,0],[115,114,1],[112,111,-6]]);
  }
}

function flanks(g,hero,s) {
  // The returns tuck into the pack. Pull the inner edge in at the armpit
  // so the shoulder can slide over the lip as it swings forward.
  const wrap = [
    [164,1504, 176, 19,1519],
    [188,1520, 197, 40,1539],
    [201,1543, 205, 47,1562],
    [212,1597, 210, 50,1607],
    [212,1664, 208, 50,1654],
    [206,1725, 199, 45,1718],
    [204,1745, 197, 45,1753],
    [198,1793, 190, 50,1790],
    [190,1813, 189, 51,1835],
    [167,1851, 179, 51,1876],
    [151,1879, 163, 50,1901],
    [143,1881, 144, 50,1920],
  ];
  const rows = wrap.map(([x,z,u,y,h]) => {
    const d = chest(x,z);
    return [
      [x-9,-d+8,z],[x-1,-d+5,z],[x+2,-d+12,z+1],
      [(x+u)*.5+6,(-d+y)*.5,(z+h)*.5],[u,y,h],[u-26,y+1,h-5],
    ];
  });
  sweep(g,'plate',rows,s);
  // Fold the lower free edge back against the lining.
  sweep(g,'shadow',[rows[0].map(([x,y,z])=>[x-26,y+5,z+16]),rows[0]],s);

  // Bridge the oblique breastplate cut to the base of the circular collar.
  // Each row runs from the underside of the neck ring to the shoulder.
  const stations = [
    [0,0,-162,1820],[.24,35,-158,1824],[.44,63,-151,1833],
    [.76,111,-122,1864],[.98,149,-101,1878],[1.18,157,-75,1895],
    [1.36,157,-41,1915],[1.57,156,0,1927],[1.84,146,38,1934],[2.13,130,86,1932],
  ];
  const yoke = stations.map(([a,x,y,z])=>{
    const c = Math.cos(a), u = Math.sin(a);
    const h = 1920-33*c-9*c*c;
    return [
      [127*u,-6-129*c,h-17],[141*u,-6-137*c,h-16],
      [x,y,z],[x-10*u,y+10*c,z-22],
    ];
  });
  sweep(g,'plate',yoke,s);
  if (!hero) return;
  sweep(g,'edge',[
    [[141,-85,1885],[155,-72,1889],[159,-42,1902],[161,-6,1915],[156,37,1915]],
    [[136,-84,1890],[153,-73,1896],[157,-41,1917],[157,-6,1931],[146,38,1936]],
    [[130,-79,1885],[147,-71,1892],[149,-42,1914],[148,-5,1926],[137,38,1931]],
  ],s);
}

function breastplate(g,hero) {
  const face = plates(g,hero);
  // Continuous dark backing exposed in the lock, between the overlapping
  // panels and at the opening above the abdominal plate.
  face('rubber',hero ? -10 : -18,44,mirrored([
    [0,1826],[112,1854],[159,1866],[197,1795],[211,1696],[214,1601],
    [201,1529],[159,1495],[124,1531],[46,1480],
  ]),0);

  face('edge',0,21,mirrored([[0,1829],[58,1835],[57,1806],[18,1776]]));
  face('plate',0,21,mirrored([[0,1669],[25,1669],[72,1617],[100,1637],[135,1637],
    [109,1584],[52,1598],[0,1599]]));
  face('plate',-2,24,mirrored([
    [0,1592],[53,1591],[107,1577],[121,1539],[73,1503],[44,1488],[0,1485],
  ]),2.2);

  for (const s of sides) {
    const cut = plates(g,hero,s);
    flanks(g,hero,s);
    // Pectoral, side inset and floating lower rib.
    cut('plate',0,22,[
      [64,1837],[111,1865],[151,1879],[188,1821],[198,1793],
      [204,1745],[199,1719],[171,1738],[119,1711],[138,1642],
      [101,1642],[23,1715],[23,1747],[57,1776],[46,1789],[63,1805],
    ],2.2);
    cut('plate',-1,21,[[124,1709],[171,1733],[198,1714],[206,1725],
      [212,1664],[213,1601],[143,1641]]);
    cut('plate',-2,21,[[142,1635],[212,1595],[201,1543],[188,1520],
      [159,1499],[116,1578]]);
    if (!hero) continue;
    cut('shadow',3,9,[[125,1709],[171,1733],[198,1715],[190,1679],[177,1679],
      [172,1659],[143,1659]],.8);
    cut('edge',5,7,[[129,1709],[170,1729],[147,1665]],.7);
    cut('plate',6,7,[[151,1664],[174,1728],[194,1713],[186,1684],
      [173,1684],[168,1664]],.7);
    cut('shadow',3,8,[[118,1867],[147,1875],[161,1849],[124,1829]],1);
    cut('edge',5,7,[[123,1863],[145,1871],[157,1850],[127,1834]],.8);
    stud(cut,138,1853,5,4.5);
    stud(cut,181,1690,6,2.5);

    cut('copper',3,5,[[144,1638],[174,1636],[193,1677],[176,1634],[144,1636]],0);
    cut('copper',3,5,[[113,1579],[140,1637],[141,1635],[115,1578]],0);
  }
  if (hero) {
    face('shadow',-.7,9,mirrored([[0,1593],[51,1591],[28,1568]]),1);
    face('plate',1,4,mirrored([[0,1589],[42,1587],[25,1572]]),.6);
    insignia(face);
  }
}

function disc(cut,finish,height,x,z,r,n=12) {
  cut(finish,height,3,Array.from({length:n},(_,i)=>{
    const a = 2*i*Math.PI/n;
    return [x+r*Math.cos(a),z+r*Math.sin(a)];
  }),0);
}

function stud(cut,x,z,height,r) {
  disc(cut,'rubber',height+.4,x,z,r);
  disc(cut,'edge',height+1,x,z,r*.74);
  disc(cut,'shadow',height+1.1,x,z,r*.41,6);
}

function insignia(face) {
  // Small stamped roundel on the bright throat tile.
  disc(face,'copper',.7,0,1803,14.7,30);
  disc(face,'edge',1.35,0,1803,13,30);
  face('copper',1.8,2,[[-11,1798],[0,1813],[10,1800],[6,1800],[0,1808],[-4,1802],[1,1802],[4,1798]],0);
  face('copper',1.8,2,[[-8,1796],[9,1796],[6,1794],[-6,1794]],0);

  // Low-contrast stencilling follows the diagonal of the shoulder ridge.
  const letters = [
    [[0,0],[0,9],[2,9],[4,5],[6,9],[8,9],[8,0],[6,0],[6,6],[4,2],[2,6],[2,0]],
    [[18,2],[18,0],[12,0],[10,2],[10,7],[12,9],[18,9],[18,7],[13,7],[12,6],[12,3],[13,2]],
    [[20,0],[20,9],[27,9],[28,8],[28,5],[26,4],[28,0],[26,0],[24,4],[22,4],[22,0]],
    [[30,0],[30,9],[32,9],[36,3],[36,9],[38,9],[38,0],[36,0],[32,6],[32,0]],
  ];
  const stencil = path=>path.map(([x,z])=>[99+x-.2*z,1748+z+.2*x]);
  for (const letter of letters) face('shadow',.7,2,stencil(letter),0);
  face('plate',.85,1,stencil([[22,7.5],[26,7.5],[26,5.5],[22,5.5]]),0);
}

function sternum(g,hero) {
  const front = plates(g,hero);
  front('shadow',-6,13,mirrored([[0,1772],[17,1772],[20,1747],[19,1715],[24,1694],[15,1675]]),1);
  front('edge',-3,8,mirrored([[0,1745],[10,1745],[10,1719],[18,1706],[16,1695]]),1);
  for (const s of sides) {
    const cut = plates(g,hero,s);
    cut('shadow',-6,13,[[13,1714],[96,1640],[73,1618],[14,1676]],1);
    cut('copper',-5,10,[[18,1746],[55,1776],[44,1789],[14,1768]],1);
    cut('copper',-3,8,[[75,1622],[97,1640],[100,1638],[77,1619]],.6);

    // Work along the axis of the diagonal slide. Captive pins hold the
    // tongue between two transverse jaws inside each recessed channel.
    const slide = (l,w)=>[.73*l+.683*w,1710-.683*l+.73*w];
    const lug = (finish,h,l,r,w,b=.7)=>cut(finish,h,6,[
      slide(l,w),slide(r,w),slide(r,-w),slide(l,-w),
    ],b);
    cut('shadow',-3,7,[[22,1750],[50,1773],[41,1784],[16,1765]],1);
    lug('plate',-3,36,105,11);
    if (!hero) continue;
    lug('rubber',-2,39,102,9);
    lug('edge',-.5,50,94,6);
    lug('shadow',.4,57,89,5);
    for (const l of [48,91]) {
      lug('edge',1,l,l+4,10);
      lug('plate',2,l+1,l+3,9,.4);
    }
    stud(cut,...slide(68,0),.5,5);
    stud(cut,...slide(99,0),-1.5,3.5);
    lug('copper',1,78,84,3,.25);
    cut('edge',-1,7,[[24,1756],[46,1773],[41,1779],[20,1762]],.6);
    for (let i=0; i<3; i++) {
      const x = 26+5*i, z = 1759+4*i;
      cut('shadow',0,4,[[x,z],[x+2,z+2],[x-1,z+6],[x-3,z+4]],.2);
    }
    cut('copper',0,6,[[23,1711],[97,1641],[94,1641],[23,1708]],0);
  }
  if (!hero) return;
  front('shadow',-1,7,mirrored([[0,1743],[8,1743],[8,1718],[15,1709],[12,1703]]),.5);
  front('plate',0,6,mirrored([[0,1740],[6,1740],[6,1729]]),.5);
  front('light',1,4,[[-4,1738],[4,1738],[4,1736],[-4,1736]],.3);
  for (const z of [1719,1724]) {
    front('edge',0,6,[[-5,z],[5,z],[5,z+2],[-5,z+2]],.3);
  }
  stud(front,0,1708,0,4.5);
  disc(front,'edge',-3,0,1761,10,20);
  disc(front,'rubber',-2,0,1761,8,20);
  disc(front,'copper',-1,0,1761,6.5,18);
  for (const x of [-4,0,4]) {
    front('shadow',0,4,[[x-1.5,1757],[x,1757],[x+2,1765],[x+.5,1765]],.25);
  }
  for (let i=0; i<3; i++) {
    const z = 1681+5*i, x = 10+i*3;
    front('plate',2,10,[[-x,z],[x,z],[x,z+2],[-x,z+2]],.55);
  }
}

export function torso(g,detail,joint,hipZ) {
  const hero = detail==='hero';
  collar(g,hero);
  breastplate(g,hero);
  sternum(g,hero);
  const flex = midriff(g,hero,joint,hipZ);
  pack(g,hero);
  return flex;
}
