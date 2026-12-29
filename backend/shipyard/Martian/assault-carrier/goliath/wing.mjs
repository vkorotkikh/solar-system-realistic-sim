import { MathUtils, Vector3 } from 'three';
import { crouchDrop, strideLength } from './step.mjs';
import { rifleSpareCount } from './vestSlots.mjs';
import { wingModel } from './wingModel.mjs';

const visor = 2.048;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const clamp = MathUtils.clamp;

// Positions beside the operator are a fallback. A screen only counts as
// cover when it actually hides the tucked visor from this particular rifle.
function coverPosts(plan) {
  const posts = [];
  for (const {x,y,hx,hy,height} of plan.panels) {
    if (height<visor-crouchDrop || height>1.8) continue;
    for (const side of [-1,1]) for (const along of [-.7,0,.7]) {
      posts.push(hx>hy ? {x:x+along*hx,y:y+side*(hy+.74)} : {x:x+side*(hx+.74),y:y+along*hy});
    }
  }
  return posts;
}

// The first operator out clears the ramp and takes a flank on the far
// side of a breach. Keep the centre of the threshold free for the player.
function staging(plan,position,player,clear) {
  const {gate,exit,spawn} = plan;
  if (plan.insertion && player.y>spawn.y && Math.abs(player.x)<2.4) {
    // The narrow cabin puts the ally close to the sight line during
    // descent. Angle away before the first pressure door.
    const step = plan.wing.y-1;
    return {x:-plan.insertion.x,y:position.y>step+.15 ? step : spawn.y-.6};
  }
  if (gate?.open && Math.abs(player.x-gate.x)<gate.hx+1.5 &&
      player.y>gate.y-1 && player.y<Math.max(spawn.y+.1,gate.y+5)) return {x:gate.x+1.3,y:gate.y-2.6};
  if (clear && exit && distance(player,exit)<6) return {x:exit.x+1.55,y:exit.y};
}

const formation = [[1.9,2.2],[-1.9,2.2],[1.6,-1],[-1.6,-1],[1.1,1.3],[-1.1,1.3],[0,-2]];
function routeToPost(field,posts,position,player,heading,target,clear) {
  const {plan,walkable,blocked,route} = field;
  const post = staging(plan,position,player,clear);
  if (post && distance(post,player)>1.3 && walkable(post)) return route(position,post);
  const front = Math.cos(heading), side = Math.sin(heading);
  const options = [];
  const sensor = new Vector3();
  function consider(point,cost) {
    const d = distance(point,player);
    if (d<1.3 || d>6 || !walkable(point)) return;
    const x = point.x-player.x, y = point.y-player.y;
    if (x*front+y*side>0 && Math.abs(y*front-x*side)<.85) return;
    // Prefer the near side of walls. The player's eye can lean into a
    // gap narrower than the wing's footprint, so avoid routing to it.
    if (blocked(sensor.set(point.x,point.y,1),player)) cost += 9;
    if (target) {
      if (distance(point,target)<2) return;
      if (blocked(sensor.setZ(1.76),target)) cost += 6;
      else if (blocked(sensor.setZ(visor-crouchDrop),{...target,z:1.715})) cost -= 5;
    }
    if (!walkable(position,point)) cost += 1;
    options.push({point,cost:cost+.3*distance(position,point)});
  }
  for (const [i,[across,along]] of formation.entries()) {
    consider({x:player.x+front*along-side*across,y:player.y+side*along+front*across},i*.35);
  }
  if (target) for (const point of posts) consider(point,.3*distance(point,player));
  options.sort((a,b) => a.cost-b.cost);
  for (const option of options) {
    const path = route(position,option.point);
    if (path.length) return path;
  }
  return [];
}

// Give way before the operator reaches the other suit. Their collision
// controller never has to push through a friendly body to leave a doorway.
function avoid(position,velocity,other,gap) {
  const dx = position.x-other.x, dy = position.y-other.y;
  const d = Math.hypot(dx,dy);
  if (d>gap+.5) return;
  const x = d ? dx/d : 1, y = d ? dy/d : 0;
  const into = x*velocity.x+y*velocity.y;
  const push = Math.max(0,7*(gap-d)-into);
  const pass = Math.min(1.6,Math.max(0,-into));
  velocity.x += x*push-y*pass;
  velocity.y += y*push+x*pass;
}

function movement(field,position,velocity,targets) {
  const desired = new Vector3(), next = new Vector3();
  return function move(dt,player,path) {
    while (path.length && distance(position,path[0])<.06) path.shift();
    const waypoint = path[0];
    desired.set(0,0,0);
    if (waypoint) {
      const d = distance(position,waypoint);
      desired.subVectors(waypoint,position).setZ(0).setLength(Math.min(2.6,d/dt,Math.sqrt(12*d)));
    }
    velocity.add(desired.sub(velocity).clampLength(0,9*dt));
    avoid(position,velocity,player,1.4);
    for (const t of targets) if (t.health) avoid(position,velocity,t.position,1.05);
    velocity.clampLength(0,2.6);
    const dx = velocity.x*dt, dy = velocity.y*dt;
    function canStep(x,y) {
      next.set(position.x+x,position.y+y,position.z);
      return field.walkable(position,next);
    }
    if (canStep(dx,dy) || (dx && canStep(dx,0)) || (dy && canStep(0,dy))) {
      velocity.subVectors(next,position).multiplyScalar(1/dt);
      position.copy(next);
    } else velocity.set(0,0,0);
  };
}

