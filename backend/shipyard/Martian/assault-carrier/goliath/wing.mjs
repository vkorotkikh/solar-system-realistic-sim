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
function staging(plan,position,player,clear,index,team) {
  const {gate,exit,spawn} = plan;
  if (plan.kind==='earth' && plan.insertion && player.y>spawn.y && Math.abs(player.x)<2.4) {
    // The narrow cabin puts the ally close to the sight line during
    // descent. Angle away before the first pressure door.
    const step = plan.wing.y-1;
    return {x:-plan.insertion.x,y:position.y>step+.15 ? step : spawn.y-.6};
  }
  if (gate?.open && Math.abs(player.x-gate.x)<gate.hx+1.5 &&
      player.y>gate.y-1 && player.y<Math.max(spawn.y+.1,gate.y+5)) {
    // Split to face both lengths of the ship's lateral passage. Leave
    // the player an unoccupied lane from the collar to the centre screen.
    if (plan.kind==='ship') return {x:gate.x+(team ? [2.95,-2.8,1.3][index] : 1.3),y:gate.y-2.1};
    return {x:gate.x+1.3,y:gate.y-2.6};
  }
  if (clear && exit && distance(player,exit)<6) {
    return {x:exit.x+[1.55,-1.55,0][index],y:exit.y+(index===2 ? -1.8 : 0)};
  }
}

