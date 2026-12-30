import { hitOperator } from './lean.mjs';
import { Ray, Vector3 } from 'three';
import { blocked, traceCover } from './houseTrace.mjs';
import { hall } from './houseView.mjs';

const practice = {hall,blocked,traceCover};
const rifleHeight = 1.715, aimBelowEye = .29, practiceAim = .24;
export const rifleOffset = .12;
const shot = new Ray();
const shoulder = new Vector3(), muzzle = new Vector3(), wingHit = new Vector3();

// Check the whole tracer, including where a stray round would pass a teammate
// behind the operator. Leave clearance for moving arms as well as the torso.
function crossesAlly(a,b,shooter,targets) {
  const dx = b.x-a.x, dy = b.y-a.y;
  const lengthSq = dx*dx+dy*dy || 1;
  for (const ally of targets) {
    if (ally===shooter || ally.health<=0) continue;
    const x = ally.position.x-a.x, y = ally.position.y-a.y;
    const t = Math.min(1,Math.max(0,(x*dx+y*dy)/lengthSq));
    if ((x-t*dx)**2+(y-t*dy)**2 < .48**2) return true;
  }
  return false;
}

// Planners and shooters check the same shoulder offset and pitched barrel.
// A sightline from the helmet alone can leave the muzzle behind a jamb.
export function clearRifle(position,eye,field,target) {
  const dx = eye.x-position.x, dy = eye.y-position.y;
  const yaw = target ? target.yaw : Math.atan2(dy,dx);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const distance = Math.hypot(dx,dy);
  if (distance<.62 || c*dx+s*dy < .985*distance) return false;

  if (field && (!Number.isFinite(yaw) || !field.hall.containsPoint(position) || !field.hall.containsPoint(eye))) return false;
  // In the house the marker is offset to the right. Pitch along the
  // barrel to the same point on the suit used as the centre of spread.
  const run = field ? distance : c*dx+s*dy;
  const rise = eye.z-(field ? aimBelowEye : practiceAim)-rifleHeight;
  const pitch = Math.max(-.62,Math.min(.62,Math.atan2(rise,run-.06)));
  if (target) target.pitch = pitch;
  shoulder.set(position.x,position.y,rifleHeight);
  const reach = .06+.5*Math.cos(pitch);
  muzzle.set(position.x+reach*c+rifleOffset*s,position.y+reach*s-rifleOffset*c,shoulder.z+.5*Math.sin(pitch));
  const scene = field ?? practice;
  return (!field || field.hall.containsPoint(muzzle)) && !scene.blocked(shoulder,muzzle)
    && !scene.blocked(muzzle,eye);
}

function aligned(target,eye,targets,field) {
  return target.visible && !target.breaking && target.role!=='fallback'
    && (!field || target.speed>=0 && target.speed<=1.9)
    && clearRifle(target.position,eye,field,target)
    && !crossesAlly(shoulder,eye,target,targets);
}

function shoot({target,state,eye,targets,events,field,player,wing,lean}) {
  // Independent repeatable sequences vary each shooter's pattern. During
  // a burst the carbine walks upward, then settles between bursts.
  const n = state.round++ + target.id*13;
  const distance = muzzle.distanceTo(eye);
  const spread = .3+(field ? .038 : .036)*distance+.1*target.speed;
  const side = (2*((.13+n*.618034)%1)-1)*spread;
  const lift = (((.7+n*.414214)%1)-.5)*spread;
  const offset = field ? state.climb*distance-aimBelowEye : -practiceAim;
  shot.origin.copy(muzzle);
  shot.direction.set(-side*Math.sin(target.yaw),side*Math.cos(target.yaw),lift+offset)
    .add(state.track).sub(muzzle).normalize();

  // Resolve the actual spread ray against the suit and the nearest wall.
  // A clear view of the helmet does not guarantee a clear body shot.
  const end = new Vector3();
  const scene = field ?? practice;
  // A suit can cross a burst. Trace all and apply the hit only to
  // the nearest one, including the player's planted stance while leaning.
  let hit = hitOperator(shot,player,field?.lean ?? lean,end), struck = -1;
  for (let i=0;i<wing.length;i++) {
    if (!wing[i] || !hitOperator(shot,wing[i],null,wingHit)) continue;
    if (!hit || muzzle.distanceToSquared(wingHit)<muzzle.distanceToSquared(end)) {
      end.copy(wingHit);
      hit = true;
      struck = i;
    }
  }
  if (!hit) shot.intersectBox(scene.hall,end);
  const cover = scene.traceCover(muzzle,shot.direction,end);
  if (crossesAlly(muzzle,end,target,targets)) return false;
  const damage = hit && !cover ? 6 : 0;
  const event = {type:'hostile',targetId:target.id,position:muzzle.clone(),end,damage};
  const index = damage ? struck : state.wingIndex;
  if (index>=0) {
    event.wing = true;
    event.wingIndex = index;
  }
  events.push(event);
  target.flash = .09;
  return true;
}

