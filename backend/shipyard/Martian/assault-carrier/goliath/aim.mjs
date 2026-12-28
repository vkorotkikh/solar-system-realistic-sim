import { Quaternion, Vector3 } from 'three';

const x = new Vector3(1,0,0), z = new Vector3(0,0,1);
const forward = new Vector3(0,-1,0);
const grip = new Quaternion().setFromAxisAngle(x,-Math.PI/2);
const level = new Quaternion(), aim = new Quaternion(), turn = new Quaternion(), glove = new Quaternion();
const reach = new Vector3(), elbow = new Vector3(), bone = new Vector3();

function hold({side,upper,forearm,hand}, rifle, pitch) {
  // In the rifle frame the fingers close around two vertical grips.
  // Subtract the offset from the wrist to the curled palm in glove.mjs.
  const trigger = side < 0;
  glove.setFromAxisAngle(z,trigger ? .44 : -.75).multiply(grip);
  reach.set(-side*.042,-.032,-.093).applyQuaternion(glove).negate();
  if (!trigger) reach.y -= .34;
  reach.applyQuaternion(rifle.quaternion).add(rifle.position).sub(upper.position);
  glove.premultiply(rifle.quaternion);

  // Intersect the shoulder and wrist spheres. Swing the trigger elbow
  // out when aiming down so the bracer clears the rear guard.
  const a = forearm.position.length(), b = hand.position.length();
  const d = Math.min(reach.length(),a+b);
  const along = (a*a-b*b+d*d)/(2*d);
  const radius = Math.sqrt(Math.max(0,a*a-along*along));
  reach.normalize();
  elbow.set(side*(trigger ? 1.05-.72*pitch : .77),-.2,-1).applyQuaternion(rifle.quaternion);
  elbow.addScaledVector(reach,-elbow.dot(reach)).setLength(radius).addScaledVector(reach,along);
  upper.quaternion.setFromUnitVectors(bone.copy(forearm.position).normalize(),elbow.normalize());

  // Express the elbow-to-wrist direction in the glove frame. Choose
  // the smallest wrist bend and let the forearm supply the twist.
  reach.multiplyScalar(d).addScaledVector(elbow,-a).normalize().applyQuaternion(turn.copy(glove).invert());
  hand.quaternion.setFromUnitVectors(reach,bone.copy(hand.position).normalize());
  // Roll the cannon clear of the knuckles around the forearm axis.
  // The counter-rotation below keeps the glove planted on the trigger.
  if (trigger && pitch < 0) hand.quaternion.premultiply(turn.setFromAxisAngle(bone,-pitch));
  forearm.quaternion.copy(upper.quaternion).invert().multiply(glove).multiply(turn.copy(hand.quaternion).invert());
}

export function aimWeapon({chest,limbs,rifle,weapon,kick=0,pitch=0,time=0}) {
  rifle.visible = weapon === 'rifle';
  if (!rifle.visible && weapon !== 'wrist') return;
  // Counter the gait's lean, roll and twist so the bore follows the sight.
  level.copy(chest.quaternion).invert();
  aim.copy(level).multiply(turn.setFromAxisAngle(x,-pitch-.018*kick));
  const {upper,forearm,hand} = limbs[0];
  if (rifle.visible) {
    // Bring the stock out from the shoulder as it sweeps down across
    // the breastplate, keeping both grips inside their reach arcs.
    const down = Math.max(0,-pitch)**2;
    const lift = .185*pitch+.14*down+.002*Math.sin(time*1.58);
    rifle.quaternion.copy(aim);
    rifle.position.set(-.052+.065*down,-.405-.1*down+.009*kick,-.07+lift)
      .applyQuaternion(level).add(upper.position);
    for (const limb of limbs) hold(limb,rifle,pitch);
  } else {
    upper.rotation.set(-1.17-.83*pitch+.065*kick,0,0);
    turn.setFromUnitVectors(bone.copy(hand.position).normalize(),forward);
    forearm.quaternion.copy(upper.quaternion).invert().multiply(aim).multiply(turn);
    hand.quaternion.identity();
  }
}