const formation = [[1.9,2.2],[-1.9,2.2],[1.6,-1],[-1.6,-1],[1.1,1.3],[-1.1,1.3],[0,-2]];
function routeToPost(field,posts,position,player,heading,target,clear,index,members) {
  const {plan,walkable,blocked,route} = field;
  const post = staging(plan,position,player,clear,index,members.length>1);
  if (post && distance(post,player)>1.3 && walkable(post)) return route(position,post);
  const front = Math.cos(heading), side = Math.sin(heading);
  const options = [];
  const sensor = new Vector3();
  function consider(point,cost) {
    const d = distance(point,player);
    if (d<1.3 || d>6 || !walkable(point)) return;
    const x = point.x-player.x, y = point.y-player.y;
    if (x*front+y*side>0 && Math.abs(y*front-x*side)<.85) return;
    // Reserve both the firing position and the last step into it. Gaps
    // beside the operator can close as they turn or take a doorway.
    for (const other of members) {
      if (other.position===position || !other.health) continue;
      if (distance(point,other.post)<1.5) cost += 10;
      if (distance(point,other.position)<1.2) cost += 3;
    }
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
    consider({x:player.x+front*along-side*across,y:player.y+side*along+front*across},i===index ? -1 : i*.35);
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

function movement(field,position,velocity,targets,members) {
  const desired = new Vector3(), next = new Vector3(), last = new Vector3();
  return function move(dt,player,path) {
    while (path.length && distance(position,path[0])<.06) path.shift();
    const waypoint = path[0];
    // A trailing suit can jog to close a gap after the player sprints.
    const speed = members.length>1 ? 2.6+1.6*MathUtils.smoothstep(distance(position,player),5,9) : 2.6;
    desired.set(0,0,0);
    if (waypoint) {
      const d = distance(position,waypoint);
      desired.subVectors(waypoint,position).setZ(0).setLength(Math.min(speed,d/dt,Math.sqrt(12*d)));
    }
    velocity.add(desired.sub(velocity).clampLength(0,9*dt));
    for (const t of targets) if (t.health) avoid(position,velocity,t.position,1.05);
    for (const ally of members) {
      if (ally.position!==position && ally.health) avoid(position,velocity,ally.position,1.08);
    }
    avoid(position,velocity,player,1.4);
    // Read the operator's travel, including strafing. A sprint can catch a
    // suit faster than it can backpedal, so step out of its projected lane.
    const step = distance(player,last);
    if (members.length>1 && step>dt && step<=6*dt) {
      const x = (player.x-last.x)/step, y = (player.y-last.y)/step;
      const dx = position.x-player.x, dy = position.y-player.y;
      const along = dx*x+dy*y, across = dy*x-dx*y;
      if (along>=0 && along<.6+.5*step/dt && Math.abs(across)<1.1) {
        let pass = Math.sign(across) || 1;
        const room = side => field.walkable(position,next.set(
          position.x-y*(side*1.1-across),position.y+x*(side*1.1-across),position.z));
        if (Math.abs(across)<.35 && !room(pass) && room(-pass)) pass *= -1;
        const aside = pass*Math.max(0,5*(1.1-pass*across)-pass*(velocity.y*x-velocity.x*y));
        velocity.x -= aside*y;
        velocity.y += aside*x;
      }
    }
    last.copy(player);
    velocity.clampLength(0,speed);
    const dx = velocity.x*dt, dy = velocity.y*dt;
    function canStep(x,y) {
      next.set(position.x+x,position.y+y,position.z);
      for (const ally of members) {
        if (ally.position!==position && ally.health && distance(next,ally.position)<.95) return false;
      }
      return field.walkable(position,next);
    }
    if (canStep(dx,dy) || (dx && canStep(dx,0)) || (dy && canStep(0,dy))) {
      velocity.subVectors(next,position).multiplyScalar(1/dt);
      position.copy(next);
    } else velocity.set(0,0,0);
  };
}

export function createWing({scene,suit,plan,field,drill,health=100,floor=() => 0,
  index=0,members=[],launch,deploy}) {
  const start = launch ?? plan.wing ?? {
    x:plan.spawn.x+[.67,-1.45,1.85][index],y:plan.spawn.y-[2.45,1.85,.4][index],
  };
  const position = new Vector3(start.x,start.y,visor), velocity = new Vector3();
  const model = wingModel({scene,suit,plan,position,velocity,index});
  const posts = coverPosts(plan);
  const move = movement(field,position,velocity,drill.targets,members);
  const remaining = () => drill.getWingHealth(index);
  const chest = new Vector3(), sensor = new Vector3(), direction = new Vector3();
  let time = 0, yaw = -Math.PI/2, pitch = -.12, crouch = 0, down = 0, disposed = false;
  let path = [], planAt = 0, gateOpen, contact;
  let ready = 0, burst = 0, kick = 0, shots = 0, slot = 0, refill = 0;
  function ground() {
    const z = floor(position.x,position.y);
    position.z = (Number.isFinite(z) ? z : 0)+visor-crouchDrop*crouch;
  }
  ground();
  drill.setWing(position,health,index);
  model.root.visible = remaining()>0;
  model.pose(time,0,yaw,pitch,crouch,kick,0,slot,down);
  if (deploy) deploy(0,position);

  // Prefer a clear shot on an unengaged opponent. A contact reported by
  // the operator can direct a move but cannot clear the rifle to fire.
  function spot(player) {
    let best = Infinity, next;
    sensor.copy(position).z += crouchDrop*crouch;
    for (const t of drill.targets) {
      if (!t.health) continue;
      const range = distance(t.position,position);
      if (range>34) continue;
      const hidden = field.blocked(sensor,t.position);
      if (hidden && field.blocked(player,t.position)) continue;
      let score = range+(hidden ? 9 : 0)-(contact===t ? 3 : 0);
      for (const ally of members) {
        if (ally.position!==position && ally.health && ally.engaging(t)) score += 4;
      }
      if (score<best) {
        best = score;
        next = t;
      }
    }
    if (contact!==next) {
      contact = next;
      burst = 0;
      if (contact) ready = Math.max(ready,.56+.013*best+.12*index);
      planAt = time;
    }
  }

  function update(dt,player,active,heading=-Math.PI/2,boarding,cabinTime) {
    if (disposed || !model.root.visible || !Number.isFinite(dt) || dt<0 || dt>1) return [];
    time += dt;
    kick *= Math.exp(-dt*15);
    if (deploy) {
      // The deployment owns the visible joint transforms only until the
      // boots reach their staging marks. Keep the visor registered throughout.
      position.set(start.x,start.y,visor);
      if (!plan.gate.open) {
        model.pose(time,dt,yaw,pitch,0,0,0,slot,0);
        deploy(Number.isFinite(cabinTime) ? cabinTime : time,position);
        return [];
      }
      deploy(Infinity,position);
      deploy = null;
    }
    const live = active && remaining()>0 && dt>0 && player?.isVector3 &&
      field.hall.containsPoint(player) && Number.isFinite(heading);
    if (live) {
      spot(player);
      if (time+1e-9>=planAt || gateOpen!==plan.gate?.open) {
        gateOpen = plan.gate?.open;
        planAt = time+.25;
        path = routeToPost(field,posts,position,player,heading,contact?.position,
          drill.targets.every(t => !t.health),index,members);
      }
      move(dt,player,path);
      ready = Math.max(0,ready-dt);
      if (refill) {
        refill = Math.max(0,refill-dt);
        if (!refill) slot++;
      }
    } else velocity.set(0,0,0);

    if (!remaining()) down += dt;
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
    else if (live) {
      // The two flankers watch opposite ends of the passage until the
      // operator steps through. The last rifle covers the front screen.
      const guard = members.length>1 && index<2 && plan.gate?.open &&
        player.y>plan.gate.y-1 && position.y<plan.gate.y && distance(position,plan.gate)<4;
      face = guard ? index*Math.PI : heading;
    }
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
    const side = (2*((.19+shots*.618034+index*.32)%1)-1)*spread;
    direction.x -= Math.sin(yaw)*side;
    direction.y += Math.cos(yaw)*side;
    direction.z += (((.7+shots*.414214)%1)-.56)*spread;
    const events = drill.fireWing(muzzle,direction.normalize(),player,index);
    if (events.length) {
      kick = 1;
      if (++burst===3) {
        ready = 1.12+.09*index;
        burst = 0;
      } else ready = .13;
      if (++shots%50===0 && slot<rifleSpareCount) refill = 2;
    }
    return events;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    drill.setWing(undefined,0,index);
    model.dispose();
  }
  return {root:model.root,position,update,dispose,
    get health() { return remaining(); },
    get post() { return path.at(-1) ?? position; },
    engaging(target) { return contact===target; },
  };
}