export function createWing({scene,suit,plan,field,drill,health=100,floor=() => 0}) {
  const start = plan.wing ?? {x:plan.spawn.x+.67,y:plan.spawn.y-2.45};
  const position = new Vector3(start.x,start.y,visor), velocity = new Vector3();
  const model = wingModel({scene,suit,plan,position,velocity});
  const posts = coverPosts(plan);
  const move = movement(field,position,velocity,drill.targets);
  const chest = new Vector3(), sensor = new Vector3(), direction = new Vector3();
  let time = 0, yaw = -Math.PI/2, pitch = -.12, crouch = 0, down = 0, disposed = false;
  let path = [], planAt = 0, gateOpen, contact;
  let ready = 0, burst = 0, kick = 0, shots = 0, slot = 0, refill = 0;
  function ground() {
    const z = floor(position.x,position.y);
    position.z = (Number.isFinite(z) ? z : 0)+visor-crouchDrop*crouch;
  }
  ground();
  drill.setWing(position,health);
  model.root.visible = drill.wingHealth>0;
  model.pose(time,0,yaw,pitch,crouch,kick,0,slot,down);

  // A sighting by either member of the pair can direct a move. The wing
  // must still acquire the contact with its own visor before firing.
  function spot(player) {
    let best = Infinity, next;
    sensor.copy(position).z += crouchDrop*crouch;
    for (const t of drill.targets) {
      if (!t.health) continue;
      const range = distance(t.position,position);
      if (range>34) continue;
      const hidden = field.blocked(sensor,t.position);
      if (hidden && field.blocked(player,t.position)) continue;
      const score = range+(hidden ? 9 : 0)-(contact===t ? 3 : 0);
      if (score<best) {
        best = score;
        next = t;
      }
    }
    if (contact!==next) {
      contact = next;
      burst = 0;
      if (contact) ready = Math.max(ready,.56+.013*best);
      planAt = time;
    }
  }

  function update(dt,player,active,heading=-Math.PI/2,boarding) {
    if (disposed || !model.root.visible || !Number.isFinite(dt) || dt<0 || dt>1) return [];
    time += dt;
    kick *= Math.exp(-dt*15);
    const live = active && drill.wingHealth>0 && dt>0 && player?.isVector3 &&
      field.hall.containsPoint(player) && Number.isFinite(heading);
    if (live) {
      spot(player);
      if (time>=planAt || gateOpen!==plan.gate?.open) {
        gateOpen = plan.gate?.open;
        planAt = time+.25;
        path = routeToPost(field,posts,position,player,heading,contact?.position,
          drill.targets.every(t => !t.health));
      }
      move(dt,player,path);
      ready = Math.max(0,ready-dt);
      if (refill) {
        refill = Math.max(0,refill-dt);
        if (!refill) slot++;
      }
    } else velocity.set(0,0,0);

    if (!drill.wingHealth) down += dt;
    const enemy = live && contact?.health ? contact.position : null;
    // Lower into cover on the last stride between bursts. Waiting for a
    // full stop can use up the entire pause while clearing the airlock.
    const arriving = !path.length || (path.length===1 && distance(position,path[0])<strideLength);
    const tuck = enemy && arriving && (ready>.35 || refill) &&
      field.blocked(sensor.copy(position).setZ(position.z-crouchDrop*(1-crouch)),{...enemy,z:1.715});
    crouch = MathUtils.damp(crouch,down || tuck ? 1 : 0,12,dt);
    ground();
    let face = yaw, elevation = -.18;
    if (enemy) {
      chest.copy(enemy).z += .12;
      const d = Math.max(1,distance(chest,position));
      // The shouldered bore lies 26 cm to the right of the visor.
      face = Math.atan2(chest.y-position.y,chest.x-position.x)+Math.asin(.26/d);
      elevation = Math.atan2(chest.z-position.z+.24,d);
    } else if (velocity.lengthSq()>.2) face = Math.atan2(velocity.y,velocity.x);
    else if (live) face = heading;
    const turn = Math.atan2(Math.sin(face-yaw),Math.cos(face-yaw));
    yaw += clamp(turn,-5*dt,5*dt);
    pitch = MathUtils.damp(pitch,clamp(elevation,-.65,.45),14,dt);
    const inPod = !active && !down && plan.kind==='ship' && plan.gate?.opening;
    const muzzle = model.pose(time,dt,yaw,pitch,crouch,kick,refill ? 1-refill/2 : 0,slot,down,
      inPod ? boarding : undefined);
    if (!enemy || !drill.playing || ready || refill || shots>=50*(1+rifleSpareCount) ||
        Math.abs(turn)>.08 || Math.abs(pitch-elevation)>.06 || crouch>.12 ||
        field.blocked(position,chest) || field.blocked(position,muzzle) ||
        field.blocked(muzzle,chest)) return [];

    // Short, repeatable groups. The fire controller checks the actual ray,
    // including any cover, the player and hostile bodies crossing the shot.
    direction.subVectors(chest,muzzle);
    const spread = .08+.029*direction.length()+.05*velocity.length();
    const side = (2*((.19+shots*.618034)%1)-1)*spread;
    direction.x -= Math.sin(yaw)*side;
    direction.y += Math.cos(yaw)*side;
    direction.z += (((.7+shots*.414214)%1)-.56)*spread;
    const events = drill.fireWing(muzzle,direction.normalize(),player);
    if (events.length) {
      kick = 1;
      if (++burst===3) {
        ready = 1.12;
        burst = 0;
      } else ready = .13;
      if (++shots%50===0 && slot<rifleSpareCount) refill = 2;
    }
    return events;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    drill.setWing(undefined);
    model.dispose();
  }
  return {root:model.root,position,update,dispose,get health() { return drill.wingHealth; }};
}
