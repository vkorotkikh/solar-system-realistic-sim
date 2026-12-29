import { Group, MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { box, material, rod } from './kit.mjs';
import { rifleReload } from './reload.mjs';
import { makeMagazine } from './rifleMagazine.mjs';
import { addHologram, buildOptic } from './rifleOptic.mjs';
import { buildShell, muzzleTip } from './rifleShell.mjs';
import { rifleSlots } from './vestSlots.mjs';

const pocket = new Vector3(), inverse = new Quaternion(), orientation = new Quaternion();

// The magazine origin is the centre of the support palm. Compute the
// entire path from the drill clock, including after switching weapons.
export function animateReload(rifle,reload=0,rifleSlot=0,kick=0) {
  if (!Number.isFinite(reload)) reload = 0;
  const {release,swap,insert,seat,chamber} = rifleReload;
  const ease = (a,b) => MathUtils.smoothstep(reload,a,b);
  const magazine = rifle.getObjectByName('Rifle magazine');
  const spent = rifle.getObjectByName('Spent magazine');
  const slide = rifle.getObjectByName('Rifle slide');
  const out = ease(release,.32)-ease(.62,seat);
  magazine.position.set(0,.124,-.036-.184*out);
  magazine.quaternion.identity();
  if (reload>.32 && reload<.62) {
    // Pull straight out of the stock before rotating to the chest frame.
    // The empty leaves the glove in front of the clip. The fresh box and
    // the glove coincide with the visible spare at exactly the draw frame.
    const slot = rifleSlots[rifleSlot] ?? rifleSlots[0];
    const approach = ease(.32,swap)-ease(.55,.62);
    const draw = ease(swap,insert)-ease(insert,.55);
    inverse.copy(rifle.quaternion).invert();
    pocket.set(0,-.14*(1-draw),0).applyQuaternion(slot.quaternion)
      .add(slot.position).sub(rifle.position).applyQuaternion(inverse);
    magazine.position.lerp(pocket,approach);
    magazine.quaternion.slerp(orientation.multiplyQuaternions(inverse,slot.quaternion),approach);
  }
  spent.position.copy(magazine.position);
  spent.quaternion.copy(magazine.quaternion);
  spent.visible = reload>=release && reload<swap;
  magazine.visible = reload<release || reload>=insert;
  // At ten shots a second the bolt must return before the next round.
  // Reuse the range's decaying shot impulse, including paused frames.
  const fire = Number.isFinite(kick) ? MathUtils.smoothstep(kick,.24,.78) : 0;
  const pull = ease(seat,(seat+chamber)/2)-ease((seat+chamber)/2,chamber);
  slide.position.y = .065 * (reload>0 ? pull : fire);
}

export function makeRifle() {
  const g = new Group(), slide = new Group();
  g.name = 'MCRN rifle';
  slide.name = 'Rifle slide';
  buildShell(g,slide);
  buildOptic(g);
  const finishes = new Map();
  for (const group of [g,slide]) {
    batch(group);
    for (const part of group.children) {
      part.geometry.scale(.001,.001,.001);
      if (!finishes.has(part.material)) finishes.set(part.material,part.material.clone());
      part.material = finishes.get(part.material);
      if (part.material.name==='Goliath orange') part.material.color.setHex(0xb13b2b);
    }
  }
  addHologram(g);
  const magazine = makeMagazine();
  const spent = magazine.clone();
  spent.name = 'Spent magazine';
  for (const part of spent.children) {
    if (part.material.name===material('light').name) part.visible = false;
  }
  const muzzle = new Object3D();
  muzzle.name = 'Rifle muzzle';
  muzzle.position.fromArray(muzzleTip).multiplyScalar(.001);
  g.add(magazine,spent,slide,muzzle);
  animateReload(g);
  return g;
}

// The upper pack carries the rifle muzzle-down beside the launcher. The
// cradle is fixed to the pack. Only one set of the shared meshes is drawn.
export function attachRifle(chest,rifle) {
  const cradle = new Group();
  cradle.name = 'Rifle cradle';
  for (const z of [1.71,1.924]) {
    box(cradle,'shadow',-.115,.204,z,.093,.080,.062,.008);
    box(cradle,'plate',-.131,.238,z,.139,.036,.049,.005);
    box(cradle,'rubber',-.134,.257,z,.127,.009,.038,.003);
    for (const x of [-.192,-.077]) {
      box(cradle,'orange',x,.26,z,.012,.015,.026,.003);
      rod(cradle,'steel',[x,.267,z],[x,.269,z],.004,6);
    }
  }
  batch(cradle);
  for (const part of cradle.children) part.material = part.material.clone();
  const parked = new Group();
  parked.name = 'Docked rifle';
  // Orient local +Y up and the optic outboard. The optic and the empty
  // glove clearance sit either side of the raised spine of the pack.
  parked.rotation.set(Math.PI/2,0,-Math.PI/2,'ZXY');
  parked.position.set(-.077,.287,1.96-chest.position.z);
  for (const part of rifle.children) {
    if (!part.visible || part.name==='Rifle reticle' || part.name==='Rifle muzzle') continue;
    const copy = part.clone();
    copy.name = 'Docked ' + part.name;
    parked.add(copy);
  }
  for (const part of cradle.children) part.position.z -= chest.position.z;
  cradle.add(parked);
  chest.add(rifle,cradle);
  return cradle;
}
