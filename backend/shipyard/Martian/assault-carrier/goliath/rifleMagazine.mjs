import {
  BufferGeometry, Float32BufferAttribute, Group, Mesh, PlaneGeometry, Shape, ShapeGeometry, Vector2,
} from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { box, loft, material } from './kit.mjs';

// Millimetres about the support palm. Carry the diagonal of the Donnager
// prop's red brace on the removable case, leaving the heel free to drop.
function sidePanel(g,side) {
  // Trace the outer wall, rolled rim and return into a recessed field.
  const ring = (x,d) => [
    [-23+d,-46+d],[-17+d,-52+d],[2-d,-52+d],[23-d,39],
    [23-d,63-d],[17-d,69-d],[-17+d,69-d],[-23+d,63-d],
  ].map(([y,z]) => [side*x,y,z]);
  const positions = [];
  function triangle(a,b,c) {
    if (side===1) positions.push(...a,...b,...c);
    else positions.push(...a,...c,...b);
  }
  let outer = ring(16,0);
  for (const inner of [ring(22,0),ring(23.4,1.4),ring(23.4,4.2),ring(21.2,6)]) {
    for (let i=0;i<inner.length;i++) {
      const j = (i+1)%inner.length;
      triangle(outer[i],outer[j],inner[j]);
      triangle(outer[i],inner[j],inner[i]);
    }
    outer = inner;
  }
  for (let i=1;i<outer.length-1;i++) triangle(outer[0],outer[i],outer[i+1]);
  const panel = new BufferGeometry();
  panel.setAttribute('position',new Float32BufferAttribute(positions,3));
  panel.computeVertexNormals();
  g.add(new Mesh(panel,material('orange')));

  // The bare substrate peeks through along the two leading edges.
  const mark = (x,points) => {
    const geo = flatMark(points);
    geo.rotateZ(side*Math.PI/2).translate(side*x,0,0);
    g.add(new Mesh(geo,material('edge')));
  };
  for (const [start,length] of [[-44,19],[-21,5],[14,11],[28,3],[50,8]]) {
    mark(23.52,[[0,0],[1.5,.21],[.5,.24],[1.1,.38],[.4,.78],[.7,.83],[0,1]]
      .map(([u,v]) => [side*(-21.55+u),start+length*v]));
  }
  for (const [start,length] of [[-47,8],[-38,13],[-18,3],[24,4]]) {
    mark(23.52,[[0,0],[1.5,.32],[.65,.42],[1.8,.66],[.9,.74],[0,1]]
      .map(([u,v]) => [side*((start+length*v+52)*21/91-u),start+length*v]));
  }

  // A split stencil reads 50 from either side, even on an empty case.
  mark(21.36,[[-1,51],[-10,51],[-10,43],[-4,43],[-4,40],[-10,40],
    [-10,37],[-3,37],[-1,39],[-1,44],[-3,46],[-7,46],[-7,48],[-1,48]]);
  for (const s of [-1,1]) {
    mark(21.36,[[.6,51],[3,51],[5,49],[5,39],[3,37],[.6,37],[.6,40],[2,40],[2,48],[.6,48]]
      .map(([y,z]) => [5.7+s*y,z]));
  }
  // Tactile serrations follow the taper on the exposed trailing corner.
  for (let i=0;i<5;i++) {
    const length = 14-i*2;
    box(g,'rubber',19.4*side,22-length/2,-43+9*i,4,length,4).rotation.x = -.2;
  }
}

function flatMark(points) {
  const outline = new Shape(points.map(([u,v]) => new Vector2(u,v)));
  return new ShapeGeometry(outline).rotateX(Math.PI/2);
}