export function createDroneFire(field,lean) {
  const states = [];
  const solo = [null];
  return function fire(dt,target,player,targets,events,wing=null) {
    if (!(dt>0 && Number.isFinite(dt))) return;
    const state = states[target.id] ??= {track:new Vector3(),round:0,burst:0,wait:0,hold:0,health:target.health};
    if (!Array.isArray(wing)) {
      solo[0] = wing;
      wing = solo;
    }
    const index = target.wing ? (target.wingIndex ?? 0) : -1;
    if (state.wingIndex!==index) {
      // Do not transfer accumulated aim or a live burst to a new opponent.
      state.wingIndex = index;
      state.burst = target.aim = 0;
    }
    const eye = index<0 ? player : wing[index];
    target.flash = Math.max(0,target.flash-dt);
    state.wait = Math.max(0,state.wait-dt);
    state.hold = Math.max(0,state.hold-dt);
    // Practice hits reduce health directly. The field also reports
    // absorbed strikes through its impact record.
    const flinch = field ? target.impact && state.impact!==target.impact.id : target.health<state.health;
    state.health = target.health;
    if (flinch) {
      state.impact = target.impact?.id;
      state.wait = Math.max(state.wait,.21);
      state.burst = 0;
      target.aim = 0;
    }
    if (target.health<=0 || !eye || !aligned(target,eye,targets,field)) {
      // Breaking contact cancels a burst. Peeking again always gets a warning.
      state.burst = 0;
      target.aim = 0;
      return;
    }
    if (!state.burst && state.wait>0) {
      if (!target.flash) target.aim = field ? Math.max(0,target.aim-dt) : 0;
      return;
    }
    // Follow a moving operator with a short lag.
    if (!target.aim) state.track.copy(eye);
    else state.track.lerp(eye,1-Math.exp(-6*dt));
    // A paired guard holds the firing lane during the crossing. Start
    // the warning earlier and shorten recovery only while the wing runs.
    const partner = field && target.role==='cover' && target.partner!=null
      ? targets[target.partner] : null;
    const covering = partner?.health>0 && partner.partner===target.id && partner.speed>.55 &&
      (partner.role==='left' || partner.role==='right' || partner.role==='fallback');
    const reaction = covering ? .58+.01*muzzle.distanceTo(eye) : field ? .8+.013*muzzle.distanceTo(eye)+.11*(target.id%4)+.08*target.speed
      : .8+.09*target.id;
    target.aim = Math.min(1,target.aim+dt/reaction);
    if (target.aim<1 || state.wait>0) return;
    if (!state.burst) {
      // Take turns covering the others. Keep following the operator while
      // a teammate fires, and recheck the sight line before each round.
      if (field && targets.some(t=>t!==target && t.health>0 && states[t.id]?.hold>0)) return;
      state.burst = field && (target.id+state.round)%4===1 ? 2 : 3;
      state.climb = 0;
    }
    if (!shoot({target,state,eye,targets,events,field,player,wing,lean})) {
      state.burst = 0;
      target.aim = 0;
      return;
    }
    if (field) {
      state.hold = .44;
      state.climb += .008;
      state.wait = --state.burst ? .14 : covering ? .68 : 1+.1*(target.id%3);
    } else state.wait = --state.burst ? .18 : 1.05+.08*(target.id%3);
  };
}
