import { Group, Vector3 } from 'three';
import { stencil } from '../panels.mjs';
import { box, loft, material, rod } from './kit.mjs';

// Shape a rounded tape section around the collar, with the local width
// following the slope across the breastplate. All dimensions are in mm.
function shoulder(g,side) {
  const path = [
    [127,-181,1490,.55],[133,-210,1560,.54],[144,-209,1620,.55],
    [151,-191,1680,.57],[147,-181,1731,.50],[140,-174,1777,.45],
    [135,-161,1819,.36],[134,-139,1855,.31],[139,-111,1881,.19],
    [147,-79,1909,0],[152,-42,1929,0],[151,0,1940,0],
    [145,37,1946,0],[141,76,1940,0],[133,111,1925,0],[126,139,1900,0],
  ];
  const centers = path.map(([x,y,z])=>new Vector3(side*x,y,z));
  const frames = path.map((p,i)=>{
    const across = new Vector3(1,side*p[3],0).normalize();
    const along = centers[Math.min(i+1,path.length-1)].clone().sub(centers[Math.max(0,i-1)]);
    return {across,inward:along.cross(across).normalize()};
  });
  function tape(finish,offset,rise,w,d) {
    const rows = path.map((_,i)=>[i,w/2,d/2,offset,-rise,.34]);
    const {geometry} = loft(g,finish,rows,w<3 ? 4 : 8);
    const p = geometry.attributes.position;
    const v = new Vector3();
    for (let i=0;i<p.count;i++) {
      const k = p.getZ(i), {across,inward} = frames[k];
      v.copy(centers[k]).addScaledVector(across,p.getX(i)).addScaledVector(inward,p.getY(i));
      p.setXYZ(i,v.x,v.y,v.z);
    }
    geometry.computeVertexNormals();
  }
  tape('rubber',0,-2,55,12);
  tape('weave',0,3,50,11);
  for (const s of [-1,1]) tape('shadow',s*19,8,2.3,2.5);

  // The webbing doubles back through a two-bar slider.
  const slider = new Group();
  slider.position.set(side*145,-188,1769);
  slider.rotation.set(-.22,side*-.13,side*.43,'ZXY');
  g.add(slider);
  box(slider,'rubber',0,0,0,57,10,54);
  box(slider,'edge',0,-4,0,53,8,50,3);
  box(slider,'rubber',0,-8,0,44,3,40);
  box(slider,'weave',0,-9,0,36,6,45);
  box(slider,'shadow',0,-11,2,48,6,10);
  for (const x of [-22,22]) rod(slider,'steel',[x,-13,2],[x,-15,2],2.5,8);
  for (const z of [-15,-11]) box(slider,'orange',0,-12,z,28,1,2);
}

// The upper clips sit to one side so a shouldered stock can pass over
// two unused rows of webbing on the other.
function bib(g) {
  loft(g,'weave',[
    [1292,126,58,0,-140,1],[1325,167,75,0,-130,1],[1400,190,91,0,-123,1],
    [1465,192,93,0,-129,1],[1520,181,94,0,-145,1],[1580,176,96,0,-154,.94],
    [1645,169,92,0,-156,.94],[1695,158,86,0,-152],[1723,146,75,0,-157],
    [1730,138,67,0,-162],
  ],32);
  loft(g,'shadow',[[1718,149,77,0,-157],[1722,148,77,0,-157]],32);
  for (const [z,y] of [[1617,-249],[1670,-241]]) {
    const band = new Group();
    band.position.set(0,y,z);
    g.add(band);
    const rows = [];
    for (let i=0;i<3;i++) {
      const x = -121+37*i;
      const offset = t=>.00168*t*t;
      for (const [u,h] of [[x,0],[x+5,-3],[x+19,-5],[x+32,-3]]) {
        rows.push([u,15,4,0,offset(u)+h,.28]);
      }
      box(band,'shadow',x,offset(x)-4,0,3,2,27);
    }
    rows.push([-10,15,4,0,0,.28]);
    loft(band,'weave',rows,8).geometry.rotateY(Math.PI/2);
  }

  // Move the unit patch onto the webbing covering the breastplate stamp.
  const patch = new Group();
  patch.position.set(-64,-249,1564);
  patch.rotation.z = -.21;
  g.add(patch);
  box(patch,'shadow',0,0,0,98,7,34);
  box(patch,'rubber',0,-4,0,93,2,29);
  for (const x of [-42,42]) box(patch,'orange',x,-5,0,2,1,17);
  const letters = new Group();
  stencil(letters,'MCRN',14,0,-5.4,0);
  letters.children[0].rotation.set(Math.PI/2,0,0);
  letters.traverse(part=>{if (part.isMesh) part.material=material('steel');});
  patch.add(letters);
}

// Rise from the magazine heels to the base of the pack. Keep the lower
// edge above the moving lumbar rails even on touchdown.
function waist(g) {
  const band = new Group();
  band.position.set(0,-25,1368);
  band.rotation.x = .415;
  g.add(band);
  loft(band,'weave',[
    [-47,209,189,0,0,.78],[-42,215,197,0,0,.78],
    [42,215,197,0,0,.78],[47,209,189,0,0,.78],
  ],32);
  for (const edge of [-37,37]) {
    loft(band,'shadow',[[edge-1,216,198,0,0,.78],[edge+1,216,198,0,0,.78]],32);
  }
  loft(band,'rubber',[[-28,217,200,0,0,.78],[28,217,200,0,0,.78]],32);
  loft(band,'weave',[[-24,218,203,0,0,.78],[24,218,203,0,0,.78]],32);

  const clasp = new Group();
  clasp.position.set(0,-222,0);
  band.add(clasp);
  box(clasp,'shadow',0,17,0,99,13,62);
  box(clasp,'edge',0,12,0,88,10,54,3);
  box(clasp,'rubber',0,7,0,74,5,43);
  box(clasp,'plate',0,3,0,54,10,33,3);
  for (const side of [-1,1]) {
    box(clasp,'orange',side*29,3,0,9,9,24);
    for (const z of [-17,17]) rod(clasp,'steel',[side*39,4,z],[side*39,8,z],2,8);
    for (const [x,y,angle] of [[63,24,.15],[117,37,.43],[189,94,1.06],[218,212,1.56]]) {
      const keeper = box(clasp,'shadow',side*x,y,0,18,11,62);
      keeper.rotation.z = side*angle;
    }
  }
  for (const z of [-6,0,6]) box(clasp,'edge',0,-2,z,35,2,2);
}

export function addHarness(g) {
  bib(g);
  waist(g);
  for (const side of [-1,1]) shoulder(g,side);
}