function throat(g) {
  // A narrow catch and a turned steel lip are exposed on the draw.
  loft(g,'plate',[
    [100,18.7,27.4,0,0,.38],[102,20.5,29,0,0,.33],
    [106,20.5,29,0,0,.33],[108,18,26,0,0,.36],
  ],16);
  box(g,'rubber',0,0,108,27,43,3);
  for (const s of [-1,1]) {
    box(g,'rubber',s*18,0,87,3.8,26,11);
    box(g,'plate',s*19,0,85,2.5,22,4);
    box(g,'orange',s*18,0,96,2.2,33,2.5);
    box(g,'shadow',s*4,0,109,3.4,32,2.2);
    loft(g,'plate',[
      [107,4,19,s*12,1,.32],[111,3.6,18,s*12,1,.32],
      [113.8,2.4,16,s*10,2,.32],
    ],8);
  }
}

function grip(g) {
  // Face the insertion chevrons out of the open vest clips.
  for (const side of [-1,1]) {
    loft(g,'plate',[
      [-50,9,2,0,side*28,.35],[-46,12,3,0,side*28,.35],
      [55,12,3,0,side*28,.35],[59,9,2,0,side*28,.35],
    ],8);
  }
  const chevron = flatMark([[-9,-4],[0,0],[9,-4],[9,0],[0,4],[-9,0]]);
  for (const z of [34,44]) {
    const mark = new Mesh(chevron,material('orange'));
    mark.position.set(0,-31.2,z);
    g.add(mark);
  }
  for (let i=0;i<7;i++) box(g,'rubber',0,-30.7,-38+i*9,16,2.5,4);
  // A graduated witness strip faces the operator above the closing glove.
  box(g,'rubber',0,30.7,5,10,1.4,91);
  box(g,'orange',0,31.5,40,5.4,.9,12);
  for (let i=0;i<9;i++) {
    const tick = new PlaneGeometry(i%4 ? 2.5 : 5.2,1.3);
    tick.rotateX(-Math.PI/2).translate(-2,31.6,28-8*i);
    g.add(new Mesh(tick,material('edge')));
  }
}

function floorPlate(g) {
  loft(g,'orange',[
    [-61,22,31,0,0,.35],[-56,22,31,0,0,.35],[-54,19,28,0,0,.35],
  ],12);
  loft(g,'rubber',[
    [-74,20,29,0,0,.38],[-71,23.8,32.5,0,0,.35],
    [-62,23.8,32.5,0,0,.35],[-59,22,31,0,0,.35],
  ],16);
  for (const x of [-11,0,11]) box(g,'shadow',x,0,-74,7,42,3.6);
  // One material batch lets the spent clone turn off all three lamps.
  for (const s of [-1,1]) {
    box(g,'plate',0,32.4,-67+3.5*s,29,3,2);
    box(g,'plate',13.5*s,32.4,-67,2,3,5);
  }
  for (const x of [-8,0,8]) box(g,'light',x,32.4,-67,5,1.5,3);
}

const finishes = {
  'Goliath plate': [0x50545a,.37,.59],
  'Goliath edge': [0xc0bbb1,.43,.29],
  'Goliath shadow': [0x26272b,.56,.18],
  'Goliath rubber': [0x16171a,.74,.03],
  'Goliath orange': [0xb63b2c,.46,.26],
};

export function makeMagazine() {
  const g = new Group();
  g.name = 'Rifle magazine';
  loft(g,'shadow',[
    [-62,18,26,0,0,.34],[-50,19.5,28.5,0,0,.34],[64,19.5,28.5,0,0,.34],
    [74,18.5,27,0,0,.38],[103,18.5,27,0,0,.38],
  ],16);
  for (const side of [-1,1]) sidePanel(g,side);
  throat(g);
  grip(g);
  floorPlate(g);

  batch(g);
  for (const part of g.children) {
    part.geometry.scale(.001,.001,.001);
    part.material = part.material.clone();
    const finish = finishes[part.material.name];
    if (finish) {
      const [color,roughness,metalness] = finish;
      part.material.setValues({color,roughness,metalness});
    }
  }
  return g;
}
