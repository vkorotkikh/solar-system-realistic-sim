import { MathUtils, Quaternion, Vector3 } from 'three';

// One cycle has two steps. Each planted boot moves 76 cm backwards
// relative to the operator during a full stride on open deck.
export const strideLength = 1.52;
export const crouchDrop = .68;
export const hipZ = 1.135, kneeZ = .725, ankleZ = .157, kneeOffset = .024;
export const hipX = .128, ankleX = .178;
const offset = ankleX-hipX;
const thighLength = Math.hypot(hipZ-kneeZ,kneeOffset);
const shinLength = Math.hypot(kneeZ-ankleZ,kneeOffset);
const restThigh = Math.atan2(-kneeOffset,hipZ-kneeZ);
const restShin = Math.atan2(kneeOffset,kneeZ-ankleZ);
const jog = stride => MathUtils.smoothstep(stride,.8,1);

// Mix in 45% smoothstep to cushion both ends of the drop. The visor
// always eases. The leg rig applies this only to the sliding part of
// the crouch, which leaves a fully braced knee on deck during braking.
export function stanceDepth(crouch,slide=crouch) {
  return crouch + .45*slide*(1-crouch)*(2*crouch-1);
}

// Leave the short brace at the hatch on two feet. Unload the knee before
// the first full low stride, when the boots need to alternate support.
export function kneelWeight({crouch=0,walk=0,airBlend=0,landing=0,slide=0,room=1}) {
  // In open space start folding the knee before the last step ends.
  // Stay over both heels longer to clear a nearby bulkhead.
  const brace = MathUtils.smoothstep(crouch,.36,1)*(1-MathUtils.smoothstep(walk,0,.3));
  return Math.max(brace,room*MathUtils.smoothstep(slide,0,1))
    *(1-MathUtils.smoothstep(airBlend,0,.5))*(1-MathUtils.smoothstep(landing,0,.6));
}

export function gait(motion,lean=0,roll=0) {
  const {walk,extension,swing,gaitPhase,room,relaxed,display,travelAngle,airBlend,landing,kick,crouch=0} = motion;
  // Jog near a wall or when stepping sideways. Shorten the planted
  // interval instead of slowing the boot relative to the deck.
  const lateral = Math.abs(Math.sin(travelAngle));
  // Leave room for the boot to swing forward when coming off the deck.
  const reach = (.14-.04*crouch + (.24-.08*crouch)*room)*(1-.6*airBlend*(1-room))/(1+lateral*lateral);
  const contact = reach / Math.max(reach,walk*extension*strideLength/4);
  const across = walk*extension*strideLength/4 * contact * lateral;
  // Widen the stance enough to pass the other greave on a side step.
  // The cinematic walk starts and finishes on the same pair of tracks.
  const stance = offset + (display ? .024 : .049*relaxed-.049*Math.min(1,walk*2.5));
  const track = Math.max(stance,.104+1.1*across-hipX);
  // Keep some flex in the supporting knee through midstance. Cushion
  // the helmet without shortening the planted stride at heel strike.
  const load = .076*swing*swing + (.029+.022*jog(walk))*(walk*walk-swing*swing)
    + .006*walk*walk*(1+Math.sin(2*gaitPhase));
  const drop = .009*relaxed + .006*walk + .012*walk*walk
    + load*Math.min(1,contact*extension)**2 + 1.2*track*across + .17*landing + .012*kick;
  const legHeight = hipZ-ankleZ-drop;
  const upright = Math.sqrt(legHeight*legHeight + offset*offset - track*track);
  // Part of the visor drop comes from leaning over the knees. Leave some
  // travel for foot lift and touchdown even at the bottom of the squat.
  const neckDrop = (1.94-hipZ)*(1-Math.cos(lean)*Math.cos(roll));
  const bob = neckDrop-.012*relaxed-.014*swing*swing-.045*landing-.006*kick;
  const low = hipZ-ankleZ-crouchDrop + bob*(1-kneelWeight(motion));
  const height = MathUtils.lerp(upright,low,stanceDepth(crouch,motion.slide ?? 0));
  return {contact,height,track};
}

// Sole tread and toe bumper measured from the ankle pin. Roll the rear
// boot onto its nose as the heel rises, clearing the deck in either LOD.
function toeHeight(pitch) {
  const s = Math.sin(pitch), c = Math.cos(pitch);
  return Math.max(.2147*s+ankleZ*c,.22206*s+.147*c);
}

// The leading edge of the knee plate is 124 mm forward and 10 mm above
// the knee pin. Solve the shin angle with that edge and the toe on deck,
// then find the rear ankle's reach with the thigh still at full length.
const toePitch = 1.42;
const dy = kneeOffset+.124, dz = kneeZ-ankleZ+.010;
const shinPitch = Math.atan2(dz,dy)+Math.asin(toeHeight(toePitch)/Math.hypot(dy,dz));
const kneeHeight = .124*Math.sin(shinPitch)-.010*Math.cos(shinPitch);
const kneeReach = Math.sqrt(thighLength**2-(hipZ-crouchDrop-kneeHeight)**2);
const heelReach = shinLength*Math.sin(shinPitch+restShin)-kneeReach;

const legAxis = new Vector3(), swivel = new Quaternion(), up = new Vector3(0,0,1);

