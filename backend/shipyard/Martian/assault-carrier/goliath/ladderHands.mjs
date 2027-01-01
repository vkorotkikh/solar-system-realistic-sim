import { Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { touchdownY } from '../dropshipHull.mjs';
import { sternY } from './earthPlan.mjs';
import { poseGlove } from './glove.mjs';

const {lerp, smoothstep} = MathUtils;

// Contact windows in the companionway, in skiff metres. Track the wrist
// seal, a palm length back from the grip. Both rails run fore and aft.
function hold(start,end,x,y,z,yaw,pitch,open,pull=.048) {
  return {start,end,x,y,z,yaw,pitch,open,pull};
}
const rung = (start,end,i,pull) => hold(start,end,.21,-2.299+.268*i+.047,4.083,0,.3,.14,pull);
const rail = (start,end,y) => hold(start,end,.603,y+.054,3.905,Math.PI/2,.135,.05,.105);
const holds = [
  [
    hold(0,0,.31,-1.06,4.29,.2,-.25,.42),
    rung(.095,.182,6),
    rung(.267,.362,8,.184),
    rail(.454,.542,.72),
    rail(.62,.69,1.149),
    hold(.77,.78,.34,1.18,4.32,.32,-.48,.52),
  ], [
    hold(0,.062,.33,-1.04,4.3,.18,-.23,.44),
    rung(.18,.269,7),
    hold(.36,.456,.235,.275,3.846,0,.225,.38,.24),
    rail(.54,.622,.72),
    rail(.688,.704,1.149),
    hold(.778,.78,.34,1.21,4.32,.32,-.48,.52),
  ],
];

function climberArm(root,actor,side,sequence) {
  const label = side<0 ? 'Left ' : 'Right ';
  const shoulder = actor.getObjectByName(label+'shoulder').clone();
  const arm = shoulder.getObjectByName(label+'elbow');
  const hand = arm.getObjectByName(label+'wrist');
  const upper = arm.position.clone(), lower = hand.position.clone();
  const a = upper.length(), b = lower.length();
  upper.normalize();
  lower.normalize();
  // Pose in world axes so a supporting palm stays planted as the body
  // moves past. The mirrored suit faces -Y at rest, the ladder faces +Y.
  root.add(shoulder,arm,hand);
  const palm = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(
    new Vector3(0,0,-side),new Vector3(side,0,0),new Vector3(0,-1,0)));
  palm.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),-side*.32));
  const line = new Vector3(), pole = new Vector3(), axis = new Vector3();
  const twist = new Quaternion();

  return (p,eye) => {
    let i = 0;
    while (p>sequence[i].end && i<sequence.length-1) i++;
    const from = sequence[Math.max(0,i-1)], to = sequence[i];
    const u = i ? MathUtils.clamp((p-from.end)/(to.start-from.end),0,1) : 0;
    const t = smoothstep(u,0,1);
    // Lift fingers free before crossing the next tread. Reach up and
    // over, then hook the pads back down as the other hand lets go.
    const arc = 4*t*(1-t);
    const open = smoothstep(u,0,.32)*(1-smoothstep(u,.68,1));
    const yaw = lerp(from.yaw,to.yaw,t);
    hand.position.set(side*(lerp(from.x,to.x,t)-.184*arc*Math.sin(yaw)),
      -lerp(from.z,to.z,t)-to.pull*arc,lerp(from.y,to.y,smoothstep(u,.12,.813))+.082*arc);
    hand.rotation.set(lerp(from.pitch,to.pitch,t)+.48*arc,0,-side*yaw,'ZXY');
    hand.quaternion.multiply(palm);
    poseGlove(hand,lerp(from.open,to.open,t)+.58*open);

    // Intersect shoulder and wrist spheres with an outward, low elbow
    // pole. Let the shoulder follow through at full reach instead of
    // stretching the bracer or pulling the hand off the rail.
    line.set(eye.x+side*.245,eye.y-.04,eye.z-.272).sub(hand.position);
    const d = MathUtils.clamp(line.length(),.1,a+b-.006);
    const along = (b*b-a*a+d*d)/(2*d);
    line.normalize();
    pole.set(side*.57,-.16,-1);
    pole.addScaledVector(line,-pole.dot(line)).setLength(Math.sqrt(b*b-along*along));
    arm.position.copy(hand.position).addScaledVector(line,along).add(pole);
    shoulder.position.copy(hand.position).addScaledVector(line,d);
    shoulder.quaternion.setFromUnitVectors(upper,axis.subVectors(arm.position,shoulder.position).normalize());
    // Match bracer roll to the palm, flexing independently at the cuff.
    axis.subVectors(hand.position,arm.position).normalize();
    twist.setFromUnitVectors(pole.copy(lower).applyQuaternion(hand.quaternion),axis);
    arm.quaternion.multiplyQuaternions(twist,hand.quaternion);
    // Roll the barrel cluster clear of the rungs and the fingers reaching for the upper rail.
    if (side>0) arm.quaternion.premultiply(twist.setFromAxisAngle(axis,-1.12));
  };
}

// Only the transforms and glove morph weights belong to this view.
// Borrow the field suit's finished meshes, including its wrist weapon.
export function ladderHands(actor) {
  const root = new Group();
  root.name = 'Ladder grips';
  root.visible = false;
  root.position.set(0,sternY,-touchdownY);
  const left = climberArm(root,actor,-1,holds[0]);
  const right = climberArm(root,actor,1,holds[1]);
  const local = new Vector3(), inverse = new Quaternion();
  root.traverse(part => { part.castShadow = false; });

  function update(p,eye) {
    root.visible = p>0 && p<.78;
    if (!root.visible) return;
    // A berthed Chariot faces the other way. Keep all grip trajectories
    // in the same skiff frame, with the eyes in the parent deck's axes.
    local.copy(eye).sub(root.position).applyQuaternion(inverse.copy(root.quaternion).invert());
    left(p,local);
    right(p,local);
  }
  function dispose() {
    root.removeFromParent();
    root.clear();
  }
  return {root,update,dispose};
}
