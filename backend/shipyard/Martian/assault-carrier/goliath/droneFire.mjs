import { Box3, Ray, Vector3 } from 'three';
import { blocked, traceCover } from './houseTrace.mjs';
import { hall } from './houseView.mjs';

const suit = new Box3(), shot = new Ray();
const shoulder = new Vector3(), muzzle = new Vector3();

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

function aligned(target,eye,targets) {
  if (!target.visible) return false;
  const {position,yaw} = target;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const dx = eye.x-position.x, dy = eye.y-position.y;
  const distance = Math.hypot(dx,dy);
  if (distance<.62 || c*dx+s*dy < .985*distance) return false;
  // Match the raised marker on humanoid.mjs. A drone peering around a
  // corner can see the operator before its barrel clears the plywood.
  shoulder.set(position.x,position.y,1.715);
  muzzle.set(position.x+.56*c+.12*s,position.y+.56*s-.12*c,shoulder.z);
  return !blocked(shoulder,muzzle) && !blocked(muzzle,eye)
    && !crossesAlly(shoulder,eye,target,targets);
}

function shoot(target,state,eye,targets,events) {
  // Two independent repeatable sequences give each drone a different
  // pattern. Movement and distance widen it. Reset replays the same drill.
  const n = state.round++ + target.id*13;
  const spread = .3+.036*muzzle.distanceTo(eye)+.1*target.speed;
  const side = (2*((.13+n*.618034)%1)-1)*spread;
  const lift = (((.7+n*.414214)%1)-.5)*spread;
  shot.origin.copy(muzzle);
  shot.direction.set(-side*Math.sin(target.yaw),side*Math.cos(target.yaw),lift-.24)
    .add(state.track).sub(muzzle).normalize();

  // Resolve the actual spread ray against the suit and the nearest wall.
  // A clear view of the helmet does not guarantee a clear body shot.
  suit.min.set(eye.x-.27,eye.y-.27,Math.max(0,eye.z-2.048));
  suit.max.set(eye.x+.27,eye.y+.27,eye.z+.14);
  const end = new Vector3();
  const hit = shot.intersectBox(suit,end)!==null;
  if (!hit) shot.intersectBox(hall,end);
  const cover = traceCover(muzzle,shot.direction,end);
  if (crossesAlly(muzzle,end,target,targets)) return false;
  events.push({type:'hostile',targetId:target.id,position:muzzle.clone(),end,
    damage:hit && !cover ? 6 : 0});
  target.flash = .09;
  return true;
}

export function createDroneFire() {
  const states = [];
  return function fire(dt,target,eye,targets,events) {
    const state = states[target.id] ??= {track:new Vector3(),round:0,burst:0,wait:0};
    target.flash = Math.max(0,target.flash-dt);
    state.wait = Math.max(0,state.wait-dt);
    if (target.health<=0 || !aligned(target,eye,targets)) {
      // Breaking contact cancels a burst. Peeking again always gets a warning.
      state.burst = 0;
      target.aim = 0;
      return;
    }
    if (!state.burst && state.wait>0) {
      if (!target.flash) target.aim = 0;
      return;
    }
    // The marker follows a moving operator with a short lag.
    if (!target.aim) state.track.copy(eye);
    else state.track.lerp(eye,1-Math.exp(-6*dt));
    target.aim = Math.min(1,target.aim+dt/(.8+.09*target.id));
    if (target.aim<1 || state.wait>0) return;
    if (!state.burst) state.burst = 3;
    if (!shoot(target,state,eye,targets,events)) {
      state.burst = 0;
      target.aim = 0;
      return;
    }
    state.wait = --state.burst ? .18 : 1.05+.08*(target.id%3);
  };
}
