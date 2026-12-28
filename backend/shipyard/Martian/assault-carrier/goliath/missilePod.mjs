import { ExtrudeGeometry, Group, LatheGeometry, Mesh, Path, Shape, Vector2 } from 'three';
import { box, loft, material, rod } from './kit.mjs';

// The cassette follows the left shoulder blade. Both cells eject upwards.
// Place the launch marker just beyond the outboard collar in rig rest space.
const cant = -.18;
export const podTip = [.129+.018*Math.cos(cant), .225+.018*Math.sin(cant), 1.954];

function slot(x, bottom, top, radius) {
  return new Path()
    .absarc(x,bottom,radius,Math.PI,2*Math.PI)
    .absarc(x,top,radius,0,Math.PI);
}

// Form the casing around the windows, leaving room behind each lip for
// the liner. The lower shell faces aft, the sloping hood faces outboard.
function casing(g, hero, side, outline, hole, depth, bevel) {
  const shape = new Shape(outline.map(p => new Vector2(...p)));
  shape.holes.push(hole);
  const geo = new ExtrudeGeometry(shape, {
    depth:2*depth, bevelSize:bevel, bevelThickness:bevel,
    bevelSegments:hero ? 3 : 1, curveSegments:hero ? 6 : 2,
  });
  geo.translate(0,0,-depth).rotateX(Math.PI/2);
  if (side) geo.rotateZ(Math.PI/2);
  g.add(new Mesh(geo,material('plate')));
}

function windowLiner(g) {
  const trim = new Shape(slot(-18,1664,1777,15).getPoints(6));
  trim.holes.push(slot(-18,1664,1777,12));
  const geo = new ExtrudeGeometry(trim, {
    depth:2.5, bevelSize:.36, bevelThickness:.4, bevelSegments:1, curveSegments:6,
  });
  geo.rotateX(Math.PI/2).translate(0,37.2,0);
  g.add(new Mesh(geo,material('copper')));
  for (const z of [1672,1745,1763]) {
    rod(g,'shadow',[-18,21,z],[-18,21,z+4],11.4,20);
    rod(g,'edge',[-18,21,z+4],[-18,21,z+5],11.5,20);
  }
  rod(g,'copper',[-18,21,1750],[-18,21,1762],11.4,20);
}

function fasteners(g) {
  for (const x of [-33,33]) {
    for (const z of [1645,1795]) {
      rod(g,'shadow',[x,36,z],[x,37.5,z],3.5,12);
      rod(g,'edge',[x,37,z],[x,38,z],2.1,6);
    }
  }
  // Blackened hinge with a capture pin and two thin steel washers.
  box(g,'shadow',45,-6,1815,10,30,39,2);
  box(g,'edge',49,-6,1816,5,18,29,1);
  rod(g,'shadow',[46,-21,1816],[46,9,1816],6,16);
  for (const y of [-16,3]) rod(g,'steel',[46,y,1816],[46,y+1,1816],6.4,16);
}

function collar(g, x, hero) {
  function ring(finish, profile) {
    const geo = new LatheGeometry(profile.map(p => new Vector2(...p)),hero ? 28 : 10);
    geo.rotateX(Math.PI/2).translate(x,0,0);
    g.add(new Mesh(geo,material(finish)));
  }
  ring('shadow',[[17,1912],[17,1946],[15,1948],[12,1948],[12,1921]]);
  if (!hero) return;
  ring('copper',[[17,1938],[17.5,1939],[17.5,1941],[17,1942]]);
  ring('edge',[[17,1944],[17.4,1945],[17.4,1947],[15,1949],[13.5,1949],[12,1948]]);
  ring('rubber',[[12,1948],[11,1946],[11,1924]]);
  loft(g,'shadow',[[1920,10,10,x],[1935,10,10,x],[1940,6,6,x]],20);
  rod(g,'steel',[x,0,1939],[x,0,1940.5],4,16);
}

export function addPod(chest, detail) {
  const hero = detail==='hero';
  const g = new Group();
  g.position.set(.129,.225,0);
  g.rotation.z = cant;
  g.scale.setScalar(.001); // Local dimensions in millimetres.
  chest.add(g);

  // Taper the mounting shoe into the original pack, between the spine door
  // and shoulder. Keep the lower edge above the round service coupling.
  loft(g,'shadow',[
    [1620,28,24,-5,-12,.5], [1626,42,37,-3,-14,.5],
    [1661,43,45,-3,-19,.5], [1836,43,48,-3,-22,.5],
    [1886,34,43,-5,-21,.5], [1893,28,29,-5,-16,.5],
  ],hero ? 24 : 8);

  casing(g,hero,false,[
    [-41,1643],[-30,1631],[32,1631],[42,1643],[42,1797],
    [33,1810],[-33,1810],[-41,1800],
  ],slot(-18,1664,1777,14),31,6);
  // A round is visible through the long rear inspection window.
  rod(g,'rubber',[-18,12,1645],[-18,12,1795],17,hero ? 24 : 8);
  rod(g,'plate',[-18,21,1653],[-18,21,1788],11,hero ? 20 : 8);
  if (hero) {
    windowLiner(g);
    fasteners(g);
  }

  loft(g,'rubber',[[1795,46,35,0,0,.45],[1834,46,35,0,0,.45]],hero ? 24 : 8);
  loft(g,'copper',[[1816,46,36,0,0,.45],[1819,46,36,0,0,.45]],hero ? 24 : 8);
  casing(g,hero,true,[
    [-31,1827],[-30,1880],[-14,1911],[-6,1918],
    [17,1918],[25,1912],[31,1857],[29,1838],[22,1827],
  ],slot(5,1850,1884,10),41,6);
  box(g,'rubber',0,5,1866,88,13,54);
  for (const x of [-18,18]) collar(g,x,hero);
}