export function step({side,thigh,shin,boot},phase,contact,track,stepOffset,motion) {
  const {walk:stride,extension,slide=0,travelAngle,airBlend,thrust,rise,fall,landing,room,crouch=0} = motion;
  // Center stance at phase .5. Match deck velocity at both ends of the
  // swing while damping the tangent to stay inside the available arc.
  const u = (phase + 1.5 + .5*contact) % 2;
  const swing = u > contact;
  const t = swing ? (u-contact)/(2-contact) : u/contact;
  let travel = 2*t-1;
  if (swing) {
    const slope = 2*(2-contact)/contact;
    const blend = t*(1-t);
    travel = 1-2*t*t*(3-2*t) + slope*blend*(1-2*t)/(1+4*(slope-1)*blend);
  }

  // Flex the knee early in recovery, then draw the toe up for landing.
  // The toe extends 275 mm from the ankle. Keep the pitch
  // proportional to lift so even that edge stays clear in either direction.
  const lateral = Math.sin(travelAngle), forward = Math.cos(travelAngle);
  const roll = Math.cos(Math.PI*t);
  // Settle the leading sole before extending into the slide, even when
  // the operator pressed crouch halfway through a recovery step.
  const plant = side>0 ? MathUtils.smoothstep(slide,0,.5) : 0;
  const lift = swing ? stride*(1-.12*jog(stride))*(1-.55*crouch)*(1-plant) * Math.sin(Math.PI*t)**2 * (1+.3*roll) : 0;
  let pitch = .44*lift*roll*forward;
  let z = thigh.position.z-ankleZ-.124*lift;
  let drift = -thigh.position.y;
  if (airBlend) {
    // The leading knee rises first on takeoff. Bring both soles level on
    // descent, before the ground blend takes them the last few centimetres.
    // Blend the target instead of joint angles to preserve sole clearance.
    const tuck = .09 + .088*rise - .055*fall - .05*thrust*(1-fall);
    const split = (.074+.032*rise-.038*fall)*(1-.42*thrust);
    drift += airBlend*(.04*(1-fall)+side*split);
    // Already folded knees have less travel. Match the toe angle to the
    // remaining lift when leaving the deck partway through a crouch.
    const liftBlend = airBlend*(1-.8*crouch);
    z -= liftBlend*tuck*(1-side*.18*(1-fall));
    pitch += liftBlend*(.09+.12*rise+side*.04)*(1-fall)*(1-.65*thrust);
  }

  // Counter hip sway to keep the boot on its track. Intersect the line of
  // travel with the leg's reach at this height, including airborne drift.
  const base = side*(hipX+track)-thigh.position.x;
  const cross = base*forward+drift*lateral;
  const center = base*lateral-drift*forward;
  const limit = Math.sqrt(Math.max(0,(thighLength+shinLength)**2+offset**2-z*z-cross*cross));
  const target = strideLength/4 * stride * extension * contact * travel + side*stepOffset;
  const distance = MathUtils.clamp(target,center-limit,center+limit);
  let x = base-distance*lateral, y = distance*forward+drift;
  // Slide on the right knee plate and left sole. Extend the left boot
  // only after the hips are low and there is space clear of bulkheads.
  if (side>0) y -= .38*room*slide*slide;
  const kneel = kneelWeight(motion);
  const rear = side < 0 ? kneel : 0;
  const fold = rear*rear*(1-room);
  const arc = 4*rear*(1-rear);
  const flare = side < 0 ? room*MathUtils.smoothstep(crouch,.5,1)*(1-airBlend) : 0;
  if (rear) {
    // Take the weight on the flat left boot. Move the other boot back
    // before pitching it up, so it can pass under the hip without folding
    // the knee all the way shut. Both pins stay in the same hinge plane.
    const heel = MathUtils.smoothstep(rear,.25,1);
    pitch = MathUtils.lerp(pitch,toePitch,heel);
    z -= toeHeight(toePitch*heel)-ankleZ + .016*arc;
    x = MathUtils.lerp(x,-offset,rear) + arc*(.09-.17*room);
    y = MathUtils.lerp(y,heelReach,rear) + .035*room*arc;
  }

  // Rotate into the plane of the leg, retaining the lateral offset built
  // into its two bones. Undo both rotations at the ankle for a flat foot.
  const h = Math.sqrt(z*z+x*x-offset*offset);
  const cant = Math.atan2(x,z)-Math.atan2(side*offset,h);
  const bend = Math.acos(Math.min(1,(y*y+h*h-thighLength**2-shinLength**2)/(2*thighLength*shinLength)));
  const hip = Math.atan2(y,h) - Math.atan2(shinLength*Math.sin(bend),thighLength+shinLength*Math.cos(bend));
  thigh.rotation.set(hip-restThigh,-cant,0,'YXZ');
  shin.rotation.x = bend+restThigh-restShin;
  // Turn the knee outward under load, about the hip-to-ankle line.
  // This leaves the endpoint exactly fixed and preserves both bone lengths.
  // Let the rising thigh pass outside the lower magazine row, especially
  // as a lateral stride pulls the ankle out from under the knee.
  const turn = (side*(.16+(.4-.22*kneel)*room)*crouch
    + room*(side*(.18*landing+.1*airBlend+.09*lift)+.12*stride*lateral)
    + 3*fold - flare*(.35+2.65*Math.max(0,distance*lateral)))*(1-rear);
  if (turn) {
    legAxis.set(-x,-y,z).normalize();
    thigh.quaternion.premultiply(swivel.setFromAxisAngle(legAxis,turn));
  }
  boot.quaternion.multiplyQuaternions(thigh.quaternion,shin.quaternion).invert();
  if (flare) boot.rotateZ(-.38*flare*(1-rear));
  if (pitch) boot.rotateX(pitch);
  if (lift) boot.rotateZ(.17*lift*lateral);
  // Fold the trailing shin across the back of the stance in an aisle.
  if (rear) thigh.quaternion.premultiply(swivel.setFromAxisAngle(up,-1.28*fold-.22*rear*room-.86*arc*flare));
}
