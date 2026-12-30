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
const elbowFrame = new Quaternion().setFromAxisAngle(z,.6);
const level = new Quaternion(), aim = new Quaternion(), turn = new Quaternion(), glove = new Quaternion();
const reach = new Vector3(), elbow = new Vector3(), bone = new Vector3();

// Both views ease out of the run as the stock rolls over for a reload.
// Keep the rifle available for a shot during the knee slide.
export function lowCarry(sprint,slide,kick,handling) {
  const run = Number.isFinite(sprint) ? MathUtils.clamp(sprint,0,1) : 0;
  const brace = Number.isFinite(slide) ? MathUtils.clamp(slide,0,1) : 0;
  return run*(1-brace)*(1-handling)*(1-MathUtils.smoothstep(kick,0,.2));
}

function supportGrip(hand,magazine,reload) {
  const {release,swap,insert,seat,chamber} = rifleReload;
  // Open the fingers first, then swing the palm outside the trigger
  // guard. The return stroke comes back higher, under the barrel.
  const returning = reload>chamber;
  const t = returning ? (1-reload)/(1-chamber) : reload/release;
  const swing = MathUtils.smoothstep(t,.1,.88);
  const clear = MathUtils.smoothstep(t,.03,.43)-MathUtils.smoothstep(t,.68,1);
  const loose = MathUtils.smoothstep(t,0,.22)-MathUtils.smoothstep(t,.78,1);
  const draw = (reload-swap)/(insert-swap);
  const open = MathUtils.smoothstep(draw,0,.32)-MathUtils.smoothstep(draw,.66,1);
  poseGlove(hand,.72*loose-.21*clear+.84*open);

  // Roll the heel of the hand into the final push, keeping the palm
  // anchored to the box through extraction, pickup and seating.
  const push = MathUtils.smoothstep(reload,seat-.06,seat)-MathUtils.smoothstep(reload,seat,chamber);
  glove.setFromAxisAngle(z,-.75-.25*swing+.13*push).multiply(grip)
    .premultiply(turn.setFromAxisAngle(forward,.22*clear)).premultiply(magazine.quaternion);
  reach.copy(support).lerp(magazine.position,swing);
  // Clear the falling empty before reaching back into the vest clip.
  if (open) reach.addScaledVector(bone.set(.075,-.03,0).applyQuaternion(magazine.quaternion),open);
  reach.x += .154*clear;
  reach.z -= (returning ? .076 : .115)*clear;
}

function hold({side,upper,forearm,hand}, rifle, pitch, handling, reload, tilt, square) {
  // In the rifle frame the fingers close around two vertical grips.
  // Subtract the offset from the wrist to the curled palm in glove.mjs.
  const trigger = side < 0;
  if (trigger) {
    glove.setFromAxisAngle(z,.44).multiply(grip);
    reach.set(0,0,0);
  } else {
    supportGrip(hand,rifle.getObjectByName('Rifle magazine'),reload);
  }
  reach.sub(bone.set(-side*.042,-.032,-.093).applyQuaternion(glove));
  reach.applyQuaternion(rifle.quaternion).add(rifle.position).sub(upper.position);
  glove.premultiply(rifle.quaternion);

  const a = forearm.position.length(), b = hand.position.length();
  let d = reach.length();
  const flare = Math.max(0,tilt)*MathUtils.smoothstep(-pitch,-.15,.6)*(1-handling);
  const limit = a+b-.01-.043*flare;
  // Leaning while aiming steeply can put the support grip beyond
  // arm's length. Tuck the stock in before solving the other hand.
  // Leave a little elbow flex at full reach and keep the bore parallel.
  if (!trigger && d>limit) {
    rifle.position.addScaledVector(reach,(limit-d)/d);
    d = limit;
  }

  // Intersect the shoulder and wrist spheres. Keep the trigger elbow
  // outboard so the bracer clears the magazine at the back of the stock.
  d = Math.min(d,a+b);
  const along = (a*a-b*b+d*d)/(2*d);
  const radius = Math.sqrt(Math.max(0,a*a-along*along));
  reach.normalize();
  if (trigger) {
    elbow.set(-1.55+.32*Math.max(0,pitch),-.2,-1-.54*pitch).applyQuaternion(aim);
    // Bias the elbow toward the straight wrist axis at steep angles.
    const bias = Math.max(0,-3.2*pitch,5*square*pitch);
    elbow.addScaledVector(bone.copy(hand.position).normalize().applyQuaternion(glove),-bias);
  } else {
    elbow.set(.77+1.23*handling,-.2,-1+.3*handling).applyQuaternion(aim);
    elbow.x += 7*flare;
  }
  elbow.addScaledVector(reach,-elbow.dot(reach)).setLength(radius).addScaledVector(reach,along);
  upper.quaternion.setFromUnitVectors(bone.copy(forearm.position).normalize(),elbow.normalize());

  // Express the elbow-to-wrist direction in the glove frame. Choose
  // the smallest wrist bend and let the forearm supply the twist.
  reach.multiplyScalar(d).addScaledVector(elbow,-a).normalize().applyQuaternion(turn.copy(glove).invert());
  hand.quaternion.setFromUnitVectors(reach,bone.copy(hand.position).normalize());
  // Roll the cannon clear of the knuckles around the forearm axis.
  // The counter-rotation below keeps the glove planted on the trigger.
  if (trigger) {
    const roll = Math.max(0,-pitch,-2.5*tilt*(1-handling))+.92*handling;
    hand.quaternion.premultiply(turn.setFromAxisAngle(bone,roll));
  }
  forearm.quaternion.copy(upper.quaternion).invert().multiply(glove).multiply(turn.copy(hand.quaternion).invert());
}

export function aimWeapon({chest,limbs,rifle,weapon,kick=0,pitch=0,time=0,reload=0,rifleSlot=0,sprint=0,slide=0}) {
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
  // Lower the bore before solving the arms, preserving both grips and
  // the operator's independent head tracking through the sprint.
  if (rifle.visible) pitch = MathUtils.lerp(pitch,Math.max(-.92,.45*pitch-.56),lowCarry(sprint,slide,kick,handling));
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
    rifle.position.set(-.062+.065*down-.02*Math.sin(dip*Math.PI),-.415-.1*down+.012*kick,-.07+lift)
      .applyQuaternion(level).add(upper.position);
    // Bring the stock across as the shoulders square for a low walk.
    // Lift it over the loaded vest when leaning into a downward shot.
    const tilt = bone.copy(z).applyQuaternion(level).x;
    const square = Math.max(0,.5-bone.copy(forward).applyQuaternion(level).x);
    rifle.position.x += .48*square;
    rifle.position.z += (.15*Math.max(0,tilt)+.32*square)*MathUtils.smoothstep(-pitch,-.15,.6);
    rifle.position.y -= .22*Math.max(0,-tilt)*(1-MathUtils.smoothstep(pitch,0,.55));
    rifle.position.lerp(changeGrip,handling);
    animateReload(rifle,reload,rifleSlot,kick);
    // The vest stays in the chest frame while the player looks around.
    aim.slerp(elbowFrame,handling);
    hold(limbs[1],rifle,pitch,handling,reload,tilt,square);
    hold(limbs[0],rifle,pitch,handling,reload,tilt,square);
  } else {
    upper.rotation.set(-1.17-.83*pitch+.065*kick,0,0);
    turn.setFromUnitVectors(bone.copy(hand.position).normalize(),forward);
    forearm.quaternion.copy(upper.quaternion).invert().multiply(aim).multiply(turn);
    hand.quaternion.identity();
  }
}
