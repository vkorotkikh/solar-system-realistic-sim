import {
  BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh,
  Path, Shape, Vector2,
} from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { box, loft, material, rod } from './kit.mjs';

// The round, inspection slot and mouth of the launcher share one vertical axis.
// Work in millimetres around the round, with the launch marker above the lip.
const axis = [.141,.266,0];
const mouth = 1952;
export const podTip = [axis[0],axis[1],(mouth+4)*.001];

// Transition from a broad shoulder to the circular bore. The red band
// wraps the taper, leaving the launch tube flush with the crown.
function hood(g, hero) {
  const n = hero ? 40 : 12;
  function surface(finish, rings) {
    const xyz = [], indices = [];
    for (const [z,rx,ry,cy,e,cut=0] of rings) {
      const curve = v => Math.sign(v)*Math.abs(v)**e;
      for (let i=0; i<n; i++) {
        const a = i*2*Math.PI/n;
        const x = rx*curve(Math.cos(a));
        const y = cy+ry*curve(Math.sin(a));
        // Sweep the hood over the rounded top of the slot.
        const rise = y>cy ? cut*Math.max(0,Math.min(1,(36-Math.abs(x))/15)) : 0;
        xyz.push(x,y+rise*23,z+rise*24);
      }
    }
    for (let i=0; i<(rings.length-1)*n; i++) {
      const j = (i+1)%n ? i+1 : i+1-n;
      indices.push(i,j,j+n,i,j+n,i+n);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(xyz,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    g.add(new Mesh(geo,material(finish)));
  }
  const shoulder = [mouth-6,31,32,-13,.74], lip = [mouth,28,30,-12,.8];
  surface('shadow',[
    [1823,55,16,-25,.52,1],[1859,54,43,-26,.52],
    [1900,47,42,-24,.57],[1923,41,39,-21,.66],shoulder,
  ]);
  surface(hero ? 'oxide' : 'copper',[shoulder,lip]);
  surface('plate',[lip,[mouth,15,15,0,1]]);
  surface('rubber',[[mouth,15,15,0,1],[mouth-2,12.8,12.8,0,1],[1846,12.8,12.8,0,1]]);
  if (hero) {
    surface('edge',[[mouth-1,17,17,0,1],[mouth+.6,16.5,16.5,0,1],
      [mouth+.6,14.9,14.9,0,1],[mouth-2,13,13,0,1]]);
  }
}

function slot(r) {
  return new Path()
    .absarc(0,1687,r,Math.PI,2*Math.PI)
    .absarc(0,1830,r,0,Math.PI);
}

const bend = new TessellateModifier(18,9);

// Roll the armor over the two sides of the housing. Leave a broad flat
// down the middle for the recessed liner and the inspection slot.
function casing(g, hero) {
  const rim = slot(19.8).getPoints(hero ? 9 : 2).map(p => [p.x,p.y]);
  function panel(finish, outline, y, depth, bevel, hole) {
    const shape = new Shape(outline.map(([x,z]) => new Vector2(x,z)));
    if (hole) shape.holes.push(slot(hole));
    const blank = new ExtrudeGeometry(shape, {
      depth,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,
      curveSegments:hero ? 9 : 2,
    });
    const geo = hero && outline!==rim ? bend.modify(blank) : blank;
    geo.rotateX(Math.PI/2).translate(0,y,0);
    const {position,normal} = geo.attributes;
    // Thin the backing of the main plate to 3 mm at the launch tube.
    const taper = hole && outline!==rim ? 1-3/depth : 0;
    for (let i=0; i<position.count; i++) {
      const t = position.getX(i)/56;
      const back = Math.max(0,y-position.getY(i));
      const relief = back*taper;
      position.setY(i,position.getY(i)-22*t**4+relief*(1-t**4));
      const ny = normal.getY(i)/(back ? 1-taper*(1-t**4) : 1);
      normal.setX(i,normal.getX(i)+ny*4*(22+relief)/56*t**3);
      normal.setY(i,ny);
    }
    geo.normalizeNormals();
    g.add(new Mesh(geo,material(finish)));
  }
  panel('plate',[
    [-54,1675],[-38,1659],[-22,1659],[22,1659],[33,1659],[56,1677],[56,1827],
    [39,1844],[24,1861],[13,1864],[0,1865],[-14,1863],
    [-20,1860],[-31,1827],[-54,1818],
  ],20,44,2,20);
  if (hero) panel('rubber',rim,19,4,.8,14.1);
  panel(hero ? 'oxide' : 'copper',rim,20.2,hero ? 1.4 : 5,.95,14.5);
  if (!hero) return;

  // Narrow chamfer following the joint with the tapered hood.
  panel('plate',[
    [-54,1820],[-32,1829],[-21,1862],[-14,1865],[0,1867],[14,1866],
    [25,1863],[56,1829],[54,1838],[27,1869],[15,1873],
    [0,1874],[-16,1872],[-25,1868],[-37,1835],[-54,1828],
  ],19.5,4,.9);
  panel('shadow',[
    [29,1660],[33,1661],[56,1678],[56,1825],[39,1842],[29,1855],
    [29,1839],[35,1819],[35,1794],[30,1782],[30,1756],[35,1744],
    [35,1703],[29,1690],
  ],22.8,42,.8);
  panel('shadow',[[-56,1652],[-40,1638],[-40,1672],[-55,1685]],22.8,21,1);
  // Recessed seat and four socket heads normal to the curved plates.
  box(g,'rubber',0,-15,1758,39,6,185,2);
  for (const [x,z,h] of [[-46,1698,22],[-46,1802,22],[34,1770,23.6],[-47,1661,23.8]]) {
    const t = x/56, y = h-22*t**4;
    const at = d => [x+d*88/56*t**3,y+d,z];
    rod(g,'rubber',at(-2),at(.4),3.5,16);
    rod(g,'edge',at(.2),at(.9),2.1,6);
    rod(g,'rubber',at(.7),at(1),1,6);
  }

  // The outboard lock runs down the side under the beveled shoulder.
  box(g,'shadow',57,-26,1753,5,32,132,2);
  box(g,'rubber',59,-29,1753,2.5,11,94,1);
  box(g,'plate',60,-29,1753,1.3,6,88,.5);
  for (const z of [1696,1810]) {
    rod(g,'rubber',[59,-29,z],[60,-29,z],4.1,16);
    rod(g,'edge',[59.8,-29,z],[60.5,-29,z],2.7,6);
  }
}

function cartridge(g, hero) {
  const segments = hero ? 32 : 10;
  loft(g,'shadow',[
    [1663,5,5],[1677,5,5],[1678,10,10],[1680,10.5,10.5],[1794,10.5,10.5],
    [1799,8.4,8.4],[1817,7.4,7.4],[1829,4.8,4.8],[1838,.6,.6],
  ],segments);
  for (const z of [1716,1761]) {
    loft(g,'gold',[
      [z-7,10.4,10.4],[z-6.5,11,11],[z+6.5,11,11],[z+7,10.4,10.4],
    ],segments);
  }
  if (hero) {
    rod(g,'rubber',[0,0,1678],[0,0,1681],10.7,segments);
    rod(g,'plate',[0,0,1681],[0,0,1682],10.7,segments);
  }
}

export function addPod(chest, detail, chamber=chest) {
  const hero = detail==='hero';
  const n = hero ? 32 : 8;
  const g = new Group();
  g.position.fromArray(axis);
  g.scale.setScalar(.001);
  chest.add(g);

  // The shoe keys into the sloping pack. Stop short of the shoulder
  // joint at the outboard edge and the round coupling below the pack.
  loft(g,'shadow',[
    [1628,45,31,0,-45,.5],[1651,53,40,0,-53,.5],
    [1826,54,43,0,-56,.5],[1862,46,39,-7,-53,.5],
  ],n);
  const skirt = loft(g,'shadow',[
    [1632,51,40,0,-24,.55],[1636,54,41,0,-24,.55],
    [1664,55,hero ? 42 : 34,0,-24,.5],[1668,54,hero ? 41 : 32,0,-24,.5],
  ],n);
  // Turn up the corners of the skirt beneath the sloping side panels.
  if (hero) {
    const {position} = skirt.geometry.attributes;
    for (let i=0; i<position.count; i++) {
      if (position.getZ(i)===1668) position.setZ(i,1668+17*(position.getX(i)/54)**4);
    }
    skirt.geometry.computeVertexNormals();
  }
  loft(g,hero ? 'oxide' : 'copper',[[1626,50,39,0,-24,.55],[1633,52,40.5,0,-24,.55]],n);
  rod(g,'plate',[0,-19,1613],[0,-19,1631],18,n);
  if (hero) {
    rod(g,'shadow',[0,-19,1615],[0,-19,1626.5],20,8);
    rod(g,'rubber',[0,-19,1623],[0,-19,1626.5],21,n);
  }
  hood(g,hero);
  casing(g,hero);
  const round = g.clone(false);
  chamber.add(round);
  cartridge(round,hero);
}
