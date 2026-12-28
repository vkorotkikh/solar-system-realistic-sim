import { MathUtils } from 'three';

// One cycle has two steps. Each planted boot moves 76 cm backwards
// relative to the operator during a full stride on open deck.
export const strideLength = 1.52;
export const hipZ = 1.135, kneeZ = .725, ankleZ = .157, kneeOffset = .024;
export const hipX = .128, ankleX = .178;
const offset = ankleX-hipX;
const thighLength = Math.hypot(hipZ-kneeZ,kneeOffset);
const shinLength = Math.hypot(kneeZ-ankleZ,kneeOffset);
const restThigh = Math.atan2(-kneeOffset,hipZ-kneeZ);
const restShin = Math.atan2(kneeOffset,kneeZ-ankleZ);
const jog = stride => MathUtils.smoothstep(stride,.8,1);

export function gait({walk,swing,room,relaxed,display,travelAngle=0,airBlend=0}) {
  // Jog near a wall or when stepping sideways. Shorten the planted
  // interval instead of slowing the boot relative to the deck.
  const lateral = Math.abs(Math.sin(travelAngle));
  // Leave room for the boot to swing forward when coming off the deck.
  const reach = (.14 + .24*room)*(1-.6*airBlend*(1-room))/(1+lateral*lateral);
  const contact = reach / Math.max(reach,walk*strideLength/4);
  const across = walk*strideLength/4 * contact * lateral;
  // Widen the stance enough to pass the other greave on a side step.
  // The cinematic walk starts and finishes on the same pair of tracks.
  const stance = offset + (display ? .024 : .049*relaxed-.049*Math.min(1,walk*2.5));
  const track = Math.max(stance,.104+1.1*across-hipX);
  // At a jog, stay lower on the supporting knee to soften the vertical
  // bounce at high cadence while preserving the full forward reach.
  const load = .076*swing*swing + .035*jog(walk)*(walk*walk-swing*swing);
  const drop = .009*relaxed + .006*walk + .012*walk*walk
    + load*contact*contact + 1.2*track*across;
  const legHeight = hipZ-ankleZ-drop;
  const height = Math.sqrt(legHeight*legHeight + offset*offset - track*track);
  return {contact,height,track};
}

export function step({side,thigh,shin,boot},phase,stride,contact,track,stepOffset,travelAngle=0,sway=0,
  {airBlend=0,boost=false}={}) {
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
  // The toe extends 225 mm from the ankle. Keep the pitch
  // proportional to lift so even that edge stays clear in either direction.
  const lateral = Math.sin(travelAngle), forward = Math.cos(travelAngle);
  const roll = Math.cos(Math.PI*t);
  const lift = swing ? stride*(1-.12*jog(stride)) * Math.sin(Math.PI*t)**2 * (1+.3*roll) : 0;
  let pitch = .54*lift*roll*forward;
  let z = thigh.position.z-ankleZ-.124*lift;
  let drift = 0;
  if (airBlend) {
    // Tuck the legs for drifting and extend them under thrust. Blend
    // the ankle path, since interpolating knee angles can dip below deck.
    // The incoming stride already carries the complementary ground weight.
    const thighAngle = (boost ? -.22 : -.42) + side*.09;
    const shinAngle = thighAngle + (boost ? .39 : .72);
    const a = thighAngle+restThigh, b = shinAngle+restShin;
    drift = airBlend*(thighLength*Math.sin(a)+shinLength*Math.sin(b));
    z -= airBlend*(hipZ-ankleZ-thighLength*Math.cos(a)-shinLength*Math.cos(b));
    pitch += airBlend*(shinAngle-(boost ? .18 : .26));
  }

  // Counter hip sway to keep the boot on its track. Intersect the line of
  // travel with the leg's reach at this height, including airborne drift.
  const base = side*track-sway;
  const cross = base*forward+drift*lateral;
  const center = base*lateral-drift*forward;
  const limit = Math.sqrt(Math.max(0,(thighLength+shinLength)**2+offset**2-z*z-cross*cross));
  const target = strideLength/4 * stride * contact * travel + side*stepOffset;
  const distance = MathUtils.clamp(target,center-limit,center+limit);
  const x = base-distance*lateral, y = distance*forward+drift;

  // Rotate into the plane of the leg, retaining the lateral offset built
  // into its two bones. Undo both rotations at the ankle for a flat foot.
  const h = Math.sqrt(z*z+x*x-offset*offset);
  const cant = Math.atan2(x,z)-Math.atan2(side*offset,h);
  const bend = Math.acos(Math.min(1,(y*y+h*h-thighLength**2-shinLength**2)/(2*thighLength*shinLength)));
  const hip = Math.atan2(y,h) - Math.atan2(shinLength*Math.sin(bend),thighLength+shinLength*Math.cos(bend));
  thigh.rotation.set(hip-restThigh,-cant,0,'YXZ');
  shin.rotation.x = bend+restThigh-restShin;
  boot.rotation.set(restShin-hip-bend,cant,0,'XYZ');
  if (pitch) boot.rotateX(pitch);
}
