import { Group, Mesh, Shape, ShapeGeometry, Vector2 } from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { box, loft, material } from './kit.mjs';

// The receiver, open vest clips and supporting glove share this palm origin.
// Author in millimetres like the rifle and bake once before making copies.
export function makeMagazine() {
  const g = new Group();
  g.name = 'Rifle magazine';
  loft(g,'shadow',[
    [-62,18,26,0,0,.34],[-50,19.5,28.5,0,0,.34],[64,19.5,28.5,0,0,.34],
    [74,18.5,27,0,0,.38],[108,18.5,27,0,0,.38],
  ],16);
  loft(g,'edge',[
    [102,19,28,0,0,.35],[104,21,29.5,0,0,.35],
    [108,21,29.5,0,0,.35],[110,19,27,0,0,.42],
  ],16);
  // Twin feed lips frame the dark follower. A recessed witness strip
  // on the back remains visible over the glove through the draw.
  box(g,'rubber',0,0,110,24,42,5.6,2.5);
  for (const side of [-1,1]) {
    box(g,'edge',10*side,0,111.4,3,36,4.8);
    box(g,'plate',5*side,0,112.8,3,31,1);
  }
  box(g,'rubber',0,28.5,5,11,2,94);
  box(g,'orange',0,29.6,42,6,1,12);
  box(g,'edge',0,29.6,31,6,1,2);

  // Raked grip ribs sit proud of the two broad ceramic panels.
  for (const side of [-1,1]) {
    box(g,'plate',19.2*side,0,6,5,42,107,2.3);
    for (let i=0;i<6;i++) {
      const end = 18-Math.abs(i-2.5);
      const rib = loft(g,'rubber',[[-end,1.9,3],[end,1.9,3]],8);
      rib.position.set(21.5*side,0,-34+16*i);
      rib.rotation.x = .24-Math.PI/2;
    }
    box(g,'rubber',9*side,28,6,3,2.5,100);
    box(g,'orange',19*side,0,93,2,31,4);
    box(g,'rubber',0,27*side,88,24,2,14);
    box(g,'plate',0,28*side,88,18,1.5,9);
  }

  // The narrow face looks out through the vest. Twin chevrons and a
  // raised spine keep the orientation readable when viewed edge-on.
  box(g,'plate',0,-28.5,6,23,3,107,1.4);
  const chevron = new ShapeGeometry(new Shape([
    [-9,-4],[0,0],[9,-4],[9,0],[0,4],[-9,0],
  ].map(([x,z]) => new Vector2(x,z)))).rotateX(Math.PI/2);
  for (const z of [34,44]) {
    const mark = new Mesh(chevron,material('orange'));
    mark.position.set(0,-30.2,z);
    g.add(mark);
  }
  for (const x of [-6,0,6]) box(g,'shadow',x,-30,-8,3,1.8,63);

  // A thin red gasket separates the body from the flared rubber boot.
  loft(g,'orange',[
    [-61,22,31,0,0,.35],[-56,22,31,0,0,.35],[-53,19,28,0,0,.35],
  ],16);
  loft(g,'rubber',[
    [-75.8,20,29,0,0,.38],[-72,23.8,32.5,0,0,.35],
    [-62,23.8,32.5,0,0,.35],[-59,22,31,0,0,.35],
  ],16);
  // All three witness lights share one batch so the spent copy can hide it.
  for (const s of [-1,1]) {
    box(g,'plate',0,32.4,-67+3.5*s,29,3,2);
    box(g,'plate',13.5*s,32.4,-67,2,3,5);
  }
  for (const x of [-8,0,8]) box(g,'light',x,32.4,-67,5,1.5,3);

  batch(g);
  for (const part of g.children) {
    part.geometry.scale(.001,.001,.001);
    part.material = part.material.clone();
    if (part.material.name===material('orange').name) part.material.color.setHex(0xb13b2b);
  }
  return g;
}
