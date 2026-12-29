import { Group } from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { box, loft, rod } from './kit.mjs';
import { makeMagazine } from './rifleMagazine.mjs';
import { hipZ } from './step.mjs';
import { addVestPods } from './vestPods.mjs';
import { rifleSlots, rifleSpareCount } from './vestSlots.mjs';

// Broad belts turn back around the ribs, tying the lower clips into the
// outboard pockets. Sweep a flattened woven section along X, in mm.
function harness(g) {
  const band = (z,h,depth,finish) => {
    const stations = [
      [0,0,0],[40,3,0],[77,13,3],[112,25,9],[136,46,16],[157,74,25],
    ];
    const path = stations.slice(1).reverse().map(([x,y,dz])=>[-x,y,dz]).concat(stations);
    // The fourth clip shifts the pocket on the trigger side around the rib.
    path.unshift([-186,95,28]);
    const rows = path.map(([x,y,dz])=>[x,h,7,-z-dz,y-depth,.35]);
    loft(g,finish,rows,12).geometry.rotateY(Math.PI/2);
  };
  band(1360,24,201,'weave');
  band(1456,28,212,'weave');
  band(1476,3,214,'shadow');

  // Back the upper pair with a shorter band that turns into the left riser.
  loft(g,'weave',[
    [-4,23,7,-1628,-243,.35],[40,23,7,-1628,-241,.35],
    [83,23,7,-1628,-231,.35],[124,23,7,-1628,-217,.35],
  ],12).geometry.rotateY(Math.PI/2);

  // Two short risers attach to the diagonal breastplate seams. The inset
  // tongue and a pair of folded hems show the return through each buckle.
  for (const s of [-1,1]) {
    const strap = new Group();
    strap.position.set(s*119,-216,1576);
    strap.rotation.z = s*.48;
    g.add(strap);
    const rows = [
      [-122,-15,15],[-68,-13,9],[-33,-7,2],[0,0,0],[45,10,0],[64,14,3],
    ];
    loft(strap,'weave',rows.map(([z,x,y])=>[z,15,6,s*x,y,.32]),12);
    for (const offset of [-11,11]) {
      loft(strap,'shadow',rows.map(([z,x,y])=>[z,1.4,1.4,s*x+offset,y-5.4]),6);
    }
    const buckle = new Group();
    buckle.position.set(s*7,-5,33);
    buckle.rotation.y = s*.21;
    strap.add(buckle);
    box(buckle,'shadow',0,0,0,36,10,38,3);
    box(buckle,'edge',0,-4,0,33,5,32,2);
    box(buckle,'rubber',0,-6,0,26,4,24,1.5);
    box(buckle,'weave',0,-8,-2,22,3,19);
    for (const z of [-7,4]) box(buckle,'copper',0,-9.5,z,15,1,1.5);
  }
}

// The open front lets the support hand pull each magazine straight out.
// Recess the middle of both cheeks so the glove can close around the case.
function clip(g) {
  box(g,'weave',0,44,5,60,17,178,5);
  box(g,'shadow',0,35,7,53,6,163,2.5);
  for (const x of [-14,14]) {
    box(g,'rubber',x,32,9,6,3,72);
    box(g,'plate',x,30,9,3,2,65);
  }
  for (const z of [-49,65]) {
    box(g,'rubber',0,31,z,45,6,29,2);
    for (const x of [-14,14]) rod(g,'edge',[x,27,z],[x,30,z],3,8);
  }
  for (const side of [-1,1]) {
    const jaw = (z,length,front) => {
      const rows = [[z,5],[z+5,0],[z+length-5,0],[z+length,5]];
      loft(g,'shadow',rows.map(([h,d])=>[h,3.2,(40-front)/2-d,side*27,(40+front)/2+d,.32]),8);
      box(g,'edge',side*27,front,z+length/2,5,3,length-11);
      for (const y of [front+9,26]) {
        const h = z+length/2;
        rod(g,'edge',[side*29,y,h],[side*31,y,h],3.4,8);
        rod(g,'rubber',[side*29,y,h],[side*31.3,y,h],1.8,6);
      }
    };
    jaw(-76,20,-26);
    jaw(65,25,-17);
  }
  loft(g,'plate',[
    [-85,24,25,0,4,.35],[-82,30,35,0,4,.32],[-76,30,35,0,4,.32],
  ],12);
  box(g,'rubber',0,-30,-79,36,4,5);
}

export function addVest(chest,detail,live,resources) {
  if (detail!=='hero') return;
  const vest = new Group();
  vest.name = 'Chest rig';
  const backing = new Group();
  backing.position.z = -hipZ;
  vest.add(backing);
  addVestPods(backing);
  const straps = new Group();
  straps.scale.setScalar(.001);
  backing.add(straps);
  harness(straps);

  const magazine = makeMagazine(), holder = new Group();
  holder.scale.setScalar(.001);
  clip(holder);
  const spares = rifleSlots.map(({position,quaternion},i) => {
    const cradle = i ? holder.clone() : holder;
    cradle.position.copy(position);
    cradle.quaternion.copy(quaternion);
    vest.add(cradle);

    const spare = i ? magazine.clone() : magazine;
    spare.name = 'Rifle spare '+(i+1);
    spare.position.copy(position);
    spare.quaternion.copy(quaternion);
    return spare;
  });

  // The range and motion study draw each spare independently. Other
  // hero suits bake the loaded clips into the carrier.
  if (!live) vest.add(...spares);
  batch(vest);
  for (const part of vest.children) part.material = part.material.clone();
  if (live) vest.add(...spares);
  vest.traverse(part => {
    if (part.isMesh) resources.add(part.geometry).add(part.material);
  });
  chest.add(vest);

  if (live) return (remaining=rifleSpareCount) => {
    for (let i=0; i<spares.length; i++) spares[i].visible = i>=rifleSpareCount-remaining;
  };
}
