import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { poseGlove } from './glove.mjs';
import { handlingAt, rifleReload } from './reload.mjs';
import { animateReload } from './rifle.mjs';

const changeGrip = new Vector3(.015,-.60,.635);
const changeAngle = new Quaternion().setFromEuler(new Euler(.04,-.52,.30,'ZXY'));
const x = new Vector3(1,0,0), z = new Vector3(0,0,1);
const forward = new Vector3(0,-1,0);
const support = new Vector3(0,-.34,0);
const grip = new Quaternion().setFromAxisAngle(x,-Math.PI/2);
const level = new Quaternion(), aim = new Quaternion(), turn = new Quaternion(), glove = new Quaternion();
const reach = new Vector3(), elbow = new Vector3(), bone = new Vector3();

function hold({side,upper,forearm,hand}, rifle, pitch, handling, reload) {
  // In the rifle frame the fingers close around two vertical grips.
  // Subtract the offset from the wrist to the curled palm in glove.mjs.
  const trigger = side < 0;
  glove.setFromAxisAngle(z,trigger ? .44 : -.75-.25*handling).multiply(grip);
  const magazine = trigger ? null : rifle.getObjectByName('Rifle magazine');
  if (magazine) glove.premultiply(magazine.quaternion);
  reach.set(-side*.042,-.032,-.093).applyQuaternion(glove).negate();
  if (magazine) {
    // Arc outside the grips in both directions. Once the hand closes
    // the wrist and palm follow every translation and roll of the box.
    const clear = 4*handling*(1-handling);
    // Relax the fingers on the free swings, closing again exactly on
    // each grip and when the replacement leaves its clip.
    const draw = MathUtils.smoothstep(reload,rifleReload.swap,rifleReload.insert);
    poseGlove(hand,.52*clear+1.6*draw*(1-draw));
    reach.add(bone.copy(support).lerp(magazine.position,handling));
    reach.x += .145*clear;
    reach.z -= .104*clear;
  }
  reach.applyQuaternion(rifle.quaternion).add(rifle.position).sub(upper.position);
  glove.premultiply(rifle.quaternion);

  // Intersect the shoulder and wrist spheres. Keep the trigger elbow
  // outboard so the bracer clears the magazine at the back of the stock.
  const a = forearm.position.length(), b = hand.position.length();
  const d = Math.min(reach.length(),a+b);
  const along = (a*a-b*b+d*d)/(2*d);
  const radius = Math.sqrt(Math.max(0,a*a-along*along));
  reach.normalize();
  if (trigger) elbow.set(-1.55+.32*Math.max(0,pitch),-.2,-1);
  else elbow.set(.77+1.23*handling,-.2,-1+.3*handling);
  elbow.applyQuaternion(aim);
  elbow.addScaledVector(reach,-elbow.dot(reach)).setLength(radius).addScaledVector(reach,along);
  upper.quaternion.setFromUnitVectors(bone.copy(forearm.position).normalize(),elbow.normalize());

  // Express the elbow-to-wrist direction in the glove frame. Choose
  // the smallest wrist bend and let the forearm supply the twist.
  reach.multiplyScalar(d).addScaledVector(elbow,-a).normalize().applyQuaternion(turn.copy(glove).invert());
  hand.quaternion.setFromUnitVectors(reach,bone.copy(hand.position).normalize());
  // Roll the cannon clear of the knuckles around the forearm axis.
  // The counter-rotation below keeps the glove planted on the trigger.
  if (trigger) hand.quaternion.premultiply(turn.setFromAxisAngle(bone,Math.max(0,-pitch)+.92*handling));
  forearm.quaternion.copy(upper.quaternion).invert().multiply(glove).multiply(turn.copy(hand.quaternion).invert());
}

export function aimWeapon({chest,limbs,rifle,weapon,kick=0,pitch=0,time=0,reload=0,rifleSlot=0}) {
  rifle.visible = weapon === 'rifle';
  const parked = chest.getObjectByName('Docked rifle');
  parked.visible = !rifle.visible;
  if (parked.visible) {
    // Keep the well empty if the weapon switch suspended a magazine change.
    parked.getObjectByName('Docked Rifle magazine').visible =
      reload<rifleReload.release || reload>=rifleReload.seat;
  }
  if (!rifle.visible && weapon !== 'wrist') return;
  // Counter the gait's lean, roll and twist so the bore follows the sight.
  level.copy(chest.quaternion).invert();
  const handling = rifle.visible ? handlingAt(reload) : 0;
  pitch += (-.05-pitch)*handling;
  // The stock unloads first. Ease the muzzle back onto the sight line
  // over the remainder of the range's time-based recoil envelope.
  const rise = rifle.visible ? kick*(2-kick) : kick;
  aim.copy(level).multiply(turn.setFromAxisAngle(x,-pitch-.018*rise));
  const {upper,forearm,hand} = limbs[0];
  if (rifle.visible) {
    // Bring the stock out from the shoulder as it sweeps down across
    // the breastplate, keeping both grips inside their reach arcs.
    const dip = Math.max(0,-pitch), down = dip*dip;
    const lift = .185*pitch+.14*down+.002*Math.sin(time*1.58);
    // Lower the muzzle and turn the well toward the support hand.
    // Keep the elbow poles in the uncanted frame to avoid a wrist flip.
    rifle.quaternion.copy(aim).slerp(changeAngle,handling);
    rifle.position.set(-.062+.065*down-.02*Math.sin(dip*Math.PI),-.405-.1*down+.012*kick,-.07+lift)
      .applyQuaternion(level).add(upper.position).lerp(changeGrip,handling);
    animateReload(rifle,reload,rifleSlot,kick);
    for (const limb of limbs) hold(limb,rifle,pitch,handling,reload);
  } else {
    upper.rotation.set(-1.17-.83*pitch+.065*kick,0,0);
    turn.setFromUnitVectors(bone.copy(hand.position).normalize(),forward);
    forearm.quaternion.copy(upper.quaternion).invert().multiply(aim).multiply(turn);
    hand.quaternion.identity();
  }
}
