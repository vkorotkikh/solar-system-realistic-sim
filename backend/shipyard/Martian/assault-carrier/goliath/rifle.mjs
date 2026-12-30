import { Group, MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import { batch } from '../../battlecruiser-precursor/model.mjs';
import { box, material, rod } from './kit.mjs';
import { boltTravel, rifleReload } from './reload.mjs';
import { finishRifle } from './rifleFinish.mjs';
import { makeMagazine } from './rifleMagazine.mjs';
import { addHologram, buildOptic } from './rifleOptic.mjs';
import { buildShell, muzzleTip } from './rifleShell.mjs';
import { rifleSlots } from './vestSlots.mjs';

const pocket = new Vector3(), inverse = new Quaternion(), orientation = new Quaternion();
const offset = new Vector3(), releaseOffset = new Vector3(.033,-.125,.018);

// Express the vest clip and its outward draw axis in the moving stock frame.
function clipFrame(rifle) {
  const slot = rifleSlots[rifle.userData.rifleSlot] ?? rifleSlots[0];
  inverse.copy(rifle.quaternion).invert();
  pocket.subVectors(slot.position,rifle.position).applyQuaternion(inverse);
  orientation.multiplyQuaternions(inverse,slot.quaternion);
}

// The visor has arms but no chest. Bring just the selected spare up from
// below the frame, sharing the gun's buffers. Meet the posed glove exactly
// as the suit transfers the real spare from the carrier to the rifle.
export function createDrawPreview(gun,rifle) {
  const spare = gun.getObjectByName('Rifle magazine').clone();
  const spent = gun.getObjectByName('Spent magazine');
  spare.name = 'Visor spare';
  spare.visible = false;
  gun.add(spare);
  const basis = new Quaternion().setFromRotationMatrix(gun.matrix);
  const {swap,insert,dropEnd} = rifleReload;
  return reload => {
    spare.visible = reload>.30 && reload<insert;
    if (reload<=.30 || reload>=dropEnd) return;
    inverse.multiplyQuaternions(gun.parent.quaternion,basis).invert();
    const down = offset.set(0,-1,0).applyQuaternion(inverse);
    if (spare.visible) {
      clipFrame(rifle);
      const rise = MathUtils.smoothstep(reload,.30,.475);
      spare.position.copy(pocket).addScaledVector(down,1-rise);
      spare.quaternion.copy(orientation);
    }
    // Compensate for the visor pulling back from the stock. Only the
    // detached case moves faster, leaving even a wide visor below frame.
    if (reload>swap && spent.visible) {
      const t = 2*(reload-swap);
      spent.position.addScaledVector(down,12*t*t);
    }
  };
}

// The magazine origin is the centre of the support palm. Compute the
// entire path from the drill clock, including after switching weapons.
export function animateReload(rifle,reload=0,rifleSlot=0,kick=0) {
  if (!Number.isFinite(reload)) reload = 0;
  const {release,swap,insert,dropEnd,seat} = rifleReload;
  const ease = (a,b) => MathUtils.smoothstep(reload,a,b);
  const magazine = rifle.getObjectByName('Rifle magazine');
  const spent = rifle.getObjectByName('Spent magazine');
  const slide = rifle.getObjectByName('Rifle slide');
  const out = ease(release,.335)-ease(.605,seat);
  magazine.position.set(0,.124,-.036-.184*out);
  magazine.quaternion.identity();
  rifle.userData.rifleSlot = rifleSlot;
  magazine.visible = reload<release || reload>=insert;
  spent.visible = reload>=release && reload<dropEnd;
  if (reload>.30 && reload<dropEnd) {
    // Start the turn as the feed lips clear the well. Overlap the draw
    // and alignment arcs so the palm carries through each change of axis.
    clipFrame(rifle);
    const approach = ease(.30,swap)-ease(.535,.635);
    const reach = ease(swap,insert);
    const draw = ease(insert,.56);
    const target = offset.set(0,-.14*draw,0).addScaledVector(releaseOffset,1-reach)
      .applyQuaternion(orientation).add(pocket);
    magazine.position.lerp(target,approach);
    magazine.quaternion.slerp(orientation,approach);
    if (reload>=swap && spent.visible) {
      // The empty has left the fingers. Cast it down and forward, clear
      // of the incoming box, with a little end-over-end rotation.
      const t = 2*(reload-swap);
      spent.position.copy(releaseOffset).applyQuaternion(orientation).add(pocket)
        .add(offset.set(0,-.72*t,-(.72+4.9*t)*t).applyQuaternion(inverse));
      spent.quaternion.copy(orientation);
      spent.rotateX(3.6*t);
      // Recycle at the boots, sooner on one knee. Keep this in suit
      // coordinates so raised decks and a rolling torso need no world query.
      const chest = rifle.parent;
      if (chest) {
        offset.copy(spent.position).applyQuaternion(rifle.quaternion).add(rifle.position)
          .applyQuaternion(chest.quaternion);
        spent.visible = chest.position.z+offset.z>.105;
      }
    }
  }
  if (reload<swap || reload>=dropEnd) {
    spent.position.copy(magazine.position);
    spent.quaternion.copy(magazine.quaternion);
  }
  slide.position.y = .065*boltTravel(reload,kick);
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
  finishRifle(g,slide);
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
