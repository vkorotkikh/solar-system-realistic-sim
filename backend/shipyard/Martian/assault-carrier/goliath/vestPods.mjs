import { Group, Mesh, Shape, ShapeGeometry, Vector2 } from 'three';
import { box, loft, material } from './kit.mjs';

// Sealed flash props. The paired marks on the cap are also visible from
// above the rig. All pieces are static and batch with the webbing.
function capsule(g) {
  loft(g,'edge',[
    [-53,21,21],[-49,24,24],[40,24,24],[44,21,21],
  ],16);
  loft(g,'shadow',[
    [41,22,22],[43,24,24],[54,24,24],[60,18,18],[63,18,18],[64,17,17],
  ],16);
  loft(g,'orange',[
    [46,24,24],[48,25,25],[58,25,25],[62,21,21],
  ],16);
  loft(g,'orange',[[-35,24.6,24.6],[-30,24.6,24.6]],16);
  for (const x of [-4,4]) box(g,'steel',x,0,64,4,19,.6).rotation.z = -.42;

  // Fold the flash stencil across the casing's two forward facets.
  for (const side of [-1,1]) {
    const half = new Shape([
      [0,10],[2,4],[7,7],[4,2],[10,0],[4,-2],[7,-7],[2,-4],[0,-10],
    ].map(([x,z]) => new Vector2(x*side,z)));
    const stamp = new ShapeGeometry(half).rotateX(Math.PI/2).rotateZ(side*.13);
    g.add(new Mesh(stamp.translate(0,-24.2,26),material('shadow')));
  }
}

function pocket(g,side) {
  // Rolled hem over a soft, tapered heel.
  loft(g,'weave',[
    [-66,21,20,0,2,.64],[-63,26,26,0,1,.54],[-54,28,28,0,1,.5],
    [-44,28,27,0,0,.55],[-39,26,26,0,0,.7],
  ],12);
  loft(g,'shadow',[[-44,28.5,28,0,0,.55],[-41,28,27.5,0,0,.6]],12);

  // A bias-cut band cinches the casing into the pad. Keep the folded
  // tab and its bar tacks on the same sloping plane as the band.
  const strap = new Group();
  strap.rotation.y = -side*.16;
  g.add(strap);
  loft(strap,'weave',[
    [-12,26,26],[-10,28,28,0,0,.61],[0,27,27,0,0,.6],
    [10,28,28,0,0,.61],[12,26,26],
  ],12);
  for (const z of [-9,9]) {
    loft(strap,'shadow',[[z-1,28.5,28.5,0,0,.6],[z+1,28.5,28.5,0,0,.6]],12);
  }
  box(strap,'shadow',0,-28,0,13,4,26,1.8);
  for (const z of [-7,7]) box(strap,'edge',0,-30,z,9,.7,1.2);
}

export function addVestPods(g) {
  for (const side of [-1,1]) {
    // Local patterns in mm. The backing follows the abdomen beneath the
    // belt while the pocket turns out to clear the adjacent magazine.
    const pad = new Group();
    if (side>0) pad.position.set(.16,-.184,1.413);
    else pad.position.set(-.201,-.16,1.413);
    pad.scale.setScalar(.001);
    g.add(pad);
    loft(pad,'weave',[
      [-68,15,15,-12*side,35,.6],[-56,22,30,-12*side,34,.5],
      [7,24,36,-12*side,32,.49],[37,22,35,-12*side,30,.6],
      [47,15,25,-12*side,26,.7],
    ],12);
    const pod = new Group();
    pod.rotation.set(.11,0,side*.52,'ZXY');
    pad.add(pod);
    capsule(pod);
    pocket(pod,side);
  }
}
