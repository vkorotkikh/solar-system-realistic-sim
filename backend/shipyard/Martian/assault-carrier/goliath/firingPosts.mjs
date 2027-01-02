import { Vector3 } from 'three';
import { clearRifle } from './droneFire.mjs';

const ray = new Vector3(), side = new Vector3();

// A wall across the room near the contact protects the contact. Count only
// a chest-height obstruction within a few paces of this defender.
export function sheltered(position,contact,blocked) {
  if (!contact) return false;
  ray.subVectors(contact,position).clampLength(0,3).add(position);
  return blocked(position,ray);
}

// A grazing hit on a corner can leave most of the vest exposed. Sample
// either side of the centreline before committing to a firing position.
export function shieldsVest(position,contact,blocked) {
  if (!sheltered(position,contact,blocked)) return false;
  side.set(contact.y-position.y,position.x-contact.x,0).setLength(.18);
  const dx = side.x, dy = side.y;
  return sheltered(side.add(position),contact,blocked)
    && sheltered(side.set(position.x-dx,position.y-dy,position.z),contact,blocked);
}

// Each edge has an inset position and, where possible, a short step out
// past the end. Use swept suit clearance for that step, even at doorways.
export function firingPosts({plan,walkable}) {
  const posts = [];
  const limitY = plan.defenseLimitY ?? Infinity;
  for (const panel of plan.panels) {
    const {x,y,hx,hy,height,kind} = panel;
    if (panel.open || kind==='gate' || height<1.38) continue;
    for (const alongX of [true,false]) {
      const half = alongX ? hx : hy;
      if (half<.6) continue;
      for (const face of [-1,1]) {
        const depth = face*((alongX ? hy : hx)+.68);
        const point = offset => alongX ? new Vector3(x+offset,y+depth,1.38)
          : new Vector3(x+depth,y+offset,1.38);
        for (const side of [-1,1]) {
          const hide = point(side*Math.max(0,half-.72));
          if (hide.y>limitY || !walkable(hide)) continue;
          const edge = point(side*(half+.68));
          const peek = edge.y>limitY || !walkable(hide,edge) ? null : edge;
          posts.push({hide,peek,height});
        }
      }
    }
  }
  return posts;
}

// Select the protected side of low screens in front of the lift. Probe a
// short stretch of the approach so this works even before a first sighting.
export function liftPosts(field,screens) {
  const {exit} = field.plan;
  const lanes = [];
  for (const {hide} of screens) {
    if (hide.y<=exit.y || Math.hypot(hide.x-exit.x,hide.y-exit.y)>9) continue;
    const approach = new Vector3(hide.x,hide.y+4,2.048);
    if (shieldsVest(hide,approach,field.blocked) && clearRifle(hide,approach,field)) {
      lanes.push(hide);
    }
  }
  return lanes;
}

// When hit, break to a nearby screen. A low screen supports a shot over
// its top. For a tall one, verify a separate clear firing lane at the edge.
// The squad's long-range order survives this short local detour.
export function takeCover(field,posts) {
  const {walkable,blocked} = field;
  const states = [];
  const head = new Vector3();
  function find(target,contact,team) {
    const {position} = target;
    let best = Infinity, choice;
    for (const {hide,peek} of posts) {
      const distance = hide.distanceTo(position);
      if (distance>8 || distance>best+2 || !walkable(position,hide)
        || !shieldsVest(hide,contact,blocked)) continue;
      const hidden = blocked(head.copy(hide).setZ(1.8),contact);
      const fire = hidden ? peek : hide;
      if (!fire || !clearRifle(fire,contact,field) || blocked(head.copy(fire).setZ(1.8),contact)) continue;
      if (team.some(other => other!==target && other.health>0 &&
          (hide.distanceTo(other.refuge ?? other.position)<1.3 ||
           fire.distanceTo(other.refuge ?? other.position)<1.3))) continue;
      const score = distance-(hidden ? 2 : 0);
      if (score<best) {
        best = score;
        choice = {hide,fire};
      }
    }
    return choice;
  }

  return function respond(time,target,contact,team) {
    const state = states[target.id] ??= {};
    const hit = target.impact && target.impact.id!==state.impact;
    state.impact = target.impact?.id;
    // A withdrawal already reserves a protected firing position. A hit
    // mustn't divert a runner or pull its covering guard out of that lane.
    const assigned = target.role==='fallback' || target.role==='hold' ||
      (target.role==='cover' && team[target.partner]?.role==='fallback');
    if (!target.health || !contact || assigned) state.post = null;
    else if (hit && !target.breaking) {
      state.post = find(target,contact,team);
      state.timeout = time+5;
      state.ready = null;
    }
    const post = state.post;
    target.refuge = null;
    target.breaking = false;
    if (!post) return;
    if (time>=state.timeout || !sheltered(post.hide,contact,blocked) || !clearRifle(post.fire,contact,field)) {
      state.post = null;
      return;
    }
    if (state.ready==null && target.position.distanceTo(post.hide)<.15) {
      state.ready = time+.6;
      state.timeout = state.ready+2.8;
    }
    target.breaking = state.ready==null;
    target.refuge = !target.breaking && time>=state.ready ? post.fire : post.hide;
  };
}
