import { Group, MathUtils, Vector3 } from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { box, loft, rod } from './kit.mjs';
import { rifleReload } from './reload.mjs';
import { makeMagazine } from './rifleMagazine.mjs';
import { hipZ } from './step.mjs';
import { addHarness } from './vestHarness.mjs';
import { addVestPods } from './vestPods.mjs';
import { rifleSlots, rifleSpareCount } from './vestSlots.mjs';

// The cheek gussets hold the heel while the glove closes on the upper case.
function clip(g) {
  box(g,'weave',0,44,5,60,17,178);
  box(g,'shadow',0,35,7,53,6,163);
  for (const x of [-14,14]) {
    box(g,'rubber',x,32,9,6,3,72);
    box(g,'plate',x,30,9,3,2,65);
  }
  for (const z of [-49,65]) {
    box(g,'rubber',0,31,z,45,6,29);
    for (const x of [-14,14]) rod(g,'edge',[x,27,z],[x,30,z],3,6);
  }
  for (const side of [-1,1]) {
    const x = side*27;
    loft(g,'weave',[
      [-81,2.6,34,x,1,.26],[-74,3,39,x,1,.26],[-17,3,39,x,1,.26],[-6,2.6,38,x,1,.26],
    ],8);
    box(g,'shadow',x,-36,-41,5,5,66);
    loft(g,'shadow',[
      [65,3,24,x,11,.32],[70,3,29,x,11,.32],[85,3,29,x,11,.32],[90,3,24,x,11,.32],
    ],8);
    box(g,'edge',x,-17,77,5,3,14);
    for (const y of [-8,26]) {
      rod(g,'edge',[side*29,y,77],[side*31,y,77],3.4,6);
      rod(g,'rubber',[side*29,y,77],[side*31.3,y,77],1.8,4);
    }
  }
  loft(g,'plate',[
    [-85,24,25,0,4,.35],[-82,30,35,0,4,.32],[-76,30,35,0,4,.32],
  ],12);
  box(g,'rubber',0,-34,-80,59,9,8);
}

// The rolled lip dips at the centre for the thumb. Keep both insertion
// marks above the hem and the flexible face clear of the case ridges.
function retainer(front) {
  const panel = loft(front,'weave',[
    [-82,26,3,0,-36,.27],[-77,30,4,0,-37,.27],[-65,30,4,0,-37,.27],
    [-61,29,3,0,-37,.27],[-21,30,5,0,-38,.27],[-15,29,3,0,-37,.27],
    [-12,30,5,0,-38,.27],[-7,30,5,0,-38,.27],[-4,28,3,0,-37,.27],
  ],12);
  const p = panel.geometry.attributes.position;
  for (let i=0;i<p.count;i++) {
    const z = p.getZ(i);
    p.setZ(i,z-5*(1-Math.abs(p.getX(i))/30)*MathUtils.smoothstep(z,-45,-20));
  }
  panel.geometry.computeVertexNormals();
  panel.scale.setScalar(.001);
  return panel;
}

// The fabric rolls down to the heel as the hand approaches. Each pocket
// has one independent fold in a single draw, including on empty carriers.
function foldingPanels(front) {
  batch(front);
  const [panel] = front.children;
  const {geometry} = panel;
  const base = geometry.attributes.position;
  const count = base.count/rifleSpareCount;
  geometry.morphAttributes.position = rifleSlots.map(({position,quaternion},slot)=>{
    const up = new Vector3(0,0,1).applyQuaternion(quaternion);
    const heel = position.dot(up)-.082;
    const target = base.clone(), p = new Vector3();
    for (let i=slot*count;i<(slot+1)*count;i++) {
      p.fromBufferAttribute(base,i);
      p.addScaledVector(up,.95*(heel-p.dot(up)));
      target.setXYZ(i,p.x,p.y,p.z);
    }
    return target;
  });
  panel.updateMorphTargets();
  return panel;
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
  addHarness(straps);

  const magazine = makeMagazine(), holder = new Group();
  holder.scale.setScalar(.001);
  clip(holder);
  const front = new Group();
  front.name = 'Magazine retainers';
  const fabric = retainer(front);
  const spares = rifleSlots.map(({position,quaternion},i) => {
    const cradle = i ? holder.clone() : holder;
    cradle.position.copy(position);
    cradle.quaternion.copy(quaternion);
    vest.add(cradle);

    const panel = i ? fabric.clone() : fabric;
    panel.position.copy(position);
    panel.quaternion.copy(quaternion);
    if (i) front.add(panel);

    const spare = i ? magazine.clone() : magazine;
    spare.name = 'Rifle spare '+(i+1);
    spare.position.copy(position);
    spare.quaternion.copy(quaternion);
    return spare;
  });

  // The range and motion study draw each spare independently. Other
  // hero suits bake the loaded clips into the carrier.
  if (!live) vest.add(front,...spares);
  batch(vest);
  const panels = live && foldingPanels(front);
  if (live) vest.add(panels);
  for (const part of vest.children) {
    part.material = part.material.clone();
    if (part.material.name==='Goliath weave') part.material.color.setHex(0x52544f);
  }
  if (live) vest.add(...spares);
  vest.traverse(part => {
    if (part.isMesh) resources.add(part.geometry).add(part.material);
  });
  chest.add(vest);

  if (live) return (remaining=rifleSpareCount,reload=0,slot=0) => {
    const draw = MathUtils.smoothstep(reload,rifleReload.swap,rifleReload.insert);
    for (let i=0; i<spares.length; i++) {
      spares[i].visible = i>=rifleSpareCount-remaining;
      panels.morphTargetInfluences[i] = !spares[i].visible ? 1 : i===slot ? draw : 0;
    }
  };
}
